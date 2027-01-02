import {
  AimAIClient,
  AimLinter,
  AimLinterDialectPool,
  BUILTIN_READING_COMPANION_PACK_ID,
  GITHUB_LATEST_RELEASE_API,
  GITHUB_RELEASES_PAGE,
  SystemOneDecisionClient,
  assertExternalGlossaryFetchAllowed,
  buildHumanAuthorshipReceipt,
  compareSemver,
  composeStagedBulkFix,
  computeBulkFix,
  createEmptyLedger,
  exportPersonalTypoProfile,
  filterIssuesByContext,
  formatHumanAuthorshipReceiptMarkdown,
  generatePracticeDrills,
  getEngineCapabilities,
  getLocalBrowserModelSpec,
  importPersonalTypoProfile,
  importUserData,
  isLocalOnlyAIProvider,
  isLocalOnlySystemOneProvider,
  isUnsafePrototypeKey,
  lintWithMultilingualPack,
  lookupOfflineSlang,
  mergeSettings,
  normalizeDomain,
  parseEnglishProfileLayerJson,
  parseMultilingualPackJson,
  parseReadingCompanionGlossaryJson,
  recordDrillOutcome,
  recordExamSafeEdit,
  recordFixInLedger,
  recordGenerativeRewriteEvent,
  recordIssueFixInLedger,
  removeVocabularyBankEntry,
  resolveEffectiveLanguage,
  resolveOverlappingIssues,
  resolveRequiredProfileLayerIds,
  resolveSiteEnglishProfile,
  resolveSiteRegister,
  runStyleCartridges,
  signHumanAuthorshipReceipt,
  toContentScriptSettings,
  updateVoiceDna,
  upsertVocabularyBankEntry,
  type EnglishDialect,
  type EnglishProfileLayer,
  type FloatingBarPosition,
  type GrammarIssue,
  type HistoricalGlossaryPack,
  type IssueReportEntry,
  type LocalModelStatus,
  type MultilingualPack,
  type OptInLanguageId,
  type RewriteResult,
  type SiteLanguagePreference,
  type SlangLookupResult,
  type UserSettings,
} from '@aim-grammar/core';
import type {
  ExtensionRequest,
  ExtensionResponseMap,
  MessageEnvelope,
  TabCommandMessage,
} from '../shared/messages.js';
import {
  clearPrivacyAudit,
  loadPrivacyAudit,
  recordPrivacyAuditEvent,
  utf8ByteLength,
} from '../shared/privacyLog.js';
import {
  loadCachedModelIds,
  loadExamSession,
  loadLedger,
  loadPersistedModelStatus,
  loadSettings,
  markModelCached,
  resetExamSession,
  saveExamSession,
  saveLedger,
  savePersistedModelStatus,
  saveSettings,
  withStorageLock,
} from '../shared/storage.js';

const OFFSCREEN_IDLE_TTL_MS = 4 * 60 * 1000;
const LIVE_SLANG_CACHE_MAX = 200;
const liveSlangCache = new Map<string, SlangLookupResult | null>();
const NSFW_WORD_REGEX =
  /\b(fuck\w*|shit\w*|bitch\w*|cunt\w*|dick\w*|cock\w*|pussy|whore|slut|porn\w*|orgasm|penis|vagina|anal|blowjob)\b/i;

function cleanUrbanText(raw: string): string {
  return raw.replace(/\[([^\]]+)\]/g, '$1').replace(/\r\n/g, '\n').trim();
}

