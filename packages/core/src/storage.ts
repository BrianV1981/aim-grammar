import { getDefaultProviderConfig, getEngineCapabilities, isLocalOnlyAIProvider } from './ai.js';
import {
  BUILTIN_ENGLISH_PROFILE_LAYER_IDS,
  BUILTIN_ENGLISH_PROFILE_LAYER_ORDER,
  VALID_ENGLISH_ERAS,
  VALID_ENGLISH_PRESETS,
  inferEnglishProfilePreset,
  normalizeEnglishGenres,
} from './profiles.js';
import { getDefaultSystemOneConfig, isLocalOnlySystemOneProvider } from './systemOne.js';
import type {
  AIProviderType,
  AimStyleCartridge,
  BuiltinEnglishProfileLayerId,
  CheckMode,
  ColorTheme,
  ColorThemeSpec,
  ContentScriptSettings,
  EnglishDialect,
  EnglishEra,
  EnglishGenre,
  EnglishProfilePresetId,
  FloatingBarPosition,
  HudDensity,
  IssueCategory,
  IssueReportEntry,
  LexiconPackId,
  MistakeLedger,
  MultilingualOptInId,
  PersonalMissEntry,
  PersonalTypoProfile,
  ReadingCompanionDensity,
  SavedVocabularyEntry,
  SiteEnglishProfileOverride,
  SiteFilterMode,
  SiteLanguagePreference,
  SnippetEntry,
  SystemOneProviderType,
  UserSettings,
  VoiceDnaProfile,
  WritingRegister,
} from './types.js';
import { DEFAULT_SNIPPETS } from './snippets.js';
import { createEmptyLedger } from './tutor.js';
import { createDefaultVoiceDna } from './voiceDna.js';

export const COLOR_THEMES: readonly ColorThemeSpec[] = [
  {
    id: 'emerald',
    name: 'Emerald Matrix',
    tagline: 'Obsidian black with neon emerald (AIM default)',
    bg: '#050505',
    accent: '#00ffa3',
    secondary: '#00b8ff',
    isLight: false,
  },
  {
    id: 'oled',
    name: 'Pure OLED Black',
    tagline: 'True #000000 contrast with crisp emerald glow',
    bg: '#000000',
    accent: '#00ffa3',
    secondary: '#00b8ff',
    isLight: false,
  },
  {
    id: 'light',
    name: 'Daylight Crisp',
    tagline: 'Clean bright surface for daylight workspaces',
    bg: '#f8fafc',
    accent: '#047857',
    secondary: '#0369a1',
    isLight: true,
  },
  {
    id: 'navy',
    name: 'Classic AIM Navy',
    tagline: 'Tactical deep navy with command orange accents',
    bg: '#050a14',
    accent: '#ff5722',
    secondary: '#38bdf8',
    isLight: false,
  },
  {
    id: 'cyber',
    name: 'Cyber Amethyst',
    tagline: 'Midnight violet with neon amethyst & cyan',
    bg: '#07050f',
    accent: '#a855f7',
    secondary: '#22d3ee',
    isLight: false,
  },
  {
    id: 'amber',
    name: 'Tactical Amber',
    tagline: 'Phosphor obsidian with warm terminal gold',
    bg: '#090704',
    accent: '#f59e0b',
    secondary: '#38bdf8',
    isLight: false,
  },
] as const;

const VALID_MODES = new Set<CheckMode>(['fast', 'tutor']);
const VALID_BAR_POSITIONS = new Set<FloatingBarPosition>([
  'inside_br',
  'auto',
  'bottom',
  'bottom_left',
  'above',
  'above_left',
  'corner_br',
  'corner_bl',
]);
const VALID_HUD_DENSITIES = new Set<HudDensity>(['badge', 'standard', 'compact', 'stealth']);
const VALID_ISSUE_CATEGORIES = new Set<IssueCategory>([
  'spelling',
  'grammar',
  'punctuation',
  'style',
  'clarity',
]);

export const HUD_SCALE_MIN = 75;
export const HUD_SCALE_MAX = 110;
export const HUD_OPACITY_MIN = 15;
export const HUD_OPACITY_MAX = 100;

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, Math.round(val)));
}
const VALID_LEXICON_PACKS = new Set<LexiconPackId>([
  'internet_slang',
  'gaming',
  'dev_ai',
  'finance_crypto',
  'trades_ops',
]);
const VALID_REGISTERS = new Set<WritingRegister>([
  'casual',
  'neutral',
  'professional',
  'technical',
]);
const VALID_THEMES = new Set<ColorTheme>(COLOR_THEMES.map((t) => t.id));
const VALID_DIALECTS = new Set<EnglishDialect>([
  'American',
  'British',
  'Australian',
  'Canadian',
  'Indian',
]);
const VALID_OPT_IN_LANGS = new Set<MultilingualOptInId>(['es', 'fr', 'de']);
const VALID_READING_DENSITIES = new Set<ReadingCompanionDensity>(['off', 'few', 'medium', 'many']);
const VALID_VOCAB_ERAS = new Set<SavedVocabularyEntry['era']>(['19th', '18th', 'early_modern']);
const VALID_VOCAB_POS = new Set<SavedVocabularyEntry['pos']>([
  'noun',
  'verb',
  'adj',
  'adv',
  'prep',
  'conj',
  'pron',
  'interj',
]);
const VALID_SITE_LANGS = new Set<SiteLanguagePreference>(['auto', 'en', 'es', 'fr', 'de']);
const VALID_SITE_MODES = new Set<SiteFilterMode>(['blocklist', 'allowlist']);
const VALID_PROVIDERS = new Set<AIProviderType>([
  'local_browser',
  'chrome_builtin',
  'llama_cpp',
  'lm_studio',
  'none',
  'ollama',
  'openai_compatible',
  'gemini',
  'anthropic',
]);
const VALID_SYSTEM_ONE_PROVIDERS = new Set<SystemOneProviderType>([
  'none',
  'llama_cpp_decisions',
  'logprobs_decisions',
  'ollama_systemone',
  'openrouter_decisions',
  'custom_decisions',
]);

