export type CheckMode = 'fast' | 'tutor';

export type FloatingBarPosition =
  | 'inside_br'
  | 'auto'
  | 'bottom'
  | 'bottom_left'
  | 'above'
  | 'above_left'
  | 'corner_br'
  | 'corner_bl';

export type HudDensity = 'badge' | 'standard' | 'compact' | 'stealth';

export type LexiconPackId =
  | 'internet_slang'
  | 'gaming'
  | 'dev_ai'
  | 'finance_crypto'
  | 'trades_ops';

export type WritingRegister = 'casual' | 'neutral' | 'professional' | 'technical';

export interface SlangLookupResult {
  term: string;
  normalized: string;
  definition: string;
  example?: string;
  register: 'slang' | 'gaming' | 'tech' | 'idiom' | 'standard';
  professionalSwaps?: string[];
  source: 'offline_glossary' | 'urban_dictionary' | 'free_dictionary';
  sfw: boolean;
}

export interface SnippetEntry {
  id: string;
  trigger: string;
  body: string;
  description?: string;
  enabled: boolean;
}

export interface CartridgeTermRule {
  from: string;
  to: string;
  reason?: string;
}

export interface CartridgeMacroRule {
  trigger: string;
  body: string;
  description?: string;
}

export type BuiltinEnglishProfileLayerId =
  | 'dialect_en_gb'
  | 'dialect_en_ca'
  | 'dialect_en_au'
  | 'era_19th'
  | 'era_18th'
  | 'era_early_modern'
  | 'genre_verse'
  | 'genre_dialect_fiction'
  | 'genre_technical';

export interface AimStyleCartridge {
  version: 1;
  id: string;
  name: string;
  author: string;
  description: string;
  enabled: boolean;
  dictionaryWords: string[];
  exactCasingTerms: string[];
  termReplacements: CartridgeTermRule[];
  macros?: CartridgeMacroRule[];
  profileLayers?: BuiltinEnglishProfileLayerId[];
}

export interface AnonymousTypoPair {
  typo: string;
  fix: string;
  count: number;
}

export interface AnonymousTypoContribution {
  schema: 'aim-grammar-anonymous-typos-v1';
  disclaimer: string;
  pairCount: number;
  pairs: AnonymousTypoPair[];
}

export interface VoiceDnaProfile {
  samplesAnalyzed: number;
  avgSentenceWords: number;
  contractionRatio: number;
  exclamationRate: number;
  formalityScore: number;
  burstinessScore?: number;
  styleTag: string;
}

export type ColorTheme = 'emerald' | 'oled' | 'light' | 'navy' | 'cyber' | 'amber';

export interface ColorThemeSpec {
  id: ColorTheme;
  name: string;
  tagline: string;
  bg: string;
  accent: string;
  secondary: string;
  isLight: boolean;
}

export type EnglishDialect = 'American' | 'British' | 'Australian' | 'Canadian' | 'Indian';

export type EnglishBcp47 = 'en-US' | 'en-GB' | 'en-CA' | 'en-AU' | 'en-IN';
export type EnglishEra = 'modern' | '19th' | '18th' | 'early_modern';
export type EnglishGenre = 'verse' | 'dialect_fiction' | 'technical';
export type EnglishProfileLayerAxis = 'dialect' | 'era' | 'genre';
export type EnglishProfilePresetId =
  | 'modern_us'
  | 'uk_writer'
  | 'classic_texts'
  | 'fiction'
  | 'technical'
  | 'custom';

export interface EnglishProfilePresetSpec {
  id: Exclude<EnglishProfilePresetId, 'custom'>;
  label: string;
  description: string;
  /** Null preserves the user's currently selected `dialect` (`Q5`). */
  dialect: EnglishDialect | null;
  era: EnglishEra;
  genres: EnglishGenre[];
}

export interface SiteEnglishProfileOverride {
  dialect?: EnglishDialect;
  era: EnglishEra;
  genres: EnglishGenre[];
}

