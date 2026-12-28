import {
  DEFAULT_SETTINGS,
  isDomainEnabled,
  type BulkFixScope,
  type CheckMode,
  type GrammarIssue,
  type IssueSuggestion,
  type RewritePreset,
  type UserSettings,
} from '@aim-grammar/core';
import { sendRuntimeMessage, type TabCommandMessage } from '../shared/messages.js';
import {
  applyBulkFixesToEditor,
  applySpanFixToEditor,
  findEditableRoot,
  getEditorText,
  replaceEntireEditorText,
  type EditableElement,
} from './editorAdapter.js';
import { ShadowOverlay } from './overlay.js';

let settings: UserSettings = { ...DEFAULT_SETTINGS };
let activeEditor: EditableElement | null = null;
let activeIssues: GrammarIssue[] = [];
let lintDebounceTimer: number | null = null;
let contextAiTimer: number | null = null;
let lintSeq = 0;
let lastUndoSnapshot: { editor: EditableElement; text: string } | null = null;

function isEnabledOnCurrentSite(): boolean {
  return isDomainEnabled(window.location.hostname, settings);
}

const overlay = new ShadowOverlay({
  onApplySuggestion: async (issue: GrammarIssue, suggestion: IssueSuggestion) => {
    if (!activeEditor) return;
    const beforeText = getEditorText(activeEditor);
    const applied = applySpanFixToEditor(
      activeEditor,
      issue.span,
      suggestion.replacementText,
      suggestion.kind,
    );
    if (!applied) return;

    lastUndoSnapshot = { editor: activeEditor, text: beforeText };
    sendRuntimeMessage({
      type: 'RECORD_SINGLE_FIX',
      issue,
      replacementText: suggestion.replacementText,
      sourceText: beforeText,
    }).catch(() => {});

    scheduleLint(60);
  },

  onBulkFix: async (scope: BulkFixScope) => {
    await runBulkFix(scope);
  },

  onSmartFix: async () => {
    await runSmartFix();
  },

  onFixAdvisoryIssue: async (issue: GrammarIssue) => {
    const sentence = issue.problemText || (activeEditor ? getEditorText(activeEditor) : '');
    return sendRuntimeMessage({
      type: 'FIX_ADVISORY_ISSUE',
      sentence,
      issue,
    });
  },

  onUndoLastBulk: () => {
    if (!lastUndoSnapshot || !document.contains(lastUndoSnapshot.editor)) return;
    replaceEntireEditorText(lastUndoSnapshot.editor, lastUndoSnapshot.text);
    activeEditor = lastUndoSnapshot.editor;
    lastUndoSnapshot = null;
    scheduleLint(60);
  },

  onAddToDictionary: async (word: string) => {
    try {
      const state = await sendRuntimeMessage({ type: 'ADD_TO_DICTIONARY', word });
      settings = state.settings;
      overlay.showToast(`Added "${word}" to your personal dictionary.`);
      scheduleLint(40);
    } catch (err) {
      overlay.showToast(err instanceof Error ? err.message : 'Failed to add word.');
    }
  },

  onDisableRule: async (ruleId: string) => {
    try {
      const state = await sendRuntimeMessage({ type: 'DISABLE_RULE', ruleId });
      settings = state.settings;
      overlay.showToast(`Disabled rule: ${ruleId}`);
      scheduleLint(40);
    } catch (err) {
      overlay.showToast(err instanceof Error ? err.message : 'Failed to disable rule.');
    }
  },

  onToggleMode: async (mode: CheckMode) => {
    try {
      const state = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', settings: { mode } });
      settings = state.settings;
      overlay.render(activeEditor, activeIssues, settings);
      overlay.showToast(
        mode === 'tutor'
          ? 'Tutor Mode active: click any underline to learn the rule.'
          : 'Fast Mode active: quick 1-click fixes.',
      );
    } catch {
      // ignore
    }
  },

  onOpenSettings: (tab?: 'tutor' | 'ai' | 'prefs') => {
    sendRuntimeMessage({ type: 'OPEN_DASHBOARD', tab }).catch(() => {});
  },

  onRequestRewrite: async (preset: RewritePreset) => {
    if (!activeEditor) return;
    const beforeText = getEditorText(activeEditor).trim();
    if (!beforeText) {
      overlay.showToast('Type some text first to polish.');
      return;
    }
    try {
      const { result } = await sendRuntimeMessage({
        type: 'REWRITE_TEXT',
        text: beforeText,
        preset,
      });
      lastUndoSnapshot = { editor: activeEditor, text: beforeText };
      replaceEntireEditorText(activeEditor, result.rewrittenText);
      overlay.showToast(`Polished (${preset.replace(/_/g, ' ')})`, { canUndo: true });
      scheduleLint(100);
    } catch (err) {
      overlay.showToast(err instanceof Error ? err.message : 'AI rewrite failed.');
    }
  },

  onRequestAiExplain: async (issue: GrammarIssue) => {
    const fullText = activeEditor ? getEditorText(activeEditor) : issue.problemText;
    const sentence = extractSentenceAround(fullText, issue.span.start, issue.span.end);
    const { result } = await sendRuntimeMessage({
      type: 'EXPLAIN_ISSUE_AI',
      sentence,
      issue,
    });
    return result;
  },
});

