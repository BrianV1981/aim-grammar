import {
  DEFAULT_SETTINGS,
  compileReadingCompanionGlossary,
  findSnippetExpansion,
  formatIssueReportsMarkdown,
  getCartridgeSnippets,
  isDomainEnabled,
  isReadingCompanionActive,
  issueMatchesText,
  lookupOfflineDictionary,
  normalizeDomain,
  resolveOverlappingIssues,
  resolveSiteEnglishProfile,
  scanTextForReadingCompanion,
  toContentScriptSettings,
  type BulkFixScope,
  type CheckMode,
  type CompiledReadingCompanionGlossary,
  type ContentScriptSettings,
  type FloatingBarPosition,
  type GrammarIssue,
  type IssueSuggestion,
  type LocalModelStatus,
  type ReadingCompanionMatch,
  type RewritePreset,
  type SiteLanguagePreference,
} from '@aim-grammar/core';
import { sendRuntimeMessage, type TabCommandMessage } from '../shared/messages.js';
import {
  applyBulkFixesToEditorAsync,
  applyInversePatchesToEditorAsync,
  applySpanFixToEditorAsync,
  buildInversePatches,
  findEditableRoot,
  getEditorSelection,
  getEditorText,
  isInsideAimOverlay,
  replaceEditorSelectionAsync,
  replaceEntireEditorTextAsync,
  shouldAutoSkipCompactInput,
  type EditableElement,
  type InverseSpanPatch,
} from './editorAdapter.js';
import { BAR_POSITION_LABELS } from './overlayPosition.js';
import { ShadowOverlay, isEditorVisuallyAccessible } from './overlay.js';
import { ReadingCompanionPageHighlighter } from './readingCompanionHighlighter.js';

let settings: ContentScriptSettings = toContentScriptSettings(DEFAULT_SETTINGS);
let localStatus: LocalModelStatus = {
  state: 'idle',
  modelId: settings.ai.model,
  device: 'unknown',
  progress: 0,
  message: 'Not downloaded yet.',
};

let activeEditor: EditableElement | null = null;
let activeIssues: GrammarIssue[] = [];
let cachedReadingGlossary: CompiledReadingCompanionGlossary | null = null;
let readingGlossaryPromise: Promise<CompiledReadingCompanionGlossary | null> | null = null;
let lastObservedEditorText = '';
let lastObservedUrl = window.location.href;
let lastObservedVisible = false;
let lintDebounceTimer: number | null = null;
let contextAiTimer: number | null = null;
let rafRenderId: number | null = null;
let activeResizeObserver: ResizeObserver | null = null;
let activeMutationObserver: MutationObserver | null = null;
let activeWatchdogTimer: number | null = null;
let reconcileRafId: number | null = null;
let lastHasSelection = false;
let lintPending = false;
let lintSeq = 0;
let isComposing = false;
let applyingEditDepth = 0;
let overlayHidden = false;
const summonedEditors = new WeakSet<EditableElement>();

function stopActiveEditorWatchers(): void {
  if (activeResizeObserver) {
    activeResizeObserver.disconnect();
    activeResizeObserver = null;
  }
  if (activeMutationObserver) {
    activeMutationObserver.disconnect();
    activeMutationObserver = null;
  }
  if (activeWatchdogTimer !== null) {
    window.clearInterval(activeWatchdogTimer);
    activeWatchdogTimer = null;
  }
  if (reconcileRafId !== null) {
    window.cancelAnimationFrame(reconcileRafId);
    reconcileRafId = null;
  }
}

function invalidateUndoSnapshot(): void {
  lastUndoSnapshot = null;
  overlay.hideUndoToast();
}

function cancelPendingLintTimers(): void {
  if (lintDebounceTimer !== null) {
    window.clearTimeout(lintDebounceTimer);
    lintDebounceTimer = null;
  }
  if (contextAiTimer !== null) {
    window.clearTimeout(contextAiTimer);
    contextAiTimer = null;
  }
  lintPending = false;
  lintSeq++;
}

function getEffectiveHostname(): string {
  if (window.location.hostname) return window.location.hostname;
  try {
    if (window.parent && window.parent !== window && window.parent.location?.hostname) {
      return window.parent.location.hostname;
    }
  } catch {
    // cross-origin parent
  }
  try {
    if (window.top && window.top !== window && window.top.location?.hostname) {
      return window.top.location.hostname;
    }
  } catch {
    // cross-origin top
  }
  if (document.referrer) {
    try {
      const refHost = new URL(document.referrer).hostname;
      if (refHost) return refHost;
    } catch {
      // ignore invalid referrer
    }
  }
  return '';
}

function setActiveEditor(next: EditableElement | null): void {
  if (next === activeEditor) {
    if (next && activeWatchdogTimer === null) {
      startActiveEditorWatchers(next);
    }
    return;
  }
  stopActiveEditorWatchers();
  activeEditor = next;
  if (!next) {
    lastObservedEditorText = '';
    lastObservedVisible = false;
    return;
  }
  lastObservedEditorText = getEditorText(next);
  lastObservedUrl = window.location.href;
  lastObservedVisible = isEditorVisuallyAccessible(next);
  startActiveEditorWatchers(next);
}

function startActiveEditorWatchers(editor: EditableElement): void {
  stopActiveEditorWatchers();
  if (typeof ResizeObserver !== 'undefined') {
    activeResizeObserver = new ResizeObserver(() => {
      if (activeEditor !== editor) return;
      scheduleRafReposition();
      scheduleReconcile();
    });
    activeResizeObserver.observe(editor);
  }
  if (typeof MutationObserver !== 'undefined') {
    activeMutationObserver = new MutationObserver(() => {
      if (activeEditor !== editor || applyingEditDepth > 0) return;
      scheduleReconcile();
    });
    activeMutationObserver.observe(editor, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'hidden', 'aria-hidden'],
    });
  }
  // Lightweight active-editor-only watchdog catches programmatic textarea.value = ''
  // clears and ancestor visibility/opacity/URL changes that emit zero DOM events (#90).
  activeWatchdogTimer = window.setInterval(() => {
    reconcileActiveEditorState();
  }, 250);
}

function scheduleReconcile(): void {
  if (reconcileRafId !== null) return;
  reconcileRafId = window.requestAnimationFrame(() => {
    reconcileRafId = null;
    reconcileActiveEditorState();
  });
}

