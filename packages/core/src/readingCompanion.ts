import { getWordFrequencyTier } from './contextualLm.js';
import { maskTechnicalSyntax, overlapsMaskedRange } from './masking.js';
import { isDomainEnabled, isUnsafePrototypeKey, normalizeDomain } from './storage.js';
import type {
  EnglishEra,
  EnglishProfileProvenance,
  HistoricalGlossaryEntry,
  HistoricalGlossaryEra,
  HistoricalGlossaryPack,
  HistoricalGlossaryPos,
  ReadingCompanionDensity,
  ReadingCompanionMatch,
  SavedVocabularyEntry,
  TextSpan,
  UserSettings,
} from './types.js';

export const BUILTIN_READING_COMPANION_PACK_ID = 'historical_glossary_v1' as const;
export const MAX_GLOSSARY_ENTRIES_PER_PACK = 10_000;
export const MAX_VOCABULARY_BANK_ENTRIES = 2_000;
export const DEFAULT_MAX_READING_COMPANION_MATCHES = 400;

export const READING_COMPANION_ATTRIBUTION =
  "Webster's 1913 (US Public Domain) + Open English WordNet 2024 (CC BY 4.0) · 0 B WAN";

export const VALID_READING_COMPANION_DENSITIES: ReadonlySet<ReadingCompanionDensity> = new Set([
  'off',
  'few',
  'medium',
  'many',
]);

export const VALID_HISTORICAL_GLOSSARY_ERAS: ReadonlySet<HistoricalGlossaryEra> = new Set([
  '19th',
  '18th',
  'early_modern',
]);

export const VALID_HISTORICAL_GLOSSARY_POS: ReadonlySet<HistoricalGlossaryPos> = new Set([
  'noun',
  'verb',
  'adj',
  'adv',
  'prep',
  'conj',
  'pron',
  'interj',
]);

const PACK_ID_RE = /^[a-z][a-z0-9_]{1,47}$/;
const SEMVER_RE = /^\d+\.\d+\.\d+$/;
const ENTRY_WORD_RE = /^[a-z'\u2019-]{2,40}$/;
const REPO_REL_SCRIPT_RE = /^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)+$/;
const HEX_SHA_RE = /^[0-9a-f]{7,40}$/;
const ISO_DATE_PREFIX_RE = /^\d{4}-\d{2}-\d{2}/;
const WORKSTATION_PATH_LEAK_RE = /(?:^|\/)(?:home|Users|mnt)\/|^[A-Za-z]:\\|\.\.|~/;
const TRADEMARK_OR_COPYLEFT_RE = /\bproject\s+gutenberg\b|\bwiktionary\b|\bcc[\s-]+by[\s-]+sa\b/i;

const ALLOWED_ROOT_KEYS = new Set([
  '$schema',
  'schemaVersion',
  'packId',
  'packVersion',
  'title',
  'entries',
  'provenance',
]);
const ALLOWED_ENTRY_KEYS = new Set([
  'word',
  'pos',
  'gloss',
  'synonyms',
  'era',
  'ratio',
  'tier',
]);
const ALLOWED_PROVENANCE_KEYS = new Set(['sources', 'build']);
const ALLOWED_SOURCE_KEYS = new Set(['name', 'snapshot', 'license']);
const ALLOWED_BUILD_KEYS = new Set([
  'repo',
  'script',
  'labCommit',
  'engineCommit',
  'thresholds',
  'candidateCount',
  'acceptedCount',
  'reviewedAt',
]);

function checkNoExtraKeys(
  obj: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  pathLabel: string,
  errors: string[],
): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) {
      errors.push(`${pathLabel} contains unknown or forbidden property "${key}".`);
    }
  }
}

export interface ValidateGlossaryOptions {
  /**
   * Default `false`: bundled packs must strictly reject share-alike (`CC BY-SA` / Wiktionary)
   * and distribution trademark strings (`Guardrail 3` & `Guardrail 5.2`).
   * User-initiated external packs may pass `allowExternalShareAlike: true`.
   */
  allowExternalShareAlike?: boolean;
}

