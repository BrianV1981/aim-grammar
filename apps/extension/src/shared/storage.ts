import {
  createEmptyLedger,
  mergeSettings,
  type MistakeLedger,
  type UserSettings,
} from '@aim-grammar/core';

const SETTINGS_KEY = 'aim_grammar_settings_v1';
const LEDGER_KEY = 'aim_grammar_ledger_v1';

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
