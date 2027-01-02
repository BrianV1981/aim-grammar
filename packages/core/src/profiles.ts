import type {
  AimStyleCartridge,
  BuiltinEnglishProfileLayerId,
  EnglishBcp47,
  EnglishDialect,
  EnglishEra,
  EnglishGenre,
  EnglishProfileDemoteEdit,
  EnglishProfileLayer,
  EnglishProfileLayerAxis,
  EnglishProfilePresetId,
  EnglishProfilePresetSpec,
  EnglishProfileProvenance,
  EnglishProfileSuppressRule,
  GrammarIssue,
  MergedEnglishProfile,
  ProfileSuppressPredicate,
  SiteEnglishProfileOverride,
  SuggestionActionKind,
  TextSpan,
  UserSettings,
} from './types.js';

export const MAX_PROTECT_WORDS_PER_LAYER = 5000;
export const MAX_DEMOTE_EDITS_PER_LAYER = 2000;
export const MAX_SUPPRESS_RULES_PER_LAYER = 500;

export const VALID_PROFILE_AXES: ReadonlySet<EnglishProfileLayerAxis> = new Set([
  'dialect',
  'era',
  'genre',
]);

export const VALID_ENGLISH_DIALECTS: ReadonlySet<EnglishDialect> = new Set([
  'American',
  'British',
  'Australian',
  'Canadian',
  'Indian',
]);

export const VALID_ENGLISH_ERAS: ReadonlySet<EnglishEra> = new Set([
  'modern',
  '19th',
  '18th',
  'early_modern',
]);

export const VALID_ENGLISH_GENRES: ReadonlySet<EnglishGenre> = new Set([
  'verse',
  'dialect_fiction',
  'technical',
]);

export const VALID_ENGLISH_PRESETS: ReadonlySet<EnglishProfilePresetId> = new Set([
  'modern_us',
  'uk_writer',
  'classic_texts',
  'fiction',
  'technical',
  'custom',
]);

export const VALID_BCP47_TAGS: ReadonlySet<EnglishBcp47> = new Set([
  'en-US',
  'en-GB',
  'en-CA',
  'en-AU',
  'en-IN',
]);

export const VALID_SUPPRESS_PREDICATES: ReadonlySet<ProfileSuppressPredicate> = new Set([
  'always_in_layer',
  'after_semicolon_or_colon',
  'dialogue_tag_after_quote',
  'verse_line_break',
  'discourse_marker_no_comma',
]);

export const BUILTIN_ENGLISH_PROFILE_LAYER_ORDER: readonly BuiltinEnglishProfileLayerId[] = [
  'dialect_en_gb',
  'dialect_en_ca',
  'dialect_en_au',
  'era_19th',
  'era_18th',
  'era_early_modern',
  'genre_verse',
  'genre_dialect_fiction',
  'genre_technical',
] as const;

export const BUILTIN_ENGLISH_PROFILE_LAYER_IDS: ReadonlySet<string> = new Set(
  BUILTIN_ENGLISH_PROFILE_LAYER_ORDER,
);

const VALID_DEMOTE_KINDS: ReadonlySet<SuggestionActionKind> = new Set([
  'replace',
  'insert_after',
  'remove',
]);

/**
 * Default known engine rule IDs eligible for profile `demoteEdits` and `suppressRules`.
 * Combines core Harper rules and all AIM Grammar TypeScript rules. Callers with a live
 * `AimLinter` instance can pass `linter.getKnownRuleIds()` to include all 970+ runtime Harper rules.
 */
