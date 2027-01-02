import {
  COLOR_THEMES,
  applyEnglishProfilePreset,
  dialectToBcp47,
  isDomainEnabled,
  isLocalOnlyAIProvider,
  isLocalOnlySystemOneProvider,
  isReadingCompanionPageEnabled,
  normalizeDomain,
  resolveSiteEnglishProfile,
  resolveSiteRegister,
  type ColorTheme,
  type EnglishProfilePresetId,
  type MistakeLedger,
  type ReadingCompanionDensity,
  type SiteEnglishProfileOverride,
  type UserSettings,
  type WritingRegister,
} from '@aim-grammar/core';
import { sendRuntimeMessage } from '../shared/messages.js';
import { formatBytes } from '../shared/privacyLog.js';
import {
  attachElementScramble,
  attachGlobalStandaloneButtonScrambles,
} from '../shared/scramble.js';

let currentHost = '';
let currentSettings: UserSettings | null = null;
let currentLedger: MistakeLedger | null = null;

function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function applyTheme(theme: ColorTheme): void {
  document.documentElement.setAttribute('data-theme', theme);
}

function renderThemeDots(activeTheme: ColorTheme): void {
  const container = el<HTMLDivElement>('popup-theme-dots');
  const label = el<HTMLSpanElement>('popup-theme-name');
  const activeSpec = COLOR_THEMES.find((t) => t.id === activeTheme) ?? COLOR_THEMES[0];
  label.textContent = activeSpec.name.toUpperCase();

  container.innerHTML = '';
  for (const spec of COLOR_THEMES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `theme-dot-btn ${spec.id === activeTheme ? 'active' : ''}`;
    btn.title = `${spec.name} — ${spec.tagline}`;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(spec.id === activeTheme));
    btn.setAttribute('aria-label', spec.name);
    btn.style.background = spec.bg;
    btn.style.border = `2px solid ${spec.accent}`;

    const inner = document.createElement('span');
    inner.className = 'theme-dot-inner';
    inner.style.background = spec.accent;
    btn.appendChild(inner);

    btn.addEventListener('click', () => {
      if (currentSettings?.theme === spec.id) return;
      applyTheme(spec.id);
      renderThemeDots(spec.id);
      void applySettingsPatch({ theme: spec.id });
    });

    container.appendChild(btn);
  }
}