export function validateReadingCompanionGlossary(
  raw: unknown,
  options: ValidateGlossaryOptions = {},
): { valid: boolean; errors: string[]; pack?: HistoricalGlossaryPack } {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['Glossary pack root must be a JSON object.'] };
  }

  const obj = raw as Record<string, unknown>;
  checkNoExtraKeys(obj, ALLOWED_ROOT_KEYS, 'root', errors);

  if (obj.schemaVersion !== 1) {
    errors.push('schemaVersion must be integer 1.');
  }
  if (typeof obj.packId !== 'string' || !PACK_ID_RE.test(obj.packId)) {
    errors.push('packId must match ^[a-z][a-z0-9_]{1,47}$.');
  }
  if (typeof obj.packVersion !== 'string' || !SEMVER_RE.test(obj.packVersion)) {
    errors.push('packVersion must be a valid x.y.z semver string.');
  }
  if (typeof obj.title !== 'string' || obj.title.trim().length < 2 || obj.title.length > 120) {
    errors.push('title must be a string between 2 and 120 characters.');
  }

  const entries: HistoricalGlossaryEntry[] = [];
  if (!Array.isArray(obj.entries) || obj.entries.length < 1) {
    errors.push('entries must be a non-empty array.');
  } else if (obj.entries.length > MAX_GLOSSARY_ENTRIES_PER_PACK) {
    errors.push(`entries exceeds maxItems (${MAX_GLOSSARY_ENTRIES_PER_PACK}).`);
  } else {
    obj.entries.forEach((item, idx) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        errors.push(`entries[${idx}] must be an object.`);
        return;
      }
      const e = item as Record<string, unknown>;
      checkNoExtraKeys(e, ALLOWED_ENTRY_KEYS, `entries[${idx}]`, errors);

      const word = typeof e.word === 'string' ? e.word : '';
      if (!ENTRY_WORD_RE.test(word) || isUnsafePrototypeKey(word)) {
        errors.push(`entries[${idx}].word ("${String(e.word)}") must be a safe lowercase word.`);
      }
      if (
        typeof e.pos !== 'string' ||
        !VALID_HISTORICAL_GLOSSARY_POS.has(e.pos as HistoricalGlossaryPos)
      ) {
        errors.push(`entries[${idx}].pos ("${String(e.pos)}") is invalid.`);
      }
      if (
        typeof e.gloss !== 'string' ||
        e.gloss.trim().length < 4 ||
        e.gloss.length > 220 ||
        /[\r\n]/.test(e.gloss)
      ) {
        errors.push(`entries[${idx}].gloss must be a single-line string between 4 and 220 chars.`);
      } else if (!options.allowExternalShareAlike && TRADEMARK_OR_COPYLEFT_RE.test(e.gloss)) {
        errors.push(`entries[${idx}].gloss contains forbidden trademark or share-alike text.`);
      }

      const syns: string[] = [];
      if (!Array.isArray(e.synonyms) || e.synonyms.length > 6) {
        errors.push(`entries[${idx}].synonyms must be an array of 0..6 strings.`);
      } else {
        e.synonyms.forEach((s, sIdx) => {
          if (typeof s !== 'string' || s.trim().length < 2 || s.length > 40) {
            errors.push(`entries[${idx}].synonyms[${sIdx}] must be 2..40 chars.`);
          } else {
            syns.push(s.trim());
          }
        });
      }

      if (
        typeof e.era !== 'string' ||
        !VALID_HISTORICAL_GLOSSARY_ERAS.has(e.era as HistoricalGlossaryEra)
      ) {
        errors.push(`entries[${idx}].era ("${String(e.era)}") must be 19th, 18th, or early_modern.`);
      }
      if (typeof e.ratio !== 'number' || !Number.isFinite(e.ratio) || e.ratio < 1) {
        errors.push(`entries[${idx}].ratio must be a finite number >= 1.`);
      }
      if (e.tier !== 'few' && e.tier !== 'medium' && e.tier !== 'many') {
        errors.push(`entries[${idx}].tier must be "few", "medium", or "many".`);
      }

      if (
        word &&
        typeof e.pos === 'string' &&
        typeof e.gloss === 'string' &&
        typeof e.era === 'string' &&
        typeof e.ratio === 'number' &&
        (e.tier === 'few' || e.tier === 'medium' || e.tier === 'many')
      ) {
        entries.push({
          word: word.replace(/\u2019/g, "'"),
          pos: e.pos as HistoricalGlossaryPos,
          gloss: e.gloss.trim(),
          synonyms: syns,
          era: e.era as HistoricalGlossaryEra,
          ratio: e.ratio,
          tier: e.tier,
        });
      }
    });
  }

  let provenance: EnglishProfileProvenance | undefined;
  if (!obj.provenance || typeof obj.provenance !== 'object' || Array.isArray(obj.provenance)) {
    errors.push('provenance block is required.');
  } else {
    const p = obj.provenance as Record<string, unknown>;
    checkNoExtraKeys(p, ALLOWED_PROVENANCE_KEYS, 'provenance', errors);
    const sources: EnglishProfileProvenance['sources'] = [];
    if (!Array.isArray(p.sources) || p.sources.length < 1 || p.sources.length > 16) {
      errors.push('provenance.sources must be a non-empty array (1..16 entries).');
    } else {
      p.sources.forEach((srcItem, idx) => {
        if (!srcItem || typeof srcItem !== 'object' || Array.isArray(srcItem)) {
          errors.push(`provenance.sources[${idx}] must be an object.`);
          return;
        }
        const sObj = srcItem as Record<string, unknown>;
        checkNoExtraKeys(sObj, ALLOWED_SOURCE_KEYS, `provenance.sources[${idx}]`, errors);
        const name = typeof sObj.name === 'string' ? sObj.name : '';
        const license = typeof sObj.license === 'string' ? sObj.license : '';
        if (name.trim().length < 2 || name.length > 120) {
          errors.push(`provenance.sources[${idx}].name must be 2..120 chars.`);
        }
        if (license.trim().length < 2 || license.length > 120) {
          errors.push(`provenance.sources[${idx}].license must be 2..120 chars.`);
        }
        if (
          !options.allowExternalShareAlike &&
          (TRADEMARK_OR_COPYLEFT_RE.test(name) || TRADEMARK_OR_COPYLEFT_RE.test(license))
        ) {
          errors.push(
            `provenance.sources[${idx}] contains forbidden trademark or share-alike license.`,
          );
        }
        if (
          sObj.snapshot !== undefined &&
          (typeof sObj.snapshot !== 'string' ||
            sObj.snapshot.trim().length < 1 ||
            sObj.snapshot.length > 120)
        ) {
          errors.push(`provenance.sources[${idx}].snapshot must be 1..120 chars when present.`);
        }
        if (name && license) {
          sources.push({
            name,
            license,
            ...(typeof sObj.snapshot === 'string' ? { snapshot: sObj.snapshot } : {}),
          });
        }
      });
    }

    if (!p.build || typeof p.build !== 'object' || Array.isArray(p.build)) {
      errors.push('provenance.build object is required.');
    } else {
      const b = p.build as Record<string, unknown>;
      checkNoExtraKeys(b, ALLOWED_BUILD_KEYS, 'provenance.build', errors);
      if (typeof b.repo !== 'string' || b.repo.trim().length < 3 || b.repo.length > 120) {
        errors.push('provenance.build.repo must be 3..120 chars.');
      }
      if (
        typeof b.script !== 'string' ||
        !REPO_REL_SCRIPT_RE.test(b.script) ||
        WORKSTATION_PATH_LEAK_RE.test(b.script)
      ) {
        errors.push(
          'provenance.build.script must be a clean repo-relative POSIX path (zero workstation paths).',
        );
      }
      if (typeof b.labCommit !== 'string' || !HEX_SHA_RE.test(b.labCommit)) {
        errors.push('provenance.build.labCommit must be a 7..40 char hex commit SHA.');
      }
      if (typeof b.engineCommit !== 'string' || !HEX_SHA_RE.test(b.engineCommit)) {
        errors.push('provenance.build.engineCommit must be a 7..40 char hex commit SHA.');
      }
      if (!b.thresholds || typeof b.thresholds !== 'object' || Array.isArray(b.thresholds)) {
        errors.push('provenance.build.thresholds must be an object.');
      }
      if (
        typeof b.candidateCount !== 'number' ||
        !Number.isInteger(b.candidateCount) ||
        b.candidateCount < 0
      ) {
        errors.push('provenance.build.candidateCount must be a non-negative integer.');
      }
      if (
        typeof b.acceptedCount !== 'number' ||
        !Number.isInteger(b.acceptedCount) ||
        b.acceptedCount < 0
      ) {
        errors.push('provenance.build.acceptedCount must be a non-negative integer.');
      }
      if (typeof b.reviewedAt !== 'string' || !ISO_DATE_PREFIX_RE.test(b.reviewedAt)) {
        errors.push('provenance.build.reviewedAt must be an ISO-8601 date string.');
      }

      if (errors.length === 0) {
        provenance = {
          sources,
          build: {
            repo: b.repo as string,
            script: b.script as string,
            labCommit: b.labCommit as string,
            engineCommit: b.engineCommit as string,
            thresholds: b.thresholds as Record<string, number | string | boolean>,
            candidateCount: b.candidateCount as number,
            acceptedCount: b.acceptedCount as number,
            reviewedAt: b.reviewedAt as string,
          },
        };
      }
    }
  }

  if (errors.length > 0 || !provenance) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    pack: {
      schemaVersion: 1,
      packId: obj.packId as string,
      packVersion: obj.packVersion as string,
      title: (obj.title as string).trim(),
      entries,
      provenance,
    },
  };
}

