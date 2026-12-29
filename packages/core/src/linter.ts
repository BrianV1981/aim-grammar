import {
  Dialect,
  LocalLinter,
  SuggestionKind,
  createBinaryModuleFromUrl,
  type BinaryModule,
  type Lint,
  type Linter,
  type Suggestion,
} from 'harper.js';
import { runAiSlopRules } from './aiSlopRules.js';
import { getCartridgeDictionaryWords, runStyleCartridges } from './cartridges.js';
import {
  detectAccidentalSplitWords,
  detectMergedWords,
  detectStrayPunctuationWords,
  runContextGrammarRules,
} from './contextRules.js';
import { getEnabledLexiconWords } from './lexicons.js';
import { maskTechnicalSyntax, overlapsMaskedRange } from './masking.js';
import { runCodeSwitchingShield } from './registerShield.js';
import {
  extractContextWindow,
  rerankSpellingSuggestions,
  shouldPreferSpellCheckOverSplit,
  solveSpellingIssuesIteratively,
} from './reranker.js';
import { buildGrammarLesson, mapLintKindToCategory } from './tutor.js';
import type {
  AimStyleCartridge,
  EnglishDialect,
  GrammarIssue,
  IssueSuggestion,
  LexiconPackId,
  SuggestionActionKind,
  TextSpan,
  WritingRegister,
} from './types.js';

const SAFE_BULK_FIX_KINDS = new Set([
  'Spelling',
  'Typo',
  'Capitalization',
  'Repetition',
  'Formatting',
  'Agreement',
  'BoundaryError',
  'Grammar',
]);

const SAFE_BULK_FIX_RULES = new Set([
  'SpellCheck',
  'AnA',
  'RepeatedWords',
  'SentenceCapitalization',
  'CapitalizePersonalPronouns',
  'WrongApostrophe',
  'Spaces',
  'CommaFixes',
  'CorrectNumberSuffix',
  'UnclosedQuotes',
  'MissingTo',
  'InflectedVerbAfterTo',
  'AdjectiveDoubleDegree',
  'ModalBeAdjective',
  'OneOfTheSingular',
  'NominalWants',
  'LongTimeAgo',
  'FewUnitsOfTimeAgo',
  'ArriveTo',
  'CompoundNouns',
  'Someone',
  'Everyone',
  'Everybody',
  'Myself',
  'Cant',
  'Lots',
  'DiscourseMarkers',
]);

export const TECH_ACRONYM_SAFELIST = new Set([
  'md', 'cli', 'ui', 'ux', 'api', 'apis', 'sdk', 'wasm', 'onnx', 'llm', 'llms',
  'gpu', 'gpus', 'cpu', 'cpus', 'ts', 'js', 'tsx', 'jsx', 'json', 'yaml', 'yml',
  'toml', 'html', 'css', 'repo', 'repos', 'cron', 'wsl', 'wsl2', 'tmux', 'oauth',
  'mcp', 'mv3', 'gec', 'http', 'https', 'url', 'urls', 'npm', 'pnpm', 'git', 'ssh',
  'env', 'dev', 'prod', 'localhost', 'ollama', 'webgpu', 'ngrok', 'sso', 'lgtm',
  'byok', 'sow', 'sla', 'rewriter', 'rewriters', 'spellchecker', 'spellcheckers',
  'postmortem', 'postmortems', 'autodetection', 'unblinded', 'autosave',
]);

function toHarperDialect(dialect: EnglishDialect): Dialect {
  switch (dialect) {
    case 'British':
      return Dialect.British;
    case 'Australian':
      return Dialect.Australian;
    case 'Canadian':
      return Dialect.Canadian;
    case 'Indian':
      return Dialect.Indian;
    case 'American':
    default:
      return Dialect.American;
  }
}

function mapSuggestionKind(kind: SuggestionKind): SuggestionActionKind {
  switch (kind) {
    case SuggestionKind.Remove:
      return 'remove';
    case SuggestionKind.InsertAfter:
      return 'insert_after';
    case SuggestionKind.Replace:
    default:
      return 'replace';
  }
}

