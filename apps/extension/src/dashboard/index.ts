import {
  exportUserData,
  getDefaultProviderConfig,
  getLocalBrowserModelSpec,
  normalizeDomain,
  type AIProviderType,
  type CheckMode,
  type EnglishDialect,
  type LocalModelStatus,
  type MistakeLedger,
  type PracticeDrillQuestion,
  type SiteFilterMode,
  type UserSettings,
} from '@aim-grammar/core';
import { sendRuntimeMessage } from '../shared/messages.js';

let stateSettings: UserSettings;
let stateLedger: MistakeLedger;
let drills: PracticeDrillQuestion[] = [];
let drillIdx = 0;
let drillScore = 0;
let drillAnswered = false;

function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function setAiStatus(message: string, ok: boolean): void {
  const box = el<HTMLDivElement>('ai-status');
  box.textContent = message;
  box.className = `status-banner ${ok ? 'ok' : 'err'}`;
}

function renderDrill(): void {
  const body = el<HTMLDivElement>('drill-body');
  const progress = el<HTMLSpanElement>('drill-progress');

  if (drills.length === 0) {
    progress.textContent = '0 / 0';
    body.innerHTML = '<div class="muted">No practice drills available yet.</div>';
    return;
  }

  if (drillIdx >= drills.length) {
    progress.textContent = `Done · ${drillScore}/${drills.length}`;
    body.innerHTML = `
      <div style="margin-bottom: 10px;">
        <strong>Drill complete!</strong> You scored <strong>${drillScore} / ${drills.length}</strong>.
      </div>
      <button class="btn primary" id="btn-restart-drill">Run Another Set</button>
    `;
    el<HTMLButtonElement>('btn-restart-drill').addEventListener('click', async () => {
      const res = await sendRuntimeMessage({ type: 'GET_DRILLS', limit: 5 });
      drills = res.drills;
      drillIdx = 0;
      drillScore = 0;
      drillAnswered = false;
      renderDrill();
    });
    return;
  }

  const q = drills[drillIdx];
  progress.textContent = `${drillIdx + 1} / ${drills.length}`;
  body.innerHTML = '';

  const prompt = document.createElement('div');
  prompt.textContent = q.prompt;
  prompt.style.fontWeight = '600';

  const sentence = document.createElement('div');
  sentence.className = 'drill-sentence';
  sentence.textContent = q.sentence;

  const optsWrap = document.createElement('div');
  optsWrap.className = 'drill-options';

  const feedback = document.createElement('div');
  feedback.style.marginTop = '8px';

  q.options.forEach((opt, idx) => {
    const btn = document.createElement('button');
    btn.className = 'drill-opt';
    btn.textContent = opt;
    btn.addEventListener('click', () => {
      if (drillAnswered) return;
      drillAnswered = true;
      const isRight = idx === q.correctIndex;
      if (isRight) drillScore++;

      Array.from(optsWrap.children).forEach((child, cIdx) => {
        const b = child as HTMLButtonElement;
        if (cIdx === q.correctIndex) b.classList.add('correct');
        else if (cIdx === idx) b.classList.add('wrong');
      });

      feedback.innerHTML = '';
      const msg = document.createElement('div');
      msg.style.color = isRight ? '#6ee7b7' : '#fcd34d';
      msg.style.marginBottom = '8px';
      msg.textContent = `${isRight ? 'Correct! ' : `Best answer: "${q.options[q.correctIndex]}". `}${q.explanation}`;

      const nextBtn = document.createElement('button');
      nextBtn.className = 'btn primary';
      nextBtn.textContent = drillIdx + 1 < drills.length ? 'Next Question →' : 'See Score';
      nextBtn.addEventListener('click', () => {
        drillIdx++;
        drillAnswered = false;
        renderDrill();
      });

      feedback.append(msg, nextBtn);
    });
    optsWrap.appendChild(btn);
  });

  body.append(prompt, sentence, optsWrap, feedback);
}

