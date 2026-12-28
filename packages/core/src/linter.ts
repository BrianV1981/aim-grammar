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
import { maskTechnicalSyntax, overlapsMaskedRange } from './masking.js';
import { buildGrammarLesson, mapLintKindToCategory } from './tutor.js';
import type {
  EnglishDialect,
  GrammarIssue,
  IssueSuggestion,
  SuggestionActionKind,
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
  'CorrectNumberSuffix',
  'UnclosedQuotes',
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
      dedup: true,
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
            dictionaryLower.has(problemText.trim().toLowerCase())
          ) {
            continue;
          }

          const rawSuggestions = lint.suggestions();
          const suggestions: IssueSuggestion[] = rawSuggestions.map((s) => {
            const mapped = mapSuggestion(s, problemText);
            this.safeFree(s);
            return mapped;
          });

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

    // Deduplicate identical spans and sort in reading order
    issues.sort((a, b) => a.span.start - b.span.start || a.span.end - b.span.end);
    const deduped: GrammarIssue[] = [];
    for (const issue of issues) {
      const prev = deduped[deduped.length - 1];
      if (prev && prev.span.start === issue.span.start && prev.span.end === issue.span.end) {
        continue;
      }
      deduped.push(issue);
    }

    return deduped;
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
