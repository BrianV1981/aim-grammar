import {
  AimAIClient,
  AimLinter,
  computeBulkFix,
  createEmptyLedger,
  generatePracticeDrills,
  mergeSettings,
  normalizeDomain,
  recordFixInLedger,
  recordIssueFixInLedger,
  type EnglishDialect,
  type GrammarIssue,
  type UserSettings,
} from '@aim-grammar/core';
import type { ExtensionRequest, MessageEnvelope, TabCommandMessage } from '../shared/messages.js';
import { loadLedger, loadSettings, saveLedger, saveSettings } from '../shared/storage.js';

let linterInstance: AimLinter | null = null;
let linterInitPromise: Promise<AimLinter> | null = null;
let currentDialect: EnglishDialect = 'American';
const aiClient = new AimAIClient();

async function getLinter(dialect: EnglishDialect): Promise<AimLinter> {
  if (linterInstance) {
    if (dialect !== currentDialect) {
      await linterInstance.setDialect(dialect);
      currentDialect = dialect;
    }
    return linterInstance;
  }
  if (!linterInitPromise) {
    linterInitPromise = (async () => {
      const wasmUrl = chrome.runtime.getURL('assets/harper.wasm');
      const instance = new AimLinter({ wasmUrl, dialect });
      await instance.setup();
      currentDialect = dialect;
      linterInstance = instance;
      return instance;
    })().catch((err) => {
      linterInitPromise = null;
      throw err;
    });
  }
  const linter = await linterInitPromise;
  if (dialect !== currentDialect) {
    await linter.setDialect(dialect);
    currentDialect = dialect;
  }
  return linter;
}

async function broadcastSettings(settings: UserSettings): Promise<void> {
  try {
    const tabs = await chrome.tabs.query({});
    const msg: TabCommandMessage = { type: 'SETTINGS_UPDATED', settings };
    await Promise.allSettled(
      tabs
        .filter((t) => typeof t.id === 'number')
        .map((t) => chrome.tabs.sendMessage(t.id as number, msg)),
    );
  } catch {
    // ignore tabs without content scripts
  }
}

