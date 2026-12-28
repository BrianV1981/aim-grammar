import {
  isDomainEnabled,
  normalizeDomain,
  type MistakeLedger,
  type UserSettings,
} from '@aim-grammar/core';
import { sendRuntimeMessage } from '../shared/messages.js';

let currentHost = '';
let currentSettings: UserSettings | null = null;
let currentLedger: MistakeLedger | null = null;

function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function render(settings: UserSettings, ledger: MistakeLedger): void {
  currentSettings = settings;
  currentLedger = ledger;

  el<HTMLInputElement>('toggle-enabled').checked = settings.enabled;
  el<HTMLInputElement>('toggle-offline').checked = settings.offlineOnly;
  const autoAiEl = el<HTMLInputElement>('toggle-auto-ai');
  const canUseAi =
    settings.ai.provider === 'local_browser' ||
    (!settings.offlineOnly && settings.ai.provider !== 'none');
  autoAiEl.checked = settings.autoContextAI && canUseAi;
  autoAiEl.disabled = !canUseAi;

  const fastBtn = el<HTMLButtonElement>('mode-fast');
  const tutorBtn = el<HTMLButtonElement>('mode-tutor');
  fastBtn.className = settings.mode === 'fast' ? 'active' : '';
  tutorBtn.className = settings.mode === 'tutor' ? 'active tutor' : '';

  const siteRow = el<HTMLDivElement>('site-row');
  if (!currentHost) {
    siteRow.style.display = 'none';
  } else {
    siteRow.style.display = 'flex';
    const enabledOnSite = isDomainEnabled(currentHost, settings);
    el<HTMLElement>('site-name').textContent = currentHost;
    el<HTMLElement>('site-status').textContent = enabledOnSite
      ? 'Active on this site'
      : 'Paused on this site';
    el<HTMLButtonElement>('btn-toggle-site').textContent = enabledOnSite
      ? 'Pause Site'
      : 'Enable Site';
  }

  el<HTMLElement>('stat-total').textContent = String(ledger.totalFixes);
  el<HTMLElement>('stat-spelling').textContent = String(ledger.totalSpellingFixes);
  el<HTMLElement>('stat-grammar').textContent = String(ledger.totalGrammarFixes);

  const topEntry = Object.values(ledger.entries).sort((a, b) => b.count - a.count)[0];
  el<HTMLElement>('top-weakness').textContent = topEntry
    ? `Top: ${topEntry.title} (${topEntry.count}x)`
    : 'No fixes logged yet';
}

async function applySettingsPatch(patch: Partial<UserSettings>): Promise<void> {
  try {
    const next = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: patch });
    render(next.settings, next.ledger);
  } catch {
    if (currentSettings && currentLedger) {
      render(currentSettings, currentLedger);
    }
  }
}

async function init(): Promise<void> {
  const versionBadge = document.getElementById('popup-version');
  if (versionBadge) {
    versionBadge.textContent = `v${chrome.runtime.getManifest().version}`;
  }
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url && /^https?:\/\//i.test(tab.url)) {
      currentHost = normalizeDomain(tab.url);
    }
  } catch {
    currentHost = '';
  }

  try {
    const state = await sendRuntimeMessage({ type: 'GET_STATE' });
    render(state.settings, state.ledger);
  } catch {
    return;
  }

  el<HTMLInputElement>('toggle-enabled').addEventListener('change', (e) => {
    void applySettingsPatch({ enabled: (e.target as HTMLInputElement).checked });
  });

  el<HTMLInputElement>('toggle-offline').addEventListener('change', (e) => {
    void applySettingsPatch({ offlineOnly: (e.target as HTMLInputElement).checked });
  });

  el<HTMLInputElement>('toggle-auto-ai').addEventListener('change', (e) => {
    void applySettingsPatch({ autoContextAI: (e.target as HTMLInputElement).checked });
  });

  el<HTMLButtonElement>('mode-fast').addEventListener('click', () => {
    if (currentSettings?.mode === 'fast') return;
    void applySettingsPatch({ mode: 'fast' });
  });

  el<HTMLButtonElement>('mode-tutor').addEventListener('click', () => {
    if (currentSettings?.mode === 'tutor') return;
    void applySettingsPatch({ mode: 'tutor' });
  });

  el<HTMLButtonElement>('btn-toggle-site').addEventListener('click', async () => {
    if (!currentHost) return;
    try {
      const next = await sendRuntimeMessage({ type: 'TOGGLE_SITE', hostname: currentHost });
      render(next.settings, next.ledger);
    } catch {
      if (currentSettings && currentLedger) render(currentSettings, currentLedger);
    }
  });

  el<HTMLButtonElement>('btn-open-dashboard').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });
}

void init();