function extractSentenceAround(text: string, start: number, end: number): string {
  const before = text.lastIndexOf('.', start);
  const after = text.indexOf('.', end);
  const from = before === -1 ? Math.max(0, start - 100) : before + 1;
  const to = after === -1 ? Math.min(text.length, end + 100) : after + 1;
  return text.slice(from, to).trim() || text.slice(0, 240);
}

async function runBulkFix(scope: BulkFixScope): Promise<void> {
  if (!activeEditor) return;
  const currentText = getEditorText(activeEditor);
  if (!currentText.trim()) return;

  // Ensure fresh lints if user triggered keyboard shortcut immediately after typing
  let issues = activeIssues;
  if (issues.length === 0) {
    try {
      const fresh = await sendRuntimeMessage({ type: 'LINT_TEXT', text: currentText });
      issues = fresh.issues;
      activeIssues = issues;
    } catch {
      return;
    }
  }

  try {
    const { result } = await sendRuntimeMessage({
      type: 'APPLY_BULK_FIX',
      text: currentText,
      issues,
      scope,
    });

    if (result.applied.length === 0) {
      overlay.showToast(
        scope === 'spelling' ? 'No misspellings to bulk fix.' : 'No safe bulk fixes found.',
      );
      return;
    }

    lastUndoSnapshot = { editor: activeEditor, text: currentText };
    applyBulkFixesToEditor(activeEditor, result.applied, result.fixedText);
    overlay.showToast(result.summary, { canUndo: true, applied: result.applied });
    scheduleLint(80);
  } catch (err) {
    overlay.showToast(err instanceof Error ? err.message : 'Bulk fix failed.');
  }
}

async function runSmartFix(): Promise<void> {
  if (!activeEditor) return;
  const currentText = getEditorText(activeEditor);
  if (!currentText.trim()) return;

  try {
    const { result, usedAI, aiError } = await sendRuntimeMessage({
      type: 'SMART_FIX_CONTEXT',
      text: currentText,
    });

    if (result.applied.length === 0) {
      if (aiError) {
        overlay.showToast(`Offline check clean (AI unreachable: ${aiError.slice(0, 70)})`);
      } else {
        overlay.showToast(usedAI ? 'Context AI check: looks clean!' : 'Context check: looks clean!');
      }
      return;
    }

    lastUndoSnapshot = { editor: activeEditor, text: currentText };
    applyBulkFixesToEditor(activeEditor, result.applied, result.fixedText);
    const suffix = usedAI ? ' (Context AI)' : aiError ? ' (offline fallback)' : '';
    overlay.showToast(`${result.summary}${suffix}`, { canUndo: true, applied: result.applied });
    scheduleLint(80);
  } catch (err) {
    overlay.showToast(err instanceof Error ? err.message : 'Smart Fix failed.');
  }
}