export const CORE_KNOWN_PROFILE_RULE_IDS: ReadonlySet<string> = new Set([
  // Core Harper rules
  'SpellCheck',
  'The',
  'AnA',
  'RepeatedWords',
  'SentenceCapitalization',
  'CapitalizePersonalPronouns',
  'OrthographicConsistency',
  'WrongApostrophe',
  'Spaces',
  'CommaFixes',
  'CorrectNumberSuffix',
  'UnclosedQuotes',
  'InflectedVerbAfterTo',
  'AdjectiveDoubleDegree',
  'ModalBeAdjective',
  'OneOfTheSingular',
  'LongTimeAgo',
  'FewUnitsOfTimeAgo',
  'ArriveTo',
  'CompoundNouns',
  'PronounVerbAgreement',
  'PronounInflectionBe',
  'ItsPossessive',
  'TheyreToTheir',
  'DidPast',
  'SplitWords',
  'TransposedSpace',
  'InThe',
  'Someone',
  'Everyone',
  'Everybody',
  'Myself',
  'Cant',
  'Lots',
  'DiscourseMarkers',
  'OkToOkay',
  'RedundantThat',
  'Dashes',
  'NumericRangeEnDash',
  'UseEllipsisCharacter',
  'NoFrenchSpaces',
  'AndIn',
  'ExpandConfiguration',
  'NominalWants',
  'LongSentences',
  'OxfordComma',
  'AvoidCurses',
  'EllipsisLength',
  // AIM Grammar TypeScript Wave-0 / Context / Neural / Shield rules
  'AccidentalWordSplit',
  'SpaceShiftBoundary',
  'StrayInWordPunctuation',
  'MergedWordSplit',
  'PersonalTypoMemory',
  'CodeSwitchingShield',
  'AffectEffect',
  'Agreement',
  'Redundancy',
  'WordChoice',
  'MinimalEditGuard',
  'SystemOneConfusion',
  'ContextAI',
  'NeuralGEC',
  'ChromeBuiltinAI',
  'ContextAdverbForm',
  'ContextAeToAre',
  'ContextAlotSpacing',
  'ContextArticleSound',
  'ContextBeRoundToRun',
  'ContextComeHereHomophone',
  'ContextComparativeThan',
  'ContextCuratedGreatfull',
  'ContextDoesntVerbBase',
  'ContextDontThingToThink',
  'ContextDoubledWord',
  'ContextDuplicateArticleA',
  'ContextEtToEtc',
  'ContextEverydayAdverb',
  'ContextFroToFor',
  'ContextHavePastParticiple',
  'ContextHereHearHomophone',
  'ContextImContraction',
  'ContextItsContraction',
  'ContextItsVerb',
  'ContextLetsContraction',
  'ContextLoosingLosing',
  'ContextMergedHighFreq',
  'ContextMisrankedCommonTypos',
  'ContextModalBaseVerb',
  'ContextModalEffectToAffect',
  'ContextModalOfToHave',
  'ContextNoKnowHomophone',
  'ContextNtToNot',
  'ContextOpfToOf',
  'ContextOtToOut',
  'ContextOuToOut',
  'ContextPluralDoesnt',
  'ContextPluralNounIsAre',
  'ContextPossessiveIts',
  'ContextRedundantPreposition',
  'ContextShiftHoldFatFinger',
  'ContextShiftHoldIU',
  'ContextSingleCharFToOf',
  'ContextSingleCharOToTo',
  'ContextSubjectDont',
  'ContextTheirVerb',
  'ContextThereTheyreParticiple',
  'ContextThirdPersonDont',
  'ContextToTooConfusion',
  'ContextTooToDirection',
  'ContextUseToPastHabit',
  'ContextWontContraction',
  'ContextWortToWords',
  'ContextWthToWith',
  'ContextYoToYou',
  'ContextYourToYoure',
]);

export function dialectToBcp47(dialect: EnglishDialect): EnglishBcp47 {
  switch (dialect) {
    case 'British':
      return 'en-GB';
    case 'Canadian':
      return 'en-CA';
    case 'Australian':
      return 'en-AU';
    case 'Indian':
      return 'en-IN';
    case 'American':
    default:
      return 'en-US';
  }
}

export function bcp47ToDialect(bcp47: EnglishBcp47): EnglishDialect {
  switch (bcp47) {
    case 'en-GB':
      return 'British';
    case 'en-CA':
      return 'Canadian';
    case 'en-AU':
      return 'Australian';
    case 'en-IN':
      return 'Indian';
    case 'en-US':
    default:
      return 'American';
  }
}

/**
 * Parses an English dialect name ("British", "American", ...) or English BCP-47 tag
 * ("en-GB", "en_GB", "en-CA", "en-AU", "en-IN", "en-US") into a canonical `EnglishDialect`.
 * Returns `null` for non-English language tags (e.g. "fr", "es") or unknown values.
 */
export function parseEnglishDialectOrBcp47(raw: unknown): EnglishDialect | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (VALID_ENGLISH_DIALECTS.has(trimmed as EnglishDialect)) {
    return trimmed as EnglishDialect;
  }
  const lower = trimmed.toLowerCase().replace(/_/g, '-');
  switch (lower) {
    case 'american':
    case 'en-us':
      return 'American';
    case 'british':
    case 'en-gb':
    case 'en-uk':
      return 'British';
    case 'canadian':
    case 'en-ca':
      return 'Canadian';
    case 'australian':
    case 'en-au':
      return 'Australian';
    case 'indian':
    case 'en-in':
      return 'Indian';
    default:
      return null;
  }
}

/**
 * Five deterministic presets agreed in English Profiles Plan v2 (`Q5`).
 * Note `classic_texts` leaves `verse` OFF by default so ~70-column hard-wrapped
 * Project Gutenberg prose never accidentally suppresses sentence capitalization.
 */
export const ENGLISH_PROFILE_PRESETS: readonly EnglishProfilePresetSpec[] = [
  {
    id: 'modern_us',
    label: 'Modern US (Default)',
    description: 'Contemporary American English — zero historical or genre overrides.',
    dialect: 'American',
    era: 'modern',
    genres: [],
  },
  {
    id: 'uk_writer',
    label: 'UK Writer',
    description: 'Contemporary British English with symmetric US-spelling Tutor notes.',
    dialect: 'British',
    era: 'modern',
    genres: [],
  },
  {
    id: 'classic_texts',
    label: 'Editing Classic Texts',
    description: '18th- and 19th-century historical tolerance (verse toggleable separately).',
    dialect: null,
    era: '18th',
    genres: [],
  },
  {
    id: 'fiction',
    label: 'Fiction & Dialogue',
    description: 'Protects phonetic dialogue, elisions, and literary punctuation.',
    dialect: null,
    era: 'modern',
    genres: ['dialect_fiction'],
  },
  {
    id: 'technical',
    label: 'Technical Prose',
    description: 'Tolerance-only protection for technical terms and compound forms.',
    dialect: null,
    era: 'modern',
    genres: ['technical'],
  },
] as const;