export function parseReadingCompanionGlossaryJson(
  rawJson: string,
  options: ValidateGlossaryOptions = {},
): HistoricalGlossaryPack {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid Reading Companion glossary JSON.');
  }
  const res = validateReadingCompanionGlossary(parsed, options);
  if (!res.valid || !res.pack) {
    throw new Error(`Invalid Reading Companion glossary: ${res.errors[0] ?? 'schema error'}`);
  }
  return res.pack;
}

export function formatReadingCompanionEraNote(era: HistoricalGlossaryEra, ratio: number): string {
  const rounded = ratio >= 20 ? String(Math.round(ratio)) : ratio.toFixed(1).replace(/\.0$/, '');
  const eraLabel =
    era === 'early_modern'
      ? 'Early Modern (pre-1700) literature'
      : era === '18th'
        ? '18th-century prose'
        : '19th-century literature';
  return `Common in ${eraLabel} · ~${rounded}× rarer in modern US English`;
}

export function isTierIncludedInReadingCompanion(
  entryTier: HistoricalGlossaryEntry['tier'],
  density: ReadingCompanionDensity,
): boolean {
  if (density === 'off') return false;
  if (density === 'few') return entryTier === 'few';
  if (density === 'medium') return entryTier === 'few' || entryTier === 'medium';
  return true;
}