export type ProfileSuppressPredicate =
  | 'always_in_layer'
  | 'after_semicolon_or_colon'
  | 'dialogue_tag_after_quote'
  | 'verse_line_break'
  | 'discourse_marker_no_comma';

export interface EnglishProfileDemoteEdit {
  kind: SuggestionActionKind;
  from: string;
  to: string;
  rules: string[];
  note?: string;
}

export interface EnglishProfileSuppressRule {
  ruleId: string;
  when: ProfileSuppressPredicate;
  action?: 'suppress' | 'demote';
  note?: string;
}

export interface EnglishProfileProvenance {
  sources: Array<{
    name: string;
    snapshot?: string;
    license: string;
  }>;
  build: {
    repo: string;
    script: string;
    labCommit: string;
    engineCommit: string;
    thresholds: Record<string, number | string | boolean>;
    candidateCount: number;
    acceptedCount: number;
    reviewedAt: string;
  };
}

export interface EnglishProfileLayer {
  schemaVersion: 1;
  layerId: string;
  layerVersion: string;
  axis: EnglishProfileLayerAxis;
  bcp47: EnglishBcp47 | null;
  era: EnglishEra | null;
  genre: EnglishGenre | null;
  title: string;
  protectWords: string[];
  demoteEdits: EnglishProfileDemoteEdit[];
  suppressRules: EnglishProfileSuppressRule[];
  provenance: EnglishProfileProvenance;
}

export interface MergedEnglishProfile {
  layerIds: string[];
  fingerprint: string;
  protectWords: ReadonlySet<string>;
  demoteByRule: ReadonlyMap<string, readonly EnglishProfileDemoteEdit[]>;
  suppressByRule: ReadonlyMap<string, readonly EnglishProfileSuppressRule[]>;
}

export type ReadingCompanionDensity = 'off' | 'few' | 'medium' | 'many';
export type HistoricalGlossaryEra = '19th' | '18th' | 'early_modern';
export type HistoricalGlossaryPos =
  | 'noun'
  | 'verb'
  | 'adj'
  | 'adv'
  | 'prep'
  | 'conj'
  | 'pron'
  | 'interj';

export interface HistoricalGlossaryEntry {
  word: string;
  pos: HistoricalGlossaryPos;
  gloss: string;
  synonyms: string[];
  era: HistoricalGlossaryEra;
  ratio: number;
  tier: Exclude<ReadingCompanionDensity, 'off'>;
}

export interface HistoricalGlossaryPack {
  schemaVersion: 1;
  packId: string;
  packVersion: string;
  title: string;
  entries: HistoricalGlossaryEntry[];
  provenance: EnglishProfileProvenance;
}

export interface ReadingCompanionMatch {
  span: TextSpan;
  surfaceText: string;
  normalizedWord: string;
  entry: HistoricalGlossaryEntry;
  eraNote: string;
}

export interface SavedVocabularyEntry {
  word: string;
  surfaceWord?: string;
  pos: HistoricalGlossaryPos;
  gloss: string;
  synonyms: string[];
  era: HistoricalGlossaryEra;
  eraNote: string;
  contextSnippet?: string;
  sourceHost?: string;
  savedAt: number;
  reviewCount: number;
}

export type MultilingualOptInId = 'es' | 'fr' | 'de';
export type SiteLanguagePreference = 'auto' | 'en' | MultilingualOptInId;

export type IssueCategory = 'spelling' | 'grammar' | 'punctuation' | 'style' | 'clarity';

export type SuggestionActionKind = 'replace' | 'remove' | 'insert_after';

export interface TextSpan {
  start: number;
  end: number;
}

export interface IssueSuggestion {
  kind: SuggestionActionKind;
  replacementText: string;
  label: string;
}

export interface GrammarExample {
  wrong: string;
  right: string;
}