async function fetchLiveUrbanSlang(
  term: string,
  sfwFilter: boolean,
): Promise<SlangLookupResult | null> {
  const normalized = term.trim().toLowerCase();
  if (!normalized || normalized.length > 60) return null;
  const cacheKey = `${sfwFilter ? 'sfw' : 'raw'}:${normalized}`;
  if (liveSlangCache.has(cacheKey)) {
    return liveSlangCache.get(cacheKey) ?? null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://api.urbandictionary.com/v0/define?term=${encodeURIComponent(normalized)}`,
      { signal: controller.signal },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      list?: Array<{
        word?: string;
        definition?: string;
        example?: string;
        thumbs_up?: number;
        thumbs_down?: number;
      }>;
    };
    const entries = Array.isArray(data?.list) ? data.list : [];
    const sorted = [...entries].sort(
      (a, b) =>
        (b.thumbs_up ?? 0) - (b.thumbs_down ?? 0) - ((a.thumbs_up ?? 0) - (a.thumbs_down ?? 0)),
    );

    let chosen: SlangLookupResult | null = null;
    for (const item of sorted) {
      const def = cleanUrbanText(item.definition ?? '');
      const ex = cleanUrbanText(item.example ?? '');
      if (!def) continue;
      const isSfw = !NSFW_WORD_REGEX.test(def) && !NSFW_WORD_REGEX.test(ex);
      if (sfwFilter && !isSfw) continue;
      chosen = {
        term: (item.word ?? term).trim(),
        normalized,
        definition: def.length > 260 ? `${def.slice(0, 257)}…` : def,
        example: ex ? (ex.length > 180 ? `${ex.slice(0, 177)}…` : ex) : undefined,
        register: 'slang',
        source: 'urban_dictionary',
        sfw: isSfw,
      };
      break;
    }

    if (liveSlangCache.size >= LIVE_SLANG_CACHE_MAX) {
      const firstKey = liveSlangCache.keys().next().value;
      if (firstKey !== undefined) liveSlangCache.delete(firstKey);
    }
    liveSlangCache.set(cacheKey, chosen);
    return chosen;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export const ADMIN_ONLY_REQUEST_TYPES = new Set<ExtensionRequest['type']>([
  'GET_STATE',
  'UPDATE_SETTINGS',
  'TOGGLE_SITE',
  'SET_SITE_REGISTER',
  'SET_SITE_PROFILE',
  'SET_READING_COMPANION_SITE',
  'REMOVE_VOCABULARY_WORD',
  'CLEAR_VOCABULARY_BANK',
  'FETCH_EXTERNAL_GLOSSARY_PACK',
  'REMOVE_FROM_DICTIONARY',
  'REMOVE_PERSONAL_REPLACEMENT',
  'IMPORT_PERSONAL_PROFILE',
  'EXPORT_PERSONAL_PROFILE',
  'PRELOAD_LOCAL_MODEL',
  'GET_LOCAL_MODEL_STATUS',
  'GET_DRILLS',
  'RECORD_DRILL_OUTCOME',
  'RESET_LEDGER',
  'IMPORT_BACKUP',
  'TEST_AI_CONNECTION',
  'TEST_SYSTEM_ONE_CONNECTION',
  'GET_PRIVACY_AUDIT',
  'CLEAR_PRIVACY_AUDIT',
  'GET_EXAM_RECEIPT',
  'RESET_EXAM_SESSION',
  'DELETE_ISSUE_REPORT',
  'CLEAR_ISSUE_REPORTS',
  'CHECK_FOR_UPDATES',
]);

export function isPrivilegedExtensionSender(
  sender: Pick<chrome.runtime.MessageSender, 'id' | 'tab' | 'url'>,
  extensionOrigin: string,
  expectedExtensionId?: string,
): boolean {
  if (expectedExtensionId && sender.id && sender.id !== expectedExtensionId) {
    return false;
  }
  if (sender.url) {
    return sender.url.startsWith(extensionOrigin);
  }
  // Internal contexts without a URL (e.g. popup/offscreen) are privileged only when not in a webpage tab
  return !sender.tab;
}

const linterPool = new AimLinterDialectPool({
  maxDialects: 3,
  wasmUrlResolver: () => chrome.runtime.getURL('assets/harper.wasm'),
});
const aiClient = new AimAIClient();
const systemOneClient = new SystemOneDecisionClient();
const loadedLanguagePacks = new Map<OptInLanguageId, MultilingualPack>();
const loadedProfileLayers = new Map<string, EnglishProfileLayer | null>();
let loadedReadingCompanionGlossary: HistoricalGlossaryPack | null = null;
let externalGlossaryOverlayPack: HistoricalGlossaryPack | null = null;
let readingCompanionGlossaryFetchCount = 0;

export function getLinterPoolStats() {
  return linterPool.getStats();
}

export function getReadingCompanionGlossaryFetchCount(): number {
  return readingCompanionGlossaryFetchCount;
}

const GENERATIVE_ISSUE_RULE_IDS = new Set(['NeuralGEC', 'ContextAI', 'ChromeBuiltinAI']);

async function logGenerativeRewriteInExamSession(): Promise<void> {
  await withStorageLock(async () => {
    const examLog = await loadExamSession();
    await saveExamSession(recordGenerativeRewriteEvent(examLog));
  });
}

async function runOfflineLint(
  text: string,
  settings: UserSettings,
  options: {
    hostname?: string;
    language?: 'plaintext' | 'markdown';
    languageOverride?: SiteLanguagePreference;
  },
): Promise<GrammarIssue[]> {
  const host = normalizeDomain(options.hostname ?? '');
  const sitePref =
    options.languageOverride ?? (host ? settings.siteLanguages[host] : undefined) ?? 'auto';
  const effectiveLang = resolveEffectiveLanguage(text, sitePref, settings.enabledLanguages);

  if (effectiveLang !== 'en') {
    const pack = await loadLazyLanguagePack(effectiveLang);
    if (pack) {
      const langIssues = lintWithMultilingualPack(text, pack, {
        syntaxMasking: settings.syntaxMasking,
        personalDictionary: settings.personalDictionary,
        disabledRules: settings.disabledRules,
      });
      const cartIssues =
        settings.styleCartridges.length > 0
          ? runStyleCartridges(
              text,
              text,
              settings.styleCartridges,
              new Set(settings.disabledRules),
            )
          : [];
      return resolveOverlappingIssues([...langIssues, ...cartIssues]);
    }
  }

  const activeProfile = resolveSiteEnglishProfile(options.hostname, settings);
  const linter = await getLinter(activeProfile.dialect);
  const { register } = resolveSiteRegister(options.hostname, settings.siteRegisters);
  const profileLayers = await loadActiveProfileLayersForHost(
    settings,
    options.hostname,
    linter.getKnownRuleIds(),
  );
  const lintOpts = {
    syntaxMasking: settings.syntaxMasking,
    personalDictionary: settings.personalDictionary,
    personalReplacements: settings.personalReplacements,
    suggestionBoosts: settings.suggestionBoosts,
    enabledLexiconPacks: settings.enabledLexiconPacks,
    styleCartridges: settings.styleCartridges,
    siteRegister: register,
    codeSwitchingShield: settings.codeSwitchingShield,
    antiAiSlop: settings.antiAiSlop,
    disabledRules: settings.disabledRules,
    language: options.language ?? 'plaintext',
    profileLayers,
  };
  try {
    return await linter.lint(text, lintOpts);
  } catch (err) {
    const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    if (/RuntimeError|unreachable|recursive use of an object|capacity overflow|wasm/i.test(msg)) {
      await linterPool.evictDialect(activeProfile.dialect);
      const fresh = await getLinter(activeProfile.dialect);
      return await fresh.lint(text, lintOpts);
    }
    throw err;
  }
}

async function loadLazyLanguagePack(code: OptInLanguageId): Promise<MultilingualPack | null> {
  const cached = loadedLanguagePacks.get(code);
  if (cached) return cached;
  try {
    const url = chrome.runtime.getURL(`assets/lang/${code}.json`);
    const res = await fetch(url);
    if (!res.ok) return null;
    const pack = parseMultilingualPackJson(await res.text());
    loadedLanguagePacks.set(code, pack);
    return pack;
  } catch {
    return null;
  }
}

async function loadLazyProfileLayer(
  layerId: string,
  knownRuleIds?: ReadonlySet<string>,
): Promise<EnglishProfileLayer | null> {
  if (loadedProfileLayers.has(layerId)) {
    return loadedProfileLayers.get(layerId) ?? null;
  }
  try {
    const url = chrome.runtime.getURL(`assets/profiles/${layerId}.json`);
    const res = await fetch(url);
    if (!res.ok) {
      loadedProfileLayers.set(layerId, null);
      return null;
    }
    const layer = parseEnglishProfileLayerJson(await res.text(), { knownRuleIds });
    loadedProfileLayers.set(layerId, layer);
    return layer;
  } catch {
    loadedProfileLayers.set(layerId, null);
    return null;
  }
}

/**
 * Resolves and lazily loads active tolerance-only English profile layers for a hostname.
 * Guardrail 5 (`0 KB` cold-boot gate): returns `[]` immediately with ZERO `fetch()` calls
 * when on the default `Modern US` profile (`dialect === 'American'`, `era === 'modern'`, `genres === []`).
 */
async function loadActiveProfileLayersForHost(
  settings: UserSettings,
  hostname?: string,
  knownRuleIds?: ReadonlySet<string>,
): Promise<EnglishProfileLayer[]> {
  const active = resolveSiteEnglishProfile(hostname, settings);
  const requiredIds = resolveRequiredProfileLayerIds({
    ...active,
    styleCartridges: settings.styleCartridges,
  });
  if (requiredIds.length === 0) return [];
  const loaded = await Promise.all(
    requiredIds.map((id) => loadLazyProfileLayer(id, knownRuleIds)),
  );
  return loaded.filter((l): l is EnglishProfileLayer => l !== null);
}

/**
 * Lazily loads `assets/reading-companion/historical_glossary_v1.json` ONLY when
 * Reading Companion is active and Exam-Safe Lock is OFF (`Guardrail 5` `0 KB` cold-boot gate).
 */
async function loadLazyReadingCompanionGlossary(
  settings: Pick<UserSettings, 'enabled' | 'examSafeMode' | 'readingCompanionDensity'>,
): Promise<HistoricalGlossaryPack | null> {
  if (!settings.enabled || settings.examSafeMode || settings.readingCompanionDensity === 'off') {
    return null;
  }
  if (!loadedReadingCompanionGlossary) {
    try {
      readingCompanionGlossaryFetchCount++;
      const url = chrome.runtime.getURL(
        `assets/reading-companion/${BUILTIN_READING_COMPANION_PACK_ID}.json`,
      );
      const res = await fetch(url);
      if (!res.ok) return null;
      loadedReadingCompanionGlossary = parseReadingCompanionGlossaryJson(await res.text());
    } catch {
      return null;
    }
  }
  if (!externalGlossaryOverlayPack) {
    return loadedReadingCompanionGlossary;
  }
  const byWord = new Map(loadedReadingCompanionGlossary.entries.map((e) => [e.word, e]));
  for (const extEntry of externalGlossaryOverlayPack.entries) {
    if (!byWord.has(extEntry.word)) {
      byWord.set(extEntry.word, extEntry);
    }
  }
  return {
    ...loadedReadingCompanionGlossary,
    entries: Array.from(byWord.values()),
  };
}

let offscreenCreating: Promise<void> | null = null;
let offscreenIdleTimer: ReturnType<typeof setTimeout> | null = null;

let cachedLocalStatus: LocalModelStatus = {
  state: 'idle',
  modelId: 'vikasghodke/quietchip-grammar-coedit-small-onnx',
  device: 'unknown',
  progress: 0,
  message: 'Not downloaded yet. Click Download & Warm Up to cache locally (~90 MB once).',
};

async function hasOffscreenContext(): Promise<boolean> {
  const runtimeWithContexts = chrome.runtime as typeof chrome.runtime & {
    getContexts?: (filter: { contextTypes: string[] }) => Promise<unknown[]>;
  };
  if (typeof runtimeWithContexts.getContexts === 'function') {
    const existing = await runtimeWithContexts.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
    });
    return existing.length > 0;
  }
  return false;
}

function scheduleOffscreenIdleReap(): void {
  if (offscreenIdleTimer !== null) {
    clearTimeout(offscreenIdleTimer);
  }
  offscreenIdleTimer = setTimeout(async () => {
    offscreenIdleTimer = null;
    try {
      if (await hasOffscreenContext()) {
        await chrome.runtime
          .sendMessage({ target: 'offscreen', type: 'OFFSCREEN_DISPOSE' })
          .catch(() => {});
        if (typeof chrome.offscreen?.closeDocument === 'function') {
          await chrome.offscreen.closeDocument();
        }
      }
    } catch {
      // ignore if already closed
    }
  }, OFFSCREEN_IDLE_TTL_MS);
}

async function ensureOffscreenDocument(): Promise<void> {
  if (typeof chrome === 'undefined' || typeof chrome.offscreen?.createDocument !== 'function') {
    throw new Error(
      'Built-in offscreen neural models (Tier 1/2) require Chromium MV3 offscreen support. On Firefox, use Tier 0 Harper WASM (active automatically) or Tier 3 local Ollama / BYOK in Settings.',
    );
  }

  if (await hasOffscreenContext()) {
    scheduleOffscreenIdleReap();
    return;
  }

  if (offscreenCreating) {
    await offscreenCreating;
    return;
  }

  offscreenCreating = chrome.offscreen
    .createDocument({
      url: 'offscreen.html',
      reasons: [chrome.offscreen.Reason.WORKERS],
      justification: 'Run local WebGPU/WASM neural grammar correction via Transformers.js',
    })
    .catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('Only a single offscreen document')) {
        throw err;
      }
    })
    .finally(() => {
      offscreenCreating = null;
    });

  await offscreenCreating;
  scheduleOffscreenIdleReap();
}

async function callOffscreen<T>(payload: Record<string, unknown>): Promise<T> {
  await ensureOffscreenDocument();
  scheduleOffscreenIdleReap();

  let lastErr: unknown;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = (await chrome.runtime.sendMessage({
        target: 'offscreen',
        ...payload,
      })) as MessageEnvelope<T> | undefined;
      if (res) {
        if (!res.ok) {
          throw new Error(res.error);
        }
        return res.data;
      }
      lastErr = new Error('Local neural offscreen engine did not respond.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!/Receiving end does not exist|Could not establish connection/i.test(msg)) {
        throw err;
      }
      lastErr = err;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error('Local neural offscreen engine did not respond.');
}