export const DEFAULT_SETTINGS: UserSettings = {
  enabled: true,
  mode: 'fast',
  theme: 'emerald',
  dialect: 'American',
  englishEra: 'modern',
  englishGenres: [],
  englishPreset: 'modern_us',
  siteProfiles: {},
  readingCompanionDensity: 'off',
  readingCompanionPageHighlighter: false,
  readingCompanionSites: {},
  vocabularyBank: [],
  enabledLanguages: [],
  siteLanguages: {},
  offlineOnly: false,
  examSafeMode: false,
  autoContextAI: false,
  syntaxMasking: true,
  showFloatingBadge: true,
  floatingBarPosition: 'inside_br',
  siteBarPositions: {},
  hudDensity: 'badge',
  hudScale: 100,
  hudIdleOpacity: 100,
  hudTransparentBg: false,
  quietMode: false,
  autoSkipCompactInputs: true,
  enabledLexiconPacks: ['internet_slang', 'dev_ai'],
  codeSwitchingShield: true,
  siteRegisters: {},
  liveSlangLookup: false,
  slangSfwFilter: true,
  antiAiSlop: true,
  showToneRadar: true,
  doubleClickThesaurus: true,
  voiceDna: createDefaultVoiceDna(),
  snippets: DEFAULT_SNIPPETS.map((s) => ({ ...s })),
  styleCartridges: [],
  siteFilterMode: 'blocklist',
  blockedDomains: [],
  allowedDomains: [],
  personalDictionary: [],
  personalReplacements: {},
  suggestionBoosts: {},
  missLog: [],
  issueReports: [],
  disabledRules: [],
  ai: getDefaultProviderConfig('local_browser'),
  systemOne: getDefaultSystemOneConfig('none'),
};

export function normalizeDomain(hostOrUrl: string): string {
  const raw = hostOrUrl.trim().toLowerCase();
  if (!raw) return '';
  try {
    const parsed = raw.includes('://') ? new URL(raw) : new URL(`https://${raw}`);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return raw.replace(/^www\./, '').split('/')[0];
  }
}

export function isDomainEnabled(hostname: string, settings: Pick<UserSettings, 'enabled' | 'siteFilterMode' | 'allowedDomains' | 'blockedDomains'>): boolean {
  if (!settings.enabled) return false;
  const host = normalizeDomain(hostname);
  if (!host) return false;

  const matches = (list: string[]) =>
    list.some((entry) => {
      const domain = normalizeDomain(entry);
      return domain !== '' && (host === domain || host.endsWith(`.${domain}`));
    });

  if (settings.siteFilterMode === 'allowlist') {
    return matches(settings.allowedDomains);
  }
  return !matches(settings.blockedDomains);
}

function sanitizeStringArray(val: unknown, fallback: string[]): string[] {
  if (!Array.isArray(val)) return [...fallback];
  return val.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter(Boolean);
}

function sanitizeLexiconPacks(val: unknown, fallback: LexiconPackId[]): LexiconPackId[] {
  if (!Array.isArray(val)) return [...fallback];
  const seen = new Set<LexiconPackId>();
  for (const item of val) {
    if (typeof item === 'string' && VALID_LEXICON_PACKS.has(item as LexiconPackId)) {
      seen.add(item as LexiconPackId);
    }
  }
  return Array.from(seen);
}

function sanitizeSnippets(val: unknown): SnippetEntry[] {
  if (!Array.isArray(val)) return DEFAULT_SNIPPETS.map((s) => ({ ...s }));
  const out: SnippetEntry[] = [];
  for (const item of val) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Partial<SnippetEntry>;
    const trigger = typeof s.trigger === 'string' ? s.trigger.trim() : '';
    const body = typeof s.body === 'string' ? s.body : '';
    if (trigger.length < 2 || !body) continue;
    out.push({
      id: typeof s.id === 'string' && s.id.trim() ? s.id.trim() : `snip-${out.length + 1}`,
      trigger,
      body,
      description: typeof s.description === 'string' ? s.description.trim() : undefined,
      enabled: typeof s.enabled === 'boolean' ? s.enabled : true,
    });
  }
  return out;
}

function sanitizeCartridges(val: unknown): AimStyleCartridge[] {
  if (!Array.isArray(val)) return [];
  const out: AimStyleCartridge[] = [];
  for (const item of val) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Partial<AimStyleCartridge>;
    if (c.version !== 1 || typeof c.name !== 'string' || !c.name.trim()) continue;
    out.push({
      version: 1,
      id: typeof c.id === 'string' && c.id.trim() ? c.id.trim() : `pack-${out.length + 1}`,
      name: c.name.trim(),
      author: (typeof c.author === 'string' ? c.author.trim() : 'Local').slice(0, 80),
      description: (typeof c.description === 'string' ? c.description.trim() : '').slice(0, 280),
      enabled: typeof c.enabled === 'boolean' ? c.enabled : true,
      dictionaryWords: sanitizeStringArray(c.dictionaryWords, []).slice(0, 500),
      exactCasingTerms: sanitizeStringArray(c.exactCasingTerms, []).slice(0, 200),
      termReplacements: Array.isArray(c.termReplacements)
        ? c.termReplacements
            .filter(
              (r): r is { from: string; to: string; reason?: string } =>
                Boolean(r) &&
                typeof r === 'object' &&
                typeof r.from === 'string' &&
                typeof r.to === 'string' &&
                r.from.trim().length >= 2 &&
                r.to.trim().length > 0,
            )
            .slice(0, 200)
            .map((r) => ({
              from: r.from.trim().slice(0, 80),
              to: r.to.trim().slice(0, 80),
              reason: typeof r.reason === 'string' ? r.reason.trim().slice(0, 180) : undefined,
            }))
        : [],
      ...(Array.isArray(c.macros)
        ? {
            macros: c.macros
              .filter(
                (m): m is { trigger: string; body: string; description?: string } =>
                  Boolean(m) &&
                  typeof m === 'object' &&
                  typeof m.trigger === 'string' &&
                  typeof m.body === 'string' &&
                  m.trigger.trim().length >= 2 &&
                  m.body.length > 0,
              )
              .slice(0, 200)
              .map((m) => ({
                trigger: m.trigger.trim().slice(0, 40),
                body: m.body.slice(0, 2000),
                ...(typeof m.description === 'string' && m.description.trim()
                  ? { description: m.description.trim().slice(0, 180) }
                  : {}),
              }))
              .filter((m) => m.trigger.length >= 2 && m.body.length > 0),
          }
        : {}),
      ...(Array.isArray(c.profileLayers)
        ? (() => {
            const validIds = new Set<BuiltinEnglishProfileLayerId>();
            for (const id of c.profileLayers) {
              if (typeof id === 'string' && BUILTIN_ENGLISH_PROFILE_LAYER_IDS.has(id)) {
                validIds.add(id as BuiltinEnglishProfileLayerId);
              }
            }
            return validIds.size > 0
              ? {
                  profileLayers: BUILTIN_ENGLISH_PROFILE_LAYER_ORDER.filter((id) =>
                    validIds.has(id),
                  ),
                }
              : {};
          })()
        : {}),
    });
  }
  return out;
}

