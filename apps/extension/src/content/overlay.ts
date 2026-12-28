import {
  computeReadabilityStats,
  type AppliedFix,
  type BulkFixScope,
  type CheckMode,
  type ContentScriptSettings,
  type GrammarIssue,
  type IssueSuggestion,
  type LocalModelStatus,
  type RewritePreset,
  type TutorExplanationResult,
} from '@aim-grammar/core';
import { getAllSpanClientRects, getEditorText, type EditableElement } from './editorAdapter.js';

export interface OverlayCallbacks {
  onApplySuggestion: (issue: GrammarIssue, suggestion: IssueSuggestion) => void;
  onBulkFix: (scope: BulkFixScope) => void;
  onSmartFix: () => Promise<void>;
  onFixAdvisoryIssue: (issue: GrammarIssue) => Promise<{ replacementText: string; engineLabel: string }>;
  onUndoLastBulk: () => void;
  onAddToDictionary: (word: string) => void;
  onDisableRule: (ruleId: string) => void;
  onToggleMode: (mode: CheckMode) => void;
  onOpenSettings: (tab?: 'tutor' | 'ai' | 'prefs') => void;
  onRequestRewrite: (preset: RewritePreset) => Promise<void>;
  onRequestAiExplain: (issue: GrammarIssue) => Promise<TutorExplanationResult>;
}

const SHADOW_STYLES = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483645;
  pointer-events: none;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
  color: #f8fafc;
}
* { box-sizing: border-box; }
.ag-underline {
  position: fixed;
  pointer-events: auto;
  cursor: pointer;
  border-radius: 1px;
  transition: background-color 0.12s ease;
}
.ag-underline:hover {
  background: rgba(255, 255, 255, 0.16);
}
.ag-underline.spelling {
  border-bottom: 2px solid #ef4444;
}
.ag-underline.grammar,
.ag-underline.punctuation {
  border-bottom: 2px solid #f59e0b;
}
.ag-underline.style,
.ag-underline.clarity {
  border-bottom: 2px dashed #38bdf8;
}