async function handleRequest(request: ExtensionRequest): Promise<unknown> {
  switch (request.type) {
    case 'GET_STATE': {
      const [settings, ledger] = await Promise.all([loadSettings(), loadLedger()]);
      return { settings, ledger };
    }

    case 'UPDATE_SETTINGS': {
      const current = await loadSettings();
      const next = await saveSettings(
        mergeSettings({
          ...current,
          ...request.settings,
          ai: { ...current.ai, ...(request.settings.ai ?? {}) },
        }),
      );
      await broadcastSettings(next);
      const ledger = await loadLedger();
      return { settings: next, ledger };
    }

    case 'TOGGLE_SITE': {
      const host = normalizeDomain(request.hostname);
      const current = await loadSettings();
      if (!host) {
        const ledger = await loadLedger();
        return { settings: current, ledger };
      }

      if (current.siteFilterMode === 'allowlist') {
        const exists = current.allowedDomains.some((d) => normalizeDomain(d) === host);
        const allowedDomains = exists
          ? current.allowedDomains.filter((d) => normalizeDomain(d) !== host)
          : [...current.allowedDomains, host];
        const next = await saveSettings({ ...current, allowedDomains });
        await broadcastSettings(next);
        return { settings: next, ledger: await loadLedger() };
      } else {
        const exists = current.blockedDomains.some((d) => normalizeDomain(d) === host);
        const blockedDomains = exists
          ? current.blockedDomains.filter((d) => normalizeDomain(d) !== host)
          : [...current.blockedDomains, host];
        const next = await saveSettings({ ...current, blockedDomains });
        await broadcastSettings(next);
        return { settings: next, ledger: await loadLedger() };
      }
    }

    case 'LINT_TEXT': {
      const settings = await loadSettings();
      const start = performance.now();
      const linter = await getLinter(settings.dialect);
      const issues = await linter.lint(request.text, {
        syntaxMasking: settings.syntaxMasking,
        personalDictionary: settings.personalDictionary,
        disabledRules: settings.disabledRules,
        language: request.language ?? 'plaintext',
      });
      return { issues, elapsedMs: Math.round(performance.now() - start) };
    }

    case 'ANALYZE_CONTEXT_AI': {
      const settings = await loadSettings();
      if (settings.offlineOnly || settings.ai.provider === 'none') {
        return { issues: [] };
      }
      const issues = await aiClient.analyzeWithContext(
        request.text,
        settings.ai,
        settings.offlineOnly,
      );
      return { issues };
    }

    case 'SMART_FIX_CONTEXT': {
      const settings = await loadSettings();
      const linter = await getLinter(settings.dialect);
      const offlineIssues = await linter.lint(request.text, {
        syntaxMasking: settings.syntaxMasking,
        personalDictionary: settings.personalDictionary,
        disabledRules: settings.disabledRules,
      });

      let aiIssues: GrammarIssue[] = [];
      let usedAI = false;
      let aiError: string | undefined;

      if (!settings.offlineOnly && settings.ai.provider !== 'none' && settings.ai.model.trim()) {
        try {
          aiIssues = await aiClient.analyzeWithContext(
            request.text,
            settings.ai,
            settings.offlineOnly,
          );
          usedAI = true;
        } catch (err) {
          aiError = err instanceof Error ? err.message : String(err);
        }
      }

      // Context AI edits take priority on overlapping spans; keep non-overlapping offline fixes too
      const merged: GrammarIssue[] = [...aiIssues];
      for (const off of offlineIssues) {
        const overlaps = merged.some(
          (m) => off.span.start < m.span.end && off.span.end > m.span.start,
        );
        if (!overlaps) merged.push(off);
      }
      merged.sort((a, b) => a.span.start - b.span.start);

      const result = computeBulkFix(request.text, merged, 'safe');
      let ledger = await loadLedger();
      for (const applied of result.applied) {
        ledger = recordFixInLedger(ledger, applied, request.text);
      }
      if (result.applied.length > 0) {
        await saveLedger(ledger);
      }
      return { result, usedAI, aiError, ledger };
    }

    case 'APPLY_BULK_FIX': {
      const result = computeBulkFix(request.text, request.issues, request.scope);
      let ledger = await loadLedger();
      for (const applied of result.applied) {
        ledger = recordFixInLedger(ledger, applied, request.text);
      }
      if (result.applied.length > 0) {
        await saveLedger(ledger);
      }
      return { result, ledger };
    }

    case 'RECORD_SINGLE_FIX': {
      let ledger = await loadLedger();
      ledger = recordIssueFixInLedger(
        ledger,
        request.issue,
        request.replacementText,
        request.sourceText,
      );
      await saveLedger(ledger);
      return { ledger };
    }

    case 'ADD_TO_DICTIONARY': {
      const word = request.word.trim();
      const current = await loadSettings();
      if (word && !current.personalDictionary.some((w) => w.toLowerCase() === word.toLowerCase())) {
        const next = await saveSettings({
          ...current,
          personalDictionary: [...current.personalDictionary, word],
        });
        await broadcastSettings(next);
        return { settings: next, ledger: await loadLedger() };
      }
      return { settings: current, ledger: await loadLedger() };
    }

    case 'REMOVE_FROM_DICTIONARY': {
      const target = request.word.trim().toLowerCase();
      const current = await loadSettings();
      const next = await saveSettings({
        ...current,
        personalDictionary: current.personalDictionary.filter(
          (w) => w.trim().toLowerCase() !== target,
        ),
      });
      await broadcastSettings(next);
      return { settings: next, ledger: await loadLedger() };
    }

    case 'DISABLE_RULE': {
      const current = await loadSettings();
      if (!current.disabledRules.includes(request.ruleId)) {
        const next = await saveSettings({
          ...current,
          disabledRules: [...current.disabledRules, request.ruleId],
        });
        await broadcastSettings(next);
        return { settings: next, ledger: await loadLedger() };
      }
      return { settings: current, ledger: await loadLedger() };
    }

    case 'REWRITE_TEXT': {
      const settings = await loadSettings();
      const result = await aiClient.rewriteText(
        request.text,
        request.preset,
        settings.ai,
        settings.offlineOnly,
      );
      return { result };
    }

    case 'EXPLAIN_ISSUE_AI': {
      const settings = await loadSettings();
      const result = await aiClient.explainIssue(
        request.sentence,
        request.issue,
        settings.ai,
        settings.offlineOnly,
      );
      return { result };
    }

    case 'GET_DRILLS': {
      const ledger = await loadLedger();
      return { drills: generatePracticeDrills(ledger, request.limit ?? 5) };
    }

    case 'RESET_LEDGER': {
      const empty = createEmptyLedger();
      await saveLedger(empty);
      return { ledger: empty };
    }

    case 'TEST_AI_CONNECTION': {
      const settings = await loadSettings();
      const reply = await aiClient.complete(
        settings.ai,
        'Reply with the single word: READY',
        'Connection test.',
        settings.offlineOnly,
      );
      return { ok: true, reply };
    }
  }
}

chrome.runtime.onMessage.addListener(
  (
    request: ExtensionRequest,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: MessageEnvelope<unknown>) => void,
  ) => {
    handleRequest(request)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        sendResponse({ ok: false, error: message });
      });
    return true;
  },
);

chrome.commands.onCommand.addListener(async (command) => {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id) return;

  if (command === 'toggle-mode') {
    const current = await loadSettings();
    const next = await saveSettings({
      ...current,
      mode: current.mode === 'fast' ? 'tutor' : 'fast',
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