export interface GrammarLesson {
  ruleId: string;
  title: string;
  summary: string;
  whyItMatters: string;
  tip: string;
  examples: GrammarExample[];
}

export interface GrammarIssue {
  id: string;
  ruleId: string;
  lintKind: string;
  category: IssueCategory;
  severity: 'error' | 'warning' | 'suggestion';
  span: TextSpan;
  problemText: string;
  message: string;
  suggestions: IssueSuggestion[];
  safeForBulkFix: boolean;
  safeForSpellingFix: boolean;
  lesson: GrammarLesson;
}

export type BulkFixScope = 'spelling' | 'safe';

export interface AppliedFix {
  issueId: string;
  ruleId: string;
  category: IssueCategory;
  problemText: string;
  replacementText: string;
  originalSpan: TextSpan;
  message: string;
  lesson: GrammarLesson;
}

export interface BulkFixResult {
  originalText: string;
  fixedText: string;
  applied: AppliedFix[];
  skipped: GrammarIssue[];
  summary: string;
}

export type AIProviderType =
  | 'local_browser'
  | 'chrome_builtin'
  | 'llama_cpp'
  | 'lm_studio'
  | 'ollama'
  | 'openai_compatible'
  | 'gemini'
  | 'anthropic'
  | 'none';

export type LocalBrowserModelId =
  | 'Xenova/t5-base-grammar-correction'
  | 'Xenova/grammar-synthesis-small'
  | 'vikasghodke/quietchip-grammar-coedit-small-onnx'
  | 'onnx-community/SmolLM2-360M-Instruct-ONNX'
  | 'onnx-community/Qwen2.5-0.5B-Instruct-ONNX';

export interface LocalModelStatus {
  state: 'idle' | 'downloading' | 'loading' | 'ready' | 'error';
  modelId: string;
  device: 'webgpu' | 'wasm' | 'unknown';
  progress: number;
  message: string;
}

export interface EngineCapabilities {
  grammar: boolean;
  simplify: boolean;
  toneRewrite: boolean;
  explain: boolean;
}

