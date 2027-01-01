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
  detectSpaceShiftWords,
  detectStrayPunctuationWords,
  runContextGrammarRules,
} from './contextRules.js';
import {
  IDIOMATIC_TWO_WORD_SPLITS,
  getOfflineBigramStrength,
  getWordFrequencyRank,
  getWordFrequencyTier,
} from './contextualLm.js';
import { getEnabledLexiconWords } from './lexicons.js';
import { maskTechnicalSyntax, overlapsMaskedRange } from './masking.js';
import { detectTextLanguage } from './multilingual.js';
import { runCodeSwitchingShield } from './registerShield.js';
import {
  extractContextWindow,
  keyboardWeightedDistance,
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

// Stylistic / typographic churn rules that stay visible as hover suggestions but are
// held out of 1-click bulk autocorrect to preserve user punctuation & formatting intent (#81).
const STYLISTIC_CHURN_HOLD_RULES = new Set([
  'OkToOkay',
  'RedundantThat',
  'Dashes',
  'NumericRangeEnDash',
  'UseEllipsisCharacter',
  'NoFrenchSpaces',
]);

// Formal sentence-initial discourse markers allowed for 1-click comma insertion ("However," / "Therefore,"),
// while casual/mid-sentence markers like "also" stay advisory hover suggestions (#81).
const SAFE_SENTENCE_INITIAL_DISCOURSE_MARKERS = new Set([
  'However', 'Therefore', 'Hence', 'Instead', 'Furthermore', 'Moreover',
  'Meanwhile', 'Nevertheless', 'Consequently', 'Additionally', 'Finally',
  'Overall', 'Similarly', 'Otherwise', 'Thus', 'Indeed', 'Accordingly',
]);

// Universal everyday units, real nouns missing from Harper, and casual mobile SMS shorthands (#81, #82)
// so SpellCheck never mangles "mins"->"miss", "pavers"->"pacers", "u"->"up", "ur"->"up", "pls"->"plus", etc.
export const MOBILE_EVERYDAY_SAFELIST = new Set([
  'mins', 'min', 'hrs', 'secs', 'wks', 'wk', 'yrs', 'yr', 'sqft',
  'pavers', 'infrastructures', 'likeability',
  'venmo', 'zelle', 'cashapp', 'paypal',
  'u', 'ur', 'rn', 'imma', 'idk', 'btw', 'thx', 'lmk', 'pls', 'plz',
  'bday', 'tmrw', 'prolly', 'msg', 'msgs', 'pic', 'pics', 'tho', 'cuz',
  'tbh', 'imo', 'imho', 'fyi', 'asap', 'brb', 'omg', 'smh', 'nvm', 'np',
  'ty', 'yw', 'dm', 'dms', 'afaik', 'irl', 'kbd', 'convo', 'convos', 'fav', 'fave',
]);

// Cross-dialect standard spellings that must never be mangled into unrelated words (#105)
export const UNIVERSAL_VARIANT_SAFELIST = new Set(['grey']);

function isSmsShorthandR(text: string, span: TextSpan, trimmedLower: string): boolean {
  if (trimmedLower !== 'r') return false;
  const before = text.slice(Math.max(0, span.start - 8), span.start);
  const after = text.slice(span.end, Math.min(text.length, span.end + 8));
  return (
    /\b(?:u|ur|ok|okay|pls|plz|thx|rn|idk|btw|omg|lol)\s+$/i.test(before) ||
    /^\s+(?:u|ur|ok|okay|pls|plz|thx|rn|idk|btw|omg|lol)\b/i.test(after)
  );
}

const MAX_SAFE_WASM_TOKEN_CHARS = 512;
const MAX_SAFE_PARAGRAPH_CHARS = 12_000;

function sanitizeOversizedTokens(
  maskedText: string,
  maskedRanges: TextSpan[],
): { safeMaskedText: string; effectiveMaskedRanges: TextSpan[] } {
  const re = new RegExp(`[^\\s]{${MAX_SAFE_WASM_TOKEN_CHARS},}`, 'g');
  let match: RegExpExecArray | null;
  const extraRanges: TextSpan[] = [];
  while ((match = re.exec(maskedText)) !== null) {
    extraRanges.push({ start: match.index, end: match.index + match[0].length });
  }
  if (extraRanges.length === 0) {
    return { safeMaskedText: maskedText, effectiveMaskedRanges: maskedRanges };
  }
  let out = '';
  let cursor = 0;
  for (const r of extraRanges) {
    out += maskedText.slice(cursor, r.start);
    out += ' '.repeat(r.end - r.start);
    cursor = r.end;
  }
  out += maskedText.slice(cursor);
  return {
    safeMaskedText: out,
    effectiveMaskedRanges: [...maskedRanges, ...extraRanges],
  };
}

function isWasmTrapError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  return /RuntimeError|unreachable|recursive use of an object|capacity overflow|memory access out of bounds|wasm/i.test(
    msg,
  );
}