function sanitizeVoiceDna(val: unknown): VoiceDnaProfile {
  const def = createDefaultVoiceDna();
  if (!val || typeof val !== 'object') return def;
  const v = val as Partial<VoiceDnaProfile>;
  return {
    samplesAnalyzed:
      typeof v.samplesAnalyzed === 'number' && v.samplesAnalyzed >= 0
        ? Math.floor(v.samplesAnalyzed)
        : def.samplesAnalyzed,
    avgSentenceWords:
      typeof v.avgSentenceWords === 'number' && v.avgSentenceWords > 0
        ? v.avgSentenceWords
        : def.avgSentenceWords,
    contractionRatio:
      typeof v.contractionRatio === 'number' && v.contractionRatio >= 0 && v.contractionRatio <= 1
        ? v.contractionRatio
        : def.contractionRatio,
    exclamationRate:
      typeof v.exclamationRate === 'number' && v.exclamationRate >= 0 && v.exclamationRate <= 1
        ? v.exclamationRate
        : def.exclamationRate,
    formalityScore:
      typeof v.formalityScore === 'number' && v.formalityScore >= 0 && v.formalityScore <= 1
        ? v.formalityScore
        : def.formalityScore,
    burstinessScore:
      typeof v.burstinessScore === 'number' && v.burstinessScore >= 0 && v.burstinessScore <= 100
        ? Math.round(v.burstinessScore)
        : def.burstinessScore,
    styleTag: typeof v.styleTag === 'string' && v.styleTag.trim() ? v.styleTag.trim() : def.styleTag,
  };
}