function mapSuggestion(s: Suggestion, problemText: string): IssueSuggestion {
  const kind = mapSuggestionKind(s.kind());
  const replacementText = s.get_replacement_text();
  let label = replacementText;
  if (kind === 'remove') {
    label = `Remove "${problemText}"`;
  } else if (kind === 'insert_after') {
    label = `${problemText}${replacementText}`;
  }
  return { kind, replacementText, label };
}

function spansOverlap(a: TextSpan, b: TextSpan): boolean {
  return a.start < b.end && a.end > b.start;
}

function issuePriority(issue: GrammarIssue): number {
  if (issue.ruleId === 'StrayInWordPunctuation') return 105;
  if (issue.ruleId === 'AccidentalWordSplit') return 102;
  if (issue.ruleId === 'NeuralGEC' || issue.ruleId === 'ContextAI') return 100;
  if (issue.ruleId === 'MergedWordSplit') return 95;
  if (issue.ruleId.startsWith('Context')) return 90;
  if (issue.lintKind === 'Typo' || issue.ruleId === 'SplitWords' || issue.ruleId === 'TransposedSpace') {
    return 85;
  }
  if (issue.category === 'spelling') return 80;
  if (issue.ruleId === 'CodeSwitchingShield') return 65;
  if (issue.ruleId === 'SentenceCapitalization' || issue.lintKind === 'Capitalization') return 35;
  if (issue.category === 'grammar' || issue.category === 'punctuation') return 60;
  return 20;
}

/**
 * Shared single-pipeline span conflict resolver used across Harper, offline context rules,
 * Local Neural GEC, and external LLM context issues.
 */
export function resolveOverlappingIssues(rawIssues: GrammarIssue[]): GrammarIssue[] {
  const capSpans = new Set<string>();
  for (const issue of rawIssues) {
    if (issue.ruleId === 'SentenceCapitalization' || issue.lintKind === 'Capitalization') {
      capSpans.add(`${issue.span.start}:${issue.span.end}`);
    }
  }

  const normalized = rawIssues.map((issue) => {
    const key = `${issue.span.start}:${issue.span.end}`;
    if (issue.category === 'spelling' && capSpans.has(key) && issue.suggestions.length > 0) {
      const suggestions = issue.suggestions.map((s) => {
        if (s.kind !== 'replace' || !s.replacementText) return s;
        const cap = s.replacementText[0].toUpperCase() + s.replacementText.slice(1);
        return { ...s, replacementText: cap, label: cap };
      });
      return { ...issue, suggestions };
    }
    return issue;
  });

  const ranked = [...normalized].sort((a, b) => {
    const prioDiff = issuePriority(b) - issuePriority(a);
    if (prioDiff !== 0) return prioDiff;
    const lenDiff = b.span.end - b.span.start - (a.span.end - a.span.start);
    if (lenDiff !== 0) return lenDiff;
    return a.span.start - b.span.start;
  });

  const accepted: GrammarIssue[] = [];
  for (const candidate of ranked) {
    if (accepted.some((existing) => spansOverlap(existing.span, candidate.span))) {
      continue;
    }
    accepted.push(candidate);
  }

  accepted.sort((a, b) => a.span.start - b.span.start || a.span.end - b.span.end);
  return accepted;
}

/**
 * Filters AI/Neural issues against syntax-masked ranges, personal dictionary, tech acronyms,
 * and disabled rules so every checking tier honors the exact same user protections.
 */
export function filterIssuesByContext(
  issues: GrammarIssue[],
  originalText: string,
  options: {
    syntaxMasking?: boolean;
    personalDictionary?: string[];
    enabledLexiconPacks?: LexiconPackId[];
    styleCartridges?: AimStyleCartridge[];
    disabledRules?: string[];
  } = {},
): GrammarIssue[] {
  const useMasking = options.syntaxMasking ?? true;
  const maskedRanges = useMasking ? maskTechnicalSyntax(originalText).maskedRanges : [];
  const disabled = new Set(options.disabledRules ?? []);
  const dictLower = new Set(
    [
      ...(options.personalDictionary ?? []),
      ...getEnabledLexiconWords(options.enabledLexiconPacks),
      ...getCartridgeDictionaryWords(options.styleCartridges),
    ]
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean),
  );

  return issues.filter((issue) => {
    if (disabled.has(issue.ruleId)) return false;
    if (useMasking && overlapsMaskedRange(issue.span, maskedRanges)) return false;
    const trimmedLower = issue.problemText.trim().toLowerCase();
    if (
      issue.category === 'spelling' &&
      (dictLower.has(trimmedLower) || TECH_ACRONYM_SAFELIST.has(trimmedLower))
    ) {
      return false;
    }
    return true;
  });
}