/**
 * Era-aligned vocabulary filtering (`Q9` / Spec §5):
 * - `'early_modern'` focuses on pre-1700 vocabulary.
 * - `'18th'` focuses on 18th-century and earlier (pre-1800s) vocabulary.
 * - `'19th'` covers all pre-1900 historical vocabulary (`19th`, `18th`, `early_modern`).
 * - `'modern'` (when Reading Companion density is explicitly turned on) covers all
 *   historical eras so readers don't have to flip two separate settings to get glosses.
 */
export function isEraIncludedInReadingCompanion(
  entryEra: HistoricalGlossaryEra,
  activeEra: EnglishEra,
): boolean {
  if (activeEra === 'early_modern') return entryEra === 'early_modern';
  if (activeEra === '18th') return entryEra === 'early_modern' || entryEra === '18th';
  return true;
}

export function isReadingCompanionActive(
  settings: Pick<UserSettings, 'enabled' | 'examSafeMode' | 'readingCompanionDensity'>,
): boolean {
  if (!settings.enabled || settings.examSafeMode) return false;
  return settings.readingCompanionDensity !== 'off';
}

export function isReadingCompanionPageEnabled(
  settings: Pick<
    UserSettings,
    | 'enabled'
    | 'examSafeMode'
    | 'readingCompanionDensity'
    | 'readingCompanionPageHighlighter'
    | 'readingCompanionSites'
    | 'siteFilterMode'
    | 'allowedDomains'
    | 'blockedDomains'
  >,
  hostname: string,
): boolean {
  if (!isReadingCompanionActive(settings)) return false;
  const host = normalizeDomain(hostname);
  if (host && !isDomainEnabled(host, settings)) return false;
  if (
    host &&
    !isUnsafePrototypeKey(host) &&
    settings.readingCompanionSites &&
    Object.hasOwn(settings.readingCompanionSites, host)
  ) {
    return Boolean(settings.readingCompanionSites[host]);
  }
  return Boolean(settings.readingCompanionPageHighlighter);
}

export interface CompiledReadingCompanionGlossary {
  readonly packId: string;
  readonly packVersion: string;
  readonly size: number;
  lookup(rawToken: string): HistoricalGlossaryEntry | null;
}