const UNSAFE_PROTOTYPE_KEYS = new Set([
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
 * Guards plain-object dictionary/boost maps against Object.prototype collisions
 * and prototype-pollution payloads ("__proto__", "constructor", "prototype", "toString").
 */
export function isUnsafePrototypeKey(key: string): boolean {
  return UNSAFE_PROTOTYPE_KEYS.has(key.trim().toLowerCase());
}

function sanitizeSiteRegisters(val: unknown): Record<string, WritingRegister> {
  if (!val || typeof val !== 'object') return {};
  const out: Record<string, WritingRegister> = {};
  let count = 0;
  for (const [key, reg] of Object.entries(val as Record<string, unknown>)) {
    if (count >= 500) break;
    if (isUnsafePrototypeKey(key)) continue;
    const domain = normalizeDomain(key);
    if (
      domain &&
      !isUnsafePrototypeKey(domain) &&
      typeof reg === 'string' &&
      VALID_REGISTERS.has(reg as WritingRegister)
    ) {
      out[domain] = reg as WritingRegister;
      count++;
    }
  }
  return out;
}

function sanitizeEnabledLanguages(val: unknown): MultilingualOptInId[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<MultilingualOptInId>();
  for (const item of val) {
    if (typeof item === 'string' && VALID_OPT_IN_LANGS.has(item as MultilingualOptInId)) {
      seen.add(item as MultilingualOptInId);
    }
  }
  return Array.from(seen);
}

function sanitizeEnglishGenres(val: unknown): EnglishGenre[] {
  if (!Array.isArray(val)) return [];
  return normalizeEnglishGenres(val.filter((g): g is EnglishGenre => typeof g === 'string'));
}

function sanitizeSiteProfiles(val: unknown): Record<string, SiteEnglishProfileOverride> {
  if (!val || typeof val !== 'object') return {};
  const out: Record<string, SiteEnglishProfileOverride> = {};
  let count = 0;
  for (const [key, raw] of Object.entries(val as Record<string, unknown>)) {
    if (count >= 500) break;
    if (isUnsafePrototypeKey(key)) continue;
    const domain = normalizeDomain(key);
    if (!domain || isUnsafePrototypeKey(domain) || !raw || typeof raw !== 'object') continue;
    const entry = raw as Partial<SiteEnglishProfileOverride>;
    const dialect =
      typeof entry.dialect === 'string' && VALID_DIALECTS.has(entry.dialect as EnglishDialect)
        ? (entry.dialect as EnglishDialect)
        : undefined;
    const era: EnglishEra =
      typeof entry.era === 'string' && VALID_ENGLISH_ERAS.has(entry.era as EnglishEra)
        ? (entry.era as EnglishEra)
        : 'modern';
    const genres = sanitizeEnglishGenres(entry.genres);
    out[domain] = dialect ? { dialect, era, genres } : { era, genres };
    count++;
  }
  return out;
}

function sanitizeReadingCompanionSites(val: unknown): Record<string, boolean> {
  if (!val || typeof val !== 'object') return {};
  const out: Record<string, boolean> = {};
  let count = 0;
  for (const [key, enabled] of Object.entries(val as Record<string, unknown>)) {
    if (count >= 500) break;
    if (isUnsafePrototypeKey(key) || typeof enabled !== 'boolean') continue;
    const domain = normalizeDomain(key);
    if (!domain || isUnsafePrototypeKey(domain)) continue;
    out[domain] = enabled;
    count++;
  }
  return out;
}

function sanitizeVocabularyBank(val: unknown): SavedVocabularyEntry[] {
  if (!Array.isArray(val)) return [];
  const out: SavedVocabularyEntry[] = [];
  const seen = new Set<string>();
  for (const item of val) {
    if (out.length >= 2000) break;
    if (!item || typeof item !== 'object') continue;
    const v = item as Partial<SavedVocabularyEntry>;
    const word =
      typeof v.word === 'string' ? v.word.trim().toLowerCase().replace(/\u2019/g, "'") : '';
    if (!word || word.length > 40 || !/^[a-z'-]+$/.test(word) || isUnsafePrototypeKey(word)) {
      continue;
    }
    if (seen.has(word)) continue;
    const gloss = typeof v.gloss === 'string' ? v.gloss.replace(/[\r\n]+/g, ' ').trim() : '';
    if (gloss.length < 2) continue;
    seen.add(word);
    const pos: SavedVocabularyEntry['pos'] =
      typeof v.pos === 'string' && VALID_VOCAB_POS.has(v.pos as SavedVocabularyEntry['pos'])
        ? (v.pos as SavedVocabularyEntry['pos'])
        : 'noun';
    const era: SavedVocabularyEntry['era'] =
      typeof v.era === 'string' && VALID_VOCAB_ERAS.has(v.era as SavedVocabularyEntry['era'])
        ? (v.era as SavedVocabularyEntry['era'])
        : '18th';
    out.push({
      word,
      ...(typeof v.surfaceWord === 'string' && v.surfaceWord.trim()
        ? { surfaceWord: v.surfaceWord.trim().slice(0, 48) }
        : {}),
      pos,
      gloss: gloss.slice(0, 220),
      synonyms: Array.isArray(v.synonyms)
        ? v.synonyms
            .filter((s): s is string => typeof s === 'string')
            .map((s) => s.trim().slice(0, 40))
            .filter(Boolean)
            .slice(0, 6)
        : [],
      era,
      eraNote:
        typeof v.eraNote === 'string' && v.eraNote.trim()
          ? v.eraNote.replace(/[\r\n]+/g, ' ').trim().slice(0, 140)
          : `Common in ${era} literature`,
      ...(typeof v.contextSnippet === 'string' && v.contextSnippet.trim()
        ? { contextSnippet: v.contextSnippet.replace(/[\r\n]+/g, ' ').trim().slice(0, 200) }
        : {}),
      ...(typeof v.sourceHost === 'string' && v.sourceHost.trim()
        ? { sourceHost: normalizeDomain(v.sourceHost).slice(0, 120) }
        : {}),
      savedAt:
        typeof v.savedAt === 'number' && Number.isFinite(v.savedAt) ? v.savedAt : Date.now(),
      reviewCount:
        typeof v.reviewCount === 'number' && Number.isFinite(v.reviewCount) && v.reviewCount >= 1
          ? Math.floor(v.reviewCount)
          : 1,
    });
  }
  return out;
}

function sanitizeSiteLanguages(val: unknown): Record<string, SiteLanguagePreference> {
  if (!val || typeof val !== 'object') return {};
  const out: Record<string, SiteLanguagePreference> = {};
  let count = 0;
  for (const [key, lang] of Object.entries(val as Record<string, unknown>)) {
    if (count >= 500) break;
    if (isUnsafePrototypeKey(key)) continue;
    const domain = normalizeDomain(key);
    if (
      domain &&
      !isUnsafePrototypeKey(domain) &&
      typeof lang === 'string' &&
      VALID_SITE_LANGS.has(lang as SiteLanguagePreference)
    ) {
      out[domain] = lang as SiteLanguagePreference;
      count++;
    }
  }
  return out;
}

function sanitizePersonalReplacements(val: unknown): Record<string, string> {
  if (!val || typeof val !== 'object') return {};
  const out: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (count >= 1000) break;
    if (typeof v !== 'string') continue;
    const key = k.trim().toLowerCase();
    const fix = v.trim();
    if (key.length < 1 || key.length > 64 || fix.length < 1 || fix.length > 96) continue;
    if (isUnsafePrototypeKey(key) || isUnsafePrototypeKey(fix)) continue;
    if (key === fix.toLowerCase()) continue;
    out[key] = fix;
    count++;
  }
  return out;
}

function sanitizeSuggestionBoosts(val: unknown): Record<string, Record<string, number>> {
  if (!val || typeof val !== 'object') return {};
  const out: Record<string, Record<string, number>> = {};
  let keys = 0;
  for (const [k, inner] of Object.entries(val as Record<string, unknown>)) {
    if (keys >= 1000) break;
    const key = k.trim().toLowerCase();
    if (!key || key.length > 64 || isUnsafePrototypeKey(key) || !inner || typeof inner !== 'object') {
      continue;
    }
    const map: Record<string, number> = {};
    let entries = 0;
    for (const [cand, weight] of Object.entries(inner as Record<string, unknown>)) {
      if (entries >= 10) break;
      const cKey = cand.trim().toLowerCase();
      if (!cKey || cKey.length > 96 || isUnsafePrototypeKey(cKey)) continue;
      if (typeof weight === 'number' && Number.isFinite(weight) && weight > 0) {
        map[cKey] = Math.min(20, Math.round(weight));
        entries++;
      }
    }
    if (entries > 0) {
      out[key] = map;
      keys++;
    }
  }
  return out;
}

function sanitizeMissLog(val: unknown): PersonalMissEntry[] {
  if (!Array.isArray(val)) return [];
  const validActions = new Set(['custom_fix', 'keep_word', 'pick_alt']);
  const out: PersonalMissEntry[] = [];
  for (const item of val) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Partial<PersonalMissEntry>;
    if (typeof e.problemText !== 'string' || !e.problemText.trim()) continue;
    if (typeof e.action !== 'string' || !validActions.has(e.action)) continue;
    out.push({
      problemText: e.problemText.trim().slice(0, 64),
      suggestedTop: typeof e.suggestedTop === 'string' ? e.suggestedTop.trim().slice(0, 96) : '',
      userFix: typeof e.userFix === 'string' ? e.userFix.trim().slice(0, 96) : '',
      action: e.action as PersonalMissEntry['action'],
      contextSnippet:
        typeof e.contextSnippet === 'string' ? e.contextSnippet.trim().slice(0, 140) : '',
      timestamp:
        typeof e.timestamp === 'number' && Number.isFinite(e.timestamp) ? e.timestamp : Date.now(),
    });
  }
  return out.slice(-200);
}

function sanitizeSiteBarPositions(val: unknown): Record<string, FloatingBarPosition> {
  if (!val || typeof val !== 'object') return {};
  const out: Record<string, FloatingBarPosition> = {};
  let count = 0;
  for (const [key, pos] of Object.entries(val as Record<string, unknown>)) {
    if (count >= 500) break;
    const domain = normalizeDomain(key);
    if (
      domain &&
      !isUnsafePrototypeKey(domain) &&
      typeof pos === 'string' &&
      VALID_BAR_POSITIONS.has(pos as FloatingBarPosition)
    ) {
      out[domain] = pos as FloatingBarPosition;
      count++;
    }
  }
  return out;
}

function sanitizeIssueReports(val: unknown): IssueReportEntry[] {
  if (!Array.isArray(val)) return [];
  const out: IssueReportEntry[] = [];
  for (const item of val) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Partial<IssueReportEntry>;
    if (typeof r.problemText !== 'string' || !r.problemText.trim()) continue;
    const category: IssueCategory =
      typeof r.category === 'string' && VALID_ISSUE_CATEGORIES.has(r.category as IssueCategory)
        ? (r.category as IssueCategory)
        : 'spelling';
    const start =
      typeof r.span?.start === 'number' && Number.isFinite(r.span.start) && r.span.start >= 0
        ? Math.floor(r.span.start)
        : 0;
    const end =
      typeof r.span?.end === 'number' && Number.isFinite(r.span.end) && r.span.end >= start
        ? Math.floor(r.span.end)
        : start + r.problemText.trim().length;
    out.push({
      id:
        typeof r.id === 'string' && r.id.trim()
          ? r.id.trim().slice(0, 64)
          : `rep-${out.length + 1}`,
      timestamp:
        typeof r.timestamp === 'number' && Number.isFinite(r.timestamp) ? r.timestamp : Date.now(),
      version: typeof r.version === 'string' ? r.version.trim().slice(0, 24) : '',
      hostname: typeof r.hostname === 'string' ? normalizeDomain(r.hostname).slice(0, 120) : '',
      ruleId: typeof r.ruleId === 'string' ? r.ruleId.trim().slice(0, 64) : 'Unknown',
      lintKind: typeof r.lintKind === 'string' ? r.lintKind.trim().slice(0, 48) : 'Other',
      category,
      problemText: r.problemText.trim().slice(0, 120),
      span: { start, end },
      suggestionsShown: Array.isArray(r.suggestionsShown)
        ? r.suggestionsShown
            .filter((s): s is string => typeof s === 'string')
            .map((s) => s.trim().slice(0, 80))
            .filter(Boolean)
            .slice(0, 8)
        : [],
      contextSentence:
        typeof r.contextSentence === 'string' ? r.contextSentence.trim().slice(0, 320) : '',
      expectedFix: typeof r.expectedFix === 'string' ? r.expectedFix.trim().slice(0, 160) : '',
      note: typeof r.note === 'string' ? r.note.trim().slice(0, 500) : '',
    });
  }
  return out.slice(-200);
}