.ag-bar {
  position: fixed;
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.95);
  border: 1px solid rgba(148, 163, 184, 0.25);
  box-shadow: 0 8px 24px rgba(2, 6, 23, 0.45);
  backdrop-filter: blur(8px);
  font-size: 12px;
  line-height: 1;
  user-select: none;
}
.ag-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #10b981;
  flex-shrink: 0;
}
.ag-dot.has-errors { background: #ef4444; }
.ag-dot.has-warnings { background: #f59e0b; }

.ag-counts {
  color: #cbd5e1;
  font-weight: 500;
  padding: 0 2px;
  white-space: nowrap;
}
.ag-btn {
  border: none;
  border-radius: 999px;
  padding: 5px 9px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  color: #f8fafc;
  background: rgba(255, 255, 255, 0.1);
  transition: background 0.12s ease, transform 0.08s ease;
  white-space: nowrap;
}
.ag-btn:hover { background: rgba(255, 255, 255, 0.2); }
.ag-btn:active { transform: scale(0.97); }
.ag-btn.primary {
  background: #10b981;
  color: #022c22;
}
.ag-btn.primary:hover { background: #34d399; }
.ag-btn.spelling {
  background: #ef4444;
  color: #fff;
}
.ag-btn.spelling:hover { background: #f87171; }
.ag-btn.mode-tutor {
  background: rgba(56, 189, 248, 0.22);
  color: #7dd3fc;
}
.ag-btn.ai {
  background: rgba(168, 85, 247, 0.22);
  color: #e9d5ff;
}
.ag-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.ag-popover {
  position: fixed;
  pointer-events: auto;
  width: 340px;
  max-width: calc(100vw - 24px);
  background: #0f172a;
  color: #f8fafc;
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 12px;
  box-shadow: 0 16px 40px rgba(2, 6, 23, 0.6);
  padding: 12px;
  font-size: 13px;
  line-height: 1.45;
}
.ag-pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.ag-badge {
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 3px 7px;
  border-radius: 999px;
}
.ag-badge.spelling { background: rgba(239, 68, 68, 0.2); color: #fca5a5; }
.ag-badge.grammar, .ag-badge.punctuation { background: rgba(245, 158, 11, 0.2); color: #fcd34d; }
.ag-badge.style, .ag-badge.clarity { background: rgba(56, 189, 248, 0.2); color: #7dd3fc; }

.ag-close {
  background: transparent;
  border: none;
  color: #94a3b8;
  cursor: pointer;
  font-size: 16px;
  line-height: 1;
  padding: 2px 5px;
}
.ag-close:hover { color: #f8fafc; }

.ag-problem {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  color: #fca5a5;
  text-decoration: line-through;
  margin-bottom: 4px;
}
.ag-msg {
  color: #e2e8f0;
  margin: 0 0 10px 0;
  font-size: 12.5px;
}
.ag-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}
.ag-chip {
  border: 1px solid rgba(16, 185, 129, 0.5);
  background: rgba(16, 185, 129, 0.16);
  color: #6ee7b7;
  border-radius: 8px;
  padding: 5px 10px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.ag-chip:hover {
  background: #10b981;
  color: #022c22;
}

.ag-lesson {
  background: rgba(30, 41, 59, 0.9);
  border: 1px solid rgba(56, 189, 248, 0.25);
  border-radius: 9px;
  padding: 9px 10px;
  margin-bottom: 10px;
  font-size: 12px;
}
.ag-lesson-title {
  font-weight: 700;
  color: #7dd3fc;
  margin-bottom: 4px;
}
.ag-lesson p { margin: 4px 0; color: #cbd5e1; }
.ag-lesson strong { color: #f8fafc; }
.ag-example {
  margin-top: 6px;
  padding: 5px 7px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.8);
  font-size: 11.5px;
}
.ag-ex-bad { color: #fca5a5; display: block; }
.ag-ex-good { color: #6ee7b7; display: block; }

.ag-pop-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  border-top: 1px solid rgba(148, 163, 184, 0.18);
  padding-top: 8px;
}
.ag-link {
  background: transparent;
  border: none;
  color: #94a3b8;
  font-size: 11.5px;
  cursor: pointer;
  padding: 3px 5px;
  border-radius: 6px;
}
.ag-link:hover { color: #f8fafc; background: rgba(255, 255, 255, 0.08); }
.ag-link.tutor { color: #7dd3fc; font-weight: 600; }

.ag-ai-menu {
  position: fixed;
  pointer-events: auto;
  width: 265px;
  background: #0f172a;
  border: 1px solid rgba(168, 85, 247, 0.35);
  border-radius: 11px;
  box-shadow: 0 14px 36px rgba(2, 6, 23, 0.6);
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ag-ai-item {
  border: none;
  background: transparent;
  color: #f1f5f9;
  text-align: left;
  padding: 7px 9px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 12px;
}
.ag-ai-item:hover:not(:disabled) { background: rgba(168, 85, 247, 0.18); }
.ag-ai-item:disabled { opacity: 0.45; cursor: not-allowed; }
.ag-ai-item small { display: block; color: #94a3b8; font-size: 10.5px; margin-top: 1px; }

.ag-toast {
  position: fixed;
  right: 18px;
  bottom: 18px;
  pointer-events: auto;
  background: #0f172a;
  border: 1px solid rgba(16, 185, 129, 0.4);
  border-radius: 12px;
  padding: 10px 13px;
  box-shadow: 0 12px 30px rgba(2, 6, 23, 0.55);
  max-width: 380px;
  font-size: 12.5px;
}
.ag-toast-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.ag-receipt {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(148, 163, 184, 0.2);
  max-height: 180px;
  overflow-y: auto;
  font-size: 11.5px;
}
.ag-receipt-item {
  margin-bottom: 6px;
  color: #cbd5e1;
  line-height: 1.4;
}
.ag-diff-del {
  background: rgba(239, 68, 68, 0.2);
  color: #fca5a5;
  text-decoration: line-through;
  padding: 1px 4px;
  border-radius: 4px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.ag-diff-add {
  background: rgba(16, 185, 129, 0.2);
  color: #6ee7b7;
  padding: 1px 4px;
  border-radius: 4px;
  font-weight: 600;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.ag-diff-rule {
  color: #94a3b8;
  font-size: 10.5px;
  margin-left: 4px;
}
.ag-engine-tag {
  font-size: 10.5px;
  font-weight: 700;
  padding: 3px 6px;
  border-radius: 999px;
  letter-spacing: 0.02em;
  background: rgba(148, 163, 184, 0.16);
  color: #cbd5e1;
  white-space: nowrap;
}
.ag-engine-tag.neural { background: rgba(168, 85, 247, 0.22); color: #e9d5ff; }
.ag-engine-tag.ollama { background: rgba(16, 185, 129, 0.2); color: #6ee7b7; }
.ag-engine-tag.cloud { background: rgba(56, 189, 248, 0.2); color: #7dd3fc; }
.ag-clarity-tag {
  font-size: 10.5px;
  color: #94a3b8;
  padding: 0 3px;
  white-space: nowrap;
}
`;

export interface OverlayRenderOptions {
  hasSelection?: boolean;
  selectionLength?: number;
  localStatus?: LocalModelStatus;
}

export class ShadowOverlay {
  private host: HTMLDivElement;
  private shadow: ShadowRoot;
  private underlinesLayer: HTMLDivElement;
  private barEl: HTMLDivElement;
  private popoverEl: HTMLDivElement;
  private aiMenuEl: HTMLDivElement;
  private toastEl: HTMLDivElement;

  private activeIssue: GrammarIssue | null = null;
  private showLessonInFastMode = false;
  private aiExplanation: TutorExplanationResult | null = null;
  private aiExplainLoading = false;
  private aiExplainError = '';
  private advisoryFixResult: { replacementText: string; engineLabel: string } | null = null;
  private advisoryFixLoading = false;
  private advisoryFixError = '';
  private aiMenuOpen = false;
  private aiRewriteBusy = false;
  private toastTimer: number | null = null;
  private hoverOpenTimer: number | null = null;
  private hoverCloseTimer: number | null = null;
  private popoverPinned = false;
  private contextInvalidated = false;

  private lastEditor: EditableElement | null = null;
  private lastIssues: GrammarIssue[] = [];
  private lastSettings: ContentScriptSettings | null = null;
  private lastOptions: OverlayRenderOptions = {};

  constructor(private readonly callbacks: OverlayCallbacks) {
    const existing = document.getElementById('aim-grammar-root');
    if (existing) existing.remove();

    this.host = document.createElement('div');
    this.host.id = 'aim-grammar-root';
    this.shadow = this.host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = SHADOW_STYLES;

    this.underlinesLayer = document.createElement('div');
    this.barEl = document.createElement('div');
    this.barEl.className = 'ag-bar';
    this.barEl.style.display = 'none';

    this.popoverEl = document.createElement('div');
    this.popoverEl.className = 'ag-popover';
    this.popoverEl.style.display = 'none';
    this.popoverEl.addEventListener('mouseenter', () => {
      if (this.hoverCloseTimer !== null) {
        window.clearTimeout(this.hoverCloseTimer);
        this.hoverCloseTimer = null;
      }
    });
    this.popoverEl.addEventListener('mouseleave', () => {
      if (!this.popoverPinned) {
        this.scheduleHoverClose();
      }
    });

    this.aiMenuEl = document.createElement('div');
    this.aiMenuEl.className = 'ag-ai-menu';
    this.aiMenuEl.style.display = 'none';

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'ag-toast';
    this.toastEl.style.display = 'none';

    this.shadow.append(
      style,
      this.underlinesLayer,
      this.barEl,
      this.popoverEl,
      this.aiMenuEl,
      this.toastEl,
    );
    document.documentElement.appendChild(this.host);
  }

  isBusy(): boolean {
    return this.aiRewriteBusy;
  }

  setBusy(busy: boolean): void {
    this.aiRewriteBusy = busy;
    if (this.lastEditor && this.lastSettings) {
      this.render(this.lastEditor, this.lastIssues, this.lastSettings, this.lastOptions);
    }
  }

  hideAll(): void {
    this.underlinesLayer.innerHTML = '';
    this.barEl.style.display = 'none';
    this.closePopover();
    this.closeAiMenu();
  }

  closePopover(): void {
    if (this.hoverOpenTimer !== null) {
      window.clearTimeout(this.hoverOpenTimer);
      this.hoverOpenTimer = null;
    }
    if (this.hoverCloseTimer !== null) {
      window.clearTimeout(this.hoverCloseTimer);
      this.hoverCloseTimer = null;
    }
    this.popoverPinned = false;
    this.activeIssue = null;
    this.showLessonInFastMode = false;
    this.aiExplanation = null;
    this.aiExplainLoading = false;
    this.aiExplainError = '';
    this.advisoryFixResult = null;
    this.advisoryFixLoading = false;
    this.advisoryFixError = '';
    this.popoverEl.style.display = 'none';
  }

  private scheduleHoverClose(): void {
    if (this.hoverCloseTimer !== null) window.clearTimeout(this.hoverCloseTimer);
    this.hoverCloseTimer = window.setTimeout(() => {
      if (!this.popoverPinned) {
        this.closePopover();
      }
    }, 240);
  }

  showReloadNotice(): void {
    if (this.contextInvalidated) return;
    this.contextInvalidated = true;
    this.underlinesLayer.innerHTML = '';
    this.closePopover();
    this.closeAiMenu();
    this.barEl.style.display = 'none';

    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastEl.innerHTML = '';
    const row = document.createElement('div');
    row.className = 'ag-toast-row';

    const label = document.createElement('span');
    label.textContent = 'AIM Grammar updated — refresh tab to reconnect.';
    label.style.flex = '1';

    const refreshBtn = document.createElement('button');
    refreshBtn.className = 'ag-btn primary';
    refreshBtn.textContent = 'Refresh Tab';
    refreshBtn.addEventListener('click', () => window.location.reload());

    const closeBtn = document.createElement('button');
    closeBtn.className = 'ag-close';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => {
      this.toastEl.style.display = 'none';
    });

    row.append(label, refreshBtn, closeBtn);
    this.toastEl.appendChild(row);
    this.toastEl.style.display = 'block';
  }

  closeAiMenu(): void {
    this.aiMenuOpen = false;
    this.aiMenuEl.style.display = 'none';
  }

  render(
    editor: EditableElement | null,
    issues: GrammarIssue[],
    settings: ContentScriptSettings,
    options: OverlayRenderOptions = {},
  ): void {
    if (this.contextInvalidated) return;
    this.lastEditor = editor;
    this.lastIssues = issues;
    this.lastSettings = settings;
    this.lastOptions = options;

    this.underlinesLayer.innerHTML = '';
    if (!editor || !document.contains(editor)) {
      this.hideAll();
      return;
    }

    const editorRect = editor.getBoundingClientRect();
    if (editorRect.width < 40 || editorRect.height < 18) {
      this.barEl.style.display = 'none';
      return;
    }

    // 1. Batched single-reflow measurement + thin 6px bottom hit rail (preserves native caret & drag-selection)
    const allRects = getAllSpanClientRects(
      editor,
      issues.map((i) => i.span),
    );
    issues.forEach((issue, idx) => {
      const rects = allRects[idx] ?? [];
      for (const rect of rects) {
        const railHeight = Math.min(6, Math.max(4, rect.height));
        const mark = document.createElement('div');
        mark.className = `ag-underline ${issue.category}`;
        mark.style.top = `${rect.top + rect.height - railHeight + 1}px`;
        mark.style.left = `${rect.left}px`;
        mark.style.width = `${rect.width}px`;
        mark.style.height = `${railHeight}px`;
        mark.title = `${issue.lesson.title}: ${issue.message}`;
        mark.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.popoverPinned = true;
          this.openPopover(issue, rect, settings);
        });
        if (settings.mode === 'fast') {
          mark.addEventListener('mouseenter', () => {
            if (this.hoverCloseTimer !== null) {
              window.clearTimeout(this.hoverCloseTimer);
              this.hoverCloseTimer = null;
            }
            if (this.activeIssue?.id === issue.id) return;
            if (this.hoverOpenTimer !== null) window.clearTimeout(this.hoverOpenTimer);
            this.hoverOpenTimer = window.setTimeout(() => {
              this.popoverPinned = false;
              this.openPopover(issue, rect, settings);
            }, 160);
          });
          mark.addEventListener('mouseleave', () => {
            if (this.hoverOpenTimer !== null) {
              window.clearTimeout(this.hoverOpenTimer);
              this.hoverOpenTimer = null;
            }
            if (!this.popoverPinned) {
              this.scheduleHoverClose();
            }
          });
        }
        this.underlinesLayer.appendChild(mark);
      }
    });

    // 2. Render Floating Action Pill
    if (!settings.showFloatingBadge) {
      this.barEl.style.display = 'none';
      return;
    }

    const spellingCount = issues.filter((i) => i.safeForSpellingFix).length;
    const safeCount = issues.filter((i) => i.safeForBulkFix).length;
    const grammarCount = issues.length - spellingCount;

    this.barEl.innerHTML = '';
    const dot = document.createElement('span');
    dot.className = `ag-dot ${spellingCount > 0 ? 'has-errors' : issues.length > 0 ? 'has-warnings' : ''}`;

    const counts = document.createElement('span');
    counts.className = 'ag-counts';
    if (issues.length === 0) {
      counts.textContent = 'Clean';
    } else if (spellingCount > 0 && grammarCount > 0) {
      counts.textContent = `${spellingCount} typo${spellingCount === 1 ? '' : 's'} · ${grammarCount} grammar`;
    } else if (spellingCount > 0) {
      counts.textContent = `${spellingCount} typo${spellingCount === 1 ? '' : 's'}`;
    } else {
      counts.textContent = `${grammarCount} grammar`;
    }
    this.barEl.append(dot, counts);

    const editorText = getEditorText(editor);
    const stats = computeReadabilityStats(editorText);
    if (stats.words >= 8) {
      const clarity = document.createElement('span');
      clarity.className = 'ag-clarity-tag';
      clarity.textContent = `${stats.words}w · ${stats.clarityLabel}`;
      clarity.title = `${stats.words} words · ${stats.sentences} sentences · Flesch-Kincaid Grade ${stats.gradeLevel} (${stats.clarityLabel}) · ${stats.readingTimeLabel}${stats.passiveVoiceCount > 0 ? ` · ${stats.passiveVoiceCount} passive` : ''}`;
      this.barEl.appendChild(clarity);
    }

    // Honest live active engine badge
    const engineTag = document.createElement('span');
    if (settings.ai.provider === 'local_browser') {
      const st = options.localStatus;
      engineTag.className = 'ag-engine-tag neural';
      if (st?.state === 'ready' && st.device === 'webgpu') {
        engineTag.textContent = 'WebGPU';
      } else if (st?.state === 'ready' && st.device === 'wasm') {
        engineTag.textContent = 'WASM AI';
      } else {
        engineTag.textContent = 'Local AI';
      }
      engineTag.title = st?.message || `Built-In Browser Neural (${settings.ai.model})`;
    } else if (!settings.offlineOnly && settings.ai.provider === 'ollama') {
      engineTag.className = 'ag-engine-tag ollama';
      engineTag.textContent = 'Ollama';
      engineTag.title = `Local Ollama (${settings.ai.model})`;
    } else if (!settings.offlineOnly && settings.ai.provider !== 'none') {
      engineTag.className = 'ag-engine-tag cloud';
      engineTag.textContent =
        settings.ai.provider === 'openai_compatible' ? 'API' : settings.ai.provider;
      engineTag.title = `Configured AI (${settings.ai.model})`;
    } else {
      engineTag.className = 'ag-engine-tag';
      engineTag.textContent = 'Harper';
      engineTag.title = '100% Offline Harper WASM + Context Rules';
    }
    this.barEl.appendChild(engineTag);

    if (spellingCount > 0) {
      const fixSpellingBtn = document.createElement('button');
      fixSpellingBtn.className = 'ag-btn spelling';
      fixSpellingBtn.textContent = `Fix ${spellingCount} Typo${spellingCount === 1 ? '' : 's'}`;
      fixSpellingBtn.title = 'Fix all misspellings in one click (Alt+Shift+S)';
      fixSpellingBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.closePopover();
        this.callbacks.onBulkFix('spelling');
      });
      this.barEl.appendChild(fixSpellingBtn);
    }

    if (safeCount > spellingCount) {
      const fixSafeBtn = document.createElement('button');
      fixSafeBtn.className = 'ag-btn primary';
      fixSafeBtn.textContent = `Fix Safe (${safeCount})`;
      fixSafeBtn.title = 'Fix all high-confidence spelling & grammar errors (Alt+Shift+F)';
      fixSafeBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.closePopover();
        this.callbacks.onBulkFix('safe');
      });
      this.barEl.appendChild(fixSafeBtn);
    }

    const modeBtn = document.createElement('button');
    modeBtn.className = `ag-btn ${settings.mode === 'tutor' ? 'mode-tutor' : ''}`;
    modeBtn.textContent = settings.mode === 'tutor' ? 'Tutor' : 'Fast';
    modeBtn.title = 'Switch between Fast Mode (hover fixes) and Tutor Mode (grammar lessons) (Alt+Shift+M)';
    modeBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onToggleMode(settings.mode === 'tutor' ? 'fast' : 'tutor');
    });
    this.barEl.appendChild(modeBtn);

    const localReadyOrOnline =
      settings.ai.provider === 'local_browser' &&
      (!settings.offlineOnly || options.localStatus?.state === 'ready');
    const externalAvailable =
      !settings.offlineOnly &&
      settings.ai.provider !== 'none' &&
      settings.ai.provider !== 'local_browser';
    const aiAvailable = localReadyOrOnline || externalAvailable;

    if (aiAvailable) {
      const smartBtn = document.createElement('button');
      smartBtn.className = 'ag-btn ai';
      smartBtn.disabled = this.aiRewriteBusy;
      const selSuffix = options.hasSelection ? ' (Selection)' : '';
      smartBtn.textContent = this.aiRewriteBusy ? 'Checking…' : `✨ Smart Fix${selSuffix}`;
      smartBtn.title = options.hasSelection
        ? 'Run sentence-context Smart Fix on your selected text only (Alt+Shift+A)'
        : 'Sentence-context neural & AI fix (Alt+Shift+A)';
      smartBtn.addEventListener('mousedown', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.aiRewriteBusy) return;
        this.closePopover();
        this.closeAiMenu();
        this.setBusy(true);
        try {
          await this.callbacks.onSmartFix();
        } finally {
          this.setBusy(false);
        }
      });
      this.barEl.appendChild(smartBtn);
    }

    const aiBtn = document.createElement('button');
    aiBtn.className = 'ag-btn ai';
    aiBtn.disabled = this.aiRewriteBusy;
    if (this.aiRewriteBusy) {
      aiBtn.textContent = 'Working…';
    } else if (!aiAvailable) {
      aiBtn.textContent = settings.offlineOnly ? 'Offline' : 'AI Off';
    } else {
      aiBtn.textContent = options.hasSelection ? 'AI Selection ▾' : 'AI ▾';
    }
    aiBtn.title = !aiAvailable
      ? settings.offlineOnly
        ? 'Offline-Only privacy switch is active — click to open AI settings'
        : 'No AI provider enabled — click to configure Local Neural, Ollama, or Cloud AI'
      : 'Voice-preserving minimal edits & tone rewrites';
    aiBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.aiRewriteBusy) return;
      if (!aiAvailable) {
        this.callbacks.onOpenSettings('ai');
        return;
      }
      if (this.aiMenuOpen) {
        this.closeAiMenu();
      } else {
        this.openAiMenu(settings);
      }
    });
    this.barEl.appendChild(aiBtn);

    const gearBtn = document.createElement('button');
    gearBtn.className = 'ag-btn';
    gearBtn.textContent = '⚙';
    gearBtn.title = 'Open AIM Grammar Tutor & Local/Cloud AI Settings';
    gearBtn.style.padding = '5px 8px';
    gearBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.closePopover();
      this.closeAiMenu();
      this.callbacks.onOpenSettings('ai');
    });
    this.barEl.appendChild(gearBtn);

    this.barEl.style.display = 'flex';
    const barRect = this.barEl.getBoundingClientRect();
    const top = Math.min(window.innerHeight - barRect.height - 8, editorRect.bottom + 6);
    const left = Math.max(
      8,
      Math.min(window.innerWidth - barRect.width - 8, editorRect.right - barRect.width),
    );
    this.barEl.style.top = `${Math.max(8, top)}px`;
    this.barEl.style.left = `${left}px`;

    if (this.activeIssue && !issues.some((i) => i.id === this.activeIssue?.id)) {
      this.closePopover();
    }
  }

  private openPopover(
    issue: GrammarIssue,
    anchor: { top: number; left: number; width: number; height: number },
    settings: ContentScriptSettings,
  ): void {
    this.closeAiMenu();
    this.activeIssue = issue;
    this.showLessonInFastMode = settings.mode === 'tutor';
    this.aiExplanation = null;
    this.aiExplainLoading = false;
    this.aiExplainError = '';
    this.advisoryFixResult = null;
    this.advisoryFixLoading = false;
    this.advisoryFixError = '';
    this.renderPopoverContent(issue, anchor, settings);
  }

  private renderPopoverContent(
    issue: GrammarIssue,
    anchor: { top: number; left: number; width: number; height: number },
    settings: ContentScriptSettings,
  ): void {
    this.popoverEl.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'ag-pop-head';
    const badge = document.createElement('span');
    badge.className = `ag-badge ${issue.category}`;
    badge.textContent = `${issue.category} · ${issue.lesson.title}`;
    const closeBtn = document.createElement('button');
    closeBtn.className = 'ag-close';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => this.closePopover());
    head.append(badge, closeBtn);

    const problem = document.createElement('div');
    problem.className = 'ag-problem';
    problem.textContent = issue.problemText;

    const msg = document.createElement('p');
    msg.className = 'ag-msg';
    msg.textContent = issue.message;

    this.popoverEl.append(head, problem, msg);

    if (issue.suggestions.length > 0) {
      const chips = document.createElement('div');
      chips.className = 'ag-chips';
      for (const sug of issue.suggestions) {
        const chip = document.createElement('button');
        chip.className = 'ag-chip';
        chip.textContent = sug.label || '(remove)';
        chip.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.closePopover();
          this.callbacks.onApplySuggestion(issue, sug);
        });
        chips.appendChild(chip);
      }
      this.popoverEl.appendChild(chips);
    } else {
      const advisoryBox = document.createElement('div');
      advisoryBox.style.marginBottom = '10px';
      const isLongSentence = issue.ruleId === 'LongSentences';

      if (this.advisoryFixResult) {
        const preview = document.createElement('div');
        preview.className = 'ag-example';
        preview.style.marginBottom = '8px';
        const good = document.createElement('span');
        good.className = 'ag-ex-good';
        good.textContent = this.advisoryFixResult.replacementText;
        preview.appendChild(good);

        const applyBtn = document.createElement('button');
        applyBtn.className = 'ag-chip';
        applyBtn.textContent = `✓ Apply Fix (${this.advisoryFixResult.engineLabel})`;
        applyBtn.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const fixed = this.advisoryFixResult?.replacementText;
          if (!fixed) return;
          this.closePopover();
          this.callbacks.onApplySuggestion(issue, {
            kind: 'replace',
            replacementText: fixed,
            label: fixed,
          });
        });
        advisoryBox.append(preview, applyBtn);
      } else {
        const canSimplify =
          settings.ai.capabilities.simplify &&
          (settings.ai.provider === 'local_browser'
            ? !settings.offlineOnly || this.lastOptions.localStatus?.state === 'ready'
            : !settings.offlineOnly);

        const fixBtn = document.createElement('button');
        fixBtn.className = 'ag-chip';
        fixBtn.disabled = this.advisoryFixLoading;
        fixBtn.textContent = this.advisoryFixLoading
          ? 'Generating fix…'
          : !canSimplify
            ? isLongSentence
              ? '⚙ Configure CoEdIT / Ollama / Cloud AI to Split'
              : '⚙ Configure AI in Settings to Auto-Fix'
            : isLongSentence
              ? '✨ Split & Fix Sentence with AI'
              : '✨ Generate Fix with AI';
        fixBtn.addEventListener('mousedown', async (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (this.advisoryFixLoading) return;
          if (!canSimplify) {
            this.closePopover();
            this.callbacks.onOpenSettings('ai');
            return;
          }
          this.advisoryFixLoading = true;
          this.advisoryFixError = '';
          this.renderPopoverContent(issue, anchor, settings);
          try {
            this.advisoryFixResult = await this.callbacks.onFixAdvisoryIssue(issue);
          } catch (err) {
            this.advisoryFixError = err instanceof Error ? err.message : String(err);
          } finally {
            this.advisoryFixLoading = false;
            this.renderPopoverContent(issue, anchor, settings);
          }
        });
        advisoryBox.appendChild(fixBtn);

        if (this.advisoryFixError) {
          const errEl = document.createElement('div');
          errEl.style.color = '#fca5a5';
          errEl.style.fontSize = '11.5px';
          errEl.style.marginTop = '5px';
          errEl.textContent = this.advisoryFixError;
          advisoryBox.appendChild(errEl);
        }
      }

      this.popoverEl.appendChild(advisoryBox);
    }

    if (this.showLessonInFastMode) {
      const lessonBox = document.createElement('div');
      lessonBox.className = 'ag-lesson';
      const title = document.createElement('div');
      title.className = 'ag-lesson-title';
      title.textContent = `Grammar Tutor · ${issue.lesson.title}`;

      const why = document.createElement('p');
      const whyLabel = document.createElement('strong');
      whyLabel.textContent = 'Why: ';
      why.append(whyLabel, document.createTextNode(issue.lesson.whyItMatters));

      const tip = document.createElement('p');
      const tipLabel = document.createElement('strong');
      tipLabel.textContent = 'Tip: ';
      tip.append(tipLabel, document.createTextNode(issue.lesson.tip));

      lessonBox.append(title, why, tip);

      if (issue.lesson.examples.length > 0) {
        const ex = issue.lesson.examples[0];
        const exDiv = document.createElement('div');
        exDiv.className = 'ag-example';
        const bad = document.createElement('span');
        bad.className = 'ag-ex-bad';
        bad.textContent = `✗ ${ex.wrong}`;
        const good = document.createElement('span');
        good.className = 'ag-ex-good';
        good.textContent = `✓ ${ex.right}`;
        exDiv.append(bad, good);
        lessonBox.appendChild(exDiv);
      }

      if (this.aiExplanation) {
        const aiBox = document.createElement('div');
        aiBox.className = 'ag-example';
        const exp = document.createElement('p');
        exp.textContent = this.aiExplanation.explanation;
        aiBox.append(exp);
        if (this.aiExplanation.correctedSentence) {
          const corr = document.createElement('span');
          corr.className = 'ag-ex-good';
          corr.textContent = `✓ ${this.aiExplanation.correctedSentence}`;
          aiBox.append(corr);
        }
        const takeaway = document.createElement('p');
        const tLabel = document.createElement('strong');
        tLabel.textContent = 'Takeaway: ';
        takeaway.append(tLabel, document.createTextNode(this.aiExplanation.ruleTakeaway));
        aiBox.append(takeaway);
        lessonBox.appendChild(aiBox);
      } else if (this.aiExplainError) {
        const err = document.createElement('p');
        err.style.color = '#fca5a5';
        err.textContent = this.aiExplainError;
        lessonBox.appendChild(err);
      } else if (!settings.offlineOnly && settings.ai.capabilities.explain) {
        const askAiBtn = document.createElement('button');
        askAiBtn.className = 'ag-link tutor';
        askAiBtn.style.marginTop = '6px';
        askAiBtn.textContent = this.aiExplainLoading
          ? 'Asking AI Tutor…'
          : '✨ Ask AI Tutor to explain my exact sentence';
        askAiBtn.disabled = this.aiExplainLoading;
        askAiBtn.addEventListener('click', async () => {
          this.aiExplainLoading = true;
          this.aiExplainError = '';
          this.renderPopoverContent(issue, anchor, settings);
          try {
            this.aiExplanation = await this.callbacks.onRequestAiExplain(issue);
          } catch (err) {
            this.aiExplainError = err instanceof Error ? err.message : String(err);
          } finally {
            this.aiExplainLoading = false;
            this.renderPopoverContent(issue, anchor, settings);
          }
        });
        lessonBox.appendChild(askAiBtn);
      }

      this.popoverEl.appendChild(lessonBox);
    }

    const footer = document.createElement('div');
    footer.className = 'ag-pop-footer';

    const leftActions = document.createElement('div');
    const toggleWhy = document.createElement('button');
    toggleWhy.className = 'ag-link tutor';
    toggleWhy.textContent = this.showLessonInFastMode ? 'Hide lesson' : 'Why? (Learn)';
    toggleWhy.addEventListener('click', () => {
      this.showLessonInFastMode = !this.showLessonInFastMode;
      this.renderPopoverContent(issue, anchor, settings);
    });
    leftActions.appendChild(toggleWhy);

    const rightActions = document.createElement('div');
    if (issue.category === 'spelling' && issue.problemText.trim().length > 0) {
      const dictBtn = document.createElement('button');
      dictBtn.className = 'ag-link';
      dictBtn.textContent = '+ Dictionary';
      dictBtn.addEventListener('click', () => {
        this.closePopover();
        this.callbacks.onAddToDictionary(issue.problemText.trim());
      });
      rightActions.appendChild(dictBtn);
    }

    const ignoreBtn = document.createElement('button');
    ignoreBtn.className = 'ag-link';
    ignoreBtn.textContent = 'Ignore rule';
    ignoreBtn.addEventListener('click', () => {
      this.closePopover();
      this.callbacks.onDisableRule(issue.ruleId);
    });
    rightActions.appendChild(ignoreBtn);

    footer.append(leftActions, rightActions);
    this.popoverEl.appendChild(footer);

    this.popoverEl.style.display = 'block';
    const popRect = this.popoverEl.getBoundingClientRect();
    let top = anchor.top + anchor.height + 8;
    if (top + popRect.height > window.innerHeight - 12) {
      top = Math.max(12, anchor.top - popRect.height - 8);
    }
    const left = Math.max(
      12,
      Math.min(window.innerWidth - popRect.width - 12, anchor.left),
    );
    this.popoverEl.style.top = `${top}px`;
    this.popoverEl.style.left = `${left}px`;
  }

  private openAiMenu(settings: ContentScriptSettings): void {
    this.closePopover();
    this.aiMenuOpen = true;
    this.aiMenuEl.innerHTML = '';

    const caps = settings.ai.capabilities;
    const presets: Array<{
      id: RewritePreset;
      title: string;
      desc: string;
      supported: boolean;
    }> = [
      {
        id: 'minimal_voice_lock',
        title: '🔒 Minimal Fix (Keep My Voice)',
        desc: 'Fixes errors without making you sound robotic',
        supported: caps.grammar,
      },
      {
        id: 'concise',
        title: '✂️ Concise',
        desc: caps.simplify ? 'Trim filler words, keep meaning' : 'Requires CoEdIT, Ollama, or Cloud AI',
        supported: caps.simplify,
      },
      {
        id: 'direct',
        title: '⚡ Direct',
        desc: caps.simplify ? 'Clear, punchy, action-focused' : 'Requires CoEdIT, Ollama, or Cloud AI',
        supported: caps.simplify,
      },
      {
        id: 'formal',
        title: '💼 Professional',
        desc: caps.toneRewrite ? 'Polished workplace / academic tone' : 'Requires Ollama or Cloud AI',
        supported: caps.toneRewrite,
      },
      {
        id: 'casual',
        title: '💬 Casual',
        desc: caps.toneRewrite ? 'Relaxed, natural human tone' : 'Requires Ollama or Cloud AI',
        supported: caps.toneRewrite,
      },
    ];

    for (const preset of presets) {
      const btn = document.createElement('button');
      btn.className = 'ag-ai-item';
      btn.disabled = !preset.supported || this.aiRewriteBusy;
      const titleNode = document.createTextNode(preset.title);
      const sub = document.createElement('small');
      sub.textContent = preset.desc;
      btn.append(titleNode, sub);
      btn.addEventListener('mousedown', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!preset.supported || this.aiRewriteBusy) return;
        this.closeAiMenu();
        this.setBusy(true);
        try {
          await this.callbacks.onRequestRewrite(preset.id);
        } finally {
          this.setBusy(false);
        }
      });
      this.aiMenuEl.appendChild(btn);
    }

    const cfgBtn = document.createElement('button');
    cfgBtn.className = 'ag-ai-item';
    cfgBtn.style.borderTop = '1px solid rgba(148, 163, 184, 0.2)';
    cfgBtn.style.marginTop = '3px';
    cfgBtn.style.paddingTop = '8px';
    const cfgTitle = document.createTextNode('⚙ Configure Local & Cloud AI…');
    const cfgSub = document.createElement('small');
    cfgSub.textContent = 'Switch Built-In Neural, Ollama, Gemini, OpenAI';
    cfgBtn.append(cfgTitle, cfgSub);
    cfgBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.closeAiMenu();
      this.callbacks.onOpenSettings('ai');
    });
    this.aiMenuEl.appendChild(cfgBtn);

    const barRect = this.barEl.getBoundingClientRect();
    this.aiMenuEl.style.display = 'flex';
    const menuRect = this.aiMenuEl.getBoundingClientRect();
    const top = Math.max(12, barRect.top - menuRect.height - 6);
    const left = Math.max(
      12,
      Math.min(window.innerWidth - menuRect.width - 12, barRect.right - menuRect.width),
    );
    this.aiMenuEl.style.top = `${top}px`;
    this.aiMenuEl.style.left = `${left}px`;
  }

  showToast(message: string, options?: { canUndo?: boolean; applied?: AppliedFix[] }): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }

    this.toastEl.innerHTML = '';
    const row = document.createElement('div');
    row.className = 'ag-toast-row';

    const label = document.createElement('span');
    label.textContent = message;
    label.style.flex = '1';
    row.appendChild(label);

    if (options?.canUndo) {
      const undoBtn = document.createElement('button');
      undoBtn.className = 'ag-btn primary';
      undoBtn.textContent = 'Undo';
      undoBtn.addEventListener('click', () => {
        this.callbacks.onUndoLastBulk();
        this.toastEl.style.display = 'none';
      });
      row.appendChild(undoBtn);
    }

    let receiptDiv: HTMLDivElement | null = null;
    if (options?.applied && options.applied.length > 0) {
      const whyBtn = document.createElement('button');
      whyBtn.className = 'ag-btn';
      whyBtn.textContent = 'See why';
      whyBtn.addEventListener('click', () => {
        if (!receiptDiv) return;
        const hidden = receiptDiv.style.display === 'none';
        receiptDiv.style.display = hidden ? 'block' : 'none';
        if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
      });
      row.appendChild(whyBtn);

      receiptDiv = document.createElement('div');
      receiptDiv.className = 'ag-receipt';
      receiptDiv.style.display = 'none';
      for (const fix of options.applied) {
        const item = document.createElement('div');
        item.className = 'ag-receipt-item';
        const del = document.createElement('span');
        del.className = 'ag-diff-del';
        del.textContent = fix.problemText;
        const arrow = document.createTextNode(' → ');
        const add = document.createElement('span');
        add.className = 'ag-diff-add';
        add.textContent = fix.replacementText || '(removed)';
        const rule = document.createElement('span');
        rule.className = 'ag-diff-rule';
        rule.textContent = fix.lesson.title;
        item.append(del, arrow, add, rule);
        receiptDiv.appendChild(item);
      }
    }

    const closeBtn = document.createElement('button');
    closeBtn.className = 'ag-close';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => {
      this.toastEl.style.display = 'none';
    });
    row.appendChild(closeBtn);

    this.toastEl.appendChild(row);
    if (receiptDiv) this.toastEl.appendChild(receiptDiv);
    this.toastEl.style.display = 'block';

    this.toastTimer = window.setTimeout(() => {
      this.toastEl.style.display = 'none';
    }, 6500);
  }
}