function renderLedger(ledger: MistakeLedger): void {
  el<HTMLElement>('d-total').textContent = String(ledger.totalFixes);
  el<HTMLElement>('d-spelling').textContent = String(ledger.totalSpellingFixes);
  el<HTMLElement>('d-grammar').textContent = String(ledger.totalGrammarFixes);
  const entries = Object.values(ledger.entries).sort((a, b) => b.count - a.count);
  el<HTMLElement>('d-patterns').textContent = String(entries.length);

  const list = el<HTMLDivElement>('ledger-list');
  list.innerHTML = '';
  if (entries.length === 0) {
    list.innerHTML =
      '<div class="muted">No mistakes logged yet. Fix typos or grammar issues anywhere on the web (even in Fast Mode) and your recurring patterns will appear here automatically.</div>';
    return;
  }

  for (const entry of entries) {
    const row = document.createElement('div');
    row.className = 'ledger-row';

    const top = document.createElement('div');
    top.className = 'row';
    const title = document.createElement('strong');
    title.textContent = entry.title;
    const badge = document.createElement('span');
    badge.className = `pill ${entry.category === 'spelling' ? 'red' : 'amber'}`;
    badge.textContent = `${entry.count}x · ${entry.category}`;
    top.append(title, badge);
    row.appendChild(top);

    const recent = entry.samples.slice(0, 3);
    for (const s of recent) {
      const sampleEl = document.createElement('div');
      sampleEl.className = 'muted';
      sampleEl.style.marginTop = '4px';
      sampleEl.textContent = `${s.problemText} → ${s.fixedText || '(removed)'}  |  "${s.contextSnippet}"`;
      row.appendChild(sampleEl);
    }
    list.appendChild(row);
  }
}

function renderLocalModelStatus(status: LocalModelStatus): void {
  const bar = el<HTMLDivElement>('local-model-bar');
  const text = el<HTMLElement>('local-model-status');
  const btn = el<HTMLButtonElement>('btn-preload-local');
  bar.style.width = `${status.progress}%`;
  bar.style.background = status.state === 'error' ? '#ef4444' : '#10b981';
  text.textContent = status.message;
  btn.disabled = status.state === 'downloading' || status.state === 'loading';
  btn.textContent =
    status.state === 'ready'
      ? '✓ Cached & Ready'
      : status.state === 'downloading' || status.state === 'loading'
        ? `Loading (${status.progress}%)…`
        : 'Download & Warm Up Model';
}

function syncProviderVisibility(provider: AIProviderType, model: string): void {
  const isLocal = provider === 'local_browser';
  const isNone = provider === 'none';
  el<HTMLDivElement>('local-model-box').style.display = isLocal ? 'block' : 'none';
  el<HTMLDivElement>('external-ai-fields').style.display = isLocal || isNone ? 'none' : 'block';
  if (isLocal) {
    const spec = getLocalBrowserModelSpec(model);
    el<HTMLSelectElement>('local-model-select').value = spec.id;
    el<HTMLElement>('local-model-desc').textContent = `${spec.description} (${spec.sizeLabel})`;
  }
}

