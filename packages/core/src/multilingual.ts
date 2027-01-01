import { maskTechnicalSyntax, overlapsMaskedRange } from './masking.js';
import { matchLeadingCapitalization } from './reranker.js';
import type { GrammarIssue, IssueCategory } from './types.js';

export type OptInLanguageId = 'es' | 'fr' | 'de';
export type SupportedLanguageCode = 'en' | OptInLanguageId;
export type LanguagePreference = 'auto' | SupportedLanguageCode;

export interface MultilingualGrammarRule {
  id: string;
  from: string;
  to: string;
  category: IssueCategory;
  message: string;
}

export interface MultilingualPack {
  version: 1;
  code: OptInLanguageId;
  name: string;
  nativeName: string;
  aiSystemPrompt: string;
  typoMap: Record<string, string>;
  grammarRules: MultilingualGrammarRule[];
}

export interface MultilingualPackMeta {
  code: OptInLanguageId;
  name: string;
  nativeName: string;
  tagline: string;
}

export const MULTILINGUAL_PACK_CATALOG: readonly MultilingualPackMeta[] = [
  {
    code: 'es',
    name: 'Spanish',
    nativeName: 'Español',
    tagline: 'Accents, contractions (al/del), and RAE grammar checks — 100% offline',
  },
  {
    code: 'fr',
    name: 'French',
    nativeName: 'Français',
    tagline: 'Diacritics, contractions (au/du/des), and common French grammar — 100% offline',
  },
  {
    code: 'de',
    name: 'German',
    nativeName: 'Deutsch',
    tagline: 'Umlauts (ä/ö/ü/ß), noun casing, and German grammar rules — 100% offline',
  },
] as const;

const LANG_STOPWORDS: Record<SupportedLanguageCode, ReadonlySet<string>> = {
  en: new Set([
    'the', 'and', 'that', 'with', 'this', 'from', 'have', 'they', 'would', 'there',
    'their', 'about', 'which', 'when', 'should', 'could', 'because', 'these', 'your', 'just',
  ]),
  es: new Set([
    'el', 'la', 'los', 'las', 'que', 'para', 'con', 'por', 'una', 'un', 'como', 'pero',
    'tambien', 'también', 'despues', 'después', 'esta', 'está', 'esto', 'porque', 'desde',
    'sobre', 'entre', 'donde', 'cuando', 'muy', 'mas', 'más', 'todo', 'todos', 'puede',
    'necesito', 'quiero', 'hola', 'gracias', 'yo', 'tengo', 'hambre', 'comer', 'nino',
    'niño', 'nina', 'niña', 'escuela', 'estoy', 'estas', 'estás', 'buenos', 'dias', 'días',
    'ayer', 'fuimos', 'al', 'del', 'mercado', 'mis', 'amigos', 'mi', 'hermana', 'hermano',
    'trabaja', 'en', 'casa', 'tiempo', 'hoy', 'mañana', 'manana', 'siempre', 'nunca',
    'ahora', 'aqui', 'aquí', 'ellos', 'ellas', 'nosotros', 'ustedes', 'quien', 'quién',
  ]),
  fr: new Set([
    'le', 'les', 'des', 'une', 'que', 'qui', 'pour', 'dans', 'avec', 'mais', 'nous', 'vous',
    'sont', 'cette', 'etre', 'être', 'tres', 'très', 'apres', 'après', 'deja', 'déjà',
    'aussi', 'comme', 'tout', 'tous', 'plus', 'fait', 'bonjour', 'merci', 'parce', 'malgre',
    'malgré', 'aujourdhui', "aujourd'hui", 'voila', 'voilà', 'je', 'suis', 'il', 'elle',
    'ils', 'elles', 'manger', 'pomme', 'heureux', 'rencontrer', 'chez', 'pas', 'allons',
    'sommes', 'avons', 'soir', 'demain', 'toujours', 'jamais', 'bien', 'beaucoup', 'mon', 'mes',
  ]),
  de: new Set([
    'der', 'die', 'das', 'und', 'ist', 'nicht', 'mit', 'auf', 'fuer', 'für', 'ueber', 'über',
    'eine', 'einen', 'einem', 'einer', 'wir', 'sie', 'auch', 'noch', 'aber', 'oder', 'wenn',
    'dass', 'wird', 'sind', 'haben', 'koennen', 'können', 'moechte', 'möchte', 'muessen',
    'müssen', 'bitte', 'danke', 'hallo', 'sehr', 'schon', 'wieder', 'wegen', 'trotz',
    'ich', 'mochte', 'kaffee', 'schoen', 'schön', 'ein', 'fahren', 'morgen', 'nach',
    'meine', 'mein', 'eltern', 'wohnen', 'kleinen', 'dorf', 'heute', 'immer', 'kann',
    'geht', 'gehen', 'machen', 'kommen', 'sehen', 'wissen', 'alle', 'uns', 'euch', 'ihr',
  ]),
};