function scheduleLint(delayMs = 260): void {
  if (lintDebounceTimer !== null) {
    window.clearTimeout(lintDebounceTimer);
  }
  if (contextAiTimer !== null) {
    window.clearTimeout(contextAiTimer);
    contextAiTimer = null;
  }
  if (!activeEditor || !isEnabledOnCurrentSite()) {
    activeIssues = [];
    overlay.hideAll();
    return;
  }

  const target = activeEditor;
  const seq = ++lintSeq;
  lintDebounceTimer = window.setTimeout(async () => {
    if (target !== activeEditor || !document.contains(target)) return;
    const text = getEditorText(target);
    if (!text.trim()) {
      activeIssues = [];
      overlay.render(target, [], settings);
      return;
    }
    try {
      const { issues } = await sendRuntimeMessage({ type: 'LINT_TEXT', text });
      if (seq !== lintSeq || target !== activeEditor) return;
      activeIssues = issues;
      overlay.render(target, issues, settings);

      // Optional Auto Context AI pass after user pauses typing
      const canAutoAI =
        settings.autoContextAI &&
        text.trim().length >= 15 &&
        (settings.ai.provider === 'local_browser' ||
          (!settings.offlineOnly && settings.ai.provider !== 'none'));
      if (canAutoAI) {
        contextAiTimer = window.setTimeout(async () => {
          if (seq !== lintSeq || target !== activeEditor || getEditorText(target) !== text) return;
          try {
            const { issues: aiIssues } = await sendRuntimeMessage({
              type: 'ANALYZE_CONTEXT_AI',
              text,
            });
            if (seq !== lintSeq || target !== activeEditor || getEditorText(target) !== text) return;
            if (aiIssues.length === 0) return;

            const merged: GrammarIssue[] = [...aiIssues];
            for (const base of activeIssues) {
              const overlaps = merged.some(
                (m) => base.span.start < m.span.end && base.span.end > m.span.start,
              );
              if (!overlaps) merged.push(base);
            }
            merged.sort((a, b) => a.span.start - b.span.start);
            activeIssues = merged;
            overlay.render(target, merged, settings);
          } catch {
            // Silently ignore transient AI hiccups during background auto-check
          }
        }, 1050);
      }
    } catch {
      // Service worker might be waking up or extension reloaded
    }
  }, delayMs);
}

function handleFocusIn(e: FocusEvent): void {
  const editable = findEditableRoot(e.target);
  if (!editable) return;
  activeEditor = editable;
  if (!isEnabledOnCurrentSite()) {
    overlay.hideAll();
    return;
  }
  scheduleLint(120);
}

function handleInput(e: Event): void {
  const editable = findEditableRoot(e.target);
  if (!editable) return;
  activeEditor = editable;
  if (!isEnabledOnCurrentSite()) return;
  scheduleLint(260);
}

function handleReposition(): void {
  if (activeEditor && isEnabledOnCurrentSite()) {
    overlay.render(activeEditor, activeIssues, settings);
  }
}

document.addEventListener('focusin', handleFocusIn, true);
document.addEventListener('input', handleInput, true);
window.addEventListener('scroll', handleReposition, true);
window.addEventListener('resize', handleReposition, { passive: true });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    overlay.closePopover();
    overlay.closeAiMenu();
  }
});

chrome.runtime.onMessage.addListener((msg: TabCommandMessage) => {
  if (msg.type === 'SETTINGS_UPDATED') {
    settings = msg.settings;
    if (!isEnabledOnCurrentSite()) {
      activeIssues = [];
      overlay.hideAll();
    } else if (activeEditor) {
      scheduleLint(50);
    }
    return;
  }
  if (msg.type === 'CMD_FIX_ALL_SPELLING') {
    void runBulkFix('spelling');
    return;
  }
  if (msg.type === 'CMD_FIX_ALL_SAFE') {
    void runBulkFix('safe');
    return;
  }
  if (msg.type === 'CMD_SMART_FIX') {
    void runSmartFix();
  }
});

// Hydrate settings on load
sendRuntimeMessage({ type: 'GET_STATE' })
  .then((state) => {
    settings = state.settings;
    const focused = findEditableRoot(document.activeElement);
    if (focused && isEnabledOnCurrentSite()) {
      activeEditor = focused;
      scheduleLint(150);
    }
  })
  .catch(() => {
    // ignore startup race
  });
