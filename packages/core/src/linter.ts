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
import {
  detectMergedWords,
  detectStrayPunctuationWords,
  runContextGrammarRules,
} from './contextRules.js';
import { maskTechnicalSyntax, overlapsMaskedRange } from './masking.js';
import {
  extractNeighborWords,
  matchLeadingCapitalization,
  rerankSpellingSuggestions,
} from './reranker.js';
import { buildGrammarLesson, mapLintKindToCategory } from './tutor.js';
import type {
  EnglishDialect,
  GrammarIssue,
  IssueSuggestion,
  SuggestionActionKind,
  TextSpan,
} from './types.js';

const SAFE_BULK_FIX_KINDS = new Set([
  'Spelling',
  'Typo',
  'Capitalization',
  'Repetition',
  'Formatting',
  'Agreement',
  'BoundaryError',
]);

const SAFE_BULK_FIX_RULES = new Set([
  'SpellCheck',
  'AnA',
  'RepeatedWords',
  'SentenceCapitalization',
  'Spaces',
  'CommaFixes',
  'CorrectNumberSuffix',
  'UnclosedQuotes',
]);

// Common developer & everyday technical acronyms that should never be mangled into unrelated words ("cli"->"Chi", "md"->"me")
const TECH_ACRONYM_SAFELIST = new Set([
  'md', 'cli', 'ui', 'ux', 'api', 'apis', 'sdk', 'wasm', 'onnx', 'llm', 'llms',
  'gpu', 'gpus', 'cpu', 'cpus', 'ts', 'js', 'tsx', 'jsx', 'json', 'yaml', 'yml',
  'toml', 'html', 'css', 'repo', 'repos', 'cron', 'wsl', 'wsl2', 'tmux', 'oauth',
  'mcp', 'mv3', 'gec', 'http', 'https', 'url', 'urls', 'npm', 'pnpm', 'git', 'ssh',
  'env', 'dev', 'prod', 'localhost', 'ollama', 'webgpu',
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
  if (issue.ruleId === 'StrayInWordPunctuation') return 100;
  if (issue.ruleId === 'MergedWordSplit') return 95;
  if (issue.ruleId.startsWith('Context')) return 90;
  if (issue.lintKind === 'Typo' || issue.ruleId === 'SplitWords' || issue.ruleId === 'TransposedSpace') {
    return 85;
  }
  if (issue.category === 'spelling') return 80;
  if (issue.ruleId === 'SentenceCapitalization' || issue.lintKind === 'Capitalization') return 35;
  if (issue.category === 'grammar' || issue.category === 'punctuation') return 60;
  return 20;
}

function resolveOverlappingIssues(rawIssues: GrammarIssue[]): GrammarIssue[] {
  // First, merge SentenceCapitalization into any spelling issue on the exact same span
  // so e.g. sentence-initial "shoudl" becomes "Should" instead of "Shoudl"!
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

  // Sort by priority descending, then wider span first, then start ascending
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

export interface AimLinterOptions {
  binary?: BinaryModule;
  wasmUrl?: string;
  dialect?: EnglishDialect;
  linter?: Linter;
}

export interface LintRequestOptions {
  syntaxMasking?: boolean;
  personalDictionary?: string[];
  disabledRules?: string[];
  language?: 'plaintext' | 'markdown';
}

export class AimLinter {
  private readonly linter: Linter;
  private initialized = false;
  private ruleDescriptions: Record<string, string> = {};
  private importedDictionary = new Set<string>();

  constructor(options: AimLinterOptions = {}) {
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

  async setup(): Promise<void> {
    if (this.initialized) return;
    await this.linter.setup();
    try {
      this.ruleDescriptions = await this.linter.getLintDescriptions();
    } catch {
      this.ruleDescriptions = {};
    }
    this.initialized = true;
  }

  async setDialect(dialect: EnglishDialect): Promise<void> {
    await this.setup();
    await this.linter.setDialect(toHarperDialect(dialect));
  }

  async syncDictionary(words: string[]): Promise<void> {
    await this.setup();
    const cleaned = Array.from(new Set(words.map((w) => w.trim()).filter(Boolean)));
    const needsReset =
      cleaned.length < this.importedDictionary.size ||
      [...this.importedDictionary].some((w) => !cleaned.includes(w));

    if (needsReset) {
      await this.linter.clearWords();
      this.importedDictionary.clear();
    }

    const toAdd = cleaned.filter((w) => !this.importedDictionary.has(w));
    if (toAdd.length > 0) {
      await this.linter.importWords(toAdd);
      for (const w of toAdd) this.importedDictionary.add(w);
    }
  }

  private async inspectWord(word: string): Promise<{ valid: boolean; topSuggestion?: string }> {
    if (TECH_ACRONYM_SAFELIST.has(word.toLowerCase())) {
      return { valid: true };
    }
    const organized = await this.linter.organizedLints(`The ${word}.`, {
      language: 'plaintext',
      dedup: true,
    });
    let hasSpellingError = false;
    let topSuggestion: string | undefined;
    for (const [ruleId, lints] of Object.entries(organized)) {
      for (const lint of lints) {
        const kind = lint.lint_kind();
        if (ruleId === 'SpellCheck' || kind === 'Spelling' || kind === 'Typo') {
          hasSpellingError = true;
          if (!topSuggestion) {
            const raw = lint.suggestions();
            const mapped = raw.map((s) => {
              const m = mapSuggestion(s, word);
              this.safeFree(s);
              return m;
            });
            const reranked = rerankSpellingSuggestions(word, mapped);
            topSuggestion = reranked[0]?.replacementText;
          }
        }
        this.safeFree(lint);
      }
    }
    return { valid: !hasSpellingError, topSuggestion };
  }

  private async isDictionaryWord(candidate: string): Promise<boolean> {
    const res = await this.inspectWord(candidate);
    return res.valid;
  }

  async lint(text: string, options: LintRequestOptions = {}): Promise<GrammarIssue[]> {
    if (!text.trim()) return [];
    await this.setup();

    const useMasking = options.syntaxMasking ?? true;
    const disabledRules = new Set(options.disabledRules ?? []);
    const dictionaryLower = new Set(
      (options.personalDictionary ?? []).map((w) => w.trim().toLowerCase()).filter(Boolean),
    );

    if (options.personalDictionary) {
      await this.syncDictionary(options.personalDictionary);
    }

    const { maskedText, maskedRanges } = useMasking
      ? maskTechnicalSyntax(text)
      : { maskedText: text, maskedRanges: [] };

    const organized = await this.linter.organizedLints(maskedText, {
      language: options.language ?? 'plaintext',
      dedup: false,
    });

    const issues: GrammarIssue[] = [];

    for (const [ruleId, lints] of Object.entries(organized)) {
      if (disabledRules.has(ruleId)) {
        for (const l of lints) this.safeFree(l);
        continue;
      }

      for (const lint of lints) {
        try {
          const spanObj = lint.span();
          const span = { start: spanObj.start, end: spanObj.end };
          this.safeFree(spanObj);

          if (useMasking && overlapsMaskedRange(span, maskedRanges)) {
            continue;
          }

          const problemText = text.slice(span.start, span.end);
          const lintKind = lint.lint_kind();
          const category = mapLintKindToCategory(lintKind, ruleId);

          if (
            category === 'spelling' &&
            (dictionaryLower.has(problemText.trim().toLowerCase()) ||
              TECH_ACRONYM_SAFELIST.has(problemText.trim().toLowerCase()))
          ) {
            continue;
          }

          const rawSuggestions = lint.suggestions();
          let suggestions: IssueSuggestion[] = rawSuggestions.map((s) => {
            const mapped = mapSuggestion(s, problemText);
            this.safeFree(s);
            return mapped;
          });

          if (category === 'spelling' && suggestions.length > 1) {
            const neighborContext = extractNeighborWords(text, span.start, span.end);
            suggestions = rerankSpellingSuggestions(problemText, suggestions, neighborContext).map(
              (s) => {
                if (s.kind !== 'replace') return s;
                const matched = matchLeadingCapitalization(problemText, s.replacementText);
                return { ...s, replacementText: matched, label: matched };
              },
            );
          }

          const message = lint.message();
          const isSpelling = category === 'spelling';
          const isSafeGrammar =
            SAFE_BULK_FIX_RULES.has(ruleId) || SAFE_BULK_FIX_KINDS.has(lintKind);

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
            safeForSpellingFix: isSpelling && suggestions.length > 0,
            safeForBulkFix: (isSpelling || isSafeGrammar) && suggestions.length > 0,
            lesson,
          });
        } finally {
          this.safeFree(lint);
        }
      }
    }

    // Add embedded stray-punctuation healer (e.g., "comp;laints" -> "complaints")
    const strayIssues = await detectStrayPunctuationWords(
      text,
      maskedText,
      (word) => this.isDictionaryWord(word),
      disabledRules,
    );
    issues.push(...strayIssues);

    // Add merged-word splitter (e.g., "completlyin" -> "completely in", "inthe" -> "in the")
    const mergedIssues = await detectMergedWords(
      text,
      maskedText,
      (word) => this.inspectWord(word),
      disabledRules,
    );
    for (const mi of mergedIssues) {
      if (dictionaryLower.has(mi.problemText.trim().toLowerCase())) continue;
      issues.push(mi);
    }

    // Add offline sentence-context grammar & real-word typo rules
    const contextIssues = runContextGrammarRules(text, maskedText, disabledRules);
    for (const ci of contextIssues) {
      if (useMasking && overlapsMaskedRange(ci.span, maskedRanges)) continue;
      if (ci.category === 'spelling' && dictionaryLower.has(ci.problemText.trim().toLowerCase())) {
        continue;
      }
      issues.push(ci);
    }

    return resolveOverlappingIssues(issues);
  }

  async dispose(): Promise<void> {
    await this.linter.dispose();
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