export interface ParagraphSlice {
  start: number;
  end: number;
  text: string;
  maskedText: string;
  maskedRanges: TextSpan[];
}

export interface AimLinterCacheStats {
  hits: number;
  misses: number;
  entries: number;
  maxEntries: number;
}

const PARAGRAPH_SEPARATOR_RE = /\r?\n[ \t]*\r?\n+/g;
const DEFAULT_MAX_PARAGRAPH_CACHE_ENTRIES = 512;

/**
 * Splits a document into blank-line-delimited paragraphs while keeping any multi-paragraph
 * masked region (such as a fenced code block containing blank lines) intact in a single slice.
 */
export function splitIntoSafeParagraphs(
  text: string,
  maskedText: string,
  maskedRanges: TextSpan[],
): ParagraphSlice[] {
  const slices: ParagraphSlice[] = [];
  PARAGRAPH_SEPARATOR_RE.lastIndex = 0;

  let cursor = 0;
  let match: RegExpExecArray | null;
  const pushSlice = (start: number, end: number) => {
    if (end <= start) return;
    const sliceText = text.slice(start, end);
    if (!sliceText.trim()) return;
    const sliceMaskedText = maskedText.slice(start, end);
    const localMaskedRanges: TextSpan[] = [];
    for (const r of maskedRanges) {
      if (r.end <= start) continue;
      if (r.start >= end) break;
      localMaskedRanges.push({
        start: Math.max(r.start, start) - start,
        end: Math.min(r.end, end) - start,
      });
    }
    slices.push({
      start,
      end,
      text: sliceText,
      maskedText: sliceMaskedText,
      maskedRanges: localMaskedRanges,
    });
  };

  while ((match = PARAGRAPH_SEPARATOR_RE.exec(text)) !== null) {
    const sepStart = match.index;
    const sepEnd = sepStart + match[0].length;
    if (overlapsMaskedRange({ start: sepStart, end: sepEnd }, maskedRanges)) {
      continue;
    }
    pushSlice(cursor, sepStart);
    cursor = sepEnd;
  }
  pushSlice(cursor, text.length);

  return slices;
}

function rebaseIssue(issue: GrammarIssue, offset: number): GrammarIssue {
  const start = issue.span.start + offset;
  const end = issue.span.end + offset;
  return {
    ...issue,
    id: `${issue.ruleId}:${start}:${end}`,
    span: { start, end },
    suggestions: issue.suggestions.map((s) => ({ ...s })),
    lesson: {
      ...issue.lesson,
      examples: issue.lesson.examples.map((ex) => ({ ...ex })),
    },
  };
}

function buildOptionsFingerprint(
  dialectVersion: number,
  dictionaryVersion: number,
  options: LintRequestOptions,
  useMasking: boolean,
  disabledRules: Set<string>,
  dictionaryLower: Set<string>,
): string {
  const lang = options.language ?? 'plaintext';
  const register = options.siteRegister ?? '';
  const codeSwitch = options.codeSwitchingShield ? '1' : '0';
  const slop = options.antiAiSlop ? '1' : '0';
  const lexPacks = [...(options.enabledLexiconPacks ?? [])].sort().join(',');
  const disabled = [...disabledRules].sort().join(',');
  const dict = [...dictionaryLower].sort().join(',');
  let cartridgesSig = '';
  if (options.styleCartridges && options.styleCartridges.length > 0) {
    cartridgesSig = JSON.stringify(
      options.styleCartridges
        .filter((c) => c.enabled)
        .map((c) => ({
          id: c.id,
          version: c.version,
          exactCasingTerms: c.exactCasingTerms,
          termReplacements: c.termReplacements,
        })),
    );
  }
  return [
    dialectVersion,
    dictionaryVersion,
    lang,
    useMasking ? '1' : '0',
    register,
    codeSwitch,
    slop,
    lexPacks,
    disabled,
    dict,
    cartridgesSig,
  ].join('\x1f');
}