function renderSettings(settings: UserSettings): void {
  el<HTMLInputElement>('ai-offline-only').checked = settings.offlineOnly;
  el<HTMLInputElement>('ai-auto-context').checked = settings.autoContextAI;
  el<HTMLSelectElement>('ai-provider').value = settings.ai.provider;
  el<HTMLInputElement>('ai-model').value = settings.ai.model;
  el<HTMLInputElement>('ai-base-url').value = settings.ai.baseUrl;
  el<HTMLInputElement>('ai-api-key').value = settings.ai.apiKey;
  syncProviderVisibility(settings.ai.provider, settings.ai.model);

  el<HTMLSelectElement>('pref-dialect').value = settings.dialect;
  el<HTMLSelectElement>('pref-mode').value = settings.mode;
  el<HTMLInputElement>('pref-masking').checked = settings.syntaxMasking;
  el<HTMLInputElement>('pref-badge').checked = settings.showFloatingBadge;
  el<HTMLSelectElement>('pref-site-mode').value = settings.siteFilterMode;

  // Dictionary chips
  const dictList = el<HTMLDivElement>('dict-list');
  dictList.innerHTML = '';
  if (settings.personalDictionary.length === 0) {
    dictList.innerHTML = '<span class="muted">No custom words added yet.</span>';
  } else {
    for (const word of settings.personalDictionary) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = word;
      const rm = document.createElement('button');
      rm.textContent = '×';
      rm.addEventListener('click', async () => {
        const res = await sendRuntimeMessage({ type: 'REMOVE_FROM_DICTIONARY', word });
        stateSettings = res.settings;
        renderSettings(stateSettings);
      });
      chip.appendChild(rm);
      dictList.appendChild(chip);
    }
  }

  // Domain list chips
  const domains =
    settings.siteFilterMode === 'allowlist' ? settings.allowedDomains : settings.blockedDomains;
  const domainList = el<HTMLDivElement>('domain-list');
  domainList.innerHTML = '';
  if (domains.length === 0) {
    domainList.innerHTML = `<span class="muted">No ${settings.siteFilterMode} domains configured.</span>`;
  } else {
    for (const domain of domains) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = domain;
      const rm = document.createElement('button');
      rm.textContent = '×';
      rm.addEventListener('click', async () => {
        const updated = domains.filter((d) => d !== domain);
        const patch =
          settings.siteFilterMode === 'allowlist'
            ? { allowedDomains: updated }
            : { blockedDomains: updated };
        const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: patch });
        stateSettings = res.settings;
        renderSettings(stateSettings);
      });
      chip.appendChild(rm);
      domainList.appendChild(chip);
    }
  }

  // Disabled rules chips
  const rulesList = el<HTMLDivElement>('disabled-rules-list');
  rulesList.innerHTML = '';
  if (settings.disabledRules.length === 0) {
    rulesList.innerHTML = '<span class="muted">All Harper grammar rules are active.</span>';
  } else {
    for (const ruleId of settings.disabledRules) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = ruleId;
      const rm = document.createElement('button');
      rm.textContent = '×';
      rm.addEventListener('click', async () => {
        const res = await sendRuntimeMessage({
          type: 'UPDATE_SETTINGS',
          settings: { disabledRules: settings.disabledRules.filter((r) => r !== ruleId) },
        });
        stateSettings = res.settings;
        renderSettings(stateSettings);
      });
      chip.appendChild(rm);
      rulesList.appendChild(chip);
    }
  }
}

function activateTab(tabName: string): void {
  const valid = tabName === 'ai' || tabName === 'prefs' ? tabName : 'tutor';
  document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === valid);
  });
  document.querySelectorAll<HTMLElement>('.panel').forEach((p) => {
    p.classList.toggle('active', p.id === `tab-${valid}`);
  });
}