function schedulePostActionReconcile(): void {
  if (!activeEditor) return;
  scheduleReconcile();
  window.setTimeout(reconcileActiveEditorState, 60);
  window.setTimeout(reconcileActiveEditorState, 180);
}

function reconcileActiveEditorState(): void {
  if (!activeEditor) {
    stopActiveEditorWatchers();
    return;
  }
  if (applyingEditDepth > 0) return;

  if (!activeEditor.isConnected) {
    cancelPendingLintTimers();
    activeIssues = [];
    invalidateUndoSnapshot();
    setActiveEditor(null);
    overlay.hideAll();
    return;
  }

  const currentUrl = window.location.href;
  const urlChanged = currentUrl !== lastObservedUrl;
  if (urlChanged) {
    lastObservedUrl = currentUrl;
  }

  const currentText = getEditorText(activeEditor);
  const textChanged = currentText !== lastObservedEditorText;
  const visible = isEditorVisuallyAccessible(activeEditor);
  const becameVisible = visible && !lastObservedVisible;
  lastObservedVisible = visible;

  if (textChanged || urlChanged) {
    lastObservedEditorText = currentText;
    cancelPendingLintTimers();
    activeIssues = [];
    invalidateUndoSnapshot();
    overlay.closePopover();
    overlay.closeAiMenu();
    overlay.closePowerMenu();

    if (!visible || !isEnabledOnCurrentSite()) {
      overlay.hideAll();
      return;
    }
    renderOverlayForActive();
    if (currentText.trim().length > 0) {
      scheduleLint(120);
    }
    return;
  }

  if (!visible) {
    overlay.hideAll();
    return;
  }

  // Re-render and lint when a focused composer fades in (opacity: 0 -> 1 / visibility: hidden -> visible) (#95 BUG-16)
  if (becameVisible && isEnabledOnCurrentSite()) {
    renderOverlayForActive();
    if (currentText.trim().length > 0 && activeIssues.length === 0 && !lintPending) {
      scheduleLint(60);
    }
    return;
  }

  // Also clear stale issues if the editor is currently empty (e.g. initial load race)
  if (!currentText.trim() && (activeIssues.length > 0 || lintPending)) {
    cancelPendingLintTimers();
    activeIssues = [];
    invalidateUndoSnapshot();
    overlay.closePopover();
    renderOverlayForActive();
  }
}

async function runProgrammaticEdit<T>(fn: () => Promise<T>): Promise<T> {
  applyingEditDepth++;
  try {
    return await fn();
  } finally {
    applyingEditDepth = Math.max(0, applyingEditDepth - 1);
  }
}

function showBlockedEditToast(fallbackText: string): void {
  overlay.showToast(
    'This editor blocked automatic replacement — fixed text is ready to copy & paste.',
    { copyText: fallbackText, copyLabel: 'Copy Fixed Text' },
  );
}

interface UndoSnapshot {
  editor: EditableElement;
  text: string;
  afterText?: string;
  inversePatches?: InverseSpanPatch[];
}

let lastUndoSnapshot: UndoSnapshot | null = null;

function isContextInvalidatedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /Extension context invalidated|Receiving end does not exist/i.test(msg);
}

function handleRuntimeError(err: unknown, fallbackToast?: string): void {
  if (isContextInvalidatedError(err)) {
    overlay.showReloadNotice();
    return;
  }
  if (fallbackToast) {
    overlay.showToast(err instanceof Error ? err.message : fallbackToast);
  }
}

function getSelectionMeta(editor: EditableElement | null): {
  hasSelection: boolean;
  selectionLength: number;
} {
  if (!editor) return { hasSelection: false, selectionLength: 0 };
  const sel = getEditorSelection(editor);
  const trimmedLen = sel.text.trim().length;
  return { hasSelection: !sel.isCollapsed && trimmedLen >= 3, selectionLength: trimmedLen };
}

function renderOverlayForActive(): void {
  const selMeta = getSelectionMeta(activeEditor);
  lastHasSelection = selMeta.hasSelection;
  const host = normalizeDomain(getEffectiveHostname());
  const activeLanguage: SiteLanguagePreference =
    (host ? settings.siteLanguages?.[host] : undefined) ?? 'auto';
  const activeBarPosition: FloatingBarPosition =
    (host ? settings.siteBarPositions?.[host] : undefined) ?? settings.floatingBarPosition;

  let readingCompanionMatches: ReadingCompanionMatch[] = [];
  if (activeEditor && isReadingCompanionActive(settings)) {
    if (cachedReadingGlossary) {
      const editorText = getEditorText(activeEditor);
      const siteEra = resolveSiteEnglishProfile(host, settings).era;
      readingCompanionMatches = scanTextForReadingCompanion(editorText, cachedReadingGlossary, {
        density: settings.readingCompanionDensity,
        era: siteEra,
        examSafeMode: settings.examSafeMode,
        syntaxMasking: settings.syntaxMasking,
        excludeSpans: activeIssues.map((i) => i.span),
      });
    } else {
      void ensureReadingCompanionGlossaryLoaded().then((g) => {
        if (g && activeEditor) renderOverlayForActive();
      });
    }
  }

  overlay.render(activeEditor, activeIssues, settings, {
    ...selMeta,
    localStatus,
    checking: lintPending,
    overlayHidden,
    activeLanguage,
    activeBarPosition,
    readingCompanionMatches,
  });
}