const NON_ENGLISH_DIACRITIC_RE = /[àâäçéèêëîïôöùûüÿñ¿¡ß]/i;

function isLikelyTitleCaseWord(problemText: string): boolean {
  return /^[A-Z][a-z]{2,}(?:'s)?$/.test(problemText);
}

function isLikelyMidSentenceProperNoun(text: string, span: TextSpan, problemText: string): boolean {
  if (!isLikelyTitleCaseWord(problemText)) return false;
  const before = text.slice(Math.max(0, span.start - 40), span.start);
  const trimmedBefore = before.trimEnd();
  if (!trimmedBefore) return false;
  // Sentence-initial or bullet/quote-initial words are NOT mid-sentence proper nouns
  const lastChar = trimmedBefore[trimmedBefore.length - 1];
  if (/[.!?\n:;(\["'\u201c\u2018\-\u2014]/.test(lastChar)) return false;
  return true;
}

export const TECH_ACRONYM_SAFELIST = new Set([
  'md', 'cli', 'ui', 'ux', 'api', 'apis', 'sdk', 'wasm', 'onnx', 'llm', 'llms',
  'gpu', 'gpus', 'cpu', 'cpus', 'ts', 'js', 'tsx', 'jsx', 'json', 'yaml', 'yml',
  'toml', 'html', 'css', 'repo', 'repos', 'cron', 'wsl', 'wsl2', 'tmux', 'oauth',
  'mcp', 'mv3', 'gec', 'http', 'https', 'url', 'urls', 'npm', 'pnpm', 'git', 'ssh',
  'env', 'dev', 'prod', 'localhost', 'ollama', 'webgpu', 'ngrok', 'sso', 'lgtm',
  'byok', 'sow', 'sla', 'rewriter', 'rewriters', 'spellchecker', 'spellcheckers',
  'postmortem', 'postmortems', 'autodetection', 'unblinded', 'autosave',
  // Common HTML/DOM/web tokens (#105)
  'href', 'src', 'div', 'span', 'aria', 'tbody', 'thead', 'doctype', 'charset', 'xmlns',
  // v1.7.0 (#76) universal dev/tech/casual safelist
  'ok', 'etc', 'lol', 'cel', 'tileable', 'antigravity',
  'py', 'png', 'jpg', 'jpeg', 'webp', 'php', 'src', 'venv', 'pytest', 'ctrl', 'cmd',
  'b2b', 'b2c', 'crm', 'crms', 'sms', 'rclone', 'os', 'gh', 'wp', 'gb', 'mb', 'kb',
  'tb', 'px', 'qa', 'ack', 'mmo', 'mmos', 'qwen', 'deepseek', 'openai', 'anthropic',
  'github', 'tiktok', 'youtube',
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
  if (issue.ruleId === 'PersonalTypoMemory') return 110;
  if (issue.ruleId === 'StrayInWordPunctuation') return 105;
  if (issue.ruleId === 'SpaceShiftBoundary') return 104;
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
    // Only propagate true sentence-start capitalization onto spelling fixes — never generic
    // mid-sentence Capitalization lints (e.g. Harper flagging "th" as chemical symbol "Th").
    if (issue.ruleId === 'SentenceCapitalization') {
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
      (dictLower.has(trimmedLower) ||
        TECH_ACRONYM_SAFELIST.has(trimmedLower) ||
        MOBILE_EVERYDAY_SAFELIST.has(trimmedLower) ||
        UNIVERSAL_VARIANT_SAFELIST.has(trimmedLower))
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

// Only treat blank lines with at most 1 horizontal space as pure paragraph separators;
// runs of 2+ spaces can trigger Harper's NoFrenchSpaces lint and must be preserved for
// exact cached vs. uncached parity (#92).
const PARAGRAPH_SEPARATOR_RE = /\r?\n[ \t]?\r?\n+/g;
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
  const buildSlice = (start: number, end: number): ParagraphSlice => {
    const sliceText = text.slice(start, end);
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
    return {
      start,
      end,
      text: sliceText,
      maskedText: sliceMaskedText,
      maskedRanges: localMaskedRanges,
    };
  };

  const rawRanges: Array<{ start: number; end: number }> = [];
  PARAGRAPH_SEPARATOR_RE.lastIndex = 0;

  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = PARAGRAPH_SEPARATOR_RE.exec(text)) !== null) {
    const sepStart = match.index;
    const sepEnd = sepStart + match[0].length;
    if (overlapsMaskedRange({ start: sepStart, end: sepEnd }, maskedRanges)) {
      continue;
    }
    if (sepStart > cursor) {
      rawRanges.push({ start: cursor, end: sepStart });
    }
    cursor = sepEnd;
  }
  if (text.length > cursor) {
    rawRanges.push({ start: cursor, end: text.length });
  }

  // Merge whitespace-only slices containing 2+ horizontal spaces (which can trigger
  // Harper's NoFrenchSpaces lint only when adjacent to prose) into the nearest
  // non-empty paragraph slice so cached linting matches full-document linting 100% (#92).
  const mergedRanges: Array<{ start: number; end: number }> = [];
  let pendingLeadingStart: number | null = null;

  for (const range of rawRanges) {
    const seg = text.slice(range.start, range.end);
    if (!seg.trim()) {
      if (/[ \t]{2,}/.test(seg)) {
        if (mergedRanges.length > 0) {
          mergedRanges[mergedRanges.length - 1].end = range.end;
        } else if (pendingLeadingStart === null) {
          pendingLeadingStart = range.start;
        }
      }
      continue;
    }

    const start = pendingLeadingStart !== null ? pendingLeadingStart : range.start;
    pendingLeadingStart = null;
    mergedRanges.push({ start, end: range.end });
  }

  // Fallback sentence/newline chunking for giant blank-line-free paragraphs (#100)
  const finalRanges: Array<{ start: number; end: number }> = [];
  for (const r of mergedRanges) {
    if (r.end - r.start <= MAX_SAFE_PARAGRAPH_CHARS) {
      finalRanges.push(r);
      continue;
    }
    let chunkStart = r.start;
    while (r.end - chunkStart > MAX_SAFE_PARAGRAPH_CHARS) {
      const targetEnd = chunkStart + MAX_SAFE_PARAGRAPH_CHARS;
      const windowSlice = text.slice(chunkStart, targetEnd);
      let splitAt = -1;
      const boundaryRe = /(?:[.!?][ \t]+|\r?\n)/g;
      let bm: RegExpExecArray | null;
      while ((bm = boundaryRe.exec(windowSlice)) !== null) {
        const candidate = chunkStart + bm.index + bm[0].length;
        if (!overlapsMaskedRange({ start: candidate - 1, end: candidate }, maskedRanges)) {
          splitAt = candidate;
        }
      }
      if (splitAt <= chunkStart) {
        const lastWs = windowSlice.lastIndexOf(' ');
        splitAt = lastWs > 0 ? chunkStart + lastWs + 1 : targetEnd;
      }
      finalRanges.push({ start: chunkStart, end: splitAt });
      chunkStart = splitAt;
    }
    if (chunkStart < r.end) {
      finalRanges.push({ start: chunkStart, end: r.end });
    }
  }

  return finalRanges.map((r) => buildSlice(r.start, r.end));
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
  let personalSig = '';
  if (options.personalReplacements && Object.keys(options.personalReplacements).length > 0) {
    personalSig += JSON.stringify(
      Object.entries(options.personalReplacements).sort((a, b) => a[0].localeCompare(b[0])),
    );
  }
  if (options.suggestionBoosts && Object.keys(options.suggestionBoosts).length > 0) {
    personalSig +=
      '|' +
      JSON.stringify(
        Object.entries(options.suggestionBoosts).sort((a, b) => a[0].localeCompare(b[0])),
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
    personalSig,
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
  personalReplacements?: Record<string, string>;
  suggestionBoosts?: Record<string, Record<string, number>>;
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
  private linter: Linter;
  private readonly binary?: BinaryModule;
  private readonly wasmUrl?: string;
  private readonly injectedLinter: boolean;
  private currentDialect: EnglishDialect;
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
    this.binary = options.binary;
    this.wasmUrl = options.wasmUrl;
    this.currentDialect = options.dialect ?? 'American';
    this.injectedLinter = Boolean(options.linter);
    if (options.linter) {
      this.linter = options.linter;
    } else if (options.binary) {
      this.linter = new LocalLinter({
        binary: options.binary,
        dialect: toHarperDialect(this.currentDialect),
      });
    } else if (options.wasmUrl) {
      const binary = createBinaryModuleFromUrl(options.wasmUrl, 'full');
      this.linter = new LocalLinter({
        binary,
        dialect: toHarperDialect(this.currentDialect),
      });
    } else {
      throw new Error('AimLinter requires either `binary`, `wasmUrl`, or an injected `linter`.');
    }
  }

  private async recoverFromWasmTrapLocked(): Promise<void> {
    if (this.injectedLinter) return;
    if (this.binary) {
      this.linter = new LocalLinter({
        binary: this.binary,
        dialect: toHarperDialect(this.currentDialect),
      });
    } else if (this.wasmUrl) {
      const binary = createBinaryModuleFromUrl(this.wasmUrl, 'full');
      this.linter = new LocalLinter({
        binary,
        dialect: toHarperDialect(this.currentDialect),
      });
    } else {
      return;
    }
    const previousWords = [...this.importedDictionary];
    this.initialized = false;
    this.setupPromise = null;
    this.importedDictionary.clear();
    this.wordCache.clear();
    this.paragraphCache.clear();
    await this.linter.setup();
    try {
      this.ruleDescriptions = await this.linter.getLintDescriptions();
    } catch {
      this.ruleDescriptions = {};
    }
    this.initialized = true;
    if (previousWords.length > 0) {
      await this.linter.importWords(previousWords);
      for (const w of previousWords) this.importedDictionary.add(w);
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
      this.currentDialect = dialect;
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
    if (
      TECH_ACRONYM_SAFELIST.has(key) ||
      MOBILE_EVERYDAY_SAFELIST.has(key) ||
      UNIVERSAL_VARIANT_SAFELIST.has(key)
    ) {
      return { valid: true };
    }
    if (word.length >= MAX_SAFE_WASM_TOKEN_CHARS) {
      return { valid: true };
    }
    const cached = this.wordCache.get(key);
    if (cached) return cached;

    let organized: Record<string, Lint[]>;
    try {
      organized = await this.linter.organizedLints(`The ${word}.`, {
        language: 'plaintext',
        dedup: true,
      });
    } catch (err) {
      if (isWasmTrapError(err)) {
        await this.recoverFromWasmTrapLocked();
        return { valid: true };
      }
      throw err;
    }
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
    const { safeMaskedText, effectiveMaskedRanges } = sanitizeOversizedTokens(
      maskedText,
      maskedRanges,
    );
    if (!safeMaskedText.trim()) {
      return [];
    }

    let organized: Record<string, Lint[]>;
    try {
      organized = await this.linter.organizedLints(safeMaskedText, {
        language: options.language ?? 'plaintext',
        dedup: false,
      });
    } catch (err) {
      if (isWasmTrapError(err)) {
        await this.recoverFromWasmTrapLocked();
        return [];
      }
      throw err;
    }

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

          if (overlapsMaskedRange(span, effectiveMaskedRanges)) {
            continue;
          }

          const problemText = text.slice(span.start, span.end);
          const trimmedLower = problemText.trim().toLowerCase();
          const lintKind = lint.lint_kind();
          const category = mapLintKindToCategory(lintKind, ruleId);

          if (
            category === 'spelling' &&
            (dictionaryLower.has(trimmedLower) ||
              TECH_ACRONYM_SAFELIST.has(trimmedLower) ||
              MOBILE_EVERYDAY_SAFELIST.has(trimmedLower) ||
              UNIVERSAL_VARIANT_SAFELIST.has(trimmedLower) ||
              isSmsShorthandR(text, span, trimmedLower))
          ) {
            continue;
          }

          // Guard #105: Harper's NominalWants rewrites missing-apostrophe "wont" -> "want"/"wants"
          // ("They wont listen." -> "They want listen."). Suppress so ContextWontContraction heals -> "won't".
          if (ruleId === 'NominalWants' && trimmedLower === 'wont') {
            continue;
          }

          // Guard #105: Preserve intentional tab characters (\t) and spaces before Markdown links/images (![ or [)
          if (ruleId === 'Spaces' && problemText.includes('\t')) {
            continue;
          }

          // Guard #81: Harper's PronounVerbAgreement mis-parses "you guys" as verb "to guy"
          // and rewrites "guys" -> "guy". Preserve everyday English "you guys" / "u guys".
          if (
            ruleId === 'PronounVerbAgreement' &&
            trimmedLower === 'guys' &&
            /\b(?:you|u)\s+$/i.test(text.slice(Math.max(0, span.start - 10), span.start))
          ) {
            continue;
          }

          // Guard #94 / GRAM-034: Harper's built-in InThe rule rewrites "int he" -> "in the"
          // inside unmasked C/Java/C# variable declarations ("int he = 0;", "int he;", "int he,").
          if (
            ruleId === 'InThe' &&
            trimmedLower === 'int he' &&
            /^[ \t]*[=;(,]/.test(text.slice(span.end, span.end + 16))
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

          // Allow grammatical repeated words ("had had", "that that") that Harper's RepeatedWords flags
          if (
            ruleId === 'RepeatedWords' &&
            (trimmedLower === 'had had' || trimmedLower === 'that that')
          ) {
            continue;
          }

          // Do-No-Harm guard (GRAM-027): if a sentence-initial token was masked to spaces
          // (e.g. "CRM's pipeline...", "SSO tokens...", "v2 builds..."), Harper sees the 2nd word
          // as sentence-opening and emits a false SentenceCapitalization lint. Suppress it.
          if (
            ruleId === 'SentenceCapitalization' &&
            useMasking &&
            maskedRanges.some((r) => {
              if (r.end > span.start) return false;
              const between = text.slice(r.end, span.start);
              return !/[\n.!?]/.test(between) && between.trim() === '';
            })
          ) {
            continue;
          }

          // Respect user-opted dictionary/lexicon/cartridge casing (e.g. "wasm", "nerf", "dps")
          // and never auto-rewrite casual "Ok"/"ok" or mobile shorthands ("u"->"U", "u r"->"u R") via OrthographicConsistency.
          if (
            (ruleId === 'OrthographicConsistency' || ruleId === 'SentenceCapitalization') &&
            (dictionaryLower.has(trimmedLower) ||
              trimmedLower === 'ok' ||
              MOBILE_EVERYDAY_SAFELIST.has(trimmedLower) ||
              isSmsShorthandR(text, span, trimmedLower))
          ) {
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

          // Guard #105: Never delete the space directly before Markdown image/link syntax ("and ![img](...)")
          if (
            ruleId === 'Spaces' &&
            topReplacement === '' &&
            (text.slice(span.end, span.end + 2) === '![' || text[span.end] === '[')
          ) {
            continue;
          }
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
          // Hold casual style & typographic churn rules out of 1-click bulk fix (#76, #81)
          // For DiscourseMarkers, auto-apply only capitalized sentence-initial formal connectors
          // ("However,", "Therefore,", "Hence,", "Instead,") while holding casual "also" as advisory.
          const isCasualStyleHold =
            STYLISTIC_CHURN_HOLD_RULES.has(ruleId) ||
            (ruleId === 'DiscourseMarkers' &&
              !SAFE_SENTENCE_INITIAL_DISCOURSE_MARKERS.has(problemText.trim()));
          // SplitWords precision gate (#81): only allow 1-click bulk split for idiomatic 2-word
          // phrases or high-strength offline bigrams (prevents splitting technical tokens/names like "glycollate").
          const isLowConfidenceSplitWords =
            ruleId === 'SplitWords' &&
            (() => {
              const repLower = topReplacement.trim().toLowerCase();
              if (IDIOMATIC_TWO_WORD_SPLITS.has(repLower)) return false;
              const parts = repLower.split(/\s+/);
              if (parts.length !== 2) return true;
              return getOfflineBigramStrength(parts[0], parts[1]) < 4;
            })();
          const isSafeGrammar =
            !isOptionalHyphenOrCompoundChurn &&
            !isCasualStyleHold &&
            !isLowConfidenceSplitWords &&
            (SAFE_BULK_FIX_RULES.has(ruleId) || SAFE_BULK_FIX_KINDS.has(lintKind));

          const severity: GrammarIssue['severity'] =
            category === 'spelling' && !isCasualStyleHold && !isLowConfidenceSplitWords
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
            category: isCasualStyleHold ? 'style' : category,
            severity,
            span,
            problemText,
            message,
            suggestions: suggestions.slice(0, 5),
            safeForSpellingFix:
              isSpelling &&
              !isOptionalHyphenOrCompoundChurn &&
              !isCasualStyleHold &&
              !isLowConfidenceSplitWords &&
              suggestions.length > 0,
            safeForBulkFix:
              (isSpelling || isSafeGrammar) &&
              !isOptionalHyphenOrCompoundChurn &&
              !isCasualStyleHold &&
              !isLowConfidenceSplitWords &&
              suggestions.length > 0,
            lesson,
          });

          if (isSpelling && !isCasualStyleHold && !isLowConfidenceSplitWords) {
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
      if (
        dictionaryLower.has(lower) ||
        TECH_ACRONYM_SAFELIST.has(lower) ||
        MOBILE_EVERYDAY_SAFELIST.has(lower) ||
        UNIVERSAL_VARIANT_SAFELIST.has(lower)
      ) {
        return true;
      }
      for (const sp of docSpellingSpans) {
        if (sp.start < end && sp.end > start) return false;
      }
      return true;
    };

    // Wave 0: Heal structural punctuation, ±1 space-shift boundaries, and accidental space splits
    // using zero-WASM in-document validity checks so they act as clean anchors for the solver.
    const strayIssues = await detectStrayPunctuationWords(
      text,
      maskedText,
      async (word) => (await this.inspectWordLocked(word)).valid,
      disabledRules,
    );
    const spaceShiftIssues = await detectSpaceShiftWords(
      text,
      maskedText,
      (word) => this.inspectWordLocked(word),
      disabledRules,
      isSpanValidInDoc,
    );
    const accidentalSplitIssues = await detectAccidentalSplitWords(
      text,
      maskedText,
      async (word) => (await this.inspectWordLocked(word)).valid,
      disabledRules,
      isSpanValidInDoc,
    );
    const wave0Anchors = [...strayIssues, ...spaceShiftIssues, ...accidentalSplitIssues];

    // Personal Typo Memory rules taught explicitly via Active-Learning popup or Personal Profile import
    if (options.personalReplacements && Object.keys(options.personalReplacements).length > 0) {
      const personalMap = options.personalReplacements;
      const wordRe = /\b[A-Za-z][A-Za-z0-9';,-]{0,48}\b/g;
      let m: RegExpExecArray | null;
      while ((m = wordRe.exec(maskedText)) !== null) {
        const rawTok = m[0];
        const key = rawTok.toLowerCase();
        // GRAM-026: strictly check own properties so "constructor"/"toString"/"valueOf" never resolve to Function
        if (!Object.hasOwn(personalMap, key)) continue;
        const target = personalMap[key];
        if (typeof target !== 'string' || !target || target.toLowerCase() === key) continue;
        const span = { start: m.index, end: m.index + rawTok.length };
        if (useMasking && overlapsMaskedRange(span, maskedRanges)) continue;
        const cased =
          rawTok[0] >= 'A' && rawTok[0] <= 'Z' && target[0] >= 'a' && target[0] <= 'z'
            ? target[0].toUpperCase() + target.slice(1)
            : target;
        issues.push({
          id: `PersonalTypoMemory:${span.start}:${span.end}`,
          ruleId: 'PersonalTypoMemory',
          lintKind: 'Typo',
          category: 'spelling',
          severity: 'error',
          span,
          problemText: text.slice(span.start, span.end),
          message: `Personal typo memory: "${rawTok}" → "${cased}".`,
          suggestions: [{ kind: 'replace', replacementText: cased, label: cased }],
          safeForSpellingFix: true,
          safeForBulkFix: true,
          lesson: buildGrammarLesson(
            'PersonalTypoMemory',
            'Typo',
            `Personal fix: "${rawTok}" → "${cased}".`,
            'Learned locally from your own custom fixes or imported Personal Typo Profile.',
          ),
        });
      }
    }

    // Waves 1–3: Wheel-of-Fortune iterative solver — augments missing 1-edit candidates
    // (e.g. "trned" -> "turned", "nd" -> "and"), locks slam-dunk anchors first, and re-scores
    // ambiguous words against solved neighbor context + personal adaptive suggestion boosts.
    if (pendingSpellingIssueIndices.length > 0) {
      const spellingItems = pendingSpellingIssueIndices.map((idx) => ({
        span: issues[idx].span,
        problemText: issues[idx].problemText,
        suggestions: issues[idx].suggestions,
      }));
      const solved = solveSpellingIssuesIteratively(
        text,
        spellingItems,
        wave0Anchors,
        3,
        options.suggestionBoosts,
      );
      for (let k = 0; k < pendingSpellingIssueIndices.length; k++) {
        const idx = pendingSpellingIssueIndices[k];
        const iss = issues[idx];
        const sol = solved[k];
        iss.suggestions = sol.suggestions.slice(0, 5);
        const topRep = iss.suggestions[0]?.replacementText ?? '';
        const isOptionalHyphen =
          iss.problemText.includes('-') &&
          iss.problemText.replace(/-/g, '').toLowerCase() === topRep.toLowerCase();
        // Proper-Noun Do-No-Harm Shield (#81, #105): hold Title-Case names, cities, and brands
        // both mid-sentence ("Livesey"->"Livery", "Trish"->"Trash") and sentence-initial
        // ("Ayrianna went home."->"Adriana", "Ayrianna's"->"Adriana's") out of 1-click bulk fix
        // while preserving genuine 1-edit capitalized English word typos ("Budgeths"->"Budgets",
        // "Shoudl"->"Should", "Teh"->"The").
        const isMidProperNoun = isLikelyMidSentenceProperNoun(text, iss.span, iss.problemText);
        const isTitleCaseWord = isLikelyTitleCaseWord(iss.problemText);
        const isProperNounHold =
          iss.ruleId === 'SpellCheck' &&
          Boolean(topRep) &&
          isTitleCaseWord &&
          (() => {
            const pLower = iss.problemText.toLowerCase();
            const rLower = topRep.toLowerCase();
            const isPureTransposition =
              pLower.length === rLower.length &&
              !rLower.includes(' ') &&
              pLower.split('').sort().join('') === rLower.split('').sort().join('');
            if (isPureTransposition) return false;
            const rank = getWordFrequencyRank(rLower);
            const dist = keyboardWeightedDistance(pLower, rLower);
            const isCuratedEverydayWord =
              getWordFrequencyTier(rLower) > 0 ||
              MOBILE_EVERYDAY_SAFELIST.has(rLower) ||
              TECH_ACRONYM_SAFELIST.has(rLower) ||
              UNIVERSAL_VARIANT_SAFELIST.has(rLower);
            // Hold if replacement is rare/OOV/proper-noun guess (rank > 12000 or not in 30k vocab),
            // unless it is an explicit curated everyday/safelist word (GRAM-031: Spellcheckr->Spellchecker, Autocorret->Autocorrect, Pavrs->Pavers)
            if (!isCuratedEverydayWord && (rank < 0 || rank > 12000)) return true;
            // Hold multi-edit guesses on capitalized names (mid-sentence or sentence-initial)
            if (dist > 1.02) return true;
            // Hold short mid-sentence capitalized human names (len <= 5) with no contextual bigram support ("Trish"->"Trash", "Losev"->"Lose")
            if (isMidProperNoun && pLower.length <= 5 && dist >= 0.9 && sol.contextDelta >= 0) return true;
            return false;
          })();
        const allowBulk =
          !isOptionalHyphen &&
          !isProperNounHold &&
          iss.suggestions.length > 0 &&
          sol.safeForBulk;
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
      // Drop Harper context-dependent grammar lints (ModalBeAdjective, PronounVerbAgreement,
      // AnA, InflectedVerbAfterTo) immediately flanking a Wave 0 structural anchor (e.g. "may nee dto"
      // -> "may need to", "would l;ike" -> "would like", "witht he plan" -> "with the plan"),
      // because Harper parsed the raw unhealed fragment rather than the healed word.
      if (
        (iss.ruleId === 'ModalBeAdjective' ||
          iss.ruleId === 'PronounVerbAgreement' ||
          iss.ruleId === 'AnA' ||
          iss.ruleId === 'InflectedVerbAfterTo') &&
        wave0Anchors.some(
          (a) =>
            (a.span.start >= iss.span.end && a.span.start - iss.span.end <= 2) ||
            (iss.span.start >= a.span.end && iss.span.start - a.span.end <= 2),
        )
      ) {
        return false;
      }
      if (iss.ruleId !== 'SplitWords') return true;
      const key = `${iss.span.start}:${iss.span.end}`;
      const spellMatch = spellBySpan.get(key);
      const splitRep = iss.suggestions[0]?.replacementText;
      const spellRep = spellMatch?.suggestions[0]?.replacementText;
      if (!spellMatch || !splitRep || !spellRep) return true;
      const ctx = extractContextWindow(text, iss.span.start, iss.span.end);
      return !shouldPreferSpellCheckOverSplit(iss.problemText, spellRep, splitRep, ctx);
    });

    // Non-English Do-No-Harm Guard (#104): when English linter runs on clearly foreign prose
    // (e.g. French/Spanish/German typed while opt-in language packs are off), hold English SpellCheck
    // out of 1-click bulk fixes so Fix Safe never mangles foreign text into nonsense English.
    const detectedNonEnglish = detectTextLanguage(safeMaskedText) !== 'en';
    const wordMatches = safeMaskedText.match(/[\p{L}'-]+/gu) ?? [];
    const highForeignSpellRatio =
      wordMatches.length >= 4 &&
      NON_ENGLISH_DIACRITIC_RE.test(safeMaskedText) &&
      docSpellingSpans.length / wordMatches.length >= 0.45;
    if (detectedNonEnglish || highForeignSpellRatio) {
      for (const iss of filteredIssues) {
        if (iss.ruleId === 'SpellCheck' || iss.lintKind === 'Spelling') {
          iss.safeForSpellingFix = false;
          iss.safeForBulkFix = false;
        }
      }
    }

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