async function getHydratedLocalStatus(activeModelId?: string): Promise<LocalModelStatus> {
  // 1. If offscreen document is currently alive, ask it directly for live status
  if (await hasOffscreenContext()) {
    try {
      const live = (await chrome.runtime.sendMessage({
        target: 'offscreen',
        type: 'OFFSCREEN_GET_STATUS',
      })) as MessageEnvelope<LocalModelStatus>;
      if (live?.ok && live.data) {
        cachedLocalStatus = live.data;
        await savePersistedModelStatus(live.data);
        return live.data;
      }
    } catch {
      // fall through
    }
  }

  // 2. Rehydrate from session storage if SW woke up
  const persisted = await loadPersistedModelStatus();
  if (persisted && persisted.state !== 'idle') {
    cachedLocalStatus = persisted;
  }

  // 3. Check persistent cached-model list so SW restarts still know the model is cached on disk
  const targetModel = getLocalBrowserModelSpec(activeModelId || cachedLocalStatus.modelId).id;
  const cachedIds = await loadCachedModelIds();
  if (cachedIds.includes(targetModel) && cachedLocalStatus.state === 'idle') {
    cachedLocalStatus = {
      state: 'ready',
      modelId: targetModel,
      device: cachedLocalStatus.device === 'unknown' ? 'webgpu' : cachedLocalStatus.device,
      progress: 100,
      message: 'Cached locally in browser (loads on demand)',
    };
  }

  return cachedLocalStatus;
}

async function getLinter(dialect: EnglishDialect): Promise<AimLinter> {
  return linterPool.getLinter(dialect);
}

async function broadcastSettings(settings: UserSettings): Promise<void> {
  try {
    const localStatus = await getHydratedLocalStatus(settings.ai.model);
    const tabs = await chrome.tabs.query({});
    const msg: TabCommandMessage = {
      type: 'SETTINGS_UPDATED',
      settings: toContentScriptSettings(settings),
      localStatus,
    };
    await Promise.allSettled(
      tabs
        .filter((t) => typeof t.id === 'number')
        .map((t) => chrome.tabs.sendMessage(t.id as number, msg)),
    );
  } catch {
    // ignore tabs without content scripts
  }
}

async function runConfiguredContextAI(
  text: string,
  settings: UserSettings,
  mode: 'grammar' | 'simplify' = 'grammar',
  hostname?: string,
): Promise<{ issues: GrammarIssue[]; correctedText?: string; engineLabel: string }> {
  const activeProfile = resolveSiteEnglishProfile(hostname, settings);
  const profileLayers = await loadActiveProfileLayersForHost(
    settings,
    hostname,
    linterPool.peekLoadedLinter(activeProfile.dialect)?.getKnownRuleIds(),
  );
  if (settings.ai.provider === 'chrome_builtin') {
    const data = await callOffscreen<{ correctedText: string; issues: GrammarIssue[] }>({
      type: 'OFFSCREEN_CHROME_BUILTIN_PROOFREAD',
      text,
      offlineOnly: settings.offlineOnly,
    });
    const filtered = filterIssuesByContext(data.issues, text, {
      syntaxMasking: settings.syntaxMasking,
      personalDictionary: settings.personalDictionary,
      enabledLexiconPacks: settings.enabledLexiconPacks,
      styleCartridges: settings.styleCartridges,
      disabledRules: settings.disabledRules,
      dialect: activeProfile.dialect,
      profileLayers,
    });
    return {
      issues: filtered,
      correctedText: data.correctedText,
      engineLabel: 'Chrome Built-In AI (Gemini Nano)',
    };
  }

  if (settings.ai.provider === 'local_browser') {
    const modelId = getLocalBrowserModelSpec(settings.ai.model).id;
    const cachedIds = await loadCachedModelIds();
    const wasCached = cachedIds.includes(modelId);
    if (settings.offlineOnly && !wasCached) {
      throw new Error(
        'Offline-Only mode is active and the local neural model is not cached yet. Disable Offline-Only once to download it.',
      );
    }

    const data = await callOffscreen<{
      correctedText: string;
      issues: GrammarIssue[];
      status: LocalModelStatus;
    }>({
      type: 'OFFSCREEN_CORRECT_TEXT',
      modelId,
      text,
      mode,
      offlineOnly: settings.offlineOnly,
      syntaxMasking: settings.syntaxMasking,
    });
    cachedLocalStatus = data.status;
    await savePersistedModelStatus(data.status);
    if (data.status.state === 'ready') {
      await markModelCached(modelId);
      if (!wasCached) {
        await recordPrivacyAuditEvent({
          urlOrHost: 'huggingface.co',
          action: 'model_download',
          bytesSent: utf8ByteLength(modelId),
          summary: `Model download from Hugging Face: ${modelId}`,
        });
      }
    }

    const filtered = filterIssuesByContext(data.issues, text, {
      syntaxMasking: settings.syntaxMasking,
      personalDictionary: settings.personalDictionary,
      enabledLexiconPacks: settings.enabledLexiconPacks,
      styleCartridges: settings.styleCartridges,
      disabledRules: settings.disabledRules,
      dialect: activeProfile.dialect,
      profileLayers,
    });
    return {
      issues: filtered,
      correctedText: data.correctedText,
      engineLabel: `Local Neural (${data.status.device.toUpperCase()})`,
    };
  }

  const rawIssues = await aiClient.analyzeWithContext(
    text,
    settings.ai,
    settings.offlineOnly,
    settings.syntaxMasking,
  );
  await recordPrivacyAuditEvent({
    urlOrHost: settings.ai.baseUrl || settings.ai.provider,
    action: isLocalOnlyAIProvider(settings.ai) ? 'local_server_ai' : 'cloud_ai',
    bytesSent: utf8ByteLength(text),
    summary: `Context AI analysis via ${settings.ai.provider} (${settings.ai.model})`,
  });
  const filtered = filterIssuesByContext(rawIssues, text, {
    syntaxMasking: settings.syntaxMasking,
    personalDictionary: settings.personalDictionary,
    enabledLexiconPacks: settings.enabledLexiconPacks,
    styleCartridges: settings.styleCartridges,
    disabledRules: settings.disabledRules,
    dialect: activeProfile.dialect,
    profileLayers,
  });
  return { issues: filtered, engineLabel: `${settings.ai.provider} (${settings.ai.model})` };
}