export interface AimLinterOptions {
  binary?: BinaryModule;
  wasmUrl?: string;
  dialect?: EnglishDialect;
  linter?: Linter;
  /** Maximum cached paragraph entries for incremental linting (default 512; 0 disables cache). */
  maxParagraphCacheEntries?: number;
}

export interface LintRequestOptions {
  syntaxMasking?: boolean;
  personalDictionary?: string[];
  enabledLexiconPacks?: LexiconPackId[];
  styleCartridges?: AimStyleCartridge[];
  siteRegister?: WritingRegister;
  codeSwitchingShield?: boolean;
  antiAiSlop?: boolean;
  disabledRules?: string[];
  language?: 'plaintext' | 'markdown';
  /** Enable incremental per-paragraph caching (default true). Set false to force a single full-document pass. */
  useParagraphCache?: boolean;
}

export class AimLinter {
  private readonly linter: Linter;
  private initialized = false;
  private setupPromise: Promise<void> | null = null;
  private opChain: Promise<unknown> = Promise.resolve();
  private ruleDescriptions: Record<string, string> = {};
  private importedDictionary = new Set<string>();
  private wordCache = new Map<string, { valid: boolean; topSuggestion?: string }>();
  private readonly maxParagraphCacheEntries: number;
  private paragraphCache = new Map<string, GrammarIssue[]>();
  private dialectVersion = 0;
  private dictionaryVersion = 0;
  private cacheHits = 0;
  private cacheMisses = 0;

  constructor(options: AimLinterOptions = {}) {
    this.maxParagraphCacheEntries = Math.max(
      0,
      options.maxParagraphCacheEntries ?? DEFAULT_MAX_PARAGRAPH_CACHE_ENTRIES,
    );
    if (options.linter) {
      this.linter = options.linter;
    } else if (options.binary) {
      this.linter = new LocalLinter({
        binary: options.binary,
        dialect: toHarperDialect(options.dialect ?? 'American'),
      });
    } else if (options.wasmUrl) {
      const binary = createBinaryModuleFromUrl(options.wasmUrl, 'full');
      this.linter = new LocalLinter({
        binary,
        dialect: toHarperDialect(options.dialect ?? 'American'),
      });
    } else {
      throw new Error('AimLinter requires either `binary`, `wasmUrl`, or an injected `linter`.');
    }
  }

  getCacheStats(): AimLinterCacheStats {
    return {
      hits: this.cacheHits,
      misses: this.cacheMisses,
      entries: this.paragraphCache.size,
      maxEntries: this.maxParagraphCacheEntries,
    };
  }