function scrubReportGithubMentions(text: string): string {
  return String(text ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/(^|[^A-Za-z0-9_])@([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?)/g, '$1@\u200B$2')
    .replace(/\b([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)\b/g, '$1/\u200B$2#\u200B$3');
}

function formatReportInlineCodeSpan(text: string): string {
  const cleaned = scrubReportGithubMentions(text).replace(/[\r\n]+/g, ' ').trim();
  if (!cleaned) return '';
  let maxRun = 0;
  for (const m of cleaned.matchAll(/`+/g)) {
    if (m[0].length > maxRun) maxRun = m[0].length;
  }
  const fence = '`'.repeat(maxRun + 1);
  const pad = cleaned.startsWith('`') || cleaned.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${cleaned}${pad}${fence}`;
}

/**
 * Formats locally saved issue reports as a concise Markdown block ready to paste into an
 * engineering session or GitHub issue. Neutralizes @mentions / cross-repo refs with \u200B
 * and uses CommonMark N+1 backtick fences so untrusted text cannot break out of code spans.
 */
export function formatIssueReportsMarkdown(reports: readonly IssueReportEntry[]): string {
  if (reports.length === 0) return 'No AIM Grammar issue reports saved.';
  const lines: string[] = [
    `# AIM Grammar Issue Reports (${reports.length})`,
    '',
  ];
  reports.forEach((r, idx) => {
    const dt = new Date(r.timestamp).toISOString();
    const suggRaw = r.suggestionsShown
      .map((s) => scrubReportGithubMentions(s).replace(/[\r\n]+/g, ' ').trim())
      .filter(Boolean)
      .join(', ');
    const sugg = suggRaw || '(none)';
    const safeRule = scrubReportGithubMentions(r.ruleId).replace(/[\r\n]+/g, ' ').trim();
    const safeHost = r.hostname
      ? scrubReportGithubMentions(r.hostname).replace(/[\r\n]+/g, ' ').trim()
      : '';
    const safeProblem = formatReportInlineCodeSpan(r.problemText) || '(empty)';
    const safeContext = formatReportInlineCodeSpan(r.contextSentence) || '(empty)';
    const safeExpected = r.expectedFix ? formatReportInlineCodeSpan(r.expectedFix) : '';
    const safeNote = r.note
      ? scrubReportGithubMentions(r.note).replace(/[\r\n]+/g, ' ').trim()
      : '';
    lines.push(
      `## ${idx + 1}. ${safeProblem} (${safeRule} · ${r.category}${r.version ? ` · v${r.version}` : ''})`,
    );
    lines.push(`- **Context:** ${safeContext}`);
    lines.push(`- **Flagged Span:** \`[${r.span.start}..${r.span.end}]\` · **Suggestions shown:** ${sugg}`);
    if (safeExpected) lines.push(`- **Expected Fix:** ${safeExpected}`);
    if (safeNote) lines.push(`- **Note:** ${safeNote}`);
    lines.push(`- **Logged:** ${dt}${safeHost ? ` · ${safeHost}` : ''}`);
    lines.push('');
  });
  return lines.join('\n').trim();
}

export function mergeSettings(partial?: Partial<UserSettings> | null): UserSettings {
  if (!partial || typeof partial !== 'object') {
    return { ...DEFAULT_SETTINGS, ai: { ...DEFAULT_SETTINGS.ai } };
  }

  const provider =
    partial.ai?.provider && VALID_PROVIDERS.has(partial.ai.provider)
      ? partial.ai.provider
      : DEFAULT_SETTINGS.ai.provider;

  const resolvedDialect =
    partial.dialect && VALID_DIALECTS.has(partial.dialect)
      ? partial.dialect
      : DEFAULT_SETTINGS.dialect;
  const resolvedEra =
    partial.englishEra && VALID_ENGLISH_ERAS.has(partial.englishEra)
      ? partial.englishEra
      : DEFAULT_SETTINGS.englishEra;
  const resolvedGenres = sanitizeEnglishGenres(partial.englishGenres);
  const inferredPreset = inferEnglishProfilePreset(resolvedDialect, resolvedEra, resolvedGenres);
  const resolvedPreset: EnglishProfilePresetId =
    partial.englishPreset &&
    VALID_ENGLISH_PRESETS.has(partial.englishPreset) &&
    partial.englishPreset === inferredPreset
      ? partial.englishPreset
      : inferredPreset;

  return {
    enabled: typeof partial.enabled === 'boolean' ? partial.enabled : DEFAULT_SETTINGS.enabled,
    mode: partial.mode && VALID_MODES.has(partial.mode) ? partial.mode : DEFAULT_SETTINGS.mode,
    theme:
      partial.theme && VALID_THEMES.has(partial.theme) ? partial.theme : DEFAULT_SETTINGS.theme,
    dialect: resolvedDialect,
    englishEra: resolvedEra,
    englishGenres: resolvedGenres,
    englishPreset: resolvedPreset,
    siteProfiles: sanitizeSiteProfiles(partial.siteProfiles),
    readingCompanionDensity:
      partial.readingCompanionDensity &&
      VALID_READING_DENSITIES.has(partial.readingCompanionDensity)
        ? partial.readingCompanionDensity
        : DEFAULT_SETTINGS.readingCompanionDensity,
    readingCompanionPageHighlighter:
      typeof partial.readingCompanionPageHighlighter === 'boolean'
        ? partial.readingCompanionPageHighlighter
        : DEFAULT_SETTINGS.readingCompanionPageHighlighter,
    readingCompanionSites: sanitizeReadingCompanionSites(partial.readingCompanionSites),
    vocabularyBank: sanitizeVocabularyBank(partial.vocabularyBank),
    enabledLanguages: sanitizeEnabledLanguages(partial.enabledLanguages),
    siteLanguages: sanitizeSiteLanguages(partial.siteLanguages),
    offlineOnly:
      typeof partial.offlineOnly === 'boolean'
        ? partial.offlineOnly
        : DEFAULT_SETTINGS.offlineOnly,
    examSafeMode:
      typeof partial.examSafeMode === 'boolean'
        ? partial.examSafeMode
        : DEFAULT_SETTINGS.examSafeMode,
    autoContextAI:
      typeof partial.autoContextAI === 'boolean'
        ? partial.autoContextAI
        : DEFAULT_SETTINGS.autoContextAI,
    syntaxMasking:
      typeof partial.syntaxMasking === 'boolean'
        ? partial.syntaxMasking
        : DEFAULT_SETTINGS.syntaxMasking,
    showFloatingBadge:
      typeof partial.showFloatingBadge === 'boolean'
        ? partial.showFloatingBadge
        : DEFAULT_SETTINGS.showFloatingBadge,
    floatingBarPosition:
      partial.floatingBarPosition && VALID_BAR_POSITIONS.has(partial.floatingBarPosition)
        ? partial.floatingBarPosition
        : DEFAULT_SETTINGS.floatingBarPosition,
    siteBarPositions: sanitizeSiteBarPositions(partial.siteBarPositions),
    hudDensity:
      partial.hudDensity && VALID_HUD_DENSITIES.has(partial.hudDensity)
        ? partial.hudDensity
        : DEFAULT_SETTINGS.hudDensity,
    hudScale: clampInt(partial.hudScale, HUD_SCALE_MIN, HUD_SCALE_MAX, DEFAULT_SETTINGS.hudScale),
    hudIdleOpacity: clampInt(
      partial.hudIdleOpacity,
      HUD_OPACITY_MIN,
      HUD_OPACITY_MAX,
      DEFAULT_SETTINGS.hudIdleOpacity,
    ),
    hudTransparentBg:
      typeof partial.hudTransparentBg === 'boolean'
        ? partial.hudTransparentBg
        : DEFAULT_SETTINGS.hudTransparentBg,
    quietMode:
      typeof partial.quietMode === 'boolean' ? partial.quietMode : DEFAULT_SETTINGS.quietMode,
    autoSkipCompactInputs:
      typeof partial.autoSkipCompactInputs === 'boolean'
        ? partial.autoSkipCompactInputs
        : DEFAULT_SETTINGS.autoSkipCompactInputs,
    enabledLexiconPacks: sanitizeLexiconPacks(
      partial.enabledLexiconPacks,
      DEFAULT_SETTINGS.enabledLexiconPacks,
    ),
    codeSwitchingShield:
      typeof partial.codeSwitchingShield === 'boolean'
        ? partial.codeSwitchingShield
        : DEFAULT_SETTINGS.codeSwitchingShield,
    siteRegisters: sanitizeSiteRegisters(partial.siteRegisters),
    liveSlangLookup:
      typeof partial.liveSlangLookup === 'boolean'
        ? partial.liveSlangLookup
        : DEFAULT_SETTINGS.liveSlangLookup,
    slangSfwFilter:
      typeof partial.slangSfwFilter === 'boolean'
        ? partial.slangSfwFilter
        : DEFAULT_SETTINGS.slangSfwFilter,
    antiAiSlop:
      typeof partial.antiAiSlop === 'boolean'
        ? partial.antiAiSlop
        : DEFAULT_SETTINGS.antiAiSlop,
    showToneRadar:
      typeof partial.showToneRadar === 'boolean'
        ? partial.showToneRadar
        : DEFAULT_SETTINGS.showToneRadar,
    doubleClickThesaurus:
      typeof partial.doubleClickThesaurus === 'boolean'
        ? partial.doubleClickThesaurus
        : DEFAULT_SETTINGS.doubleClickThesaurus,
    voiceDna: sanitizeVoiceDna(partial.voiceDna),
    snippets: sanitizeSnippets(partial.snippets),
    styleCartridges: sanitizeCartridges(partial.styleCartridges),
    siteFilterMode:
      partial.siteFilterMode && VALID_SITE_MODES.has(partial.siteFilterMode)
        ? partial.siteFilterMode
        : DEFAULT_SETTINGS.siteFilterMode,
    blockedDomains: sanitizeStringArray(partial.blockedDomains, DEFAULT_SETTINGS.blockedDomains),
    allowedDomains: sanitizeStringArray(partial.allowedDomains, DEFAULT_SETTINGS.allowedDomains),
    personalDictionary: sanitizeStringArray(
      partial.personalDictionary,
      DEFAULT_SETTINGS.personalDictionary,
    ),
    personalReplacements: sanitizePersonalReplacements(partial.personalReplacements),
    suggestionBoosts: sanitizeSuggestionBoosts(partial.suggestionBoosts),
    missLog: sanitizeMissLog(partial.missLog),
    issueReports: sanitizeIssueReports(partial.issueReports),
    disabledRules: sanitizeStringArray(partial.disabledRules, DEFAULT_SETTINGS.disabledRules),
    ai: {
      provider,
      baseUrl:
        typeof partial.ai?.baseUrl === 'string'
          ? partial.ai.baseUrl
          : getDefaultProviderConfig(provider).baseUrl,
      apiKey: typeof partial.ai?.apiKey === 'string' ? partial.ai.apiKey : '',
      model:
        typeof partial.ai?.model === 'string'
          ? partial.ai.model
          : getDefaultProviderConfig(provider).model,
    },
    systemOne: (() => {
      const s1Provider: SystemOneProviderType =
        partial.systemOne?.provider &&
        VALID_SYSTEM_ONE_PROVIDERS.has(partial.systemOne.provider)
          ? partial.systemOne.provider
          : DEFAULT_SETTINGS.systemOne.provider;
      const defaults = getDefaultSystemOneConfig(s1Provider);
      const rawConf = partial.systemOne?.confidenceThreshold;
      const rawEsc = partial.systemOne?.escalationThreshold;
      return {
        provider: s1Provider,
        baseUrl:
          typeof partial.systemOne?.baseUrl === 'string'
            ? partial.systemOne.baseUrl
            : defaults.baseUrl,
        apiKey: typeof partial.systemOne?.apiKey === 'string' ? partial.systemOne.apiKey : '',
        model:
          typeof partial.systemOne?.model === 'string'
            ? partial.systemOne.model
            : defaults.model,
        confidenceThreshold:
          typeof rawConf === 'number' && Number.isFinite(rawConf)
            ? Math.min(0.95, Math.max(0.35, Number(rawConf.toFixed(2))))
            : defaults.confidenceThreshold,
        escalateToSystem2:
          typeof partial.systemOne?.escalateToSystem2 === 'boolean'
            ? partial.systemOne.escalateToSystem2
            : defaults.escalateToSystem2,
        escalationThreshold:
          typeof rawEsc === 'number' && Number.isFinite(rawEsc)
            ? Math.min(0.9, Math.max(0.1, Number(rawEsc.toFixed(2))))
            : defaults.escalationThreshold,
      };
    })(),
  };
}

/**
 * Strips secrets (apiKey, baseUrl) before sending settings to untrusted webpage content scripts.
 */
export function toContentScriptSettings(settings: UserSettings): ContentScriptSettings {
  return {
    enabled: settings.enabled,
    mode: settings.mode,
    theme: settings.theme,
    dialect: settings.dialect,
    englishEra: settings.englishEra,
    englishGenres: [...settings.englishGenres],
    englishPreset: settings.englishPreset,
    siteProfiles: Object.fromEntries(
      Object.entries(settings.siteProfiles).map(([k, v]) => [
        k,
        v.dialect
          ? { dialect: v.dialect, era: v.era, genres: [...v.genres] }
          : { era: v.era, genres: [...v.genres] },
      ]),
    ),
    readingCompanionDensity: settings.readingCompanionDensity,
    readingCompanionPageHighlighter: settings.readingCompanionPageHighlighter,
    readingCompanionSites: { ...settings.readingCompanionSites },
    savedVocabularyWords: settings.vocabularyBank.map((v) => v.word),
    enabledLanguages: [...settings.enabledLanguages],
    siteLanguages: { ...settings.siteLanguages },
    offlineOnly: settings.offlineOnly,
    examSafeMode: settings.examSafeMode,
    autoContextAI: settings.autoContextAI,
    syntaxMasking: settings.syntaxMasking,
    showFloatingBadge: settings.showFloatingBadge,
    floatingBarPosition: settings.floatingBarPosition,
    siteBarPositions: { ...settings.siteBarPositions },
    hudDensity: settings.hudDensity,
    hudScale: settings.hudScale,
    hudIdleOpacity: settings.hudIdleOpacity,
    hudTransparentBg: settings.hudTransparentBg,
    quietMode: settings.quietMode,
    autoSkipCompactInputs: settings.autoSkipCompactInputs,
    enabledLexiconPacks: [...settings.enabledLexiconPacks],
    codeSwitchingShield: settings.codeSwitchingShield,
    siteRegisters: { ...settings.siteRegisters },
    liveSlangLookup: settings.liveSlangLookup,
    slangSfwFilter: settings.slangSfwFilter,
    antiAiSlop: settings.antiAiSlop,
    showToneRadar: settings.showToneRadar,
    doubleClickThesaurus: settings.doubleClickThesaurus,
    voiceDna: { ...settings.voiceDna },
    snippets: settings.snippets.map((s) => ({ ...s })),
    styleCartridges: settings.styleCartridges.map((c) => ({ ...c })),
    siteFilterMode: settings.siteFilterMode,
    blockedDomains: [...settings.blockedDomains],
    allowedDomains: [...settings.allowedDomains],
    personalDictionary: [...settings.personalDictionary],
    personalReplacements: { ...settings.personalReplacements },
    suggestionBoosts: Object.fromEntries(
      Object.entries(settings.suggestionBoosts).map(([k, v]) => [k, { ...v }]),
    ),
    missLog: settings.missLog.slice(-200).map((m) => ({ ...m })),
    disabledRules: [...settings.disabledRules],
    ai: {
      provider: settings.ai.provider,
      model: settings.ai.model,
      capabilities: getEngineCapabilities(settings.ai),
      isLocalLoopback: isLocalOnlyAIProvider(settings.ai),
    },
    systemOne: {
      provider: settings.systemOne.provider,
      model: settings.systemOne.model,
      escalateToSystem2: settings.systemOne.escalateToSystem2,
      isLocalLoopback: isLocalOnlySystemOneProvider(settings.systemOne),
    },
  };
}

export interface PortableUserBackup {
  version: 1;
  exportedAt: string;
  settings: Omit<UserSettings, 'ai' | 'systemOne'> & {
    ai: Omit<UserSettings['ai'], 'apiKey'>;
    systemOne?: Omit<UserSettings['systemOne'], 'apiKey'>;
  };
  ledger: MistakeLedger;
}

export const GITHUB_RELEASES_PAGE = 'https://github.com/BrianV1981/aim-grammar/releases';
export const GITHUB_LATEST_RELEASE_API =
  'https://api.github.com/repos/BrianV1981/aim-grammar/releases/latest';
export const ANONYMOUS_TICKET_PORTAL_URL = 'https://aim-grammar-tickets.aim-ecosystem.workers.dev';

/**
 * Compares two semantic version strings (e.g. "v1.10.0" vs "1.9.7").
 * Returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const parse = (raw: string): [number, number, number] => {
    const clean = raw.trim().replace(/^v/i, '').split('-')[0] ?? '';
    const parts = clean.split('.').map((p) => {
      const n = Number.parseInt(p, 10);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    });
    return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
  };
  const [aMaj, aMin, aPat] = parse(a);
  const [bMaj, bMin, bPat] = parse(b);
  if (aMaj !== bMaj) return aMaj > bMaj ? 1 : -1;
  if (aMin !== bMin) return aMin > bMin ? 1 : -1;
  if (aPat !== bPat) return aPat > bPat ? 1 : -1;
  return 0;
}

/**
 * Exports settings & mistake ledger as portable JSON (redacting API keys by default).
 */
export function exportUserData(settings: UserSettings, ledger: MistakeLedger): PortableUserBackup {
  const { apiKey: _redactedAi, ...safeAi } = settings.ai;
  const { apiKey: _redactedS1, ...safeS1 } = settings.systemOne;
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: {
      ...settings,
      ai: safeAi,
      systemOne: safeS1,
    },
    ledger: ledger ?? createEmptyLedger(),
  };
}

/**
 * Safely imports a PortableUserBackup JSON string, preserving existing local API keys
 * and sanitizing all enums/arrays.
 */
export function importUserData(
  rawJson: string,
  currentSettings: UserSettings,
): { settings: UserSettings; ledger: MistakeLedger } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON backup file.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup file must contain a JSON object.');
  }

  const obj = parsed as Partial<PortableUserBackup>;
  if (obj.version !== 1 || !obj.settings) {
    throw new Error('Unsupported backup format (expected version 1).');
  }

  const mergedSettings = mergeSettings({
    ...obj.settings,
    ai: {
      ...(obj.settings.ai as UserSettings['ai']),
      apiKey: currentSettings.ai.apiKey,
    },
    systemOne: obj.settings.systemOne
      ? {
          ...(obj.settings.systemOne as UserSettings['systemOne']),
          apiKey: currentSettings.systemOne.apiKey,
        }
      : currentSettings.systemOne,
  });

  const rawLedger = obj.ledger;
  const ledger: MistakeLedger =
    rawLedger && typeof rawLedger === 'object'
      ? {
          totalFixes: typeof rawLedger.totalFixes === 'number' ? rawLedger.totalFixes : 0,
          totalSpellingFixes:
            typeof rawLedger.totalSpellingFixes === 'number' ? rawLedger.totalSpellingFixes : 0,
          totalGrammarFixes:
            typeof rawLedger.totalGrammarFixes === 'number' ? rawLedger.totalGrammarFixes : 0,
          entries:
            rawLedger.entries && typeof rawLedger.entries === 'object' ? rawLedger.entries : {},
        }
      : createEmptyLedger();

  return { settings: mergedSettings, ledger };
}