/**
 * Fast, zero-dependency language auto-detector (<0.2ms, 0 B WAN).
 * Defaults to `'en'` when text is short or ambiguous so English typing is never misrouted.
 */
export function detectTextLanguage(text: string): SupportedLanguageCode {
  const trimmed = text.trim();
  if (trimmed.length < 12) return 'en';

  const tokens = (trimmed.toLowerCase().match(/[\p{L}'-]+/gu) ?? []).filter((t) => t.length >= 2);
  if (tokens.length < 3) return 'en';

  const scores: Record<SupportedLanguageCode, number> = { en: 0, es: 0, fr: 0, de: 0 };

  for (const tok of tokens) {
    if (LANG_STOPWORDS.en.has(tok)) scores.en += 2;
    if (LANG_STOPWORDS.es.has(tok)) scores.es += 2;
    if (LANG_STOPWORDS.fr.has(tok)) scores.fr += 2;
    if (LANG_STOPWORDS.de.has(tok)) scores.de += 2;
  }

  // Distinct orthographic markers
  if (/[ñ¿¡]/i.test(trimmed)) scores.es += 4;
  if (/[çœæ]/i.test(trimmed) || /\b(?:l'|d'|j'|qu'|c'|n')\p{L}+/iu.test(trimmed)) scores.fr += 3.5;
  if (/[äöüß]/i.test(trimmed) || /\b(?:sch|tz|ck)\p{L}*/iu.test(trimmed)) scores.de += 3;

  const ranked = (Object.entries(scores) as Array<[SupportedLanguageCode, number]>).sort(
    (a, b) => b[1] - a[1],
  );
  const [bestLang, bestScore] = ranked[0];
  const secondScore = ranked[1][1];

  // Require clear signal for non-English auto-detection to prevent false triggers
  if (bestLang !== 'en' && bestScore >= 4 && bestScore >= secondScore + 2) {
    return bestLang;
  }
  return 'en';
}

export function resolveEffectiveLanguage(
  text: string,
  preference: LanguagePreference,
  enabledLanguages: readonly OptInLanguageId[],
): SupportedLanguageCode {
  if (preference === 'en') return 'en';
  if (preference === 'es' || preference === 'fr' || preference === 'de') {
    return preference;
  }
  if (enabledLanguages.length === 0) return 'en';
  const detected = detectTextLanguage(text);
  if (detected !== 'en' && enabledLanguages.includes(detected)) {
    return detected;
  }
  return 'en';
}

function escapeLiteral(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const WORD_CHAR_RE = /[\p{L}\p{N}_]/u;

function isWordBoundary(text: string, idx: number): boolean {
  if (idx < 0 || idx >= text.length) return true;
  return !WORD_CHAR_RE.test(text[idx]);
}

/**
 * Validates and parses a lazily loaded `.json` multilingual pack.
 */
export function parseMultilingualPackJson(raw: string): MultilingualPack {
  const parsed = JSON.parse(raw) as Partial<MultilingualPack>;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    parsed.version !== 1 ||
    (parsed.code !== 'es' && parsed.code !== 'fr' && parsed.code !== 'de') ||
    typeof parsed.typoMap !== 'object' ||
    !Array.isArray(parsed.grammarRules)
  ) {
    throw new Error('Invalid multilingual pack JSON.');
  }
  return parsed as MultilingualPack;
}

/**
 * Runs 100% offline multilingual linting (syntax-masked spelling/diacritics, ReDoS-safe
 * grammar rules, and repeated-word checks) for a loaded Spanish/French/German pack.
 */
export function lintWithMultilingualPack(
  originalText: string,
  pack: MultilingualPack,
  options: {
    syntaxMasking?: boolean;
    personalDictionary?: string[];
    disabledRules?: string[];
  } = {},
): GrammarIssue[] {
  if (!originalText.trim()) return [];
  const useMasking = options.syntaxMasking ?? true;
  const { maskedText, maskedRanges } = useMasking
    ? maskTechnicalSyntax(originalText)
    : { maskedText: originalText, maskedRanges: [] };
  const dictLower = new Set((options.personalDictionary ?? []).map((w) => w.trim().toLowerCase()));
  const disabled = new Set(options.disabledRules ?? []);
  const issues: GrammarIssue[] = [];

  // 1. Dictionary & diacritic typo pass
  const spellRuleId = `MultilingualSpell:${pack.code}`;
  if (!disabled.has(spellRuleId)) {
    const wordRe = /[\p{L}]+(?:[-'][\p{L}]+)*/gu;
    let m: RegExpExecArray | null;
    while ((m = wordRe.exec(maskedText)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (useMasking && overlapsMaskedRange({ start, end }, maskedRanges)) continue;
      const problemText = originalText.slice(start, end);
      const lower = problemText.toLowerCase();
      if (dictLower.has(lower)) continue;
      const fixed = pack.typoMap[lower];
      if (!fixed || fixed === problemText || fixed.toLowerCase() === lower && fixed === problemText) {
        continue;
      }
      // Preserve leading capitalization unless the canonical German noun replacement explicitly capitalizes it
      const replacement =
        pack.code === 'de' && fixed[0] === fixed[0].toUpperCase() && fixed[0] !== fixed[0].toLowerCase()
          ? fixed
          : matchLeadingCapitalization(problemText, fixed);
      if (replacement === problemText) continue;

      issues.push({
        id: `${spellRuleId}:${start}:${end}`,
        ruleId: spellRuleId,
        lintKind: 'Spelling',
        category: 'spelling',
        severity: 'error',
        span: { start, end },
        problemText,
        message: `${pack.nativeName}: "${problemText}" → "${replacement}".`,
        suggestions: [{ kind: 'replace', replacementText: replacement, label: replacement }],
        safeForSpellingFix: true,
        safeForBulkFix: true,
        lesson: {
          ruleId: spellRuleId,
          title: `${pack.name} Spelling & Diacritics`,
          summary: `Use standard ${pack.name} spelling "${replacement}".`,
          whyItMatters: `Accurate ${pack.name} orthography and accents preserve clarity and professionalism.`,
          tip: `Write "${replacement}" instead of "${problemText}".`,
          examples: [{ wrong: problemText, right: replacement }],
        },
      });
    }
  }

  // 2. Deterministic literal phrase & agreement grammar rules
  for (const rule of pack.grammarRules) {
    if (disabled.has(rule.id)) continue;
    const re = new RegExp(escapeLiteral(rule.from).replace(/\s+/g, '\\s+'), 'giu');
    let m: RegExpExecArray | null;
    while ((m = re.exec(maskedText)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (!isWordBoundary(maskedText, start - 1) || !isWordBoundary(maskedText, end)) continue;
      if (useMasking && overlapsMaskedRange({ start, end }, maskedRanges)) continue;
      const problemText = originalText.slice(start, end);
      const replacement = matchLeadingCapitalization(problemText, rule.to);
      if (replacement === problemText) continue;

      issues.push({
        id: `${rule.id}:${start}:${end}`,
        ruleId: rule.id,
        lintKind: rule.category === 'style' ? 'Style' : 'Grammar',
        category: rule.category,
        severity: rule.category === 'style' ? 'suggestion' : 'warning',
        span: { start, end },
        problemText,
        message: rule.message,
        suggestions: [{ kind: 'replace', replacementText: replacement, label: replacement }],
        safeForSpellingFix: false,
        safeForBulkFix: rule.category === 'grammar',
        lesson: {
          ruleId: rule.id,
          title: `${pack.name} Grammar`,
          summary: rule.message,
          whyItMatters: `Follows standard ${pack.name} grammar conventions offline.`,
          tip: `Replace "${problemText}" with "${replacement}".`,
          examples: [{ wrong: problemText, right: replacement }],
        },
      });
    }
  }

  // 3. Repeated-word detector (works across es/fr/de Unicode words)
  const repRuleId = `MultilingualRepeat:${pack.code}`;
  if (!disabled.has(repRuleId)) {
    const repRe = /([\p{L}]{2,})\s+\1(?![\p{L}])/giu;
    let m: RegExpExecArray | null;
    while ((m = repRe.exec(maskedText)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (!isWordBoundary(maskedText, start - 1)) continue;
      if (useMasking && overlapsMaskedRange({ start, end }, maskedRanges)) continue;
      const problemText = originalText.slice(start, end);
      const firstWord = originalText.slice(start, start + m[1].length);
      issues.push({
        id: `${repRuleId}:${start}:${end}`,
        ruleId: repRuleId,
        lintKind: 'Repetition',
        category: 'grammar',
        severity: 'warning',
        span: { start, end },
        problemText,
        message: `Repeated word "${firstWord}".`,
        suggestions: [{ kind: 'replace', replacementText: firstWord, label: firstWord }],
        safeForSpellingFix: false,
        safeForBulkFix: true,
        lesson: {
          ruleId: repRuleId,
          title: `${pack.name} Repeated Word`,
          summary: `Remove accidental duplicate word "${firstWord}".`,
          whyItMatters: 'Duplicate words slip in easily when revising sentences.',
          tip: `Keep a single "${firstWord}".`,
          examples: [{ wrong: problemText, right: firstWord }],
        },
      });
    }
  }

  return issues;
}