export function compileReadingCompanionGlossary(
  pack: HistoricalGlossaryPack,
): CompiledReadingCompanionGlossary {
  const byWord = new Map<string, HistoricalGlossaryEntry>();
  for (const entry of pack.entries) {
    byWord.set(entry.word.toLowerCase().replace(/\u2019/g, "'"), entry);
  }

  return {
    packId: pack.packId,
    packVersion: pack.packVersion,
    size: byWord.size,
    lookup(rawToken: string): HistoricalGlossaryEntry | null {
      if (!rawToken || rawToken.length < 2 || rawToken.length > 42) return null;
      const norm = rawToken.toLowerCase().replace(/\u2019/g, "'");
      // Strip trailing possessive 's first if not an exact contraction like 'tis
      const direct = byWord.get(norm);
      if (direct) return direct;

      // Never strip suffixes from high-frequency modern Tier-1/Tier-2 words
      const freqTier = getWordFrequencyTier(norm);
      if (freqTier === 1 || freqTier === 2) return null;

      if (norm.endsWith("'s") && norm.length >= 5) {
        const base = byWord.get(norm.slice(0, -2));
        if (base) return base;
      }
      if (norm.endsWith('ies') && norm.length >= 6) {
        const base = byWord.get(`${norm.slice(0, -3)}y`);
        if (base) return base;
      }
      if (norm.endsWith('ied') && norm.length >= 6) {
        const base = byWord.get(`${norm.slice(0, -3)}y`);
        if (base) return base;
      }
      if (norm.endsWith('es') && norm.length >= 6) {
        const base = byWord.get(norm.slice(0, -2)) ?? byWord.get(norm.slice(0, -1));
        if (base) return base;
      } else if (norm.endsWith('s') && !norm.endsWith('ss') && norm.length >= 5) {
        const base = byWord.get(norm.slice(0, -1));
        if (base) return base;
      }
      if (norm.endsWith('ed') && norm.length >= 6) {
        const base = byWord.get(norm.slice(0, -2)) ?? byWord.get(norm.slice(0, -1));
        if (base) return base;
      }
      if (norm.endsWith('ing') && norm.length >= 7) {
        const stem = norm.slice(0, -3);
        const base = byWord.get(stem) ?? byWord.get(`${stem}e`);
        if (base) return base;
      }
      return null;
    },
  };
}

const TOKEN_SCAN_RE = /['\u2019][A-Za-z]{2,14}|[A-Za-z]{2,36}(?:['\u2019-][A-Za-z]{1,16})*/g;

function isAllCapsToken(token: string): boolean {
  const letters = token.replace(/[^A-Za-z]/g, '');
  return letters.length >= 2 && letters === letters.toUpperCase();
}

export interface ScanReadingCompanionOptions {
  density: ReadingCompanionDensity;
  era?: EnglishEra;
  examSafeMode?: boolean;
  syntaxMasking?: boolean;
  excludeSpans?: readonly TextSpan[];
  maxMatches?: number;
}

/**
 * Pure, side-effect-free offline historical vocabulary scanner (`Guardrail 4` & `Q9`).
 * Never mutates `AimLinter`, never emits `GrammarIssue`s, and changes `0` `Fix Safe` edits.
 */