const CANONICAL_GENRE_ORDER: readonly EnglishGenre[] = ['verse', 'dialect_fiction', 'technical'];

export function normalizeEnglishGenres(genres: readonly EnglishGenre[] | undefined): EnglishGenre[] {
  if (!genres || genres.length === 0) return [];
  const set = new Set<EnglishGenre>();
  for (const g of genres) {
    if (VALID_ENGLISH_GENRES.has(g)) set.add(g);
  }
  return CANONICAL_GENRE_ORDER.filter((g) => set.has(g));
}

export function inferEnglishProfilePreset(
  dialect: EnglishDialect,
  era: EnglishEra,
  genres: readonly EnglishGenre[],
): EnglishProfilePresetId {
  const norm = normalizeEnglishGenres(genres);
  if (era === 'modern' && norm.length === 0) {
    if (dialect === 'American') return 'modern_us';
    if (dialect === 'British') return 'uk_writer';
  }
  if (era === '18th' && norm.length === 0) return 'classic_texts';
  if (era === 'modern' && norm.length === 1 && norm[0] === 'dialect_fiction') return 'fiction';
  if (era === 'modern' && norm.length === 1 && norm[0] === 'technical') return 'technical';
  return 'custom';
}

/**
 * Applies one of the 5 deterministic presets onto a `UserSettings` object without
 * mutating any unrelated non-profile settings (`Q5`).
 */
export function applyEnglishProfilePreset(
  current: Pick<UserSettings, 'dialect' | 'englishEra' | 'englishGenres' | 'englishPreset'>,
  presetId: Exclude<EnglishProfilePresetId, 'custom'>,
): Pick<UserSettings, 'dialect' | 'englishEra' | 'englishGenres' | 'englishPreset'> {
  const spec = ENGLISH_PROFILE_PRESETS.find((p) => p.id === presetId);
  if (!spec) {
    return { ...current };
  }
  const dialect = spec.dialect ?? current.dialect;
  const englishEra = spec.era;
  const englishGenres = normalizeEnglishGenres(spec.genres);
  return {
    dialect,
    englishEra,
    englishGenres,
    englishPreset: presetId,
  };
}

const UNSAFE_HOSTNAME_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'tostring',
  'valueof',
  'hasownproperty',
  'isprototypeof',
  'propertyisenumerable',
  'tolocalestring',
]);

/**
 * Resolves the active `(dialect, era, genres)` for a given hostname (`Q6` / Phase I.4b `#132`).
 * Supports optional per-site `dialect` overrides backed by `AimLinterDialectPool` for O(1)
 * zero-teardown tab switching while remaining `Object.hasOwn` prototype-safe.
 */
export function resolveSiteEnglishProfile(
  hostname: string | undefined,
  settings: Pick<UserSettings, 'dialect' | 'englishEra' | 'englishGenres' | 'siteProfiles'>,
): { dialect: EnglishDialect; era: EnglishEra; genres: EnglishGenre[]; isSiteOverride: boolean } {
  const rawHost = (hostname ?? '').trim().toLowerCase().replace(/^www\./, '');
  if (
    rawHost &&
    !UNSAFE_HOSTNAME_KEYS.has(rawHost) &&
    settings.siteProfiles &&
    Object.hasOwn(settings.siteProfiles, rawHost)
  ) {
    const override: SiteEnglishProfileOverride = settings.siteProfiles[rawHost];
    const dialect =
      override.dialect && VALID_ENGLISH_DIALECTS.has(override.dialect)
        ? override.dialect
        : settings.dialect;
    return {
      dialect,
      era: VALID_ENGLISH_ERAS.has(override.era) ? override.era : settings.englishEra,
      genres: normalizeEnglishGenres(override.genres),
      isSiteOverride: true,
    };
  }
  return {
    dialect: settings.dialect,
    era: settings.englishEra,
    genres: normalizeEnglishGenres(settings.englishGenres),
    isSiteOverride: false,
  };
}

/**
 * Resolves the ordered list of lazy layer IDs required for `(dialect, era, genres)`.
 *
 * Merge order (`Q3`, `Q7`, Guardrail 5):
 *   1. Dialect (`dialect_en_gb`, `dialect_en_ca`, `dialect_en_au` — none for `American` or `Indian` in v1)
 *   2. Cumulative Era (`era_19th` -> `era_18th` -> `era_early_modern`)
 *   3. Genre Extras (`genre_verse`, `genre_dialect_fiction`, `genre_technical`)
 *
 * Default `Modern US` (`dialect === 'American'`, `era === 'modern'`, `genres === []`)
 * returns `[]` (`0 KB` cold-boot lazy-load guarantee).
 */
