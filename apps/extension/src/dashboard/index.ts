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
let lastLocalStatus: LocalModelStatus | null = null;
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
    body.textContent = 'No practice drills available yet.';
    return;
  }

  if (drillIdx >= drills.length) {
    progress.textContent = `Done · ${drillScore}/${drills.length}`;
    body.innerHTML = '';
    const doneMsg = document.createElement('div');
    doneMsg.style.marginBottom = '10px';
    doneMsg.textContent = `Drill complete! You scored ${drillScore} / ${drills.length}.`;
    const restartBtn = document.createElement('button');
    restartBtn.className = 'btn primary';
    restartBtn.textContent = 'Run Another Set';
    restartBtn.addEventListener('click', async () => {
      try {
        const res = await sendRuntimeMessage({ type: 'GET_DRILLS', limit: 5 });
        drills = res.drills;
        drillIdx = 0;
        drillScore = 0;
        drillAnswered = false;
        renderDrill();
      } catch {
        // ignore
      }
    });
    body.append(doneMsg, restartBtn);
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

      // Persist mastery outcome to the local Mistake Ledger
      sendRuntimeMessage({ type: 'RECORD_DRILL_OUTCOME', ruleId: q.ruleId, correct: isRight })
        .then((res) => {
          stateLedger = res.ledger;
          renderLedger(stateLedger);
        })
        .catch(() => {});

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
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent =
      'No mistakes logged yet. Fix typos or grammar issues anywhere on the web (even in Fast Mode) and your recurring patterns will appear here automatically.';
    list.appendChild(empty);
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
    const streak = entry.correctStreak ? ` · ${entry.correctStreak} streak` : '';
    badge.textContent = `${entry.count}x · ${entry.category}${streak}`;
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
  lastLocalStatus = status;
  const selectedModel = el<HTMLSelectElement>('local-model-select').value;
  const matchesSelected = status.modelId === selectedModel;

  const bar = el<HTMLDivElement>('local-model-bar');
  const text = el<HTMLElement>('local-model-status');
  const btn = el<HTMLButtonElement>('btn-preload-local');

  if (!matchesSelected) {
    bar.style.width = '0%';
    bar.style.background = '#10b981';
    text.textContent = 'Model selected. Click Download & Cache Model to warm up this model.';
    btn.disabled = false;
    btn.textContent = 'Download & Cache Model';
    return;
  }

  bar.style.width = `${status.progress}%`;
  bar.style.background = status.state === 'error' ? '#ef4444' : '#10b981';
  text.textContent = status.message;
  btn.disabled = status.state === 'downloading' || status.state === 'loading';
  btn.textContent =
    status.state === 'ready'
      ? '✓ Cached & Ready'
      : status.state === 'downloading' || status.state === 'loading'
        ? `Loading (${status.progress}%)…`
        : 'Download & Cache Model';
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
    if (lastLocalStatus) {
      renderLocalModelStatus(lastLocalStatus);
    }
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
    const empty = document.createElement('span');
    empty.className = 'muted';
    empty.textContent = 'No custom words added yet.';
    dictList.appendChild(empty);
  } else {
    for (const word of settings.personalDictionary) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = word;
      const rm = document.createElement('button');
      rm.textContent = '×';
      rm.addEventListener('click', async () => {
        try {
          const res = await sendRuntimeMessage({ type: 'REMOVE_FROM_DICTIONARY', word });
          stateSettings = res.settings;
          renderSettings(stateSettings);
        } catch {
          // ignore
        }
      });
      chip.appendChild(rm);
      dictList.appendChild(chip);
    }
  }

  // Domain list chips (textContent only — zero innerHTML interpolation)
  const domains =
    settings.siteFilterMode === 'allowlist' ? settings.allowedDomains : settings.blockedDomains;
  const domainList = el<HTMLDivElement>('domain-list');
  domainList.innerHTML = '';
  if (domains.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'muted';
    empty.textContent = `No ${settings.siteFilterMode} domains configured.`;
    domainList.appendChild(empty);
  } else {
    for (const domain of domains) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = domain;
      const rm = document.createElement('button');
      rm.textContent = '×';
      rm.addEventListener('click', async () => {
        try {
          const updated = domains.filter((d) => d !== domain);
          const patch =
            settings.siteFilterMode === 'allowlist'
              ? { allowedDomains: updated }
              : { blockedDomains: updated };
          const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: patch });
          stateSettings = res.settings;
          renderSettings(stateSettings);
        } catch {
          // ignore
        }
      });
      chip.appendChild(rm);
      domainList.appendChild(chip);
    }
  }

  // Disabled rules chips
  const rulesList = el<HTMLDivElement>('disabled-rules-list');
  rulesList.innerHTML = '';
  if (settings.disabledRules.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'muted';
    empty.textContent = 'All grammar rules are active.';
    rulesList.appendChild(empty);
  } else {
    for (const ruleId of settings.disabledRules) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = ruleId;
      const rm = document.createElement('button');
      rm.textContent = '×';
      rm.addEventListener('click', async () => {
        try {
          const res = await sendRuntimeMessage({
            type: 'UPDATE_SETTINGS',
            settings: { disabledRules: settings.disabledRules.filter((r) => r !== ruleId) },
          });
          stateSettings = res.settings;
          renderSettings(stateSettings);
        } catch {
          // ignore
        }
      });
      chip.appendChild(rm);
      rulesList.appendChild(chip);
    }
  }
}