export function scanTextForReadingCompanion(
  text: string,
  glossary: CompiledReadingCompanionGlossary,
  options: ScanReadingCompanionOptions,
): ReadingCompanionMatch[] {
  if (!text || options.examSafeMode || options.density === 'off') {
    return [];
  }

  const activeEra: EnglishEra = options.era ?? 'modern';
  const useMasking = options.syntaxMasking ?? true;
  const { maskedText, maskedRanges } = useMasking
    ? maskTechnicalSyntax(text)
    : { maskedText: text, maskedRanges: [] };
  const excluded = options.excludeSpans ?? [];
  const maxMatches = Math.max(1, options.maxMatches ?? DEFAULT_MAX_READING_COMPANION_MATCHES);

  const rawMatches: ReadingCompanionMatch[] = [];
  TOKEN_SCAN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TOKEN_SCAN_RE.exec(maskedText)) !== null) {
    let start = m.index;
    let token = text.slice(start, start + m[0].length);

    // Guard against matching trailing half of an ASCII contraction (e.g. "'s" in "don't")
    if (
      (token.startsWith("'") || token.startsWith('\u2019')) &&
      start > 0 &&
      /[A-Za-z0-9]/.test(text[start - 1])
    ) {
      continue;
    }

    // Trim trailing apostrophe if any
    while ((token.endsWith("'") || token.endsWith('\u2019')) && token.length > 2) {
      token = token.slice(0, -1);
    }
    const end = start + token.length;
    if (token.length < 2 || isAllCapsToken(token)) continue;

    const span: TextSpan = { start, end };
    if (useMasking && overlapsMaskedRange(span, maskedRanges)) continue;
    if (excluded.some((ex) => start < ex.end && end > ex.start)) continue;

    const entry = glossary.lookup(token);
    if (!entry) continue;
    if (!isTierIncludedInReadingCompanion(entry.tier, options.density)) continue;
    if (!isEraIncludedInReadingCompanion(entry.era, activeEra)) continue;

    rawMatches.push({
      span,
      surfaceText: token,
      normalizedWord: entry.word,
      entry,
      eraNote: formatReadingCompanionEraNote(entry.era, entry.ratio),
    });

    // Hard safety ceiling during raw scan on massive books
    if (rawMatches.length >= maxMatches * 4) {
      break;
    }
  }

  if (rawMatches.length <= maxMatches) {
    return rawMatches;
  }

  // Prioritize first occurrence of each unique unfamiliar word across the document, then fill in order
  const pickedIndices = new Set<number>();
  const seenWords = new Set<string>();
  for (let i = 0; i < rawMatches.length && pickedIndices.size < maxMatches; i++) {
    const w = rawMatches[i].normalizedWord;
    if (!seenWords.has(w)) {
      seenWords.add(w);
      pickedIndices.add(i);
    }
  }
  for (let i = 0; i < rawMatches.length && pickedIndices.size < maxMatches; i++) {
    pickedIndices.add(i);
  }
  return rawMatches.filter((_, idx) => pickedIndices.has(idx));
}

export function upsertVocabularyBankEntry(
  bank: readonly SavedVocabularyEntry[],
  incoming: Omit<SavedVocabularyEntry, 'savedAt' | 'reviewCount'> & {
    savedAt?: number;
    reviewCount?: number;
  },
): SavedVocabularyEntry[] {
  const key = incoming.word.trim().toLowerCase().replace(/\u2019/g, "'");
  if (!key || !ENTRY_WORD_RE.test(key) || isUnsafePrototypeKey(key)) {
    return [...bank];
  }
  const now =
    typeof incoming.savedAt === 'number' && Number.isFinite(incoming.savedAt)
      ? incoming.savedAt
      : Date.now();
  const next: SavedVocabularyEntry[] = [];
  let updated = false;

  for (const existing of bank) {
    if (existing.word === key) {
      updated = true;
      next.push({
        ...existing,
        surfaceWord: incoming.surfaceWord?.slice(0, 48) ?? existing.surfaceWord,
        pos: incoming.pos,
        gloss: incoming.gloss.slice(0, 220),
        synonyms: incoming.synonyms.slice(0, 6).map((s) => s.slice(0, 40)),
        era: incoming.era,
        eraNote: incoming.eraNote.slice(0, 140),
        contextSnippet: incoming.contextSnippet
          ? incoming.contextSnippet.replace(/[\r\n]+/g, ' ').trim().slice(0, 200)
          : existing.contextSnippet,
        sourceHost: incoming.sourceHost
          ? normalizeDomain(incoming.sourceHost).slice(0, 120)
          : existing.sourceHost,
        savedAt: now,
        reviewCount: (existing.reviewCount || 1) + 1,
      });
    } else {
      next.push(existing);
    }
  }

  if (!updated) {
    next.unshift({
      word: key,
      ...(incoming.surfaceWord ? { surfaceWord: incoming.surfaceWord.slice(0, 48) } : {}),
      pos: incoming.pos,
      gloss: incoming.gloss.slice(0, 220),
      synonyms: incoming.synonyms.slice(0, 6).map((s) => s.slice(0, 40)),
      era: incoming.era,
      eraNote: incoming.eraNote.slice(0, 140),
      ...(incoming.contextSnippet
        ? {
            contextSnippet: incoming.contextSnippet
              .replace(/[\r\n]+/g, ' ')
              .trim()
              .slice(0, 200),
          }
        : {}),
      ...(incoming.sourceHost
        ? { sourceHost: normalizeDomain(incoming.sourceHost).slice(0, 120) }
        : {}),
      savedAt: now,
      reviewCount: incoming.reviewCount && incoming.reviewCount > 0 ? incoming.reviewCount : 1,
    });
  }

  return next.slice(0, MAX_VOCABULARY_BANK_ENTRIES);
}