async function init(): Promise<void> {
  const verEl = document.getElementById('dashboard-version');
  if (verEl) {
    verEl.textContent = `v${chrome.runtime.getManifest().version}`;
  }
  // Tab switching + URL hash deep-linking (#tutor, #ai, #prefs)
  document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab || 'tutor';
      activateTab(tab);
      history.replaceState(null, '', `#${tab}`);
    });
  });

  if (window.location.hash) {
    activateTab(window.location.hash.replace(/^#/, ''));
  }
  window.addEventListener('hashchange', () => {
    activateTab(window.location.hash.replace(/^#/, ''));
  });

  const [state, drillRes, localStatusRes] = await Promise.all([
    sendRuntimeMessage({ type: 'GET_STATE' }),
    sendRuntimeMessage({ type: 'GET_DRILLS', limit: 5 }),
    sendRuntimeMessage({ type: 'GET_LOCAL_MODEL_STATUS' }),
  ]);

  stateSettings = state.settings;
  stateLedger = state.ledger;
  drills = drillRes.drills;

  renderSettings(stateSettings);
  renderLocalModelStatus(localStatusRes.status);
  renderLedger(stateLedger);
  renderDrill();

  // Live download progress updates from offscreen neural engine
  chrome.runtime.onMessage.addListener((msg: { type?: string; status?: LocalModelStatus }) => {
    if (msg?.type === 'OFFSCREEN_MODEL_STATUS' && msg.status) {
      renderLocalModelStatus(msg.status);
    }
  });

  // AI provider defaults when switching dropdown
  el<HTMLSelectElement>('ai-provider').addEventListener('change', (e) => {
    const provider = (e.target as HTMLSelectElement).value as AIProviderType;
    const defaults = getDefaultProviderConfig(provider);
    el<HTMLInputElement>('ai-base-url').value = defaults.baseUrl;
    el<HTMLInputElement>('ai-model').value = defaults.model;
    syncProviderVisibility(provider, defaults.model);
  });

  el<HTMLSelectElement>('local-model-select').addEventListener('change', (e) => {
    const modelId = (e.target as HTMLSelectElement).value;
    el<HTMLInputElement>('ai-model').value = modelId;
    syncProviderVisibility('local_browser', modelId);
  });

  el<HTMLButtonElement>('btn-preload-local').addEventListener('click', async () => {
    const modelId = el<HTMLSelectElement>('local-model-select').value;
    await sendRuntimeMessage({
      type: 'UPDATE_SETTINGS',
      settings: { ai: { provider: 'local_browser', model: modelId, baseUrl: '', apiKey: '' } },
    });
    setAiStatus('Downloading and warming up local neural model (cached permanently in browser)…', true);
    try {
      const { status } = await sendRuntimeMessage({ type: 'PRELOAD_LOCAL_MODEL', modelId });
      renderLocalModelStatus(status);
      setAiStatus(`Local neural engine ready on ${status.device.toUpperCase()}!`, true);
    } catch (err) {
      setAiStatus(err instanceof Error ? err.message : String(err), false);
    }
  });

  el<HTMLInputElement>('ai-offline-only').addEventListener('change', async (e) => {
    const offlineOnly = (e.target as HTMLInputElement).checked;
    const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { offlineOnly } });
    stateSettings = res.settings;
    setAiStatus(
      offlineOnly
        ? 'Offline-Only privacy mode enabled. Zero network requests will be made.'
        : 'Offline-Only disabled. Configured local or cloud AI is now available.',
      true,
    );
  });

  el<HTMLInputElement>('ai-auto-context').addEventListener('change', async (e) => {
    const autoContextAI = (e.target as HTMLInputElement).checked;
    const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { autoContextAI } });
    stateSettings = res.settings;
    setAiStatus(
      autoContextAI
        ? 'Auto Sentence-Context AI enabled. Your configured model will underline deep context errors after you pause typing.'
        : 'Auto Sentence-Context AI disabled. Use ✨ Smart Fix (Alt+Shift+A) on demand.',
      true,
    );
  });

  el<HTMLButtonElement>('btn-save-ai').addEventListener('click', async () => {
    const provider = el<HTMLSelectElement>('ai-provider').value as AIProviderType;
    const model =
      provider === 'local_browser'
        ? el<HTMLSelectElement>('local-model-select').value
        : el<HTMLInputElement>('ai-model').value.trim();
    const baseUrl = el<HTMLInputElement>('ai-base-url').value.trim();
    const apiKey = el<HTMLInputElement>('ai-api-key').value.trim();
    const res = await sendRuntimeMessage({
      type: 'UPDATE_SETTINGS',
      settings: { ai: { provider, model, baseUrl, apiKey } },
    });
    stateSettings = res.settings;
    setAiStatus('AI provider settings saved locally.', true);
  });

  el<HTMLButtonElement>('btn-test-ai').addEventListener('click', async () => {
    // Save current inputs first so test reflects form state
    const provider = el<HTMLSelectElement>('ai-provider').value as AIProviderType;
    const model =
      provider === 'local_browser'
        ? el<HTMLSelectElement>('local-model-select').value
        : el<HTMLInputElement>('ai-model').value.trim();
    const baseUrl = el<HTMLInputElement>('ai-base-url').value.trim();
    const apiKey = el<HTMLInputElement>('ai-api-key').value.trim();
    await sendRuntimeMessage({
      type: 'UPDATE_SETTINGS',
      settings: { ai: { provider, model, baseUrl, apiKey } },
    });
    setAiStatus(
      provider === 'local_browser'
        ? 'Running live neural grammar test in browser (first run downloads cached weights)…'
        : 'Testing connection…',
      true,
    );
    try {
      const result = await sendRuntimeMessage({ type: 'TEST_AI_CONNECTION' });
      setAiStatus(`Ready! ${result.reply.slice(0, 140)}`, true);
    } catch (err) {
      setAiStatus(err instanceof Error ? err.message : String(err), false);
    }
  });

  // Preferences
  el<HTMLSelectElement>('pref-dialect').addEventListener('change', async (e) => {
    const dialect = (e.target as HTMLSelectElement).value as EnglishDialect;
    const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { dialect } });
    stateSettings = res.settings;
  });

  el<HTMLSelectElement>('pref-mode').addEventListener('change', async (e) => {
    const mode = (e.target as HTMLSelectElement).value as CheckMode;
    const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { mode } });
    stateSettings = res.settings;
  });

  el<HTMLInputElement>('pref-masking').addEventListener('change', async (e) => {
    const syntaxMasking = (e.target as HTMLInputElement).checked;
    const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { syntaxMasking } });
    stateSettings = res.settings;
  });

  el<HTMLInputElement>('pref-badge').addEventListener('change', async (e) => {
    const showFloatingBadge = (e.target as HTMLInputElement).checked;
    const res = await sendRuntimeMessage({
      type: 'UPDATE_SETTINGS',
      settings: { showFloatingBadge },
    });
    stateSettings = res.settings;
  });

  el<HTMLSelectElement>('pref-site-mode').addEventListener('change', async (e) => {
    const siteFilterMode = (e.target as HTMLSelectElement).value as SiteFilterMode;
    const res = await sendRuntimeMessage({
      type: 'UPDATE_SETTINGS',
      settings: { siteFilterMode },
    });
    stateSettings = res.settings;
    renderSettings(stateSettings);
  });

  // Add dictionary word
  el<HTMLButtonElement>('btn-add-dict').addEventListener('click', async () => {
    const input = el<HTMLInputElement>('input-dict-word');
    const word = input.value.trim();
    if (!word) return;
    const res = await sendRuntimeMessage({ type: 'ADD_TO_DICTIONARY', word });
    stateSettings = res.settings;
    input.value = '';
    renderSettings(stateSettings);
  });

  // Add site domain
  el<HTMLButtonElement>('btn-add-domain').addEventListener('click', async () => {
    const input = el<HTMLInputElement>('input-domain');
    const domain = normalizeDomain(input.value);
    if (!domain) return;
    const isAllow = stateSettings.siteFilterMode === 'allowlist';
    const current = isAllow ? stateSettings.allowedDomains : stateSettings.blockedDomains;
    if (!current.includes(domain)) {
      const patch = isAllow
        ? { allowedDomains: [...current, domain] }
        : { blockedDomains: [...current, domain] };
      const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: patch });
      stateSettings = res.settings;
      renderSettings(stateSettings);
    }
    input.value = '';
  });

  // Reset ledger
  el<HTMLButtonElement>('btn-reset-ledger').addEventListener('click', async () => {
    const res = await sendRuntimeMessage({ type: 'RESET_LEDGER' });
    stateLedger = res.ledger;
    renderLedger(stateLedger);
    const drillRes2 = await sendRuntimeMessage({ type: 'GET_DRILLS', limit: 5 });
    drills = drillRes2.drills;
    drillIdx = 0;
    drillScore = 0;
    drillAnswered = false;
    renderDrill();
  });

  // Export JSON backup
  el<HTMLButtonElement>('btn-export-json').addEventListener('click', () => {
    const backup = exportUserData(stateSettings, stateLedger);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aim-grammar-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });
}

void init();