export function resolveRequiredProfileLayerIds(profile: {
  dialect: EnglishDialect;
  era: EnglishEra;
  genres?: readonly EnglishGenre[];
  styleCartridges?: readonly Pick<AimStyleCartridge, 'enabled' | 'profileLayers'>[];
  extraLayerIds?: readonly string[];
}): BuiltinEnglishProfileLayerId[] {
  const active = new Set<BuiltinEnglishProfileLayerId>();

  if (profile.dialect === 'British') active.add('dialect_en_gb');
  else if (profile.dialect === 'Canadian') active.add('dialect_en_ca');
  else if (profile.dialect === 'Australian') active.add('dialect_en_au');

  if (profile.era === '19th') {
    active.add('era_19th');
  } else if (profile.era === '18th') {
    active.add('era_19th');
    active.add('era_18th');
  } else if (profile.era === 'early_modern') {
    active.add('era_19th');
    active.add('era_18th');
    active.add('era_early_modern');
  }

  for (const g of normalizeEnglishGenres(profile.genres)) {
    active.add(`genre_${g}`);
  }

  if (profile.styleCartridges && profile.styleCartridges.length > 0) {
    for (const pack of profile.styleCartridges) {
      if (!pack.enabled || !Array.isArray(pack.profileLayers)) continue;
      for (const id of pack.profileLayers) {
        if (typeof id === 'string' && BUILTIN_ENGLISH_PROFILE_LAYER_IDS.has(id)) {
          active.add(id as BuiltinEnglishProfileLayerId);
        }
      }
    }
  }

  if (profile.extraLayerIds && profile.extraLayerIds.length > 0) {
    for (const id of profile.extraLayerIds) {
      if (typeof id === 'string' && BUILTIN_ENGLISH_PROFILE_LAYER_IDS.has(id)) {
        active.add(id as BuiltinEnglishProfileLayerId);
      }
    }
  }

  if (active.size === 0) return [];
  return BUILTIN_ENGLISH_PROFILE_LAYER_ORDER.filter((id) => active.has(id));
}

const LAYER_ID_RE = /^[a-z][a-z0-9_]{1,47}$/;
const SEMVER_RE = /^\d+\.\d+\.\d+$/;
const RULE_ID_SYNTAX_RE = /^[A-Z][A-Za-z0-9]{1,63}$/;
const PROTECT_WORD_RE = /^[a-z0-9'\u2019-]+$/;
const REPO_REL_SCRIPT_RE = /^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)+$/;
const HEX_SHA_RE = /^[0-9a-f]{7,40}$/;
const ISO_DATE_PREFIX_RE = /^\d{4}-\d{2}-\d{2}/;
const WORKSTATION_PATH_LEAK_RE = /(?:^|\/)(?:home|Users|mnt)\/|^[A-Za-z]:\\|\.\.|~/;

const ALLOWED_ROOT_KEYS = new Set([
  '$schema',
  'schemaVersion',
  'layerId',
  'layerVersion',
  'axis',
  'bcp47',
  'era',
  'genre',
  'title',
  'protectWords',
  'demoteEdits',
  'suppressRules',
  'provenance',
]);
const ALLOWED_DEMOTE_KEYS = new Set(['kind', 'from', 'to', 'rules', 'note']);
const ALLOWED_SUPPRESS_KEYS = new Set(['ruleId', 'when', 'action', 'note']);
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

export interface ValidateProfileLayerOptions {
  /** Allowed rule IDs; defaults to `CORE_KNOWN_PROFILE_RULE_IDS` (fail-closed on unknown IDs). */
  knownRuleIds?: ReadonlySet<string>;
}