export async function handleExtensionRequest(
  request: ExtensionRequest,
  sender: Pick<chrome.runtime.MessageSender, 'id' | 'tab' | 'url'>,
): Promise<unknown> {
  const extensionOrigin = chrome.runtime.getURL('');
  if (
    ADMIN_ONLY_REQUEST_TYPES.has(request.type) &&
    !isPrivilegedExtensionSender(sender, extensionOrigin, chrome.runtime?.id)
  ) {
    throw new Error(`Unauthorized sender for privileged action: ${request.type}`);
  }

  switch (request.type) {
    case 'GET_STATE': {
      const [settings, ledger] = await Promise.all([loadSettings(), loadLedger()]);
      return { settings, ledger };
    }

    case 'GET_CONTENT_STATE': {
      const settings = await loadSettings();
      // Eagerly warm up Harper WASM inside real browser Service Workers so the first keystroke lints in <5ms
      if (typeof process === 'undefined') {
        void getLinter(settings.dialect).catch(() => {});
      }
      const localStatus = await getHydratedLocalStatus(settings.ai.model);
      return { settings: toContentScriptSettings(settings), localStatus };
    }

    case 'UPDATE_SETTINGS': {
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        return saveSettings(
          mergeSettings({
            ...current,
            ...request.settings,
            ai: { ...current.ai, ...(request.settings.ai ?? {}) },
            systemOne: { ...current.systemOne, ...(request.settings.systemOne ?? {}) },
          }),
        );
      });
      await broadcastSettings(next);
      return { settings: next, ledger: await loadLedger() };
    }

    case 'SET_MODE': {
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        return saveSettings({ ...current, mode: request.mode === 'tutor' ? 'tutor' : 'fast' });
      });
      await broadcastSettings(next);
      const localStatus = await getHydratedLocalStatus(next.ai.model);
      return { settings: toContentScriptSettings(next), localStatus };
    }

    case 'TOGGLE_SITE': {
      const host = normalizeDomain(request.hostname);
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        if (!host) return current;

        if (current.siteFilterMode === 'allowlist') {
          const exists = current.allowedDomains.some((d) => normalizeDomain(d) === host);
          const allowedDomains = exists
            ? current.allowedDomains.filter((d) => normalizeDomain(d) !== host)
            : [...current.allowedDomains, host];
          return saveSettings({ ...current, allowedDomains });
        } else {
          const exists = current.blockedDomains.some((d) => normalizeDomain(d) === host);
          const blockedDomains = exists
            ? current.blockedDomains.filter((d) => normalizeDomain(d) !== host)
            : [...current.blockedDomains, host];
          return saveSettings({ ...current, blockedDomains });
        }
      });
      await broadcastSettings(next);
      return { settings: next, ledger: await loadLedger() };
    }

    case 'DISABLE_CURRENT_SITE': {
      // GRAM-034: Prefer the actual HTTP(S) frame URL (`sender.url`) so disabling inside a
      // cross-origin iframe blocks the iframe's own host rather than the parent tab host, while
      // `about:srcdoc` / `about:blank` subframes fall back to `sender.tab.url` (top-level tab).
      const isHttpUrl = (u?: string): u is string => typeof u === 'string' && /^https?:\/\//i.test(u);
      const host = isHttpUrl(sender.url)
        ? normalizeDomain(sender.url)
        : isHttpUrl(sender.tab?.url)
          ? normalizeDomain(sender.tab.url)
          : normalizeDomain(request.hostname ?? sender.url ?? sender.tab?.url ?? '');
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        if (!host || isUnsafePrototypeKey(host)) return current;
        if (current.siteFilterMode === 'allowlist') {
          const allowedDomains = current.allowedDomains.filter((d) => normalizeDomain(d) !== host);
          return saveSettings({ ...current, allowedDomains });
        }
        const exists = current.blockedDomains.some((d) => normalizeDomain(d) === host);
        const blockedDomains = exists ? current.blockedDomains : [...current.blockedDomains, host];
        return saveSettings({ ...current, blockedDomains });
      });
      await broadcastSettings(next);
      const localStatus = await getHydratedLocalStatus(next.ai.model);
      return { settings: toContentScriptSettings(next), localStatus };
    }

    case 'SET_SITE_REGISTER': {
      const host = normalizeDomain(request.hostname);
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        if (!host || isUnsafePrototypeKey(host)) return current;
        const nextRegs = { ...current.siteRegisters };
        if (request.register === 'auto') {
          if (Object.hasOwn(nextRegs, host)) delete nextRegs[host];
        } else {
          nextRegs[host] = request.register;
        }
        return saveSettings({ ...current, siteRegisters: nextRegs });
      });
      await broadcastSettings(next);
      return { settings: next, ledger: await loadLedger() };
    }

    case 'SET_SITE_PROFILE': {
      const host = normalizeDomain(request.hostname);
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        if (!host || isUnsafePrototypeKey(host)) return current;
        const nextProfiles = { ...current.siteProfiles };
        if (request.profile === 'default') {
          if (Object.hasOwn(nextProfiles, host)) delete nextProfiles[host];
        } else {
          nextProfiles[host] = request.profile;
        }
        return saveSettings(mergeSettings({ ...current, siteProfiles: nextProfiles }));
      });
      await broadcastSettings(next);
      return { settings: next, ledger: await loadLedger() };
    }

    case 'SET_READING_COMPANION_SITE': {
      const host = normalizeDomain(request.hostname);
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        if (!host || isUnsafePrototypeKey(host)) return current;
        const nextSites = { ...current.readingCompanionSites };
        if (request.enabled === 'default') {
          if (Object.hasOwn(nextSites, host)) delete nextSites[host];
        } else {
          nextSites[host] = Boolean(request.enabled);
        }
        return saveSettings(mergeSettings({ ...current, readingCompanionSites: nextSites }));
      });
      await broadcastSettings(next);
      return { settings: next, ledger: await loadLedger() };
    }

    case 'GET_READING_COMPANION_GLOSSARY': {
      const settings = await loadSettings();
      const pack = await loadLazyReadingCompanionGlossary(settings);
      return { pack };
    }

    case 'SAVE_VOCABULARY_WORD': {
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        const updatedBank = upsertVocabularyBankEntry(current.vocabularyBank, request.entry);
        return saveSettings(mergeSettings({ ...current, vocabularyBank: updatedBank }));
      });
      await broadcastSettings(next);
      const localStatus = await getHydratedLocalStatus(next.ai.model);
      return { settings: toContentScriptSettings(next), localStatus };
    }

    case 'REMOVE_VOCABULARY_WORD': {
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        const updatedBank = removeVocabularyBankEntry(current.vocabularyBank, request.word);
        return saveSettings(mergeSettings({ ...current, vocabularyBank: updatedBank }));
      });
      await broadcastSettings(next);
      return { settings: next, ledger: await loadLedger() };
    }

    case 'CLEAR_VOCABULARY_BANK': {
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        return saveSettings(mergeSettings({ ...current, vocabularyBank: [] }));
      });
      await broadcastSettings(next);
      return { settings: next, ledger: await loadLedger() };
    }

    case 'FETCH_EXTERNAL_GLOSSARY_PACK': {
      const settings = await loadSettings();
      const targetUrl = assertExternalGlossaryFetchAllowed(request.url, settings);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      try {
        await recordPrivacyAuditEvent({
          urlOrHost: targetUrl.toString(),
          action: 'external_glossary_fetch',
          bytesSent: utf8ByteLength(targetUrl.toString()),
          summary: `Opt-in external glossary fetch (${targetUrl.hostname})`,
        });
        const res = await fetch(targetUrl.toString(), {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`External glossary pack download returned HTTP ${res.status}`);
        }
        const rawText = await res.text();
        const parsed = parseReadingCompanionGlossaryJson(rawText, {
          allowExternalShareAlike: true,
        });
        externalGlossaryOverlayPack = parsed;
        return {
          packId: parsed.packId,
          entryCount: parsed.entries.length,
          bytesFetched: utf8ByteLength(rawText),
        };
      } finally {
        clearTimeout(timeout);
      }
    }

    case 'SET_SITE_LANGUAGE': {
      const host = normalizeDomain(request.hostname);
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        if (!host || isUnsafePrototypeKey(host)) return current;
        const nextLangs = { ...current.siteLanguages };
        if (request.language === 'auto') {
          if (Object.hasOwn(nextLangs, host)) delete nextLangs[host];
        } else {
          nextLangs[host] = request.language;
        }
        return saveSettings({ ...current, siteLanguages: nextLangs });
      });
      await broadcastSettings(next);
      const localStatus = await getHydratedLocalStatus(next.ai.model);
      return { settings: toContentScriptSettings(next), localStatus };
    }

    case 'SET_SITE_BAR_POSITION': {
      const host = normalizeDomain(request.hostname);
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        if (!host || isUnsafePrototypeKey(host)) return current;
        const nextPos: Record<string, FloatingBarPosition> = { ...current.siteBarPositions };
        if (request.position === 'default') {
          delete nextPos[host];
        } else {
          nextPos[host] = request.position;
        }
        return saveSettings(mergeSettings({ ...current, siteBarPositions: nextPos }));
      });
      await broadcastSettings(next);
      const localStatus = await getHydratedLocalStatus(next.ai.model);
      return { settings: toContentScriptSettings(next), localStatus };
    }

    case 'SAVE_ISSUE_REPORT': {
      const version =
        typeof chrome !== 'undefined' && chrome.runtime?.getManifest
          ? chrome.runtime.getManifest().version || ''
          : '';
      const host = normalizeDomain(request.hostname ?? '');
      const report: IssueReportEntry = {
        id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: Date.now(),
        version,
        hostname: host,
        ruleId: request.issue.ruleId || 'Unknown',
        lintKind: request.issue.lintKind || 'Other',
        category: request.issue.category || 'spelling',
        problemText: request.issue.problemText.slice(0, 120),
        span: {
          start: Math.max(0, Math.floor(request.issue.span?.start ?? 0)),
          end: Math.max(0, Math.floor(request.issue.span?.end ?? 0)),
        },
        suggestionsShown: (request.issue.suggestions ?? [])
          .map((s) => s.label || s.replacementText)
          .filter(Boolean)
          .slice(0, 8),
        contextSentence: (request.contextSentence || '').trim().slice(0, 320),
        expectedFix: (request.expectedFix || '').trim().slice(0, 160),
        note: (request.note || '').trim().slice(0, 500),
      };
      const saved = await withStorageLock(async () => {
        const current = await loadSettings();
        const nextReports = [...(current.issueReports ?? []), report].slice(-200);
        return saveSettings(mergeSettings({ ...current, issueReports: nextReports }));
      });
      return { report, totalReports: saved.issueReports.length };
    }

    case 'DELETE_ISSUE_REPORT': {
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        const nextReports = (current.issueReports ?? []).filter((r) => r.id !== request.id);
        return saveSettings(mergeSettings({ ...current, issueReports: nextReports }));
      });
      return { settings: next, ledger: await loadLedger() };
    }

    case 'CLEAR_ISSUE_REPORTS': {
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        return saveSettings(mergeSettings({ ...current, issueReports: [] }));
      });
      return { settings: next, ledger: await loadLedger() };
    }

    case 'LINT_TEXT': {
      const settings = await loadSettings();
      const start = performance.now();
      const issues = await runOfflineLint(request.text, settings, {
        hostname: request.hostname,
        language: request.language,
        languageOverride: request.languageOverride,
      });
      return { issues, elapsedMs: Math.round(performance.now() - start) };
    }

    case 'LOOKUP_SLANG': {
      const settings = await loadSettings();
      const offline = lookupOfflineSlang(request.term);
      if (offline) {
        return { result: offline, liveUsed: false };
      }
      if (!settings.liveSlangLookup) {
        return { result: null, liveUsed: false };
      }
      if (settings.offlineOnly || settings.examSafeMode) {
        return { result: null, liveUsed: false, offlineBlocked: true };
      }
      await recordPrivacyAuditEvent({
        urlOrHost: 'api.urbandictionary.com',
        action: 'live_slang',
        bytesSent: utf8ByteLength(request.term),
        summary: `Opt-in slang lookup: "${request.term.slice(0, 32)}"`,
      });
      const live = await fetchLiveUrbanSlang(request.term, settings.slangSfwFilter);
      return { result: live, liveUsed: true };
    }

    case 'ANALYZE_CONTEXT_AI': {
      const settings = await loadSettings();
      if (settings.examSafeMode) return { issues: [] };

      const canUseSystemOne =
        settings.systemOne.provider !== 'none' &&
        (!settings.offlineOnly || isLocalOnlySystemOneProvider(settings.systemOne));

      let canUseSystem2 =
        settings.ai.provider !== 'none' &&
        (!settings.offlineOnly || isLocalOnlyAIProvider(settings.ai));

      if (canUseSystem2 && settings.ai.provider === 'local_browser') {
        const modelId = getLocalBrowserModelSpec(settings.ai.model).id;
        const cachedIds = await loadCachedModelIds();
        const status = await getHydratedLocalStatus(modelId);
        // Never surprise-download 90-238 MB during background auto-check
        if (!cachedIds.includes(modelId) && status.state !== 'ready') {
          canUseSystem2 = false;
        }
      }

      if (!canUseSystemOne && !canUseSystem2) {
        return { issues: [] };
      }

      let s1Issues: GrammarIssue[] = [];
      let shouldRunSystem2 = canUseSystem2;

      if (canUseSystemOne) {
        try {
          const offlineIssues = await runOfflineLint(request.text, settings, {
            hostname: request.hostname,
            language: request.language,
            languageOverride: request.languageOverride,
          });
          const s1Res = await systemOneClient.adjudicateIssues(
            request.text,
            offlineIssues,
            settings.systemOne,
            {
              offlineOnly: settings.offlineOnly,
              syntaxMasking: settings.syntaxMasking,
              askNeedsSystem2: settings.systemOne.escalateToSystem2 && canUseSystem2,
            },
          );
          if (s1Res.s1Called) {
            await recordPrivacyAuditEvent({
              urlOrHost: settings.systemOne.baseUrl || settings.systemOne.provider,
              action: isLocalOnlySystemOneProvider(settings.systemOne)
                ? 'local_server_ai'
                : 'cloud_ai',
              bytesSent: utf8ByteLength(request.text),
              summary: `System-1 pause-check (${settings.systemOne.model})`,
            });
            const activeProfile = resolveSiteEnglishProfile(request.hostname, settings);
            const activeLayers = await loadActiveProfileLayersForHost(
              settings,
              request.hostname,
              linterPool.peekLoadedLinter(activeProfile.dialect)?.getKnownRuleIds(),
            );
            s1Issues = filterIssuesByContext(
              s1Res.approvedIssues.filter((i) => i.ruleId === 'SystemOneConfusion'),
              request.text,
              {
                syntaxMasking: settings.syntaxMasking,
                personalDictionary: settings.personalDictionary,
                enabledLexiconPacks: settings.enabledLexiconPacks,
                styleCartridges: settings.styleCartridges,
                disabledRules: settings.disabledRules,
                dialect: activeProfile.dialect,
                profileLayers: activeLayers,
              },
            );
            shouldRunSystem2 = canUseSystem2 && s1Res.needsSystem2;
          }
        } catch {
          // Non-fatal: fall back cleanly to System-2 if available
        }
      }

      let aiIssues: GrammarIssue[] = [];
      if (shouldRunSystem2) {
        const aiRes = await runConfiguredContextAI(
          request.text,
          settings,
          'grammar',
          request.hostname,
        );
        aiIssues = aiRes.issues;
      }

      return { issues: resolveOverlappingIssues([...aiIssues, ...s1Issues]) };
    }

    case 'SMART_FIX_CONTEXT': {
      const settings = await loadSettings();
      let offlineIssues = await runOfflineLint(request.text, settings, {
        hostname: request.hostname,
        language: request.language,
        languageOverride: request.languageOverride,
      });

      let aiIssues: GrammarIssue[] = [];
      let usedAI = false;
      let usedSystemOne = false;
      let usedSystem2 = false;
      let aiError: string | undefined;
      let shouldRunSystem2 = true;

      // Optional System-One calibrated decision gate (Local Ollama d1:3b or BYOK OpenRouter Clef/Jev)
      const canUseSystemOne =
        !settings.examSafeMode &&
        settings.systemOne.provider !== 'none' &&
        (!settings.offlineOnly || isLocalOnlySystemOneProvider(settings.systemOne));

      if (canUseSystemOne) {
        try {
          const s1Res = await systemOneClient.adjudicateIssues(
            request.text,
            offlineIssues,
            settings.systemOne,
            {
              offlineOnly: settings.offlineOnly,
              syntaxMasking: settings.syntaxMasking,
              askNeedsSystem2: settings.systemOne.escalateToSystem2,
            },
          );
          if (s1Res.s1Called) {
            await recordPrivacyAuditEvent({
              urlOrHost: settings.systemOne.baseUrl || settings.systemOne.provider,
              action: isLocalOnlySystemOneProvider(settings.systemOne)
                ? 'local_server_ai'
                : 'cloud_ai',
              bytesSent: utf8ByteLength(request.text),
              summary: `System-1 (${settings.systemOne.model}) · 0 output tokens`,
            });
            const activeProfile = resolveSiteEnglishProfile(request.hostname, settings);
            const activeLayers = await loadActiveProfileLayersForHost(
              settings,
              request.hostname,
              linterPool.peekLoadedLinter(activeProfile.dialect)?.getKnownRuleIds(),
            );
            offlineIssues = filterIssuesByContext(s1Res.approvedIssues, request.text, {
              syntaxMasking: settings.syntaxMasking,
              personalDictionary: settings.personalDictionary,
              enabledLexiconPacks: settings.enabledLexiconPacks,
              styleCartridges: settings.styleCartridges,
              disabledRules: settings.disabledRules,
              dialect: activeProfile.dialect,
              profileLayers: activeLayers,
            });
            shouldRunSystem2 = s1Res.needsSystem2;
            usedSystemOne = true;
            usedAI = true;
          }
        } catch (err) {
          aiError = err instanceof Error ? err.message : String(err);
        }
      }

      // Wheel-of-Fortune Stage 1 (#73): Apply high-confidence deterministic anchor fixes FIRST
      // so System-2 AI (CoEdIT-Small / llama.cpp / Ollama / BYOK) receives clean, anchor-solved
      // context instead of choking on raw broken-word clusters.
      const stage1Result = computeBulkFix(request.text, offlineIssues, 'safe');
      const stage1Text = stage1Result.fixedText;

      const canUseOnDevice =
        !settings.examSafeMode &&
        (settings.ai.provider === 'local_browser' || settings.ai.provider === 'chrome_builtin');
      const canUseConfiguredHttp =
        !settings.examSafeMode &&
        settings.ai.provider !== 'none' &&
        !canUseOnDevice &&
        settings.ai.model.trim().length > 0 &&
        (!settings.offlineOnly || isLocalOnlyAIProvider(settings.ai));

      if (shouldRunSystem2 && (canUseOnDevice || canUseConfiguredHttp)) {
        try {
          const aiRes = await runConfiguredContextAI(
            stage1Text,
            settings,
            'grammar',
            request.hostname,
          );
          aiIssues = aiRes.issues;
          usedSystem2 = true;
          usedAI = true;
        } catch (err) {
          aiError = err instanceof Error ? err.message : String(err);
        }
      }

      const stage2Result =
        aiIssues.length > 0
          ? computeBulkFix(stage1Text, resolveOverlappingIssues(aiIssues), 'safe')
          : {
              originalText: stage1Text,
              fixedText: stage1Text,
              applied: [],
              skipped: [],
              summary: 'Nothing to bulk fix.',
            };

      const result = composeStagedBulkFix(stage1Result, stage2Result);
      const appliedGenerativeFix = usedSystem2 && stage2Result.applied.length > 0;

      if (result.applied.length > 0 || appliedGenerativeFix) {
        await withStorageLock(async () => {
          let ledger = await loadLedger();
          let examLog =
            settings.examSafeMode || appliedGenerativeFix ? await loadExamSession() : null;
          const host = normalizeDomain(request.hostname ?? '') || 'local';
          for (const applied of result.applied) {
            ledger = recordFixInLedger(ledger, applied, request.text);
            if (
              examLog &&
              settings.examSafeMode &&
              !GENERATIVE_ISSUE_RULE_IDS.has(applied.ruleId)
            ) {
              examLog = recordExamSafeEdit(examLog, {
                hostname: host,
                ruleId: applied.ruleId,
                category: applied.category,
                problemText: applied.problemText,
                replacementText: applied.replacementText,
              });
            }
          }
          if (examLog && appliedGenerativeFix) {
            examLog = recordGenerativeRewriteEvent(examLog);
          }
          await saveLedger(ledger);
          if (examLog) await saveExamSession(examLog);
        });
      }
      const response: ExtensionResponseMap['SMART_FIX_CONTEXT'] = {
        result,
        usedAI,
        usedSystemOne,
        aiError,
      };
      return response;
    }

    case 'FIX_ADVISORY_ISSUE': {
      const settings = await loadSettings();
      if (settings.examSafeMode) {
        throw new Error(
          'Academic Exam-Safe Lock is active: generative AI fixes are disabled. Only Tier 0 deterministic spelling/punctuation/grammar fixes are allowed.',
        );
      }
      const caps = getEngineCapabilities(settings.ai);
      if (settings.ai.provider === 'none') {
        throw new Error(
          'Select Built-In Local Neural (CoEdIT), Ollama, or a cloud key in Settings to split/fix advisory warnings.',
        );
      }
      if (settings.ai.provider === 'local_browser') {
        if (!caps.simplify && request.issue.ruleId === 'LongSentences') {
          throw new Error(
            'Your selected local model only does grammar fixes. Switch to CoEdIT Small, Ollama, or a cloud model in Settings to split long sentences.',
          );
        }
        const aiRes = await runConfiguredContextAI(request.sentence, settings, 'simplify');
        const fixed = aiRes.correctedText?.trim() || request.sentence;
        await logGenerativeRewriteInExamSession();
        return { replacementText: fixed, engineLabel: aiRes.engineLabel };
      }
      const fixed = await aiClient.fixAdvisoryIssue(
        request.sentence,
        request.issue,
        settings.ai,
        settings.offlineOnly,
      );
      await recordPrivacyAuditEvent({
        urlOrHost: settings.ai.baseUrl || settings.ai.provider,
        action: isLocalOnlyAIProvider(settings.ai) ? 'local_server_ai' : 'cloud_ai',
        bytesSent: utf8ByteLength(request.sentence),
        summary: `Advisory fix (${request.issue.ruleId}) via ${settings.ai.provider}`,
      });
      await logGenerativeRewriteInExamSession();
      return {
        replacementText: fixed,
        engineLabel: `${settings.ai.provider} (${settings.ai.model})`,
      };
    }

    case 'APPLY_BULK_FIX': {
      const result = computeBulkFix(request.text, request.issues, request.scope);
      if (result.applied.length > 0) {
        const hasGenerativeFix = result.applied.some((a) =>
          GENERATIVE_ISSUE_RULE_IDS.has(a.ruleId),
        );
        await withStorageLock(async () => {
          const settings = await loadSettings();
          let ledger = await loadLedger();
          let examLog =
            settings.examSafeMode || hasGenerativeFix ? await loadExamSession() : null;
          const host = normalizeDomain(request.hostname ?? '') || 'local';
          for (const applied of result.applied) {
            ledger = recordFixInLedger(ledger, applied, request.text);
            if (
              examLog &&
              settings.examSafeMode &&
              !GENERATIVE_ISSUE_RULE_IDS.has(applied.ruleId)
            ) {
              examLog = recordExamSafeEdit(examLog, {
                hostname: host,
                ruleId: applied.ruleId,
                category: applied.category,
                problemText: applied.problemText,
                replacementText: applied.replacementText,
              });
            }
          }
          if (examLog && hasGenerativeFix) {
            examLog = recordGenerativeRewriteEvent(examLog);
          }
          await saveLedger(ledger);
          if (examLog) await saveExamSession(examLog);
        });
      }
      return { result };
    }

    case 'RECORD_SINGLE_FIX': {
      let updatedSettingsForBroadcast: UserSettings | null = null;
      await withStorageLock(async () => {
        const current = await loadSettings();
        let nextSettings = current;
        let settingsChanged = false;
        let ledger = await loadLedger();
        ledger = recordIssueFixInLedger(
          ledger,
          request.issue,
          request.replacementText,
          request.sourceText,
        );
        await saveLedger(ledger);
        const isGenerativeFix = GENERATIVE_ISSUE_RULE_IDS.has(request.issue.ruleId);
        if (current.examSafeMode || isGenerativeFix) {
          let examLog = await loadExamSession();
          if (isGenerativeFix) {
            examLog = recordGenerativeRewriteEvent(examLog);
          } else {
            examLog = recordExamSafeEdit(examLog, {
              hostname: normalizeDomain(request.hostname ?? '') || 'local',
              ruleId: request.issue.ruleId,
              category: request.issue.category,
              problemText: request.issue.problemText,
              replacementText: request.replacementText,
            });
          }
          await saveExamSession(examLog);
        }
        // Adaptive personal learning: auto-boost suggestion weight when user picks suggestion #2/#3+
        if (
          typeof request.suggestionIndex === 'number' &&
          request.suggestionIndex > 0 &&
          request.issue.category === 'spelling' &&
          request.issue.problemText.trim() &&
          request.replacementText.trim()
        ) {
          const probKey = request.issue.problemText.trim().toLowerCase();
          const repKey = request.replacementText.trim().toLowerCase();
          if (
            probKey !== repKey &&
            !isUnsafePrototypeKey(probKey) &&
            !isUnsafePrototypeKey(repKey)
          ) {
            const nextBoosts: Record<string, Record<string, number>> = {};
            for (const [k, v] of Object.entries(nextSettings.suggestionBoosts)) {
              if (!isUnsafePrototypeKey(k)) nextBoosts[k] = { ...v };
            }
            if (!Object.hasOwn(nextBoosts, probKey)) nextBoosts[probKey] = {};
            const prevWeight = Object.hasOwn(nextBoosts[probKey], repKey)
              ? nextBoosts[probKey][repKey]
              : 0;
            nextBoosts[probKey][repKey] = Math.min(20, prevWeight + 1);
            const start = Math.max(0, request.issue.span.start - 24);
            const end = Math.min(request.sourceText.length, request.issue.span.end + 24);
            const snippet = request.sourceText.slice(start, end).replace(/\s+/g, ' ').trim();
            nextSettings = {
              ...nextSettings,
              suggestionBoosts: nextBoosts,
              missLog: [
                ...nextSettings.missLog,
                {
                  problemText: request.issue.problemText.trim().slice(0, 64),
                  suggestedTop: request.issue.suggestions[0]?.replacementText ?? '',
                  userFix: request.replacementText.trim().slice(0, 96),
                  action: 'pick_alt' as const,
                  contextSnippet: snippet.slice(0, 140),
                  timestamp: Date.now(),
                },
              ].slice(-200),
            };
            settingsChanged = true;
          }
        }
        if (request.sourceText.length >= 40) {
          const nextDna = updateVoiceDna(nextSettings.voiceDna, request.sourceText);
          if (nextDna.samplesAnalyzed !== nextSettings.voiceDna.samplesAnalyzed) {
            nextSettings = { ...nextSettings, voiceDna: nextDna };
            settingsChanged = true;
          }
        }
        if (settingsChanged) {
          updatedSettingsForBroadcast = await saveSettings(nextSettings);
        }
      });
      if (updatedSettingsForBroadcast) {
        await broadcastSettings(updatedSettingsForBroadcast);
      }
      return { recorded: true };
    }

    case 'SAVE_PERSONAL_FIX': {
      const problemKey = request.problemText.trim().toLowerCase();
      const replacement = request.replacementText.trim();
      if (
        !problemKey ||
        !replacement ||
        problemKey === replacement.toLowerCase() ||
        isUnsafePrototypeKey(problemKey) ||
        isUnsafePrototypeKey(replacement)
      ) {
        const current = await loadSettings();
        const localStatus = await getHydratedLocalStatus(current.ai.model);
        return { settings: toContentScriptSettings(current), localStatus };
      }
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        const nextReplacements = {
          ...current.personalReplacements,
          [problemKey]: replacement.slice(0, 96),
        };
        const nextMissLog = [
          ...current.missLog,
          {
            problemText: request.problemText.trim().slice(0, 64),
            suggestedTop: (request.suggestedTop ?? '').trim().slice(0, 96),
            userFix: replacement.slice(0, 96),
            action: 'custom_fix' as const,
            contextSnippet: (request.contextSnippet ?? '').trim().slice(0, 140),
            timestamp: Date.now(),
          },
        ].slice(-200);
        return saveSettings(
          mergeSettings({
            ...current,
            personalReplacements: nextReplacements,
            missLog: nextMissLog,
          }),
        );
      });
      await broadcastSettings(next);
      const localStatus = await getHydratedLocalStatus(next.ai.model);
      return { settings: toContentScriptSettings(next), localStatus };
    }

    case 'REMOVE_PERSONAL_REPLACEMENT': {
      const target = request.problemText.trim().toLowerCase();
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        if (isUnsafePrototypeKey(target)) return current;
        const nextReplacements = { ...current.personalReplacements };
        if (Object.hasOwn(nextReplacements, target)) {
          delete nextReplacements[target];
        }
        return saveSettings({ ...current, personalReplacements: nextReplacements });
      });
      await broadcastSettings(next);
      return { settings: next, ledger: await loadLedger() };
    }

    case 'IMPORT_PERSONAL_PROFILE': {
      const imported = await withStorageLock(async () => {
        const current = await loadSettings();
        const res = importPersonalTypoProfile(request.json, current);
        const saved = await saveSettings(res.settings);
        return {
          settings: saved,
          addedWords: res.addedWords,
          addedReplacements: res.addedReplacements,
          addedBoosts: res.addedBoosts,
        };
      });
      await broadcastSettings(imported.settings);
      return imported;
    }

    case 'EXPORT_PERSONAL_PROFILE': {
      const settings = await loadSettings();
      return { profile: exportPersonalTypoProfile(settings) };
    }

    case 'RECORD_DRILL_OUTCOME': {
      const ledger = await withStorageLock(async () => {
        const current = await loadLedger();
        const updated = recordDrillOutcome(current, request.ruleId, request.correct);
        return saveLedger(updated);
      });
      return { ledger };
    }

    case 'ADD_TO_DICTIONARY': {
      const word = request.word.trim();
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        if (word && !current.personalDictionary.some((w) => w.toLowerCase() === word.toLowerCase())) {
          const nextMissLog = [
            ...current.missLog,
            {
              problemText: word.slice(0, 64),
              suggestedTop: (request.suggestedTop ?? '').trim().slice(0, 96),
              userFix: word.slice(0, 96),
              action: 'keep_word' as const,
              contextSnippet: (request.contextSnippet ?? '').trim().slice(0, 140),
              timestamp: Date.now(),
            },
          ].slice(-200);
          return saveSettings({
            ...current,
            personalDictionary: [...current.personalDictionary, word],
            missLog: nextMissLog,
          });
        }
        return current;
      });
      await broadcastSettings(next);
      const localStatus = await getHydratedLocalStatus(next.ai.model);
      return { settings: toContentScriptSettings(next), localStatus };
    }

    case 'REMOVE_FROM_DICTIONARY': {
      const target = request.word.trim().toLowerCase();
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        return saveSettings({
          ...current,
          personalDictionary: current.personalDictionary.filter(
            (w) => w.trim().toLowerCase() !== target,
          ),
        });
      });
      await broadcastSettings(next);
      return { settings: next, ledger: await loadLedger() };
    }

    case 'DISABLE_RULE': {
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        if (!current.disabledRules.includes(request.ruleId)) {
          return saveSettings({
            ...current,
            disabledRules: [...current.disabledRules, request.ruleId],
          });
        }
        return current;
      });
      await broadcastSettings(next);
      const localStatus = await getHydratedLocalStatus(next.ai.model);
      return { settings: toContentScriptSettings(next), localStatus };
    }

    case 'REWRITE_TEXT': {
      const settings = await loadSettings();
      if (settings.examSafeMode) {
        throw new Error(
          'Academic Exam-Safe Lock is active: generative AI rewrites are hard-locked off. Only Tier 0 deterministic spelling/punctuation/grammar fixes are allowed.',
        );
      }
      const caps = getEngineCapabilities(settings.ai);
      let result: RewriteResult;
      if (settings.ai.provider === 'chrome_builtin') {
        const { rewrittenText } = await callOffscreen<{ rewrittenText: string }>({
          type: 'OFFSCREEN_CHROME_BUILTIN_REWRITE',
          text: request.text,
          preset: request.preset,
          offlineOnly: settings.offlineOnly,
          voiceDna: settings.voiceDna,
        });
        result = {
          originalText: request.text,
          rewrittenText: rewrittenText || request.text,
          preset: request.preset,
          provider: 'chrome_builtin',
          model: 'gemini-nano',
        };
      } else if (settings.ai.provider === 'local_browser') {
        if (caps.toneRewrite && request.preset !== 'minimal_voice_lock') {
          const modelId = getLocalBrowserModelSpec(settings.ai.model).id;
          const cachedIds = await loadCachedModelIds();
          if (settings.offlineOnly && !cachedIds.includes(modelId)) {
            throw new Error(
              'Offline-Only mode is active and the local SLM is not cached yet. Disable Offline-Only once to download it.',
            );
          }
          const { rewrittenText } = await callOffscreen<{ rewrittenText: string }>({
            type: 'OFFSCREEN_REWRITE_TEXT',
            modelId,
            text: request.text,
            preset: request.preset,
            offlineOnly: settings.offlineOnly,
            voiceDna: settings.voiceDna,
          });
          result = {
            originalText: request.text,
            rewrittenText: rewrittenText || request.text,
            preset: request.preset,
            provider: 'local_browser',
            model: modelId,
          };
        } else if (request.preset !== 'minimal_voice_lock' && !caps.toneRewrite) {
          if ((request.preset === 'concise' || request.preset === 'direct') && caps.simplify) {
            const aiRes = await runConfiguredContextAI(request.text, settings, 'simplify');
            result = {
              originalText: request.text,
              rewrittenText: aiRes.correctedText || request.text,
              preset: request.preset,
              provider: 'local_browser',
              model: settings.ai.model,
            };
          } else {
            throw new Error(
              'Tone rewrites (Formal, Casual, Direct) require Ollama, LM Studio, or a cloud API key in Settings.',
            );
          }
        } else {
          const aiRes = await runConfiguredContextAI(request.text, settings, 'grammar');
          result = {
            originalText: request.text,
            rewrittenText: aiRes.correctedText || request.text,
            preset: request.preset,
            provider: 'local_browser',
            model: settings.ai.model,
          };
        }
      } else {
        result = await aiClient.rewriteText(
          request.text,
          request.preset,
          settings.ai,
          settings.offlineOnly,
          settings.syntaxMasking,
          settings.voiceDna,
        );
        await recordPrivacyAuditEvent({
          urlOrHost: settings.ai.baseUrl || settings.ai.provider,
          action: isLocalOnlyAIProvider(settings.ai) ? 'local_server_ai' : 'cloud_ai',
          bytesSent: utf8ByteLength(request.text),
          summary: `Rewrite (${request.preset}) via ${settings.ai.provider}`,
        });
      }
      await logGenerativeRewriteInExamSession();
      return { result };
    }

    case 'EXPLAIN_ISSUE_AI': {
      const settings = await loadSettings();
      if (settings.examSafeMode) {
        throw new Error(
          'Academic Exam-Safe Lock is active: generative AI tutor explanations are disabled. Use built-in offline Grammar Tutor lessons instead.',
        );
      }
      const caps = getEngineCapabilities(settings.ai);
      if (!caps.explain) {
        throw new Error(
          'Custom sentence-level AI explanations require SmolLM2/Qwen2.5, Chrome Gemini Nano, Ollama, LM Studio, or a cloud API key in Settings.',
        );
      }
      if (settings.ai.provider === 'chrome_builtin') {
        const result = await callOffscreen({
          type: 'OFFSCREEN_CHROME_BUILTIN_EXPLAIN',
          sentence: request.sentence,
          issue: request.issue,
          offlineOnly: settings.offlineOnly,
        });
        return { result };
      }
      if (settings.ai.provider === 'local_browser') {
        const modelId = getLocalBrowserModelSpec(settings.ai.model).id;
        const result = await callOffscreen({
          type: 'OFFSCREEN_EXPLAIN_ISSUE',
          modelId,
          sentence: request.sentence,
          issue: request.issue,
          offlineOnly: settings.offlineOnly,
        });
        return { result };
      }
      const result = await aiClient.explainIssue(
        request.sentence,
        request.issue,
        settings.ai,
        settings.offlineOnly,
      );
      await recordPrivacyAuditEvent({
        urlOrHost: settings.ai.baseUrl || settings.ai.provider,
        action: isLocalOnlyAIProvider(settings.ai) ? 'local_server_ai' : 'cloud_ai',
        bytesSent: utf8ByteLength(request.sentence),
        summary: `AI tutor explain (${request.issue.ruleId}) via ${settings.ai.provider}`,
      });
      return { result };
    }

    case 'PRELOAD_LOCAL_MODEL': {
      const settings = await loadSettings();
      const spec = getLocalBrowserModelSpec(request.modelId || settings.ai.model);
      const modelId = spec.id;
      const cachedIds = await loadCachedModelIds();
      const wasCached = cachedIds.includes(modelId);
      if (settings.offlineOnly && !wasCached) {
        throw new Error(
          'Offline-Only mode is enabled. Disable Offline-Only temporarily to download and cache the local model.',
        );
      }
      const status = await callOffscreen<LocalModelStatus>({
        type: 'OFFSCREEN_PRELOAD',
        modelId,
        offlineOnly: settings.offlineOnly,
      });
      cachedLocalStatus = status;
      await savePersistedModelStatus(status);
      if (status.state === 'ready') {
        await markModelCached(modelId);
        if (!wasCached) {
          await recordPrivacyAuditEvent({
            urlOrHost: 'huggingface.co',
            action: 'model_download',
            bytesSent: utf8ByteLength(modelId),
            summary: `Downloaded & cached ${modelId} (${spec.sizeLabel})`,
          });
        }
      }
      await broadcastSettings(settings);
      return { status };
    }

    case 'GET_LOCAL_MODEL_STATUS': {
      const settings = await loadSettings();
      const status = await getHydratedLocalStatus(settings.ai.model);
      return { status };
    }

    case 'OPEN_DASHBOARD': {
      const hash = request.tab ? `#${request.tab}` : '';
      const baseUrl = chrome.runtime.getURL('dashboard.html');
      const targetUrl = `${baseUrl}${hash}`;
      const existingTabs = await chrome.tabs.query({ url: `${baseUrl}*` });
      if (existingTabs[0]?.id !== undefined) {
        await chrome.tabs.update(existingTabs[0].id, { active: true, url: targetUrl });
        if (existingTabs[0].windowId !== undefined) {
          await chrome.windows.update(existingTabs[0].windowId, { focused: true }).catch(() => {});
        }
      } else {
        await chrome.tabs.create({ url: targetUrl });
      }
      return { opened: true };
    }

    case 'GET_DRILLS': {
      const ledger = await loadLedger();
      return { drills: generatePracticeDrills(ledger, request.limit ?? 5) };
    }

    case 'RESET_LEDGER': {
      const empty = createEmptyLedger();
      await withStorageLock(() => saveLedger(empty));
      return { ledger: empty };
    }

    case 'IMPORT_BACKUP': {
      const imported = await withStorageLock(async () => {
        const current = await loadSettings();
        const { settings, ledger } = importUserData(request.json, current);
        const savedSettings = await saveSettings(settings);
        const savedLedger = await saveLedger(ledger);
        return { settings: savedSettings, ledger: savedLedger };
      });
      await broadcastSettings(imported.settings);
      return imported;
    }

    case 'TEST_AI_CONNECTION': {
      const settings = await loadSettings();
      if (settings.examSafeMode) {
        throw new Error(
          'Academic Exam-Safe Lock is active: disable Exam-Safe Lock to test AI providers.',
        );
      }
      if (settings.ai.provider === 'local_browser' || settings.ai.provider === 'chrome_builtin') {
        const aiRes = await runConfiguredContextAI(
          "She don't like paywalls and its not working decent.",
          settings,
          'grammar',
        );
        return {
          ok: true,
          reply: `${aiRes.engineLabel} → "${aiRes.correctedText}"`,
        };
      }
      const reply = await aiClient.complete(
        settings.ai,
        'Reply with the single word: READY',
        'Connection test.',
        settings.offlineOnly,
      );
      await recordPrivacyAuditEvent({
        urlOrHost: settings.ai.baseUrl || settings.ai.provider,
        action: isLocalOnlyAIProvider(settings.ai) ? 'local_server_ai' : 'cloud_ai',
        bytesSent: utf8ByteLength('Connection test.'),
        summary: `Connection test (${settings.ai.provider})`,
      });
      return { ok: true, reply };
    }

    case 'TEST_SYSTEM_ONE_CONNECTION': {
      const settings = await loadSettings();
      if (settings.examSafeMode) {
        throw new Error(
          'Academic Exam-Safe Lock is active: disable Exam-Safe Lock to test System-1 Decision models.',
        );
      }
      const res = await systemOneClient.testConnection(settings.systemOne, settings.offlineOnly);
      await recordPrivacyAuditEvent({
        urlOrHost: settings.systemOne.baseUrl || settings.systemOne.provider,
        action: isLocalOnlySystemOneProvider(settings.systemOne) ? 'local_server_ai' : 'cloud_ai',
        bytesSent: utf8ByteLength('Quick heads up: we wont be able to ship the SSO patch until Thursday.'),
        summary: `System-1 test (${settings.systemOne.model})`,
      });
      return res;
    }

    case 'GET_PRIVACY_AUDIT': {
      return { audit: await loadPrivacyAudit() };
    }

    case 'CLEAR_PRIVACY_AUDIT': {
      return { audit: await clearPrivacyAudit() };
    }

    case 'GET_EXAM_RECEIPT': {
      const [settings, examLog, audit] = await Promise.all([
        loadSettings(),
        loadExamSession(),
        loadPrivacyAudit(),
      ]);
      const unsigned = buildHumanAuthorshipReceipt(examLog, {
        examSafeModeActive: settings.examSafeMode,
        voiceDna: settings.voiceDna,
        externalNetworkBytes: audit.totalExternalBytes,
      });
      const receipt = await signHumanAuthorshipReceipt(unsigned);
      const markdown = formatHumanAuthorshipReceiptMarkdown(receipt);
      return { receipt, markdown };
    }

    case 'RESET_EXAM_SESSION': {
      const session = await withStorageLock(() => resetExamSession());
      return { session };
    }

    case 'CHECK_FOR_UPDATES': {
      const settings = await loadSettings();
      const currentVersion =
        (typeof chrome !== 'undefined' ? chrome.runtime?.getManifest?.()?.version : undefined) ||
        '0.0.0';
      const checkedAt = Date.now();

      if (settings.offlineOnly || settings.examSafeMode) {
        return {
          currentVersion,
          latestVersion: currentVersion,
          updateAvailable: false,
          releaseUrl: GITHUB_RELEASES_PAGE,
          checkedAt,
          offlineBlocked: true,
          message: settings.examSafeMode
            ? 'Blocked by Academic Exam-Safe Mode (0 B sent). Turn Exam-Safe Mode OFF to check GitHub Releases, or open Releases manually.'
            : 'Blocked by Offline-Only Privacy Kill Switch (0 B sent). Turn Offline-Only OFF temporarily to check GitHub Releases, or open Releases manually.',
        };
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      try {
        await recordPrivacyAuditEvent({
          urlOrHost: GITHUB_LATEST_RELEASE_API,
          action: 'update_check',
          bytesSent: utf8ByteLength(GITHUB_LATEST_RELEASE_API),
          summary: 'Manual GitHub Releases version check (0 user data sent)',
        });
        const res = await fetch(GITHUB_LATEST_RELEASE_API, {
          headers: { Accept: 'application/vnd.github+json' },
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`GitHub Releases check returned HTTP ${res.status}`);
        }
        const data = (await res.json()) as {
          tag_name?: string;
          html_url?: string;
          published_at?: string;
        };
        const latestVersion = String(data.tag_name || currentVersion).trim().replace(/^v/i, '');
        const safeReleaseUrl =
          typeof data.html_url === 'string' &&
          data.html_url.startsWith('https://github.com/BrianV1981/aim-grammar/releases')
            ? data.html_url
            : GITHUB_RELEASES_PAGE;
        const updateAvailable = compareSemver(latestVersion, currentVersion) > 0;
        return {
          currentVersion,
          latestVersion,
          updateAvailable,
          releaseUrl: safeReleaseUrl,
          checkedAt,
          publishedAt: typeof data.published_at === 'string' ? data.published_at : undefined,
          message: updateAvailable
            ? `Update available: v${latestVersion} (you are running v${currentVersion}).`
            : `You are up to date (v${currentVersion}).`,
        };
      } finally {
        clearTimeout(timeout);
      }
    }
  }
}

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener(
    (
      request: ExtensionRequest & { target?: string; status?: LocalModelStatus },
      sender: chrome.runtime.MessageSender,
      sendResponse: (response: MessageEnvelope<unknown>) => void,
    ) => {
      if (request?.target === 'offscreen') return false;

      if ((request as { type?: string })?.type === 'OFFSCREEN_MODEL_STATUS' && request.status) {
        cachedLocalStatus = request.status;
        void savePersistedModelStatus(request.status);
        return false;
      }

      handleExtensionRequest(request, sender)
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err: unknown) => {
          const message = err instanceof Error ? err.message : String(err);
          sendResponse({ ok: false, error: message });
        });
      return true;
    },
  );
}

if (typeof chrome !== 'undefined' && chrome.commands?.onCommand) {
  chrome.commands.onCommand.addListener(async (command) => {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!activeTab?.id) return;

    if (command === 'toggle-mode') {
      const next = await withStorageLock(async () => {
        const current = await loadSettings();
        return saveSettings({
          ...current,
          mode: current.mode === 'fast' ? 'tutor' : 'fast',
        });
      });
      await broadcastSettings(next);
      return;
    }

    const msg: TabCommandMessage | null =
      command === 'fix-all-spelling'
        ? { type: 'CMD_FIX_ALL_SPELLING' }
        : command === 'fix-all-safe'
          ? { type: 'CMD_FIX_ALL_SAFE' }
          : command === 'smart-fix'
            ? { type: 'CMD_SMART_FIX' }
            : null;

    if (msg) {
      chrome.tabs.sendMessage(activeTab.id, msg).catch(() => {
        // active tab may not have a content script
      });
    }
  });
}