/**
 * Exports only the local Personal Typo Profile (personal dictionary, custom typo->fix rules,
 * adaptive suggestion boosts, and recent miss log) — zero API keys or site URLs.
 */
export function exportPersonalTypoProfile(settings: UserSettings): PersonalTypoProfile {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    personalDictionary: [...settings.personalDictionary],
    personalReplacements: { ...settings.personalReplacements },
    suggestionBoosts: Object.fromEntries(
      Object.entries(settings.suggestionBoosts).map(([k, v]) => [k, { ...v }]),
    ),
    missLog: settings.missLog.slice(-200).map((m) => ({ ...m })),
  };
}

/**
 * Merges a locally imported PersonalTypoProfile JSON string into existing settings without
 * overwriting unrelated preferences or API keys.
 */
export function importPersonalTypoProfile(
  rawJson: string,
  currentSettings: UserSettings,
): {
  settings: UserSettings;
  addedWords: number;
  addedReplacements: number;
  addedBoosts: number;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid Personal Typo Profile JSON.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Personal Typo Profile must be a JSON object.');
  }
  const obj = parsed as Partial<PersonalTypoProfile>;
  if (obj.version !== undefined && obj.version !== 1) {
    throw new Error('Unsupported Personal Typo Profile version (expected version 1).');
  }

  const incomingWords = sanitizeStringArray(obj.personalDictionary, []);
  const incomingReplacements = sanitizePersonalReplacements(obj.personalReplacements);
  const incomingBoosts = sanitizeSuggestionBoosts(obj.suggestionBoosts);
  const incomingMisses = sanitizeMissLog(obj.missLog);

  const existingDictLower = new Set(currentSettings.personalDictionary.map((w) => w.toLowerCase()));
  const mergedDict = [...currentSettings.personalDictionary];
  let addedWords = 0;
  for (const w of incomingWords) {
    if (!existingDictLower.has(w.toLowerCase())) {
      existingDictLower.add(w.toLowerCase());
      mergedDict.push(w);
      addedWords++;
    }
  }

  const mergedReplacements = sanitizePersonalReplacements(currentSettings.personalReplacements);
  let addedReplacements = 0;
  for (const [k, v] of Object.entries(incomingReplacements)) {
    if (isUnsafePrototypeKey(k)) continue;
    if (!Object.hasOwn(mergedReplacements, k) || mergedReplacements[k] !== v) {
      mergedReplacements[k] = v;
      addedReplacements++;
    }
  }

  const mergedBoosts = sanitizeSuggestionBoosts(currentSettings.suggestionBoosts);
  let addedBoosts = 0;
  for (const [k, map] of Object.entries(incomingBoosts)) {
    if (isUnsafePrototypeKey(k)) continue;
    if (!Object.hasOwn(mergedBoosts, k)) mergedBoosts[k] = {};
    for (const [cand, weight] of Object.entries(map)) {
      if (isUnsafePrototypeKey(cand)) continue;
      const prev = Object.hasOwn(mergedBoosts[k], cand) ? mergedBoosts[k][cand] : 0;
      const next = Math.min(20, Math.max(prev, weight));
      if (next > prev) {
        mergedBoosts[k][cand] = next;
        addedBoosts++;
      }
    }
  }

  const mergedMisses = [...currentSettings.missLog, ...incomingMisses].slice(-200);

  return {
    settings: mergeSettings({
      ...currentSettings,
      personalDictionary: mergedDict,
      personalReplacements: mergedReplacements,
      suggestionBoosts: mergedBoosts,
      missLog: mergedMisses,
    }),
    addedWords,
    addedReplacements,
    addedBoosts,
  };
}
