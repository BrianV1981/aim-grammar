import {
  createEmptyExamSession,
  createEmptyLedger,
  mergeSettings,
  sanitizeExamSession,
  type ExamSafeSessionLog,
  type LocalModelStatus,
  type MistakeLedger,
  type UserSettings,
} from '@aim-grammar/core';

const SETTINGS_KEY = 'aim_grammar_settings_v1';
const LEDGER_KEY = 'aim_grammar_ledger_v1';
const MODEL_CACHE_KEY = 'aim_grammar_cached_models_v1';
const SESSION_STATUS_KEY = 'aim_grammar_local_status_v1';
const EXAM_SESSION_KEY = 'aim_grammar_exam_session_v1';

let storageQueue: Promise<unknown> = Promise.resolve();

/**
 * Serializes read-modify-write operations on chrome.storage so concurrent tabs or rapid
 * suggestion clicks never overwrite each other's updates.
 */
export function withStorageLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = storageQueue.then(fn, fn);
  storageQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export async function loadSettings(): Promise<UserSettings> {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  return mergeSettings(stored[SETTINGS_KEY] as Partial<UserSettings> | undefined);
}

export async function saveSettings(settings: UserSettings): Promise<UserSettings> {
  const normalized = mergeSettings(settings);
  await chrome.storage.local.set({ [SETTINGS_KEY]: normalized });
  return normalized;
}

export async function loadLedger(): Promise<MistakeLedger> {
  const stored = await chrome.storage.local.get(LEDGER_KEY);
  const raw = stored[LEDGER_KEY] as Partial<MistakeLedger> | undefined;
  if (!raw || typeof raw !== 'object') {
    return createEmptyLedger();
  }
  return {
    totalFixes: raw.totalFixes ?? 0,
    totalSpellingFixes: raw.totalSpellingFixes ?? 0,
    totalGrammarFixes: raw.totalGrammarFixes ?? 0,
    entries: raw.entries ?? {},
  };
}

export async function saveLedger(ledger: MistakeLedger): Promise<MistakeLedger> {
  await chrome.storage.local.set({ [LEDGER_KEY]: ledger });
  return ledger;
}

export async function loadCachedModelIds(): Promise<string[]> {
  const stored = await chrome.storage.local.get(MODEL_CACHE_KEY);
  const raw = stored[MODEL_CACHE_KEY];
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
}

export async function markModelCached(modelId: string): Promise<void> {
  await withStorageLock(async () => {
    const existing = await loadCachedModelIds();
    if (!existing.includes(modelId)) {
      await chrome.storage.local.set({ [MODEL_CACHE_KEY]: [...existing, modelId] });
    }
  });
}

export async function loadPersistedModelStatus(): Promise<LocalModelStatus | null> {
  try {
    const area = chrome.storage.session ?? chrome.storage.local;
    const stored = await area.get(SESSION_STATUS_KEY);
    const raw = stored[SESSION_STATUS_KEY] as LocalModelStatus | undefined;
    return raw && typeof raw === 'object' ? raw : null;
  } catch {
    return null;
  }
}

export async function savePersistedModelStatus(status: LocalModelStatus): Promise<void> {
  try {
    const area = chrome.storage.session ?? chrome.storage.local;
    await area.set({ [SESSION_STATUS_KEY]: status });
  } catch {
    // ignore session storage errors
  }
}

export async function loadExamSession(): Promise<ExamSafeSessionLog> {
  const stored = await chrome.storage.local.get(EXAM_SESSION_KEY);
  const raw = stored[EXAM_SESSION_KEY];
  if (!raw) {
    const fresh = createEmptyExamSession();
    await chrome.storage.local.set({ [EXAM_SESSION_KEY]: fresh });
    return fresh;
  }
  return sanitizeExamSession(raw);
}

export async function saveExamSession(session: ExamSafeSessionLog): Promise<ExamSafeSessionLog> {
  const clean = sanitizeExamSession(session);
  await chrome.storage.local.set({ [EXAM_SESSION_KEY]: clean });
  return clean;
}

export async function resetExamSession(): Promise<ExamSafeSessionLog> {
  const fresh = createEmptyExamSession();
  await chrome.storage.local.set({ [EXAM_SESSION_KEY]: fresh });
  return fresh;
}
