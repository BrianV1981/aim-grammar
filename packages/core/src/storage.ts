import { getDefaultProviderConfig } from './ai.js';
import type { MistakeLedger, UserSettings } from './types.js';
import { createEmptyLedger } from './tutor.js';

export const DEFAULT_SETTINGS: UserSettings = {
  enabled: true,
  mode: 'fast',
  dialect: 'American',
  offlineOnly: false,
  autoContextAI: false,
  syntaxMasking: true,
  showFloatingBadge: true,
  siteFilterMode: 'blocklist',
  blockedDomains: [],
  allowedDomains: [],
  personalDictionary: [],
  disabledRules: [],
  ai: getDefaultProviderConfig('local_browser'),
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

export function isDomainEnabled(hostname: string, settings: UserSettings): boolean {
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

export function mergeSettings(partial?: Partial<UserSettings> | null): UserSettings {
  if (!partial) return { ...DEFAULT_SETTINGS, ai: { ...DEFAULT_SETTINGS.ai } };
  return {
    ...DEFAULT_SETTINGS,
    ...partial,
    blockedDomains: Array.isArray(partial.blockedDomains)
      ? partial.blockedDomains
      : DEFAULT_SETTINGS.blockedDomains,
    allowedDomains: Array.isArray(partial.allowedDomains)
      ? partial.allowedDomains
      : DEFAULT_SETTINGS.allowedDomains,
    personalDictionary: Array.isArray(partial.personalDictionary)
      ? partial.personalDictionary
      : DEFAULT_SETTINGS.personalDictionary,
    disabledRules: Array.isArray(partial.disabledRules)
      ? partial.disabledRules
      : DEFAULT_SETTINGS.disabledRules,
    ai: {
      ...DEFAULT_SETTINGS.ai,
      ...(partial.ai ?? {}),
    },
  };
}

export interface PortableUserBackup {
  version: 1;
  exportedAt: string;
  settings: Omit<UserSettings, 'ai'> & { ai: Omit<UserSettings['ai'], 'apiKey'> };
  ledger: MistakeLedger;
}

/**
 * Exports settings & mistake ledger as portable JSON (redacting API keys by default).
 */
export function exportUserData(settings: UserSettings, ledger: MistakeLedger): PortableUserBackup {
  const { apiKey: _redacted, ...safeAi } = settings.ai;
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: {
      ...settings,
      ai: safeAi,
    },
    ledger: ledger ?? createEmptyLedger(),
  };
}