export function removeVocabularyBankEntry(
  bank: readonly SavedVocabularyEntry[],
  word: string,
): SavedVocabularyEntry[] {
  const key = word.trim().toLowerCase().replace(/\u2019/g, "'");
  return bank.filter((e) => e.word !== key);
}

function scrubVocabMarkdownText(text: string): string {
  return String(text ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/(^|[^A-Za-z0-9_])@([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?)/g, '$1@\u200B$2')
    .replace(/\b([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)\b/g, '$1/\u200B$2#\u200B$3')
    .replace(/[\r\n]+/g, ' ')
    .trim();
}

function formatSafeCodeSpan(text: string): string {
  const cleaned = scrubVocabMarkdownText(text);
  if (!cleaned) return '';
  let maxRun = 0;
  for (const m of cleaned.matchAll(/`+/g)) {
    if (m[0].length > maxRun) maxRun = m[0].length;
  }
  const fence = '`'.repeat(maxRun + 1);
  const pad = cleaned.startsWith('`') || cleaned.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${cleaned}${pad}${fence}`;
}

export function formatVocabularyBankMarkdown(bank: readonly SavedVocabularyEntry[]): string {
  if (bank.length === 0) {
    return '# AIM Grammar — Historical Vocabulary Bank (0 Words)\n\nNo saved historical words yet.';
  }
  const lines: string[] = [
    `# AIM Grammar — Historical Vocabulary Bank (${bank.length} Word${bank.length === 1 ? '' : 's'})`,
    '',
    `> _100% local offline study list · ${READING_COMPANION_ATTRIBUTION}_`,
    '',
  ];
  bank.forEach((entry, idx) => {
    const wordSpan = formatSafeCodeSpan(entry.surfaceWord || entry.word) || entry.word;
    const gloss = scrubVocabMarkdownText(entry.gloss);
    const syns = entry.synonyms.map((s) => scrubVocabMarkdownText(s)).filter(Boolean);
    const eraNote = scrubVocabMarkdownText(entry.eraNote);
    lines.push(`## ${idx + 1}. ${wordSpan} _(${entry.pos})_`);
    lines.push(`- **Definition:** ${gloss}`);
    if (syns.length > 0) {
      lines.push(`- **Modern Synonyms:** ${syns.join(', ')}`);
    }
    lines.push(`- **Historical Context:** ${eraNote}`);
    if (entry.contextSnippet) {
      const ctx = formatSafeCodeSpan(entry.contextSnippet);
      if (ctx) lines.push(`- **Reading Excerpt:** ${ctx}`);
    }
    lines.push('');
  });
  return lines.join('\n').trim();
}

export function exportVocabularyBankJson(bank: readonly SavedVocabularyEntry[]): string {
  return JSON.stringify(
    {
      schema: 'aim-grammar-vocabulary-bank-v1',
      exportedAt: new Date().toISOString(),
      attribution: READING_COMPANION_ATTRIBUTION,
      count: bank.length,
      entries: bank,
    },
    null,
    2,
  );
}

/**
 * Guardrail 5.2 & Issue #133 Gate 4: Hard-blocks any optional user-initiated external
 * dictionary pack download (e.g., external CC BY-SA Wiktionary JSON pack) whenever
 * `offlineOnly` or `examSafeMode` is active, guaranteeing `0 B` WAN egress.
 */
export function assertExternalGlossaryFetchAllowed(
  url: string,
  settings: Pick<UserSettings, 'offlineOnly' | 'examSafeMode'>,
): URL {
  if (settings.examSafeMode) {
    throw new Error(
      'External glossary pack download blocked by Academic Exam-Safe Lock (0 B WAN).',
    );
  }
  if (settings.offlineOnly) {
    throw new Error(
      'External glossary pack download blocked by Offline-Only Privacy Kill Switch (0 B WAN).',
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    throw new Error('External glossary URL must be a valid HTTPS URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('External glossary URL must use HTTPS.');
  }
  return parsed;
}