export interface AIProviderConfig {
  provider: AIProviderType;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export type SystemOneProviderType =
  | 'none'
  | 'llama_cpp_decisions'
  | 'logprobs_decisions'
  | 'ollama_systemone'
  | 'openrouter_decisions'
  | 'custom_decisions';

export interface SystemOneConfig {
  provider: SystemOneProviderType;
  baseUrl: string;
  apiKey: string;
  model: string;
  confidenceThreshold: number;
  escalateToSystem2: boolean;
  escalationThreshold: number;
}

export interface ContentScriptSystemOneConfig {
  provider: SystemOneProviderType;
  model: string;
  escalateToSystem2: boolean;
  isLocalLoopback: boolean;
}

export interface ContentScriptAIConfig {
  provider: AIProviderType;
  model: string;
  capabilities: EngineCapabilities;
  isLocalLoopback: boolean;
}

export interface ContentScriptSettings
  extends Omit<UserSettings, 'ai' | 'systemOne' | 'issueReports' | 'vocabularyBank'> {
  ai: ContentScriptAIConfig;
  systemOne: ContentScriptSystemOneConfig;
  savedVocabularyWords: string[];
}

export type RewritePreset =
  | 'minimal_voice_lock'
  | 'concise'
  | 'formal'
  | 'casual'
  | 'direct';

export interface RewriteResult {
  originalText: string;
  rewrittenText: string;
  preset: RewritePreset;
  provider: AIProviderType;
  model: string;
  notes?: string;
}

export interface TutorExplanationResult {
  issueId: string;
  explanation: string;
  correctedSentence: string;
  ruleTakeaway: string;
  provider: AIProviderType;
  model: string;
}

export type SiteFilterMode = 'blocklist' | 'allowlist';

export interface PersonalMissEntry {
  problemText: string;
  suggestedTop: string;
  userFix: string;
  action: 'custom_fix' | 'keep_word' | 'pick_alt';
  contextSnippet: string;
  timestamp: number;
}

export interface PersonalTypoProfile {
  version: 1;
  exportedAt: string;
  personalDictionary: string[];
  personalReplacements: Record<string, string>;
  suggestionBoosts: Record<string, Record<string, number>>;
  missLog?: PersonalMissEntry[];
}

export interface IssueReportEntry {
  id: string;
  timestamp: number;
  version: string;
  hostname: string;
  ruleId: string;
  lintKind: string;
  category: IssueCategory;
  problemText: string;
  span: TextSpan;
  suggestionsShown: string[];
  contextSentence: string;
  expectedFix: string;
  note: string;
}

export interface UserSettings {
  enabled: boolean;
  mode: CheckMode;
  theme: ColorTheme;
  dialect: EnglishDialect;
  englishEra: EnglishEra;
  englishGenres: EnglishGenre[];
  englishPreset: EnglishProfilePresetId;
  siteProfiles: Record<string, SiteEnglishProfileOverride>;
  readingCompanionDensity: ReadingCompanionDensity;
  readingCompanionPageHighlighter: boolean;
  readingCompanionSites: Record<string, boolean>;
  vocabularyBank: SavedVocabularyEntry[];
  enabledLanguages: MultilingualOptInId[];
  siteLanguages: Record<string, SiteLanguagePreference>;
  offlineOnly: boolean;
  examSafeMode: boolean;
  autoContextAI: boolean;
  syntaxMasking: boolean;
  showFloatingBadge: boolean;
  floatingBarPosition: FloatingBarPosition;
  siteBarPositions: Record<string, FloatingBarPosition>;
  hudDensity: HudDensity;
  hudScale: number;
  hudIdleOpacity: number;
  hudTransparentBg: boolean;
  quietMode: boolean;
  autoSkipCompactInputs: boolean;
  enabledLexiconPacks: LexiconPackId[];
  codeSwitchingShield: boolean;
  siteRegisters: Record<string, WritingRegister>;
  liveSlangLookup: boolean;
  slangSfwFilter: boolean;
  antiAiSlop: boolean;
  showToneRadar: boolean;
  doubleClickThesaurus: boolean;
  voiceDna: VoiceDnaProfile;
  snippets: SnippetEntry[];
  styleCartridges: AimStyleCartridge[];
  siteFilterMode: SiteFilterMode;
  blockedDomains: string[];
  allowedDomains: string[];
  personalDictionary: string[];
  personalReplacements: Record<string, string>;
  suggestionBoosts: Record<string, Record<string, number>>;
  missLog: PersonalMissEntry[];
  issueReports: IssueReportEntry[];
  disabledRules: string[];
  ai: AIProviderConfig;
  systemOne: SystemOneConfig;
}

export interface MistakeSample {
  problemText: string;
  fixedText: string;
  contextSnippet: string;
  timestamp: number;
}

export interface MistakeLedgerEntry {
  ruleId: string;
  category: IssueCategory;
  title: string;
  count: number;
  lastSeen: number;
  correctStreak?: number;
  masteredCount?: number;
  graduated?: boolean;
  graduatedAt?: number;
  samples: MistakeSample[];
}

export interface WeeklyWritingWrapped {
  fixesLast7Days: number;
  spellingLast7Days: number;
  grammarLast7Days: number;
  aiSlopAvoided: number;
  graduatedRules: Array<{ ruleId: string; title: string; streak: number }>;
  topFocusRule: { ruleId: string; title: string; count: number } | null;
}

export interface MistakeLedger {
  totalFixes: number;
  totalSpellingFixes: number;
  totalGrammarFixes: number;
  entries: Record<string, MistakeLedgerEntry>;
}

export interface PracticeDrillQuestion {
  id: string;
  ruleId: string;
  category: IssueCategory;
  prompt: string;
  sentence: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  lesson: GrammarLesson;
}