function render(settings: UserSettings, ledger: MistakeLedger): void {
  currentSettings = settings;
  currentLedger = ledger;

  applyTheme(settings.theme);
  renderThemeDots(settings.theme);

  const aiAllowed =
    !settings.examSafeMode &&
    settings.ai.provider !== 'none' &&
    (!settings.offlineOnly || isLocalOnlyAIProvider(settings.ai));
  const s1Allowed =
    !settings.examSafeMode &&
    settings.systemOne.provider !== 'none' &&
    (!settings.offlineOnly || isLocalOnlySystemOneProvider(settings.systemOne));

  const enginePill = el<HTMLSpanElement>('popup-engine-pill');
  if (settings.examSafeMode) {
    enginePill.textContent = 'EXAM-SAFE';
  } else if (settings.ai.provider === 'local_browser') {
    enginePill.textContent = settings.offlineOnly ? 'OFFLINE AI' : 'LOCAL AI';
  } else if (settings.ai.provider === 'chrome_builtin') {
    enginePill.textContent = 'GEMINI NANO';
  } else if (aiAllowed && settings.ai.provider === 'llama_cpp') {
    enginePill.textContent = 'LLAMA.CPP';
  } else if (aiAllowed && settings.ai.provider === 'lm_studio') {
    enginePill.textContent = 'LM STUDIO';
  } else if (aiAllowed && settings.ai.provider === 'ollama') {
    enginePill.textContent = 'OLLAMA';
  } else if (aiAllowed) {
    enginePill.textContent = settings.ai.provider.replace('_compatible', '').toUpperCase();
  } else if (s1Allowed) {
    enginePill.textContent = 'SYSTEM-1';
  } else {
    enginePill.textContent = 'HARPER';
  }

  el<HTMLInputElement>('toggle-enabled').checked = settings.enabled;
  el<HTMLInputElement>('toggle-offline').checked = settings.offlineOnly;
  el<HTMLInputElement>('toggle-exam-safe').checked = settings.examSafeMode;
  const autoAiEl = el<HTMLInputElement>('toggle-auto-ai');
  const canUseAi = aiAllowed || s1Allowed;
  autoAiEl.checked = settings.autoContextAI && canUseAi;
  autoAiEl.disabled = !canUseAi;

  const fastBtn = el<HTMLButtonElement>('mode-fast');
  const tutorBtn = el<HTMLButtonElement>('mode-tutor');
  fastBtn.className = settings.mode === 'fast' ? 'active' : '';
  tutorBtn.className = settings.mode === 'tutor' ? 'active tutor' : '';

  const siteRow = el<HTMLDivElement>('site-row');
  const regRow = el<HTMLDivElement>('register-row');
  const siteProfileRow = el<HTMLDivElement>('site-profile-row');

  const presetSelect = el<HTMLSelectElement>('select-english-preset');
  presetSelect.value = settings.englishPreset;
  const genreBadge =
    settings.englishGenres.length > 0 ? ` + ${settings.englishGenres.join(', ')}` : '';
  el<HTMLElement>('profile-preset-hint').textContent =
    `${dialectToBcp47(settings.dialect)} · ${settings.englishEra}${genreBadge}`;

  const rcSelect = el<HTMLSelectElement>('select-reading-companion');
  const rcHint = el<HTMLElement>('reading-companion-hint');
  const rcPageBtn = el<HTMLButtonElement>('btn-toggle-page-companion');
  rcSelect.value = settings.readingCompanionDensity;
  rcSelect.disabled = settings.examSafeMode;
  if (settings.examSafeMode) {
    rcHint.textContent = 'Locked off in Exam-Safe';
    rcPageBtn.style.display = 'none';
  } else if (settings.readingCompanionDensity === 'off') {
    rcHint.textContent = 'Off · 0 KB cold-boot';
    rcPageBtn.style.display = 'none';
  } else {
    const pageOn = currentHost ? isReadingCompanionPageEnabled(settings, currentHost) : settings.readingCompanionPageHighlighter;
    rcHint.textContent = `${settings.readingCompanionDensity} · ${settings.vocabularyBank.length} saved`;
    if (currentHost) {
      rcPageBtn.style.display = 'inline-flex';
      rcPageBtn.textContent = pageOn ? 'PAGE ON' : 'PAGE OFF';
    } else {
      rcPageBtn.style.display = 'none';
    }
  }

  if (!currentHost) {
    siteRow.style.display = 'none';
    regRow.style.display = 'none';
    siteProfileRow.style.display = 'none';
  } else {
    siteRow.style.display = 'flex';
    regRow.style.display = 'flex';
    siteProfileRow.style.display = 'flex';
    const enabledOnSite = isDomainEnabled(currentHost, settings);
    el<HTMLElement>('site-name').textContent = currentHost;
    el<HTMLElement>('site-status').textContent = enabledOnSite
      ? 'Active on this site'
      : 'Paused on this site';
    el<HTMLButtonElement>('btn-toggle-site').textContent = enabledOnSite ? 'PAUSE' : 'ENABLE';

    const resolved = resolveSiteRegister(currentHost, settings.siteRegisters);
    const hasOverride = Boolean(settings.siteRegisters[currentHost]);
    el<HTMLSelectElement>('select-site-register').value = hasOverride ? resolved.register : 'auto';
    el<HTMLElement>('register-hint').textContent = hasOverride
      ? `Custom: ${resolved.register}`
      : `Auto (${resolved.register})`;

    const siteProf = resolveSiteEnglishProfile(currentHost, settings);
    const siteOverride = Object.hasOwn(settings.siteProfiles, currentHost)
      ? settings.siteProfiles[currentHost]
      : undefined;
    const siteProfSelect = el<HTMLSelectElement>('select-site-profile');
    if (!siteProf.isSiteOverride) {
      siteProfSelect.value = 'default';
      el<HTMLElement>('site-profile-hint').textContent = 'Using global profile';
    } else {
      const gKey = siteProf.genres.join(',');
      if (siteOverride?.dialect === 'British' && siteProf.era === 'modern' && gKey === '') {
        siteProfSelect.value = 'uk_writer';
      } else if (
        siteOverride?.dialect === 'American' &&
        siteProf.era === 'modern' &&
        gKey === ''
      ) {
        siteProfSelect.value = 'us_modern';
      } else if (!siteOverride?.dialect && siteProf.era === '18th' && gKey === '') {
        siteProfSelect.value = 'classic_18th';
      } else if (!siteOverride?.dialect && siteProf.era === '18th' && gKey === 'verse') {
        siteProfSelect.value = 'classic_verse';
      } else if (!siteOverride?.dialect && siteProf.era === 'early_modern' && gKey === 'verse') {
        siteProfSelect.value = 'early_modern_verse';
      } else if (!siteOverride?.dialect && siteProf.era === 'modern' && gKey === 'dialect_fiction') {
        siteProfSelect.value = 'fiction';
      } else if (!siteOverride?.dialect && siteProf.era === 'modern' && gKey === 'technical') {
        siteProfSelect.value = 'technical';
      } else {
        siteProfSelect.value = 'custom';
      }
      const dialectTag = siteOverride?.dialect ? `${dialectToBcp47(siteProf.dialect)} · ` : '';
      el<HTMLElement>('site-profile-hint').textContent =
        `Site: ${dialectTag}${siteProf.era}${siteProf.genres.length ? ` + ${siteProf.genres.join(', ')}` : ''}`;
    }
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
  attachGlobalStandaloneButtonScrambles(document);
  attachElementScramble(document.getElementById('popup-brand-wordmark'));
  attachElementScramble(document.getElementById('popup-slogan-grad'));
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url && /^https?:\/\//i.test(tab.url)) {
      currentHost = normalizeDomain(tab.url);
    }
  } catch {
    currentHost = '';
  }

  try {
    const [state, auditRes] = await Promise.all([
      sendRuntimeMessage({ type: 'GET_STATE' }),
      sendRuntimeMessage({ type: 'GET_PRIVACY_AUDIT' }),
    ]);
    render(state.settings, state.ledger);
    const bytesEl = document.getElementById('popup-privacy-bytes');
    if (bytesEl) {
      bytesEl.textContent = `EXT: ${formatBytes(auditRes.audit.totalExternalBytes)}`;
    }
  } catch {
    return;
  }

  el<HTMLInputElement>('toggle-enabled').addEventListener('change', (e) => {
    void applySettingsPatch({ enabled: (e.target as HTMLInputElement).checked });
  });

  el<HTMLInputElement>('toggle-offline').addEventListener('change', (e) => {
    void applySettingsPatch({ offlineOnly: (e.target as HTMLInputElement).checked });
  });

  el<HTMLInputElement>('toggle-exam-safe').addEventListener('change', (e) => {
    void applySettingsPatch({ examSafeMode: (e.target as HTMLInputElement).checked });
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

  el<HTMLSelectElement>('select-site-register').addEventListener('change', async (e) => {
    if (!currentHost) return;
    const register = (e.target as HTMLSelectElement).value as WritingRegister | 'auto';
    try {
      const next = await sendRuntimeMessage({
        type: 'SET_SITE_REGISTER',
        hostname: currentHost,
        register,
      });
      render(next.settings, next.ledger);
    } catch {
      if (currentSettings && currentLedger) render(currentSettings, currentLedger);
    }
  });

  el<HTMLSelectElement>('select-english-preset').addEventListener('change', (e) => {
    if (!currentSettings) return;
    const preset = (e.target as HTMLSelectElement).value as EnglishProfilePresetId;
    if (preset === 'custom') return;
    const patch = applyEnglishProfilePreset(currentSettings, preset);
    void applySettingsPatch(patch);
  });

  el<HTMLSelectElement>('select-reading-companion').addEventListener('change', (e) => {
    const readingCompanionDensity = (e.target as HTMLSelectElement)
      .value as ReadingCompanionDensity;
    void applySettingsPatch({ readingCompanionDensity });
  });

  el<HTMLButtonElement>('btn-toggle-page-companion').addEventListener('click', async () => {
    if (!currentHost || !currentSettings) return;
    const currentlyOn = isReadingCompanionPageEnabled(currentSettings, currentHost);
    try {
      const next = await sendRuntimeMessage({
        type: 'SET_READING_COMPANION_SITE',
        hostname: currentHost,
        enabled: !currentlyOn,
      });
      render(next.settings, next.ledger);
    } catch {
      if (currentSettings && currentLedger) render(currentSettings, currentLedger);
    }
  });

  el<HTMLSelectElement>('select-site-profile').addEventListener('change', async (e) => {
    if (!currentHost) return;
    const choice = (e.target as HTMLSelectElement).value;
    let profile: SiteEnglishProfileOverride | 'default' = 'default';
    if (choice === 'us_modern') profile = { dialect: 'American', era: 'modern', genres: [] };
    else if (choice === 'uk_writer') profile = { dialect: 'British', era: 'modern', genres: [] };
    else if (choice === 'classic_18th') profile = { era: '18th', genres: [] };
    else if (choice === 'classic_verse') profile = { era: '18th', genres: ['verse'] };
    else if (choice === 'early_modern_verse') profile = { era: 'early_modern', genres: ['verse'] };
    else if (choice === 'fiction') profile = { era: 'modern', genres: ['dialect_fiction'] };
    else if (choice === 'technical') profile = { era: 'modern', genres: ['technical'] };
    else if (choice === 'custom') return;
    try {
      const next = await sendRuntimeMessage({
        type: 'SET_SITE_PROFILE',
        hostname: currentHost,
        profile,
      });
      render(next.settings, next.ledger);
    } catch {
      if (currentSettings && currentLedger) render(currentSettings, currentLedger);
    }
  });

  el<HTMLButtonElement>('btn-open-dashboard').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  el<HTMLButtonElement>('btn-open-guide').addEventListener('click', () => {
    void sendRuntimeMessage({ type: 'OPEN_DASHBOARD', tab: 'guide' });
  });

  el<HTMLButtonElement>('btn-open-themes').addEventListener('click', () => {
    void sendRuntimeMessage({ type: 'OPEN_DASHBOARD', tab: 'appearance' });
  });
}

void init();