async function ensureCustomOriginPermission(baseUrl: string): Promise<void> {
  if (!baseUrl.trim()) return;
  try {
    const parsed = new URL(baseUrl.trim());
    const originPattern = `${parsed.origin}/*`;
    if (chrome.permissions?.contains && chrome.permissions?.request) {
      const has = await chrome.permissions.contains({ origins: [originPattern] });
      if (!has) {
        await chrome.permissions.request({ origins: [originPattern] });
      }
    }
  } catch {
    // Ignore invalid URLs or dismissed prompts; server call will surface error cleanly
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

  chrome.runtime.onMessage.addListener((msg: { type?: string; status?: LocalModelStatus }) => {
    if (msg?.type === 'OFFSCREEN_MODEL_STATUS' && msg.status) {
      renderLocalModelStatus(msg.status);
    }
  });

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
    try {
      const updated = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: {
          ai: {
            ...stateSettings.ai,
            provider: 'local_browser',
            model: modelId,
          },
        },
      });
      stateSettings = updated.settings;
      setAiStatus(
        'Downloading and caching local neural model in browser storage (one-time download)…',
        true,
      );
      const { status } = await sendRuntimeMessage({ type: 'PRELOAD_LOCAL_MODEL', modelId });
      renderLocalModelStatus(status);
      setAiStatus(`Local neural engine ready on ${status.device.toUpperCase()}!`, true);
    } catch (err) {
      setAiStatus(err instanceof Error ? err.message : String(err), false);
    }
  });

  el<HTMLInputElement>('ai-offline-only').addEventListener('change', async (e) => {
    const offlineOnly = (e.target as HTMLInputElement).checked;
    try {
      const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { offlineOnly } });
      stateSettings = res.settings;
      setAiStatus(
        offlineOnly
          ? 'Offline-Only enabled. Zero outbound network requests will be made (cached local models still work).'
          : 'Offline-Only disabled. Configured local or cloud AI is now available.',
        true,
      );
    } catch (err) {
      setAiStatus(err instanceof Error ? err.message : String(err), false);
    }
  });

  el<HTMLInputElement>('ai-auto-context').addEventListener('change', async (e) => {
    const autoContextAI = (e.target as HTMLInputElement).checked;
    try {
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { autoContextAI },
      });
      stateSettings = res.settings;
      setAiStatus(
        autoContextAI
          ? 'Auto Sentence-Context AI enabled. Your configured model will underline deep context errors after you pause typing.'
          : 'Auto Sentence-Context AI disabled. Use ✨ Smart Fix (Alt+Shift+A) on demand.',
        true,
      );
    } catch (err) {
      setAiStatus(err instanceof Error ? err.message : String(err), false);
    }
  });

  el<HTMLButtonElement>('btn-save-ai').addEventListener('click', async () => {
    const provider = el<HTMLSelectElement>('ai-provider').value as AIProviderType;
    const model =
      provider === 'local_browser'
        ? el<HTMLSelectElement>('local-model-select').value
        : el<HTMLInputElement>('ai-model').value.trim();
    const baseUrl = el<HTMLInputElement>('ai-base-url').value.trim();
    const apiKey = el<HTMLInputElement>('ai-api-key').value.trim();
    try {
      if (provider !== 'local_browser' && provider !== 'none' && baseUrl) {
        await ensureCustomOriginPermission(baseUrl);
      }
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { ai: { provider, model, baseUrl, apiKey } },
      });
      stateSettings = res.settings;
      setAiStatus('AI provider settings saved locally.', true);
    } catch (err) {
      setAiStatus(err instanceof Error ? err.message : String(err), false);
    }
  });

  el<HTMLButtonElement>('btn-test-ai').addEventListener('click', async () => {
    const provider = el<HTMLSelectElement>('ai-provider').value as AIProviderType;
    const model =
      provider === 'local_browser'
        ? el<HTMLSelectElement>('local-model-select').value
        : el<HTMLInputElement>('ai-model').value.trim();
    const baseUrl = el<HTMLInputElement>('ai-base-url').value.trim();
    const apiKey = el<HTMLInputElement>('ai-api-key').value.trim();
    try {
      if (provider !== 'local_browser' && provider !== 'none' && baseUrl) {
        await ensureCustomOriginPermission(baseUrl);
      }
      const saved = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { ai: { provider, model, baseUrl, apiKey } },
      });
      stateSettings = saved.settings;
      setAiStatus(
        provider === 'local_browser'
          ? 'Running live neural grammar test in browser…'
          : 'Testing connection…',
        true,
      );
      const result = await sendRuntimeMessage({ type: 'TEST_AI_CONNECTION' });
      setAiStatus(`Ready! ${result.reply.slice(0, 140)}`, true);
    } catch (err) {
      setAiStatus(err instanceof Error ? err.message : String(err), false);
    }
  });

  // Preferences
  el<HTMLSelectElement>('pref-dialect').addEventListener('change', async (e) => {
    try {
      const dialect = (e.target as HTMLSelectElement).value as EnglishDialect;
      const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { dialect } });
      stateSettings = res.settings;
    } catch {
      // ignore
    }
  });

  el<HTMLSelectElement>('pref-mode').addEventListener('change', async (e) => {
    try {
      const mode = (e.target as HTMLSelectElement).value as CheckMode;
      const res = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { mode } });
      stateSettings = res.settings;
    } catch {
      // ignore
    }
  });

  el<HTMLInputElement>('pref-masking').addEventListener('change', async (e) => {
    try {
      const syntaxMasking = (e.target as HTMLInputElement).checked;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { syntaxMasking },
      });
      stateSettings = res.settings;
    } catch {
      // ignore
    }
  });

  el<HTMLInputElement>('pref-badge').addEventListener('change', async (e) => {
    try {
      const showFloatingBadge = (e.target as HTMLInputElement).checked;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { showFloatingBadge },
      });
      stateSettings = res.settings;
    } catch {
      // ignore
    }
  });

  el<HTMLSelectElement>('pref-site-mode').addEventListener('change', async (e) => {
    try {
      const siteFilterMode = (e.target as HTMLSelectElement).value as SiteFilterMode;
      const res = await sendRuntimeMessage({
        type: 'UPDATE_SETTINGS',
        settings: { siteFilterMode },
      });
      stateSettings = res.settings;
      renderSettings(stateSettings);
    } catch {
      // ignore
    }
  });

  el<HTMLButtonElement>('btn-add-dict').addEventListener('click', async () => {
    const input = el<HTMLInputElement>('input-dict-word');
    const word = input.value.trim();
    if (!word) return;
    try {
      await sendRuntimeMessage({ type: 'ADD_TO_DICTIONARY', word });
      const fresh = await sendRuntimeMessage({ type: 'GET_STATE' });
      stateSettings = fresh.settings;
      input.value = '';
      renderSettings(stateSettings);
    } catch {
      // ignore
    }
  });

  el<HTMLButtonElement>('btn-add-domain').addEventListener('click', async () => {
    const input = el<HTMLInputElement>('input-domain');
    const domain = normalizeDomain(input.value);
    if (!domain) return;
    try {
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
    } catch {
      // ignore
    }
  });

  el<HTMLButtonElement>('btn-reset-ledger').addEventListener('click', async () => {
    try {
      const res = await sendRuntimeMessage({ type: 'RESET_LEDGER' });
      stateLedger = res.ledger;
      renderLedger(stateLedger);
      const drillRes2 = await sendRuntimeMessage({ type: 'GET_DRILLS', limit: 5 });
      drills = drillRes2.drills;
      drillIdx = 0;
      drillScore = 0;
      drillAnswered = false;
      renderDrill();
    } catch {
      // ignore
    }
  });

  // Export JSON backup (API key redacted; deferred revokeObjectURL)
  el<HTMLButtonElement>('btn-export-json').addEventListener('click', () => {
    const backup = exportUserData(stateSettings, stateLedger);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aim-grammar-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  // Import JSON backup (preserves existing local API key)
  const importInput = el<HTMLInputElement>('input-import-json');
  el<HTMLButtonElement>('btn-import-json').addEventListener('click', () => {
    importInput.click();
  });
  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const restored = await sendRuntimeMessage({ type: 'IMPORT_BACKUP', json: text });
      stateSettings = restored.settings;
      stateLedger = restored.ledger;
      renderSettings(stateSettings);
      renderLedger(stateLedger);
      const drillRes2 = await sendRuntimeMessage({ type: 'GET_DRILLS', limit: 5 });
      drills = drillRes2.drills;
      drillIdx = 0;
      drillScore = 0;
      drillAnswered = false;
      renderDrill();
      activateTab('ai');
      setAiStatus('Backup imported cleanly (existing API key preserved).', true);
    } catch (err) {
      activateTab('ai');
      setAiStatus(err instanceof Error ? err.message : 'Failed to import backup.', false);
    } finally {
      importInput.value = '';
    }
  });
}

void init();