async function ensureReadingCompanionGlossaryLoaded(): Promise<CompiledReadingCompanionGlossary | null> {
  if (!isReadingCompanionActive(settings)) return null;
  if (cachedReadingGlossary) return cachedReadingGlossary;
  if (!readingGlossaryPromise) {
    readingGlossaryPromise = sendRuntimeMessage({ type: 'GET_READING_COMPANION_GLOSSARY' })
      .then((res) => {
        if (res.pack) {
          cachedReadingGlossary = compileReadingCompanionGlossary(res.pack);
          return cachedReadingGlossary;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        readingGlossaryPromise = null;
      });
  }
  return readingGlossaryPromise;
}

function getDeepActiveEditable(): EditableElement | null {
  let deepActive: Element | null = document.activeElement;
  while (deepActive && deepActive.shadowRoot?.activeElement) {
    deepActive = deepActive.shadowRoot.activeElement;
  }
  return findEditableRoot(deepActive);
}

function isEditorAutoSkipped(el: EditableElement): boolean {
  if (!settings.autoSkipCompactInputs) return false;
  if (summonedEditors.has(el)) return false;
  return shouldAutoSkipCompactInput(el);
}

function toggleOverlayHidden(): void {
  if (!isEnabledOnCurrentSite()) return;
  const focused = getDeepActiveEditable();
  if (!overlayHidden && focused && isEditorAutoSkipped(focused)) {
    summonedEditors.add(focused);
    setActiveEditor(focused);
    activeIssues = [];
    scheduleLint(40);
    renderOverlayForActive();
    overlay.showToast('AIM Grammar summoned for this field.');
    return;
  }
  overlayHidden = !overlayHidden;
  if (!overlayHidden && activeEditor && activeEditor.isConnected) {
    scheduleLint(40);
  }
  renderOverlayForActive();
}

function scheduleRafReposition(): void {
  if (rafRenderId !== null) return;
  rafRenderId = window.requestAnimationFrame(() => {
    rafRenderId = null;
    if (activeEditor && activeEditor.isConnected && isEnabledOnCurrentSite()) {
      renderOverlayForActive();
    } else if (activeEditor && !activeEditor.isConnected) {
      cancelPendingLintTimers();
      setActiveEditor(null);
      activeIssues = [];
      invalidateUndoSnapshot();
      overlay.hideAll();
    }
  });
}

function isEnabledOnCurrentSite(): boolean {
  if (!isDomainEnabled(getEffectiveHostname(), settings)) return false;
  // GRAM-034: In blocklist mode, also disable embedded cross-origin iframes whose parent
  // host (`document.referrer`) is explicitly blocked so disabling a host app stops embedded composers.
  if (
    settings.siteFilterMode === 'blocklist' &&
    typeof window !== 'undefined' &&
    window !== window.top &&
    typeof document !== 'undefined' &&
    document.referrer
  ) {
    try {
      const parentHost = new URL(document.referrer).hostname;
      if (parentHost && !isDomainEnabled(parentHost, settings)) {
        return false;
      }
    } catch {
      // ignore invalid referrer
    }
  }
  return true;
}

function resolveEventTarget(e: Event): EventTarget | null {
  if (typeof e.composedPath === 'function') {
    const path = e.composedPath();
    if (path.length > 0) return path[0];
  }
  return e.target;
}

const overlay = new ShadowOverlay({
  onApplySuggestion: async (
    issue: GrammarIssue,
    suggestion: IssueSuggestion,
    suggestionIndex?: number,
  ) => {
    if (!activeEditor) return;
    const beforeText = getEditorText(activeEditor);
    if (!issueMatchesText(beforeText, issue)) {
      overlay.showToast('Text changed — re-checking…');
      scheduleLint(40);
      return;
    }

    const applied = await runProgrammaticEdit(() =>
      applySpanFixToEditorAsync(
        activeEditor!,
        issue.span,
        suggestion.replacementText,
        suggestion.kind,
      ),
    );
    if (!applied) {
      showBlockedEditToast(suggestion.replacementText);
      return;
    }

    const effectiveReplacement =
      suggestion.kind === 'remove'
        ? ''
        : suggestion.kind === 'insert_after'
          ? issue.problemText + suggestion.replacementText
          : suggestion.replacementText;

    lastObservedEditorText = getEditorText(activeEditor);
    lastUndoSnapshot = {
      editor: activeEditor,
      text: beforeText,
      afterText: lastObservedEditorText,
      inversePatches: buildInversePatches([
        {
          issueId: issue.id,
          ruleId: issue.ruleId,
          category: issue.category,
          problemText: issue.problemText,
          replacementText: effectiveReplacement,
          originalSpan: issue.span,
          message: issue.message,
          lesson: issue.lesson,
        },
      ]),
    };

    activeIssues = [];
    renderOverlayForActive();

    sendRuntimeMessage({
      type: 'RECORD_SINGLE_FIX',
      issue,
      replacementText: suggestion.replacementText,
      sourceText: beforeText,
      hostname: getEffectiveHostname(),
      suggestionIndex,
    }).catch((err) => {
      if (isContextInvalidatedError(err)) overlay.showReloadNotice();
    });

    scheduleLint(60);
  },

  onSavePersonalFix: async (issue: GrammarIssue, customFix: string) => {
    if (!activeEditor) return;
    const beforeText = getEditorText(activeEditor);
    if (!issueMatchesText(beforeText, issue)) {
      overlay.showToast('Text changed — re-checking…');
      scheduleLint(40);
      return;
    }
    const applied = await runProgrammaticEdit(() =>
      applySpanFixToEditorAsync(activeEditor!, issue.span, customFix, 'replace'),
    );
    if (!applied) {
      showBlockedEditToast(customFix);
      return;
    }

    lastObservedEditorText = getEditorText(activeEditor);
    lastUndoSnapshot = {
      editor: activeEditor,
      text: beforeText,
      afterText: lastObservedEditorText,
      inversePatches: buildInversePatches([
        {
          issueId: issue.id,
          ruleId: 'PersonalTypoMemory',
          category: 'spelling',
          problemText: issue.problemText,
          replacementText: customFix,
          originalSpan: issue.span,
          message: `Personal fix: "${issue.problemText}" → "${customFix}"`,
          lesson: issue.lesson,
        },
      ]),
    };

    activeIssues = [];
    renderOverlayForActive();

    const start = Math.max(0, issue.span.start - 24);
    const end = Math.min(beforeText.length, issue.span.end + 24);
    const contextSnippet = beforeText.slice(start, end).replace(/\s+/g, ' ').trim();

    try {
      const state = await sendRuntimeMessage({
        type: 'SAVE_PERSONAL_FIX',
        problemText: issue.problemText.trim(),
        replacementText: customFix,
        suggestedTop: issue.suggestions[0]?.replacementText ?? '',
        contextSnippet,
      });
      settings = state.settings;
      localStatus = state.localStatus;
      overlay.showToast(`Learned "${issue.problemText.trim()}" → "${customFix}" (local only).`);
    } catch (err) {
      handleRuntimeError(err, 'Applied fix locally, but failed to save typo memory.');
    }

    scheduleLint(60);
  },

  onSaveIssueReport: async (issue: GrammarIssue, expectedFix: string, note: string) => {
    const fullText = activeEditor ? getEditorText(activeEditor) : '';
    const beforeBoundary = fullText.lastIndexOf('\n', Math.max(0, issue.span.start - 1));
    const afterBoundary = fullText.indexOf('\n', issue.span.end);
    const sliceStart = Math.max(beforeBoundary >= 0 ? beforeBoundary + 1 : 0, issue.span.start - 120);
    const sliceEnd = Math.min(
      afterBoundary >= 0 ? afterBoundary : fullText.length,
      issue.span.end + 120,
    );
    const contextSentence = fullText.slice(sliceStart, sliceEnd).replace(/\s+/g, ' ').trim();
    try {
      const res = await sendRuntimeMessage({
        type: 'SAVE_ISSUE_REPORT',
        issue,
        contextSentence,
        hostname: getEffectiveHostname(),
        expectedFix,
        note,
      });
      const md = formatIssueReportsMarkdown([res.report]);
      overlay.showToast(
        `Issue report saved locally (${res.totalReports} queued · export in Settings).`,
        { copyText: md, copyLabel: 'Copy MD' },
      );
    } catch (err) {
      handleRuntimeError(err, 'Failed to save issue report.');
    }
  },

  onChangeBarPosition: async (position: Exclude<FloatingBarPosition, 'auto'>) => {
    const host = normalizeDomain(getEffectiveHostname());
    try {
      const state = await sendRuntimeMessage({
        type: 'SET_SITE_BAR_POSITION',
        hostname: getEffectiveHostname(),
        position,
      });
      settings = state.settings;
      localStatus = state.localStatus;
      renderOverlayForActive();
      const label = BAR_POSITION_LABELS[position] || position;
      overlay.showToast(`HUD snapped: ${label}${host ? ` (${host})` : ''}`);
    } catch (err) {
      handleRuntimeError(err, 'Failed to save HUD position.');
    }
  },

  onBulkFix: async (scope: BulkFixScope) => {
    await runBulkFix(scope);
  },

  onSmartFix: async () => {
    await runSmartFix();
  },

  onFixAdvisoryIssue: async (issue: GrammarIssue) => {
    if (!issue.problemText) {
      throw new Error('Cannot auto-fix an empty text span.');
    }
    return sendRuntimeMessage({
      type: 'FIX_ADVISORY_ISSUE',
      sentence: issue.problemText,
      issue,
    });
  },

  onUndoLastBulk: () => {
    if (!lastUndoSnapshot || !lastUndoSnapshot.editor.isConnected) return;
    const snap = lastUndoSnapshot;
    const currentText = getEditorText(snap.editor);
    // Never resurrect already-sent/cleared text if the composer diverged after the fix (#90 BUG-05).
    if (snap.afterText !== undefined && currentText !== snap.afterText) {
      invalidateUndoSnapshot();
      return;
    }
    invalidateUndoSnapshot();
    void runProgrammaticEdit(async () => {
      if (snap.inversePatches && snap.inversePatches.length > 0) {
        await applyInversePatchesToEditorAsync(snap.editor, snap.inversePatches, snap.text);
      } else {
        await replaceEntireEditorTextAsync(snap.editor, snap.text);
      }
      setActiveEditor(snap.editor);
      lastObservedEditorText = getEditorText(snap.editor);
      activeIssues = [];
      scheduleLint(60);
    });
  },

  onAddToDictionary: async (word: string, issue?: GrammarIssue) => {
    try {
      const text = activeEditor ? getEditorText(activeEditor) : '';
      const start = issue ? Math.max(0, issue.span.start - 24) : 0;
      const end = issue ? Math.min(text.length, issue.span.end + 24) : 0;
      const contextSnippet = issue ? text.slice(start, end).replace(/\s+/g, ' ').trim() : '';
      const state = await sendRuntimeMessage({
        type: 'ADD_TO_DICTIONARY',
        word,
        suggestedTop: issue?.suggestions[0]?.replacementText ?? '',
        contextSnippet,
      });
      settings = state.settings;
      localStatus = state.localStatus;
      overlay.showToast(`Kept "${word}" in your local personal dictionary.`);
      scheduleLint(40);
    } catch (err) {
      handleRuntimeError(err, 'Failed to add word.');
    }
  },

  onDisableRule: async (ruleId: string) => {
    try {
      const state = await sendRuntimeMessage({ type: 'DISABLE_RULE', ruleId });
      settings = state.settings;
      localStatus = state.localStatus;
      overlay.showToast(`Disabled rule: ${ruleId}`);
      scheduleLint(40);
    } catch (err) {
      handleRuntimeError(err, 'Failed to disable rule.');
    }
  },

  onToggleMode: async (mode: CheckMode) => {
    try {
      const state = await sendRuntimeMessage({ type: 'SET_MODE', mode });
      settings = state.settings;
      localStatus = state.localStatus;
      renderOverlayForActive();
      overlay.showToast(
        mode === 'tutor'
          ? 'Tutor Mode active: click any underline to learn the rule.'
          : 'Fast Mode active: hover any underline for instant fixes.',
      );
    } catch (err) {
      if (isContextInvalidatedError(err)) overlay.showReloadNotice();
    }
  },

  onToggleHidden: () => {
    toggleOverlayHidden();
  },

  getHostname: () => normalizeDomain(getEffectiveHostname()),

  onDisableSite: async () => {
    try {
      const host = normalizeDomain(getEffectiveHostname());
      const state = await sendRuntimeMessage({
        type: 'DISABLE_CURRENT_SITE',
        ...(host ? { hostname: host } : {}),
      });
      settings = state.settings;
      localStatus = state.localStatus;
      activeIssues = [];
      overlay.hideAll();
      overlay.showToast(`AIM Grammar disabled on ${host || 'this site'} (re-enable anytime in Settings).`);
    } catch (err) {
      handleRuntimeError(err, 'Failed to disable site.');
    }
  },

  onChangeLanguage: async (language: SiteLanguagePreference) => {
    try {
      const state = await sendRuntimeMessage({
        type: 'SET_SITE_LANGUAGE',
        hostname: getEffectiveHostname(),
        language,
      });
      settings = state.settings;
      localStatus = state.localStatus;
      renderOverlayForActive();
      overlay.showToast(`Language for this site: ${language.toUpperCase()}`);
      scheduleLint(40);
    } catch (err) {
      if (isContextInvalidatedError(err)) overlay.showReloadNotice();
    }
  },

  onOpenSettings: (tab?: 'appearance' | 'tutor' | 'ai' | 'prefs') => {
    sendRuntimeMessage({ type: 'OPEN_DASHBOARD', tab }).catch((err) => {
      if (isContextInvalidatedError(err)) overlay.showReloadNotice();
    });
  },

  onSaveVocabularyWord: async ({ surfaceText, entry, eraNote, contextSnippet }) => {
    const res = await sendRuntimeMessage({
      type: 'SAVE_VOCABULARY_WORD',
      entry: {
        word: entry.word,
        surfaceWord: surfaceText,
        pos: entry.pos,
        gloss: entry.gloss,
        synonyms: entry.synonyms,
        era: entry.era,
        eraNote,
        contextSnippet,
        sourceHost: getEffectiveHostname(),
      },
    });
    settings = res.settings;
    localStatus = res.localStatus;
    overlay.showToast(`Saved "${surfaceText}" to your local Vocabulary Bank (0 B WAN).`);
  },

  onRequestRewrite: async (preset: RewritePreset) => {
    if (!activeEditor) return;
    const targetEditor = activeEditor;
    const beforeFull = getEditorText(targetEditor);
    const sel = getEditorSelection(targetEditor);
    const useSelection = !sel.isCollapsed && sel.text.trim().length >= 3;
    const targetText = useSelection ? sel.text : beforeFull.trim();

    if (!targetText) {
      overlay.showToast('Type or highlight some text first to polish.');
      return;
    }
    try {
      const { result } = await sendRuntimeMessage({
        type: 'REWRITE_TEXT',
        text: targetText,
        preset,
      });

      // Guard against stale edits if user kept typing or switched inputs during async AI call
      if (
        targetEditor !== activeEditor ||
        !targetEditor.isConnected ||
        getEditorText(targetEditor) !== beforeFull
      ) {
        overlay.showToast('Text changed while rewriting — try again.');
        return;
      }

      const ok = await runProgrammaticEdit(() =>
        useSelection
          ? replaceEditorSelectionAsync(targetEditor, sel, result.rewrittenText)
          : replaceEntireEditorTextAsync(targetEditor, result.rewrittenText),
      );
      if (!ok) {
        invalidateUndoSnapshot();
        showBlockedEditToast(result.rewrittenText);
        return;
      }
      lastObservedEditorText = getEditorText(targetEditor);
      lastUndoSnapshot = {
        editor: targetEditor,
        text: beforeFull,
        afterText: lastObservedEditorText,
      };
      activeIssues = [];
      const scopeLabel = useSelection ? ' selection' : '';
      overlay.showToast(`Polished${scopeLabel} (${preset.replace(/_/g, ' ')})`, { canUndo: true });
      scheduleLint(100);
    } catch (err) {
      handleRuntimeError(err, 'AI rewrite failed.');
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
  if (!activeEditor) {
    const focused = getDeepActiveEditable();
    if (focused) {
      summonedEditors.add(focused);
      setActiveEditor(focused);
    }
  }
  if (!activeEditor) return;
  const targetEditor = activeEditor;
  const currentText = getEditorText(targetEditor);
  if (!currentText.trim()) {
    // Reconcile stale badge/issues immediately if composer was cleared programmatically (#90 BUG-03).
    lastObservedEditorText = currentText;
    cancelPendingLintTimers();
    activeIssues = [];
    invalidateUndoSnapshot();
    overlay.closePopover();
    renderOverlayForActive();
    return;
  }

  // Re-lint if activeIssues is empty OR any issue span no longer matches currentText
  let issues = activeIssues;
  const stale = issues.length === 0 || issues.some((i) => !issueMatchesText(currentText, i));
  if (stale) {
    try {
      const fresh = await sendRuntimeMessage({
        type: 'LINT_TEXT',
        text: currentText,
        hostname: getEffectiveHostname(),
      });
      if (
        targetEditor !== activeEditor ||
        !targetEditor.isConnected ||
        getEditorText(targetEditor) !== currentText
      ) {
        return;
      }
      issues = fresh.issues;
      activeIssues = issues;
    } catch (err) {
      handleRuntimeError(err);
      return;
    }
  }

  try {
    const { result } = await sendRuntimeMessage({
      type: 'APPLY_BULK_FIX',
      text: currentText,
      issues,
      scope,
      hostname: getEffectiveHostname(),
    });

    if (
      targetEditor !== activeEditor ||
      !targetEditor.isConnected ||
      getEditorText(targetEditor) !== currentText
    ) {
      overlay.showToast('Text changed during bulk fix — try again.');
      return;
    }

    if (result.applied.length === 0) {
      if (issues.length > 0) {
        overlay.focusNextIssue();
        overlay.showToast(
          `${issues.length} suggestion${issues.length === 1 ? '' : 's'} need manual review — pick a fix or click Keep my word.`,
        );
      } else {
        overlay.showToast(
          scope === 'spelling' ? 'No misspellings to bulk fix.' : 'No safe bulk fixes found.',
        );
      }
      return;
    }

    const ok = await runProgrammaticEdit(() =>
      applyBulkFixesToEditorAsync(targetEditor, result.applied, result.fixedText),
    );
    if (!ok) {
      invalidateUndoSnapshot();
      showBlockedEditToast(result.fixedText);
      return;
    }
    lastObservedEditorText = getEditorText(targetEditor);
    lastUndoSnapshot = {
      editor: targetEditor,
      text: currentText,
      afterText: lastObservedEditorText,
      inversePatches: buildInversePatches(result.applied),
    };
    activeIssues = [];
    renderOverlayForActive();
    overlay.showToast(result.summary, { canUndo: true, applied: result.applied });
    scheduleLint(80);
  } catch (err) {
    handleRuntimeError(err, 'Bulk fix failed.');
  }
}

async function runSmartFix(): Promise<void> {
  if (!activeEditor) {
    const focused = getDeepActiveEditable();
    if (focused) {
      summonedEditors.add(focused);
      setActiveEditor(focused);
    }
  }
  if (!activeEditor) return;
  const targetEditor = activeEditor;
  const fullText = getEditorText(targetEditor);
  if (!fullText.trim()) {
    lastObservedEditorText = fullText;
    cancelPendingLintTimers();
    activeIssues = [];
    invalidateUndoSnapshot();
    overlay.closePopover();
    renderOverlayForActive();
    return;
  }

  const sel = getEditorSelection(targetEditor);
  const useSelection = !sel.isCollapsed && sel.text.trim().length >= 3;
  const targetText = useSelection ? sel.text : fullText;

  try {
    const { result, usedAI, usedSystemOne, aiError } = await sendRuntimeMessage({
      type: 'SMART_FIX_CONTEXT',
      text: targetText,
      hostname: getEffectiveHostname(),
    });

    if (
      targetEditor !== activeEditor ||
      !targetEditor.isConnected ||
      getEditorText(targetEditor) !== fullText
    ) {
      overlay.showToast('Text changed while checking — try again.');
      return;
    }

    const aiLabel = usedSystemOne ? 'System-1 AI' : usedAI ? 'Context AI' : '';

    if (result.applied.length === 0) {
      if (activeIssues.length > 0) {
        overlay.focusNextIssue();
        const suffix = aiError ? ` (AI unreachable: ${aiError.slice(0, 56)})` : '';
        overlay.showToast(
          `${activeIssues.length} suggestion${activeIssues.length === 1 ? '' : 's'} need manual review — pick a fix or click Keep my word.${suffix}`,
        );
      } else if (aiError) {
        overlay.showToast(`Offline check clean (AI unreachable: ${aiError.slice(0, 70)})`);
      } else {
        overlay.showToast(
          aiLabel
            ? `${aiLabel}${useSelection ? ' (selection)' : ''}: looks clean!`
            : 'Context check: looks clean!',
        );
      }
      return;
    }

    const ok = await runProgrammaticEdit(() =>
      useSelection
        ? replaceEditorSelectionAsync(targetEditor, sel, result.fixedText)
        : applyBulkFixesToEditorAsync(targetEditor, result.applied, result.fixedText),
    );
    if (!ok) {
      invalidateUndoSnapshot();
      showBlockedEditToast(result.fixedText);
      return;
    }
    lastObservedEditorText = getEditorText(targetEditor);
    lastUndoSnapshot = {
      editor: targetEditor,
      text: fullText,
      afterText: lastObservedEditorText,
      inversePatches: useSelection ? undefined : buildInversePatches(result.applied),
    };
    activeIssues = [];
    renderOverlayForActive();
    const scopeTag = useSelection ? ' in selection' : '';
    const suffix = aiLabel ? ` · ${aiLabel}` : aiError ? ' · offline fallback' : '';
    overlay.showToast(`${result.summary}${scopeTag}${suffix}`, {
      canUndo: true,
      applied: result.applied,
    });
    scheduleLint(80);
  } catch (err) {
    handleRuntimeError(err, 'Smart Fix failed.');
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
  const currentVal = getEditorText(target);
  lastObservedEditorText = currentVal;
  lintPending = currentVal.trim().length > 0;
  lintDebounceTimer = window.setTimeout(async () => {
    if (target !== activeEditor || !target.isConnected) {
      lintPending = false;
      return;
    }
    const text = getEditorText(target);
    lastObservedEditorText = text;
    if (!text.trim()) {
      lintPending = false;
      activeIssues = [];
      renderOverlayForActive();
      return;
    }
    try {
      const { issues } = await sendRuntimeMessage({
        type: 'LINT_TEXT',
        text,
        hostname: getEffectiveHostname(),
      });
      if (seq !== lintSeq || target !== activeEditor || getEditorText(target) !== text) return;
      lintPending = false;
      activeIssues = issues;
      renderOverlayForActive();

      const hasAnyAutoAiEngine =
        settings.ai.provider !== 'none' || settings.systemOne?.provider !== 'none';
      const canAutoAI =
        !settings.examSafeMode &&
        settings.autoContextAI &&
        text.trim().length >= 15 &&
        hasAnyAutoAiEngine;
      if (canAutoAI) {
        contextAiTimer = window.setTimeout(async () => {
          if (seq !== lintSeq || target !== activeEditor || getEditorText(target) !== text) return;
          try {
            const { issues: aiIssues } = await sendRuntimeMessage({
              type: 'ANALYZE_CONTEXT_AI',
              text,
              hostname: getEffectiveHostname(),
            });
            if (seq !== lintSeq || target !== activeEditor || getEditorText(target) !== text) return;
            if (aiIssues.length === 0) return;

            activeIssues = resolveOverlappingIssues([...aiIssues, ...activeIssues]);
            renderOverlayForActive();
          } catch (err) {
            if (isContextInvalidatedError(err)) overlay.showReloadNotice();
          }
        }, 1050);
      }
    } catch (err) {
      if (seq === lintSeq) lintPending = false;
      if (isContextInvalidatedError(err)) {
        overlay.showReloadNotice();
      }
    }
  }, delayMs);
}

function handleFocusIn(e: FocusEvent): void {
  const rawTarget = resolveEventTarget(e);
  if (isInsideAimOverlay(rawTarget)) return;
  const editable = findEditableRoot(rawTarget);
  if (!editable) return;
  if (isEditorAutoSkipped(editable)) {
    if (activeEditor !== null) {
      cancelPendingLintTimers();
      setActiveEditor(null);
      activeIssues = [];
      invalidateUndoSnapshot();
      overlay.hideAll();
    }
    return;
  }
  if (editable !== activeEditor) {
    setActiveEditor(editable);
    activeIssues = [];
    invalidateUndoSnapshot();
  } else {
    lastObservedEditorText = getEditorText(editable);
  }
  if (!isEnabledOnCurrentSite()) {
    overlay.hideAll();
    return;
  }
  scheduleLint(120);
  renderOverlayForActive();
}

function handleInput(e: Event): void {
  if (applyingEditDepth > 0) return;
  const rawTarget = resolveEventTarget(e);
  if (isInsideAimOverlay(rawTarget)) return;
  const editable = findEditableRoot(rawTarget);
  if (!editable) return;
  if (isEditorAutoSkipped(editable)) return;
  setActiveEditor(editable);
  const currentText = getEditorText(editable);
  lastObservedEditorText = currentText;
  if (lastUndoSnapshot && lastUndoSnapshot.afterText !== currentText) {
    invalidateUndoSnapshot();
  }
  // Invalidate cached spans immediately so stale offsets can never be applied during debounce
  activeIssues = [];
  if (!isEnabledOnCurrentSite()) return;
  scheduleLint(260);
  renderOverlayForActive();
}

document.addEventListener(
  'compositionstart',
  () => {
    isComposing = true;
    if (lintDebounceTimer !== null) {
      window.clearTimeout(lintDebounceTimer);
      lintDebounceTimer = null;
    }
  },
  true,
);
document.addEventListener(
  'compositionend',
  () => {
    isComposing = false;
    if (activeEditor && activeEditor.isConnected && isEnabledOnCurrentSite()) {
      scheduleLint(160);
    }
  },
  true,
);
document.addEventListener('focusin', handleFocusIn, true);
document.addEventListener(
  'input',
  (e) => {
    if (isComposing || (typeof InputEvent !== 'undefined' && e instanceof InputEvent && e.isComposing)) {
      return;
    }
    handleInput(e);
  },
  true,
);
document.addEventListener(
  'focusout',
  () => {
    schedulePostActionReconcile();
  },
  true,
);
document.addEventListener(
  'submit',
  () => {
    schedulePostActionReconcile();
  },
  true,
);
document.addEventListener(
  'click',
  (e) => {
    if (isInsideAimOverlay(resolveEventTarget(e))) return;
    schedulePostActionReconcile();
  },
  true,
);
window.addEventListener('popstate', () => schedulePostActionReconcile());
window.addEventListener('hashchange', () => schedulePostActionReconcile());
window.addEventListener('scroll', scheduleRafReposition, { capture: true, passive: true });
window.addEventListener('resize', scheduleRafReposition, { passive: true });
document.addEventListener('selectionchange', () => {
  if (!activeEditor || !isEnabledOnCurrentSite()) return;
  const { hasSelection } = getSelectionMeta(activeEditor);
  if (hasSelection !== lastHasSelection) {
    scheduleRafReposition();
  }
});
document.addEventListener('keydown', (e) => {
  // Consume Escape ONLY when an AIM overlay surface was actually open so host SPA modals
  // stay open on first Escape and close normally when no AIM overlay is active (#93 BUG-08).
  if (e.key === 'Escape') {
    if (overlay.dismissOpenOverlay()) {
      e.preventDefault();
      e.stopPropagation();
    }
    return;
  }

  if (isInsideAimOverlay(resolveEventTarget(e))) return;
  if (
    e.altKey &&
    e.shiftKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    e.key.toLowerCase() === 'h'
  ) {
    e.preventDefault();
    e.stopPropagation();
    toggleOverlayHidden();
    return;
  }

  if (e.key === 'Enter' && activeEditor) {
    schedulePostActionReconcile();
  }

  // Local Slash Snippet & Cartridge Macro Expansion on Space or Tab (never during IME composition)
  if ((e.key === ' ' || e.key === 'Tab') && !isComposing && !e.isComposing && activeEditor && isEnabledOnCurrentSite()) {
    const allSnippets = [
      ...(settings.snippets ?? []),
      ...getCartridgeSnippets(settings.styleCartridges),
    ];
    if (allSnippets.length === 0) return;
    const sel = getEditorSelection(activeEditor);
    if (!sel.isCollapsed) return;
    const beforeText = getEditorText(activeEditor);
    const match = findSnippetExpansion(beforeText, sel.end, allSnippets, {
      syntaxMasking: settings.syntaxMasking,
      domain: getEffectiveHostname(),
    });
    if (!match) return;

    e.preventDefault();
    const trailing = e.key === ' ' ? ' ' : '';
    const replacement = match.expandedText + trailing;
    const snippetEditor = activeEditor;
    void runProgrammaticEdit(async () => {
      const ok = await applySpanFixToEditorAsync(snippetEditor, match.span, replacement, 'replace');
      if (ok) {
        lastObservedEditorText = getEditorText(snippetEditor);
        lastUndoSnapshot = {
          editor: snippetEditor,
          text: beforeText,
          afterText: lastObservedEditorText,
        };
        overlay.showToast(`Expanded snippet ${match.snippet.trigger}`, { canUndo: true });
        scheduleLint(100);
      }
    });
  }
}, true);

function extractWordAtPoint(x: number, y: number): string {
  const selText = window.getSelection()?.toString().trim() ?? '';
  if (selText && selText.length >= 2 && selText.length <= 42) {
    return selText;
  }
  const docWithCaret = document as Document & {
    caretRangeFromPoint?: (px: number, py: number) => Range | null;
  };
  if (typeof docWithCaret.caretRangeFromPoint === 'function') {
    const range = docWithCaret.caretRangeFromPoint(x, y);
    if (range && range.startContainer.nodeType === Node.TEXT_NODE) {
      const text = range.startContainer.textContent ?? '';
      let s = range.startOffset;
      let e = range.startOffset;
      while (s > 0 && /[A-Za-z0-9'_-]/.test(text[s - 1])) s--;
      while (e < text.length && /[A-Za-z0-9'_-]/.test(text[e])) e++;
      const word = text.slice(s, e).trim();
      if (word.length >= 2) return word;
    }
  }
  return '';
}

// Alt+Click Slang & Urban Dictionary Decoder Lens (works on reading AND writing!)
document.addEventListener(
  'click',
  async (e: MouseEvent) => {
    if (!e.altKey || !isEnabledOnCurrentSite()) return;
    const rawTarget = resolveEventTarget(e);
    if (isInsideAimOverlay(rawTarget)) return;

    let term = '';
    if (rawTarget instanceof HTMLTextAreaElement || rawTarget instanceof HTMLInputElement) {
      const val = rawTarget.value;
      const start = rawTarget.selectionStart ?? 0;
      const end = rawTarget.selectionEnd ?? start;
      if (end > start && end - start <= 42) {
        term = val.slice(start, end).trim();
      } else {
        let s = start;
        let en = start;
        while (s > 0 && /[A-Za-z0-9'_-]/.test(val[s - 1])) s--;
        while (en < val.length && /[A-Za-z0-9'_-]/.test(val[en])) en++;
        term = val.slice(s, en).trim();
      }
    } else {
      term = extractWordAtPoint(e.clientX, e.clientY);
    }

    if (!term || term.length < 2) return;
    e.preventDefault();
    e.stopPropagation();

    const anchor = { x: e.clientX, y: e.clientY };
    overlay.showSlangLookup(term, anchor, { loading: true });
    try {
      const res = await sendRuntimeMessage({ type: 'LOOKUP_SLANG', term });
      if (res.result) {
        overlay.showSlangLookup(term, anchor, {
          result: res.result,
          offlineBlocked: res.offlineBlocked,
          liveEnabled: settings.liveSlangLookup,
        });
      } else {
        const dictHit = lookupOfflineDictionary(term);
        if (dictHit) {
          overlay.showDictionaryLookup(term, anchor, dictHit);
        } else {
          overlay.showSlangLookup(term, anchor, {
            result: null,
            offlineBlocked: res.offlineBlocked,
            liveEnabled: settings.liveSlangLookup,
          });
        }
      }
    } catch (err) {
      overlay.closeLookup();
      handleRuntimeError(err, 'Slang lookup failed.');
    }
  },
  true,
);

// Double-click Offline Micro-Dictionary & Register-Ranked Thesaurus inside active editors
document.addEventListener(
  'dblclick',
  (e: MouseEvent) => {
    if (!settings.doubleClickThesaurus || !isEnabledOnCurrentSite()) return;
    const rawTarget = resolveEventTarget(e);
    const editable = findEditableRoot(rawTarget);
    if (!editable) return;

    const sel = getEditorSelection(editable);
    const word = sel.text.trim();
    if (sel.isCollapsed || !/^[A-Za-z]{2,28}$/.test(word)) return;

    const dictHit = lookupOfflineDictionary(word);
    if (!dictHit) return;

    const beforeFull = getEditorText(editable);
    const anchor = { x: e.clientX, y: e.clientY };
    overlay.showDictionaryLookup(word, anchor, dictHit, (replacement) => {
      if (!editable.isConnected || getEditorText(editable) !== beforeFull) return;
      void runProgrammaticEdit(async () => {
        const ok = await replaceEditorSelectionAsync(editable, sel, replacement);
        if (ok) {
          lastObservedEditorText = getEditorText(editable);
          lastUndoSnapshot = {
            editor: editable,
            text: beforeFull,
            afterText: lastObservedEditorText,
          };
          overlay.showToast(`Swapped "${word}" → "${replacement}"`, { canUndo: true });
          scheduleLint(80);
        }
      });
    });
  },
  true,
);

// Clean up orphaned overlay if an SPA modal/composer unmounts the active editor
const removalObserver = new MutationObserver(() => {
  if (activeEditor && !activeEditor.isConnected) {
    cancelPendingLintTimers();
    setActiveEditor(null);
    activeIssues = [];
    invalidateUndoSnapshot();
    overlay.hideAll();
  }
});
if (document.body) {
  removalObserver.observe(document.body, { childList: true, subtree: true });
}

const pageReadingHighlighter = new ReadingCompanionPageHighlighter({
  loadGlossary: () => ensureReadingCompanionGlossaryLoaded(),
  onOpenGloss: (hit, rect, pinned) => {
    overlay.showReadingCompanionGloss(
      {
        surfaceText: hit.surfaceText,
        entry: hit.entry,
        eraNote: hit.eraNote,
        contextSnippet: hit.contextSnippet,
      },
      rect,
      settings,
      { pinned },
    );
  },
  onCloseUnpinnedGloss: () => {
    overlay.scheduleUnpinnedLookupClose();
  },
  isOverlayEvent: (target, path) => overlay.containsEventTarget(target, path),
});

chrome.runtime.onMessage.addListener((msg: TabCommandMessage) => {
  if (msg.type === 'SETTINGS_UPDATED') {
    settings = msg.settings;
    localStatus = msg.localStatus;
    overlay.setTheme(settings.theme);
    void pageReadingHighlighter.sync(settings, getEffectiveHostname());
    if (!isEnabledOnCurrentSite()) {
      activeIssues = [];
      overlay.hideAll();
    } else if (activeEditor && isEditorAutoSkipped(activeEditor)) {
      cancelPendingLintTimers();
      setActiveEditor(null);
      activeIssues = [];
      invalidateUndoSnapshot();
      overlay.hideAll();
    } else if (activeEditor) {
      renderOverlayForActive();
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
    if (!overlay.isBusy()) {
      overlay.setBusy(true);
      void runSmartFix().finally(() => overlay.setBusy(false));
    }
  }
});

// Skip eager auto-hydration inside tiny collapsed tracker/ad iframes (listeners stay active
// if the iframe later expands and receives focus, e.g. TinyMCE / CKEditor / LMS modals) (#95).
const isTinySubframe =
  window !== window.top && (window.innerWidth < 40 || window.innerHeight < 18);

if (!isTinySubframe) {
  // Hydrate sanitized settings (no secrets/ledger) on load
  sendRuntimeMessage({ type: 'GET_CONTENT_STATE' })
    .then((state) => {
      settings = state.settings;
      localStatus = state.localStatus;
      overlay.setTheme(settings.theme);
      void pageReadingHighlighter.sync(settings, getEffectiveHostname());
      const focused = getDeepActiveEditable();
      if (focused && isEnabledOnCurrentSite() && !isEditorAutoSkipped(focused)) {
        setActiveEditor(focused);
        scheduleLint(100);
        renderOverlayForActive();
      }
    })
    .catch(() => {
      // ignore startup race
    });
} else {
  document.addEventListener(
    'focusin',
    () => {
      sendRuntimeMessage({ type: 'GET_CONTENT_STATE' })
        .then((state) => {
          settings = state.settings;
          localStatus = state.localStatus;
          overlay.setTheme(settings.theme);
          if (activeEditor && isEnabledOnCurrentSite()) {
            scheduleLint(80);
            renderOverlayForActive();
          }
        })
        .catch(() => {});
    },
    { capture: true, once: true },
  );
}