export function validateEnglishProfileLayer(
  raw: unknown,
  options: ValidateProfileLayerOptions = {},
): { valid: boolean; errors: string[]; layer?: EnglishProfileLayer } {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['Layer root must be a JSON object.'] };
  }

  const obj = raw as Record<string, unknown>;
  checkNoExtraKeys(obj, ALLOWED_ROOT_KEYS, 'root', errors);

  if (obj.schemaVersion !== 1) {
    errors.push('schemaVersion must be integer 1.');
  }
  if (typeof obj.layerId !== 'string' || !LAYER_ID_RE.test(obj.layerId)) {
    errors.push('layerId must match ^[a-z][a-z0-9_]{1,47}$.');
  }
  if (typeof obj.layerVersion !== 'string' || !SEMVER_RE.test(obj.layerVersion)) {
    errors.push('layerVersion must be a valid x.y.z semver string.');
  }
  if (typeof obj.axis !== 'string' || !VALID_PROFILE_AXES.has(obj.axis as EnglishProfileLayerAxis)) {
    errors.push('axis must be one of "dialect", "era", or "genre".');
  }
  if (
    obj.bcp47 !== undefined &&
    obj.bcp47 !== null &&
    (typeof obj.bcp47 !== 'string' || !VALID_BCP47_TAGS.has(obj.bcp47 as EnglishBcp47))
  ) {
    errors.push('bcp47 must be one of en-US, en-GB, en-CA, en-AU, en-IN, or null.');
  }
  if (
    obj.era !== undefined &&
    obj.era !== null &&
    (typeof obj.era !== 'string' || !VALID_ENGLISH_ERAS.has(obj.era as EnglishEra))
  ) {
    errors.push('era must be one of modern, 19th, 18th, early_modern, or null.');
  }
  if (
    obj.genre !== undefined &&
    obj.genre !== null &&
    (typeof obj.genre !== 'string' || !VALID_ENGLISH_GENRES.has(obj.genre as EnglishGenre))
  ) {
    errors.push('genre must be one of verse, dialect_fiction, technical, or null.');
  }
  if (typeof obj.title !== 'string' || obj.title.trim().length < 2 || obj.title.length > 100) {
    errors.push('title must be a string between 2 and 100 characters.');
  }

  const knownRules = options.knownRuleIds ?? CORE_KNOWN_PROFILE_RULE_IDS;

  const protectWords: string[] = [];
  if (!Array.isArray(obj.protectWords)) {
    errors.push('protectWords must be an array of lowercase surface strings.');
  } else if (obj.protectWords.length > MAX_PROTECT_WORDS_PER_LAYER) {
    errors.push(`protectWords exceeds maxItems (${MAX_PROTECT_WORDS_PER_LAYER}).`);
  } else {
    obj.protectWords.forEach((w, idx) => {
      if (typeof w !== 'string' || w.length < 1 || w.length > 48 || !PROTECT_WORD_RE.test(w)) {
        errors.push(
          `protectWords[${idx}] must be a build-time-expanded lowercase surface form (no spaces, wildcards, uppercase, or regexes).`,
        );
      } else {
        protectWords.push(w);
      }
    });
  }

  const demoteEdits: EnglishProfileDemoteEdit[] = [];
  if (!Array.isArray(obj.demoteEdits)) {
    errors.push('demoteEdits must be an array.');
  } else if (obj.demoteEdits.length > MAX_DEMOTE_EDITS_PER_LAYER) {
    errors.push(`demoteEdits exceeds maxItems (${MAX_DEMOTE_EDITS_PER_LAYER}).`);
  } else {
    obj.demoteEdits.forEach((item, idx) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        errors.push(`demoteEdits[${idx}] must be an object.`);
        return;
      }
      const d = item as Record<string, unknown>;
      checkNoExtraKeys(d, ALLOWED_DEMOTE_KEYS, `demoteEdits[${idx}]`, errors);
      if (typeof d.kind !== 'string' || !VALID_DEMOTE_KINDS.has(d.kind as SuggestionActionKind)) {
        errors.push(`demoteEdits[${idx}].kind must be "replace", "insert_after", or "remove".`);
      }
      if (typeof d.from !== 'string' || d.from.trim().length < 1 || d.from.length > 80) {
        errors.push(`demoteEdits[${idx}].from must be a non-empty string <= 80 chars.`);
      }
      if (typeof d.to !== 'string' || d.to.length > 80) {
        errors.push(`demoteEdits[${idx}].to must be a string <= 80 chars.`);
      }
      const validRules: string[] = [];
      if (!Array.isArray(d.rules) || d.rules.length < 1 || d.rules.length > 16) {
        errors.push(`demoteEdits[${idx}].rules must be a non-empty array (1..16 explicit ruleIds).`);
      } else {
        d.rules.forEach((r, rIdx) => {
          if (typeof r !== 'string' || !RULE_ID_SYNTAX_RE.test(r) || !knownRules.has(r)) {
            errors.push(
              `demoteEdits[${idx}].rules[${rIdx}] ("${String(r)}") is not a known explicit engine ruleId (wildcards and unknown IDs fail closed).`,
            );
          } else {
            validRules.push(r);
          }
        });
      }
      if (d.note !== undefined && (typeof d.note !== 'string' || d.note.length > 280)) {
        errors.push(`demoteEdits[${idx}].note must be a string <= 280 chars.`);
      }
      if (
        typeof d.kind === 'string' &&
        typeof d.from === 'string' &&
        typeof d.to === 'string' &&
        validRules.length > 0
      ) {
        demoteEdits.push({
          kind: d.kind as SuggestionActionKind,
          from: d.from,
          to: d.to,
          rules: validRules,
          ...(typeof d.note === 'string' && d.note.trim() ? { note: d.note.trim() } : {}),
        });
      }
    });
  }

  const suppressRules: EnglishProfileSuppressRule[] = [];
  if (!Array.isArray(obj.suppressRules)) {
    errors.push('suppressRules must be an array.');
  } else if (obj.suppressRules.length > MAX_SUPPRESS_RULES_PER_LAYER) {
    errors.push(`suppressRules exceeds maxItems (${MAX_SUPPRESS_RULES_PER_LAYER}).`);
  } else {
    obj.suppressRules.forEach((item, idx) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        errors.push(`suppressRules[${idx}] must be an object.`);
        return;
      }
      const s = item as Record<string, unknown>;
      checkNoExtraKeys(s, ALLOWED_SUPPRESS_KEYS, `suppressRules[${idx}]`, errors);
      if (
        typeof s.ruleId !== 'string' ||
        !RULE_ID_SYNTAX_RE.test(s.ruleId) ||
        !knownRules.has(s.ruleId)
      ) {
        errors.push(
          `suppressRules[${idx}].ruleId ("${String(s.ruleId)}") is not a known explicit engine ruleId.`,
        );
      }
      if (
        typeof s.when !== 'string' ||
        !VALID_SUPPRESS_PREDICATES.has(s.when as ProfileSuppressPredicate)
      ) {
        errors.push(
          `suppressRules[${idx}].when ("${String(s.when)}") is not an implemented v1 predicate.`,
        );
      }
      const action = s.action === undefined ? 'suppress' : s.action;
      if (action !== 'suppress' && action !== 'demote') {
        errors.push(`suppressRules[${idx}].action must be "suppress" or "demote".`);
      }
      if (s.note !== undefined && (typeof s.note !== 'string' || s.note.length > 280)) {
        errors.push(`suppressRules[${idx}].note must be a string <= 280 chars.`);
      }
      if (
        typeof s.ruleId === 'string' &&
        typeof s.when === 'string' &&
        (action === 'suppress' || action === 'demote')
      ) {
        suppressRules.push({
          ruleId: s.ruleId,
          when: s.when as ProfileSuppressPredicate,
          action,
          ...(typeof s.note === 'string' && s.note.trim() ? { note: s.note.trim() } : {}),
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
        if (typeof sObj.name !== 'string' || sObj.name.trim().length < 2 || sObj.name.length > 120) {
          errors.push(`provenance.sources[${idx}].name must be 2..120 chars.`);
        }
        if (
          typeof sObj.license !== 'string' ||
          sObj.license.trim().length < 2 ||
          sObj.license.length > 120
        ) {
          errors.push(`provenance.sources[${idx}].license must be 2..120 chars.`);
        }
        if (
          sObj.snapshot !== undefined &&
          (typeof sObj.snapshot !== 'string' ||
            sObj.snapshot.trim().length < 1 ||
            sObj.snapshot.length > 120)
        ) {
          errors.push(`provenance.sources[${idx}].snapshot must be 1..120 chars when present.`);
        }
        if (typeof sObj.name === 'string' && typeof sObj.license === 'string') {
          sources.push({
            name: sObj.name,
            license: sObj.license,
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
      } else {
        for (const [tk, tv] of Object.entries(b.thresholds as Record<string, unknown>)) {
          if (typeof tv !== 'number' && typeof tv !== 'string' && typeof tv !== 'boolean') {
            errors.push(`provenance.build.thresholds.${tk} must be primitive number/string/boolean.`);
          }
        }
      }
      if (typeof b.candidateCount !== 'number' || !Number.isInteger(b.candidateCount) || b.candidateCount < 0) {
        errors.push('provenance.build.candidateCount must be a non-negative integer.');
      }
      if (typeof b.acceptedCount !== 'number' || !Number.isInteger(b.acceptedCount) || b.acceptedCount < 0) {
        errors.push('provenance.build.acceptedCount must be a non-negative integer.');
      }
      if (typeof b.reviewedAt !== 'string' || !ISO_DATE_PREFIX_RE.test(b.reviewedAt)) {
        errors.push('provenance.build.reviewedAt must start with YYYY-MM-DD.');
      }

      if (errors.length === 0) {
        provenance = {
          sources,
          build: {
            repo: b.repo as string,
            script: b.script as string,
            labCommit: b.labCommit as string,
            engineCommit: b.engineCommit as string,
            thresholds: { ...(b.thresholds as Record<string, number | string | boolean>) },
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
    layer: {
      schemaVersion: 1,
      layerId: obj.layerId as string,
      layerVersion: obj.layerVersion as string,
      axis: obj.axis as EnglishProfileLayerAxis,
      bcp47: (obj.bcp47 as EnglishBcp47 | null | undefined) ?? null,
      era: (obj.era as EnglishEra | null | undefined) ?? null,
      genre: (obj.genre as EnglishGenre | null | undefined) ?? null,
      title: obj.title as string,
      protectWords,
      demoteEdits,
      suppressRules,
      provenance,
    },
  };
}

export function parseEnglishProfileLayerJson(
  rawJson: string,
  options: ValidateProfileLayerOptions = {},
): EnglishProfileLayer {
  const parsed: unknown = JSON.parse(rawJson);
  const res = validateEnglishProfileLayer(parsed, options);
  if (!res.valid || !res.layer) {
    throw new Error(`Invalid English profile layer: ${res.errors.join(' ')}`);
  }
  return res.layer;
}

export const EMPTY_MERGED_ENGLISH_PROFILE: MergedEnglishProfile = {
  layerIds: [],
  fingerprint: '',
  protectWords: new Set<string>(),
  demoteByRule: new Map<string, EnglishProfileDemoteEdit[]>(),
  suppressByRule: new Map<string, EnglishProfileSuppressRule[]>(),
};

/**
 * Strict union merger across ordered tolerance layers (`Q7`).
 * Because union only adds `protectWords`, `demoteEdits`, and `suppressRules`,
 * adding a layer can NEVER weaken another layer's tolerance or add a new edit.
 */
export function mergeEnglishProfileLayers(
  layers: readonly EnglishProfileLayer[] | undefined,
): MergedEnglishProfile {
  if (!layers || layers.length === 0) {
    return EMPTY_MERGED_ENGLISH_PROFILE;
  }

  const layerIds: string[] = [];
  const sigParts: string[] = [];
  const protectWords = new Set<string>();
  const demoteByRule = new Map<string, EnglishProfileDemoteEdit[]>();
  const suppressByRule = new Map<string, EnglishProfileSuppressRule[]>();

  for (const layer of layers) {
    layerIds.push(layer.layerId);
    sigParts.push(`${layer.layerId}@${layer.layerVersion}`);

    for (const w of layer.protectWords) {
      const clean = w.trim().toLowerCase().replace(/\u2019/g, "'");
      if (clean) protectWords.add(clean);
    }

    for (const d of layer.demoteEdits) {
      for (const ruleId of d.rules) {
        const list = demoteByRule.get(ruleId);
        if (list) list.push(d);
        else demoteByRule.set(ruleId, [d]);
      }
    }

    for (const s of layer.suppressRules) {
      const list = suppressByRule.get(s.ruleId);
      if (list) list.push(s);
      else suppressByRule.set(s.ruleId, [s]);
    }
  }

  return {
    layerIds,
    fingerprint: sigParts.join(','),
    protectWords,
    demoteByRule,
    suppressByRule,
  };
}

const TOKEN_CONNECTOR_CHAR_RE = /[A-Za-z0-9'\u2019-]/;

/**
 * Checks whether a document span (or its enclosing hyphenated/apostrophe-joined token,
 * such as `"to-day"`, `"'tis"`, `"o'er"`) is protected by the active merged English profile.
 * Used BOTH in `isSpanValidInDoc` (before Wave-0 healers — Guardrail 2) AND in the post-pass.
 */
export function isSpanProtectedByProfile(
  text: string,
  span: TextSpan,
  merged: MergedEnglishProfile | undefined,
): boolean {
  if (!merged || merged.protectWords.size === 0) return false;
  const direct = text
    .slice(span.start, span.end)
    .trim()
    .toLowerCase()
    .replace(/\u2019/g, "'")
    .replace(/^['-]+|['-]+$/g, (m) => (m === "'" ? "'" : ''));
  const rawLower = text.slice(span.start, span.end).trim().toLowerCase().replace(/\u2019/g, "'");
  if (merged.protectWords.has(rawLower) || (direct && merged.protectWords.has(direct))) {
    return true;
  }

  // Expand outward across contiguous letters, hyphens, and apostrophes to catch sub-spans
  // inside hyphenated or elided historical words ("to-day", "'tis", "ne'er", "shan't").
  let left = Math.max(0, span.start);
  let right = Math.min(text.length, span.end);
  while (left > 0 && TOKEN_CONNECTOR_CHAR_RE.test(text[left - 1])) left--;
  while (right < text.length && TOKEN_CONNECTOR_CHAR_RE.test(text[right])) right++;
  if (left < span.start || right > span.end) {
    const expanded = text.slice(left, right).trim().toLowerCase().replace(/\u2019/g, "'");
    if (merged.protectWords.has(expanded)) {
      return true;
    }
  }
  return false;
}

const TRADITIONAL_UNCOMMA_DISCOURSE_MARKERS = new Set([
  'thus',
  'hence',
  'therefore',
  'meanwhile',
  'indeed',
  'moreover',
  'furthermore',
  'nevertheless',
  'nonetheless',
]);

export function evaluateProfileSuppressPredicate(
  predicate: ProfileSuppressPredicate,
  text: string,
  issue: GrammarIssue,
): boolean {
  switch (predicate) {
    case 'always_in_layer':
      return true;

    case 'after_semicolon_or_colon': {
      const before = text.slice(Math.max(0, issue.span.start - 24), issue.span.start);
      return /[;:][”"'\u2019\])]?[ \t]*$/.test(before);
    }

    case 'dialogue_tag_after_quote': {
      const firstChar = issue.problemText.trim()[0] ?? '';
      if (!firstChar || firstChar !== firstChar.toLowerCase()) return false;
      const before = text.slice(Math.max(0, issue.span.start - 24), issue.span.start);
      return /[?!][”"'\u2019\])]?[ \t]+$/.test(before);
    }

    case 'verse_line_break': {
      const lineStart = text.lastIndexOf('\n', issue.span.start - 1);
      if (lineStart <= 0) return false;
      // Only horizontal whitespace between newline and the flagged token
      if (!/^[ \t]*$/.test(text.slice(lineStart + 1, issue.span.start))) return false;
      // Do not treat blank-line stanza/paragraph breaks (\n\n) as mid-sentence verse enjambment
      const prevLineEnd = text[lineStart - 1] === '\r' ? lineStart - 1 : lineStart;
      const prevNewline = text.lastIndexOf('\n', prevLineEnd - 1);
      const prevLine = text.slice(prevNewline + 1, prevLineEnd).trim();
      if (!prevLine || prevLine.length > 68) return false;
      return !/[.!?][”"'\u2019\])]*$/.test(prevLine);
    }

    case 'discourse_marker_no_comma': {
      const clean = issue.problemText.trim().toLowerCase().replace(/,+$/, '');
      return TRADITIONAL_UNCOMMA_DISCOURSE_MARKERS.has(clean);
    }

    default:
      return false;
  }
}

function demoteIssueWithNote(issue: GrammarIssue, note?: string): GrammarIssue {
  const demotedCategory: GrammarIssue['category'] =
    issue.category === 'clarity' ? 'clarity' : 'style';
  const lesson = note
    ? {
        ...issue.lesson,
        summary: note,
        whyItMatters:
          'Active English Profile preserves valid historical, regional, or genre conventions out of 1-click bulk fixes while keeping hover notes available.',
      }
    : issue.lesson;

  return {
    ...issue,
    category: demotedCategory,
    severity: 'suggestion',
    // Guardrail 1: MUST clear BOTH safeForBulkFix AND safeForSpellingFix!
    safeForBulkFix: false,
    safeForSpellingFix: false,
    lesson,
  };
}

/**
 * Unified deterministic tolerance post-pass (`Guardrail 1` & `Guardrail 2`).
 *
 * Runs AFTER Harper WASM, Wave-0 TS healers, Waves 1–3 spelling solver, `detectMergedWords`,
 * `runContextGrammarRules`, AND inside `filterIssuesByContext` for Tiers 1–3.
 * Never mutates input issue references (safe for paragraph LRU caches) and never adds edits.
 */
export function applyEnglishProfileToIssues(
  issues: readonly GrammarIssue[],
  originalText: string,
  merged: MergedEnglishProfile | undefined,
): GrammarIssue[] {
  if (!merged || merged.layerIds.length === 0 || issues.length === 0) {
    return issues as GrammarIssue[];
  }

  const out: GrammarIssue[] = [];

  for (const issue of issues) {
    // 1. protectWords check (protects spelling/typo/casing/split lints touching protected surface tokens)
    const isWordLevelRule =
      issue.category === 'spelling' ||
      issue.lintKind === 'Spelling' ||
      issue.lintKind === 'Typo' ||
      issue.ruleId === 'OrthographicConsistency' ||
      issue.ruleId === 'AccidentalWordSplit' ||
      issue.ruleId === 'SpaceShiftBoundary' ||
      issue.ruleId === 'MergedWordSplit' ||
      issue.ruleId === 'CompoundNouns' ||
      issue.ruleId === 'SplitWords';

    if (isWordLevelRule && isSpanProtectedByProfile(originalText, issue.span, merged)) {
      continue;
    }

    let current = issue;

    // 2. suppressRules check (closed-enum predicates, action: 'suppress' | 'demote')
    const suppressEntries = merged.suppressByRule.get(current.ruleId);
    if (suppressEntries && suppressEntries.length > 0) {
      let suppressed = false;
      let demoteNote: string | undefined;
      let shouldDemote = false;
      for (const entry of suppressEntries) {
        if (evaluateProfileSuppressPredicate(entry.when, originalText, current)) {
          if ((entry.action ?? 'suppress') === 'suppress') {
            suppressed = true;
            break;
          }
          shouldDemote = true;
          if (entry.note && !demoteNote) demoteNote = entry.note;
        }
      }
      if (suppressed) continue;
      if (shouldDemote) {
        current = demoteIssueWithNote(current, demoteNote);
      }
    }

    // 3. demoteEdits check (case-insensitive match against problemText & suggestions[0], never promoting suggestions[1])
    const demoteEntries = merged.demoteByRule.get(current.ruleId);
    if (demoteEntries && demoteEntries.length > 0 && current.suggestions.length > 0) {
      const top = current.suggestions[0];
      const fromNorm = current.problemText.trim().toLowerCase().replace(/\u2019/g, "'");
      const toNorm = (top.replacementText ?? '').trim().toLowerCase().replace(/\u2019/g, "'");
      for (const entry of demoteEntries) {
        if (
          top.kind === entry.kind &&
          fromNorm === entry.from.trim().toLowerCase().replace(/\u2019/g, "'") &&
          toNorm === entry.to.trim().toLowerCase().replace(/\u2019/g, "'")
        ) {
          current = demoteIssueWithNote(current, entry.note);
          break;
        }
      }
    }

    out.push(current);
  }

  return out;
}