  clearCache(): void {
    this.paragraphCache.clear();
    this.cacheHits = 0;
    this.cacheMisses = 0;
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.opChain.then(fn, fn);
    this.opChain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async setup(): Promise<void> {
    if (this.initialized) return;
    if (!this.setupPromise) {
      this.setupPromise = (async () => {
        await this.linter.setup();
        try {
          this.ruleDescriptions = await this.linter.getLintDescriptions();
        } catch {
          this.ruleDescriptions = {};
        }
        this.initialized = true;
      })().catch((err) => {
        this.setupPromise = null;
        throw err;
      });
    }
    return this.setupPromise;
  }

  async setDialect(dialect: EnglishDialect): Promise<void> {
    await this.setup();
    return this.enqueue(async () => {
      await this.linter.setDialect(toHarperDialect(dialect));
      this.wordCache.clear();
      this.paragraphCache.clear();
      this.dialectVersion++;
    });
  }

  async syncDictionary(words: string[]): Promise<void> {
    await this.setup();
    return this.enqueue(async () => {
      await this.syncDictionaryLocked(words);
    });
  }

  private async syncDictionaryLocked(words: string[]): Promise<void> {
    const cleaned = Array.from(new Set(words.map((w) => w.trim()).filter(Boolean)));
    const needsReset =
      cleaned.length < this.importedDictionary.size ||
      [...this.importedDictionary].some((w) => !cleaned.includes(w));

    if (needsReset) {
      await this.linter.clearWords();
      this.importedDictionary.clear();
      this.wordCache.clear();
      this.paragraphCache.clear();
      this.dictionaryVersion++;
    }

    const toAdd = cleaned.filter((w) => !this.importedDictionary.has(w));
    if (toAdd.length > 0) {
      await this.linter.importWords(toAdd);
      for (const w of toAdd) this.importedDictionary.add(w);
      this.wordCache.clear();
      this.paragraphCache.clear();
      this.dictionaryVersion++;
    }
  }

  private async inspectWordLocked(
    word: string,
  ): Promise<{ valid: boolean; topSuggestion?: string }> {
    const key = word.toLowerCase();
    if (TECH_ACRONYM_SAFELIST.has(key)) {
      return { valid: true };
    }
    const cached = this.wordCache.get(key);
    if (cached) return cached;

    const organized = await this.linter.organizedLints(`The ${word}.`, {
      language: 'plaintext',
      dedup: true,
    });
    let hasSpellingError = false;
    let topSuggestion: string | undefined;

    try {
      for (const [ruleId, lints] of Object.entries(organized)) {
        for (const lint of lints) {
          const kind = lint.lint_kind();
          if (ruleId === 'SpellCheck' || kind === 'Spelling' || kind === 'Typo') {
            hasSpellingError = true;
            if (!topSuggestion) {
              const raw = lint.suggestions();
              try {
                const mapped = raw.map((s) => mapSuggestion(s, word));
                const reranked = rerankSpellingSuggestions(word, mapped);
                topSuggestion = reranked[0]?.replacementText;
              } finally {
                for (const s of raw) this.safeFree(s);
              }
            }
          }
        }
      }
    } finally {
      for (const lints of Object.values(organized)) {
        for (const lint of lints) this.safeFree(lint);
      }
    }

    const result = { valid: !hasSpellingError, topSuggestion };
    if (this.wordCache.size >= 500) {
      const firstKey = this.wordCache.keys().next().value;
      if (firstKey !== undefined) this.wordCache.delete(firstKey);
    }
    this.wordCache.set(key, result);
    return result;
  }

  private async lintSegmentLocked(
    text: string,
    maskedText: string,
    maskedRanges: TextSpan[],
    useMasking: boolean,
    disabledRules: Set<string>,
    dictionaryLower: Set<string>,
    options: LintRequestOptions,
  ): Promise<GrammarIssue[]> {
    if (!maskedText.trim()) {
      return [];
    }

    const organized = await this.linter.organizedLints(maskedText, {
      language: options.language ?? 'plaintext',
      dedup: false,
    });

    const issues: GrammarIssue[] = [];
    const docSpellingSpans: TextSpan[] = [];
    const misspelledSpans: Array<{ span: TextSpan; text: string; topSpellSuggestion?: string }> = [];
    const pendingSpellingIssueIndices: number[] = [];

    try {
      for (const [ruleId, lints] of Object.entries(organized)) {
        const ruleDisabled = disabledRules.has(ruleId);

        for (const lint of lints) {
          const spanObj = lint.span();
          const span = { start: spanObj.start, end: spanObj.end };
          this.safeFree(spanObj);

          if (useMasking && overlapsMaskedRange(span, maskedRanges)) {
            continue;
          }

          const problemText = text.slice(span.start, span.end);
          const trimmedLower = problemText.trim().toLowerCase();
          const lintKind = lint.lint_kind();
          const category = mapLintKindToCategory(lintKind, ruleId);

          if (
            category === 'spelling' &&
            (dictionaryLower.has(trimmedLower) || TECH_ACRONYM_SAFELIST.has(trimmedLower))
          ) {
            continue;
          }

          // Record ONLY single-word spelling spans from Harper's primary pass (0 extra WASM calls)
          // so multi-word Typo/CompoundNouns lints (e.g. "out ward") never mark valid words misspelled.
          if (
            (ruleId === 'SpellCheck' || lintKind === 'Spelling') &&
            !/\s/.test(problemText.trim())
          ) {
            docSpellingSpans.push(span);
          }

          if (ruleDisabled) continue;

          // Respect user-opted dictionary/lexicon/cartridge casing (e.g. "wasm", "nerf", "dps")
          if (ruleId === 'OrthographicConsistency' && dictionaryLower.has(trimmedLower)) {
            continue;
          }

          // Allow standard dev abbreviation "config" in technical register or with Dev/AI pack
          if (
            ruleId === 'ExpandConfiguration' &&
            (options.siteRegister === 'technical' ||
              options.enabledLexiconPacks?.includes('dev_ai'))
          ) {
            continue;
          }

          const rawSuggestions = lint.suggestions();
          let suggestions: IssueSuggestion[];
          try {
            suggestions = rawSuggestions.map((s) => mapSuggestion(s, problemText));
          } finally {
            for (const s of rawSuggestions) this.safeFree(s);
          }

          const message = lint.message();
          const isSpelling = category === 'spelling';
          const topReplacement = suggestions[0]?.replacementText ?? '';
          // Do-No-Harm guard: never auto-mutate optional hyphenation preferences
          // (e.g. "re-running" -> "rerunning", "auto-detection" -> "autodetection")
          // or open/closed compound style swaps ("spellcheckers" <-> "spell checkers",
          // "web store" <-> "webstore") during 1-click bulk fix.
          const isOptionalHyphenOrCompoundChurn =
            (problemText.includes('-') &&
              problemText.replace(/-/g, '').toLowerCase() === topReplacement.toLowerCase()) ||
            (ruleId === 'CompoundNouns' &&
              problemText.replace(/\s+/g, '').toLowerCase() ===
                topReplacement.replace(/\s+/g, '').toLowerCase());
          const isSafeGrammar =
            !isOptionalHyphenOrCompoundChurn &&
            (SAFE_BULK_FIX_RULES.has(ruleId) || SAFE_BULK_FIX_KINDS.has(lintKind));

          const severity: GrammarIssue['severity'] =
            category === 'spelling'
              ? 'error'
              : category === 'grammar' || category === 'punctuation'
                ? 'warning'
                : 'suggestion';

          const lesson = buildGrammarLesson(
            ruleId,
            lintKind,
            message,
            this.ruleDescriptions[ruleId],
          );

          const issueIdx = issues.length;
          issues.push({
            id: `${ruleId}:${span.start}:${span.end}`,
            ruleId,
            lintKind,
            category,
            severity,
            span,
            problemText,
            message,
            suggestions: suggestions.slice(0, 5),
            safeForSpellingFix:
              isSpelling && !isOptionalHyphenOrCompoundChurn && suggestions.length > 0,
            safeForBulkFix:
              (isSpelling || isSafeGrammar) &&
              !isOptionalHyphenOrCompoundChurn &&
              suggestions.length > 0,
            lesson,
          });

          if (isSpelling) {
            pendingSpellingIssueIndices.push(issueIdx);
          }
        }
      }
    } finally {
      for (const lints of Object.values(organized)) {
        for (const lint of lints) this.safeFree(lint);
      }
    }

    // O(1) in-document token validity predicate backed by Harper's primary organizedLints pass
    const isSpanValidInDoc = (start: number, end: number): boolean => {
      const lower = text.slice(start, end).trim().toLowerCase();
      if (!lower) return true;
      if (dictionaryLower.has(lower) || TECH_ACRONYM_SAFELIST.has(lower)) return true;
      for (const sp of docSpellingSpans) {
        if (sp.start < end && sp.end > start) return false;
      }
      return true;
    };

    // Wave 0: Heal structural punctuation/space splits using zero-WASM in-document validity
    // checks so they act as clean anchors for the Wheel-of-Fortune iterative spelling solver.
    const strayIssues = await detectStrayPunctuationWords(
      text,
      maskedText,
      async (word) => (await this.inspectWordLocked(word)).valid,
      disabledRules,
    );
    const accidentalSplitIssues = await detectAccidentalSplitWords(
      text,
      maskedText,
      async (word) => (await this.inspectWordLocked(word)).valid,
      disabledRules,
      isSpanValidInDoc,
    );
    const wave0Anchors = [...strayIssues, ...accidentalSplitIssues];

    // Waves 1–3: Wheel-of-Fortune iterative solver — augments missing 1-edit candidates
    // (e.g. "trned" -> "turned"), locks slam-dunk anchors first, and re-scores ambiguous words
    // against solved neighbor context.
    if (pendingSpellingIssueIndices.length > 0) {
      const spellingItems = pendingSpellingIssueIndices.map((idx) => ({
        span: issues[idx].span,
        problemText: issues[idx].problemText,
        suggestions: issues[idx].suggestions,
      }));
      const solved = solveSpellingIssuesIteratively(text, spellingItems, wave0Anchors);
      for (let k = 0; k < pendingSpellingIssueIndices.length; k++) {
        const idx = pendingSpellingIssueIndices[k];
        const iss = issues[idx];
        const sol = solved[k];
        iss.suggestions = sol.suggestions.slice(0, 5);
        const topRep = iss.suggestions[0]?.replacementText ?? '';
        const isOptionalHyphen =
          iss.problemText.includes('-') &&
          iss.problemText.replace(/-/g, '').toLowerCase() === topRep.toLowerCase();
        const allowBulk = !isOptionalHyphen && iss.suggestions.length > 0 && sol.safeForBulk;
        iss.safeForSpellingFix = allowBulk;
        iss.safeForBulkFix = allowBulk;

        if (iss.ruleId === 'SpellCheck' || iss.lintKind === 'Spelling') {
          misspelledSpans.push({
            span: iss.span,
            text: iss.problemText,
            topSpellSuggestion: topRep || undefined,
          });
        }
      }
    }

    issues.push(...wave0Anchors);

    // Only inspect tokens Harper already flagged as misspelled (O(misspelled) instead of O(words))
    const mergedIssues = await detectMergedWords(
      misspelledSpans,
      (word) => this.inspectWordLocked(word),
      disabledRules,
    );
    for (const mi of mergedIssues) {
      if (dictionaryLower.has(mi.problemText.trim().toLowerCase())) continue;
      issues.push(mi);
    }

    const contextIssues = runContextGrammarRules(text, maskedText, disabledRules);
    for (const ci of contextIssues) {
      if (useMasking && overlapsMaskedRange(ci.span, maskedRanges)) continue;
      if (ci.category === 'spelling' && dictionaryLower.has(ci.problemText.trim().toLowerCase())) {
        continue;
      }
      issues.push(ci);
    }

    if (options.codeSwitchingShield && options.siteRegister) {
      const registerIssues = runCodeSwitchingShield(
        text,
        maskedText,
        options.siteRegister,
        disabledRules,
      );
      for (const ri of registerIssues) {
        if (useMasking && overlapsMaskedRange(ri.span, maskedRanges)) continue;
        issues.push(ri);
      }
    }

    if (options.antiAiSlop) {
      const slopIssues = runAiSlopRules(text, maskedText, disabledRules);
      for (const si of slopIssues) {
        if (useMasking && overlapsMaskedRange(si.span, maskedRanges)) continue;
        issues.push(si);
      }
    }

    if (options.styleCartridges && options.styleCartridges.length > 0) {
      const cartridgeIssues = runStyleCartridges(
        text,
        maskedText,
        options.styleCartridges,
        disabledRules,
      );
      for (const ci of cartridgeIssues) {
        if (useMasking && overlapsMaskedRange(ci.span, maskedRanges)) continue;
        issues.push(ci);
      }
    }

    // Resolve SplitWords vs. SpellCheck collisions on the exact same span using Gboard LM scoring
    // (stops "adress"->"a dress", "mesage"->"me sage", "bettr"->"bet tr" while keeping "alot"->"a lot")
    const spellBySpan = new Map<string, GrammarIssue>();
    for (const iss of issues) {
      if (iss.ruleId === 'SpellCheck' && iss.suggestions[0]?.replacementText) {
        spellBySpan.set(`${iss.span.start}:${iss.span.end}`, iss);
      }
    }
    const filteredIssues = issues.filter((iss) => {
      if (iss.ruleId !== 'SplitWords') return true;
      const key = `${iss.span.start}:${iss.span.end}`;
      const spellMatch = spellBySpan.get(key);
      const splitRep = iss.suggestions[0]?.replacementText;
      const spellRep = spellMatch?.suggestions[0]?.replacementText;
      if (!spellMatch || !splitRep || !spellRep) return true;
      const ctx = extractContextWindow(text, iss.span.start, iss.span.end);
      return !shouldPreferSpellCheckOverSplit(iss.problemText, spellRep, splitRep, ctx);
    });

    return resolveOverlappingIssues(filteredIssues);
  }

  async lint(text: string, options: LintRequestOptions = {}): Promise<GrammarIssue[]> {
    if (!text.trim()) return [];
    await this.setup();

    return this.enqueue(async () => {
      const useMasking = options.syntaxMasking ?? true;
      const useParagraphCache =
        (options.useParagraphCache ?? true) && this.maxParagraphCacheEntries > 0;
      const disabledRules = new Set(options.disabledRules ?? []);
      const combinedDictionary = [
        ...(options.personalDictionary ?? []),
        ...getEnabledLexiconWords(options.enabledLexiconPacks),
        ...getCartridgeDictionaryWords(options.styleCartridges),
      ];
      const dictionaryLower = new Set(
        combinedDictionary.map((w) => w.trim().toLowerCase()).filter(Boolean),
      );

      if (options.personalDictionary || options.enabledLexiconPacks || options.styleCartridges) {
        await this.syncDictionaryLocked(combinedDictionary);
      }

      const { maskedText, maskedRanges } = useMasking
        ? maskTechnicalSyntax(text)
        : { maskedText: text, maskedRanges: [] };

      if (!useParagraphCache) {
        return this.lintSegmentLocked(
          text,
          maskedText,
          maskedRanges,
          useMasking,
          disabledRules,
          dictionaryLower,
          options,
        );
      }

      const slices = splitIntoSafeParagraphs(text, maskedText, maskedRanges);
      const optionsFingerprint = buildOptionsFingerprint(
        this.dialectVersion,
        this.dictionaryVersion,
        options,
        useMasking,
        disabledRules,
        dictionaryLower,
      );

      const results: GrammarIssue[] = [];
      for (const slice of slices) {
        const cacheKey = `${optionsFingerprint}\0${slice.text}\0${slice.maskedText}`;
        const cached = this.paragraphCache.get(cacheKey);
        if (cached !== undefined) {
          this.cacheHits++;
          // Refresh LRU recency
          this.paragraphCache.delete(cacheKey);
          this.paragraphCache.set(cacheKey, cached);
          for (const relIssue of cached) {
            results.push(rebaseIssue(relIssue, slice.start));
          }
          continue;
        }

        this.cacheMisses++;
        const sliceIssues = await this.lintSegmentLocked(
          slice.text,
          slice.maskedText,
          slice.maskedRanges,
          useMasking,
          disabledRules,
          dictionaryLower,
          options,
        );

        if (this.paragraphCache.size >= this.maxParagraphCacheEntries) {
          const oldestKey = this.paragraphCache.keys().next().value;
          if (oldestKey !== undefined) {
            this.paragraphCache.delete(oldestKey);
          }
        }
        this.paragraphCache.set(cacheKey, sliceIssues);

        for (const relIssue of sliceIssues) {
          results.push(rebaseIssue(relIssue, slice.start));
        }
      }

      return results;
    });
  }

  async dispose(): Promise<void> {
    return this.enqueue(async () => {
      await this.linter.dispose();
    });
  }

  private safeFree(obj: { free?: () => void } | Lint): void {
    try {
      if (typeof obj.free === 'function') {
        obj.free();
      }
    } catch {
      // ignore already freed WASM objects
    }
  }
}
