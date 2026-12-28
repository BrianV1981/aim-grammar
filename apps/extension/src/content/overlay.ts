import {
  computeReadabilityStats,
  matchLeadingCapitalization,
  type AppliedFix,
  type BulkFixScope,
  type CheckMode,
  type ColorTheme,
  type ContentScriptSettings,
  type DictionaryLookupResult,
  type GrammarIssue,
  type IssueSuggestion,
  type LocalModelStatus,
  type RewritePreset,
  type SlangLookupResult,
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
  onOpenSettings: (tab?: 'appearance' | 'tutor' | 'ai' | 'prefs') => void;
  onRequestRewrite: (preset: RewritePreset) => Promise<void>;
  onRequestAiExplain: (issue: GrammarIssue) => Promise<TutorExplanationResult>;
}

const SHADOW_STYLES = `
:host,
:host([data-theme="emerald"]) {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483645;
  pointer-events: none;
  --ag-font-sans: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, system-ui, sans-serif;
  --ag-font-mono: 'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --ag-panel: rgba(8, 12, 11, 0.94);
  --ag-surface: rgba(9, 14, 13, 0.98);
  --ag-input: #0a0f0d;
  --ag-subtle: rgba(255, 255, 255, 0.06);
  --ag-subtle-hover: rgba(255, 255, 255, 0.13);
  --ag-border: rgba(255, 255, 255, 0.11);
  --ag-border-accent: rgba(0, 255, 163, 0.34);
  --ag-accent: #00ffa3;
  --ag-accent-rgb: 0, 255, 163;
  --ag-accent-fg: #030705;
  --ag-secondary: #00b8ff;
  --ag-secondary-rgb: 0, 184, 255;
  --ag-text: #f3f4f6;
  --ag-text-secondary: #cbd5e1;
  --ag-muted: #8b95a5;
  --ag-danger: #ef4444;
  --ag-danger-soft: rgba(239, 68, 68, 0.18);
  --ag-danger-text: #fca5a5;
  --ag-warn: #f59e0b;
  --ag-warn-soft: rgba(245, 158, 11, 0.18);
  --ag-warn-text: #fcd34d;
  --ag-ok-soft: rgba(0, 255, 163, 0.14);
  --ag-ok-text: #6ee7b7;
  --ag-info-soft: rgba(0, 184, 255, 0.16);
  --ag-info-text: #7dd3fc;
  --ag-ai-soft: rgba(168, 85, 247, 0.2);
  --ag-ai-border: rgba(168, 85, 247, 0.4);
  --ag-ai-text: #e9d5ff;
  --ag-shadow: 0 14px 36px rgba(0, 0, 0, 0.72), 0 0 22px rgba(0, 255, 163, 0.1);
  font-family: var(--ag-font-sans);
  color: var(--ag-text);
}

:host([data-theme="oled"]) {
  --ag-panel: rgba(2, 2, 3, 0.97);
  --ag-surface: #040406;
  --ag-input: #09090b;
  --ag-subtle: rgba(255, 255, 255, 0.08);
  --ag-subtle-hover: rgba(255, 255, 255, 0.16);
  --ag-border: rgba(255, 255, 255, 0.14);
  --ag-border-accent: rgba(0, 255, 163, 0.42);
  --ag-accent: #00ffa3;
  --ag-accent-rgb: 0, 255, 163;
  --ag-accent-fg: #000000;
  --ag-secondary: #00b8ff;
  --ag-secondary-rgb: 0, 184, 255;
  --ag-text: #ffffff;
  --ag-text-secondary: #d4d4d8;
  --ag-muted: #737373;
  --ag-shadow: 0 18px 42px rgba(0, 0, 0, 0.92);
}

:host([data-theme="light"]) {
  --ag-panel: rgba(255, 255, 255, 0.96);
  --ag-surface: #ffffff;
  --ag-input: #f1f5f9;
  --ag-subtle: #f1f5f9;
  --ag-subtle-hover: #e2e8f0;
  --ag-border: #cbd5e1;
  --ag-border-accent: rgba(4, 120, 87, 0.36);
  --ag-accent: #047857;
  --ag-accent-rgb: 4, 120, 87;
  --ag-accent-fg: #ffffff;
  --ag-secondary: #0369a1;
  --ag-secondary-rgb: 3, 105, 161;
  --ag-text: #09090b;
  --ag-text-secondary: #334155;
  --ag-muted: #64748b;
  --ag-danger: #dc2626;
  --ag-danger-soft: rgba(220, 38, 38, 0.1);
  --ag-danger-text: #b91c1c;
  --ag-warn: #d97706;
  --ag-warn-soft: rgba(217, 119, 6, 0.12);
  --ag-warn-text: #92400e;
  --ag-ok-soft: rgba(4, 120, 87, 0.11);
  --ag-ok-text: #065f46;
  --ag-info-soft: rgba(3, 105, 161, 0.11);
  --ag-info-text: #075985;
  --ag-ai-soft: rgba(124, 58, 237, 0.11);
  --ag-ai-border: rgba(124, 58, 237, 0.34);
  --ag-ai-text: #6d28d9;
  --ag-shadow: 0 14px 34px rgba(15, 23, 42, 0.16), 0 0 0 1px rgba(15, 23, 42, 0.05);
}

:host([data-theme="navy"]) {
  --ag-panel: rgba(8, 16, 32, 0.95);
  --ag-surface: #0a1428;
  --ag-input: #070e1d;
  --ag-subtle: rgba(255, 255, 255, 0.07);
  --ag-subtle-hover: rgba(255, 255, 255, 0.14);
  --ag-border: #1e3566;
  --ag-border-accent: rgba(255, 87, 34, 0.45);
  --ag-accent: #ff5722;
  --ag-accent-rgb: 255, 87, 34;
  --ag-accent-fg: #ffffff;
  --ag-secondary: #38bdf8;
  --ag-secondary-rgb: 56, 189, 248;
  --ag-text: #e2e8f0;
  --ag-text-secondary: #cbd5e1;
  --ag-muted: #8499ba;
  --ag-ok-soft: rgba(16, 185, 129, 0.16);
  --ag-ok-text: #6ee7b7;
  --ag-shadow: 0 16px 40px rgba(2, 6, 23, 0.78), 0 0 22px rgba(255, 87, 34, 0.12);
}

:host([data-theme="cyber"]) {
  --ag-panel: rgba(13, 9, 25, 0.95);
  --ag-surface: #110b22;
  --ag-input: #0b0717;
  --ag-subtle: rgba(168, 85, 247, 0.11);
  --ag-subtle-hover: rgba(168, 85, 247, 0.2);
  --ag-border: rgba(168, 85, 247, 0.28);
  --ag-border-accent: rgba(168, 85, 247, 0.55);
  --ag-accent: #a855f7;
  --ag-accent-rgb: 168, 85, 247;
  --ag-accent-fg: #ffffff;
  --ag-secondary: #22d3ee;
  --ag-secondary-rgb: 34, 211, 238;
  --ag-text: #f5f3ff;
  --ag-text-secondary: #d4cae8;
  --ag-muted: #9387b3;
  --ag-ok-soft: rgba(52, 211, 153, 0.16);
  --ag-ok-text: #6ee7b7;
  --ag-info-soft: rgba(34, 211, 238, 0.16);
  --ag-info-text: #67e8f9;
  --ag-shadow: 0 16px 40px rgba(0, 0, 0, 0.8), 0 0 24px rgba(168, 85, 247, 0.16);
}

:host([data-theme="amber"]) {
  --ag-panel: rgba(16, 12, 6, 0.95);
  --ag-surface: #151007;
  --ag-input: #0e0a04;
  --ag-subtle: rgba(245, 158, 11, 0.1);
  --ag-subtle-hover: rgba(245, 158, 11, 0.18);
  --ag-border: rgba(245, 158, 11, 0.26);
  --ag-border-accent: rgba(245, 158, 11, 0.52);
  --ag-accent: #f59e0b;
  --ag-accent-rgb: 245, 158, 11;
  --ag-accent-fg: #120b02;
  --ag-secondary: #38bdf8;
  --ag-secondary-rgb: 56, 189, 248;
  --ag-text: #fef3c7;
  --ag-text-secondary: #e2cfa4;
  --ag-muted: #9c8a65;
  --ag-ok-soft: rgba(16, 185, 129, 0.16);
  --ag-ok-text: #6ee7b7;
  --ag-shadow: 0 16px 40px rgba(0, 0, 0, 0.8), 0 0 22px rgba(245, 158, 11, 0.12);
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
  background: rgba(var(--ag-accent-rgb), 0.16);
}
.ag-underline.spelling {
  border-bottom: 2px solid var(--ag-danger);
}
.ag-underline.grammar,
.ag-underline.punctuation {
  border-bottom: 2px solid var(--ag-warn);
}
.ag-underline.style,
.ag-underline.clarity {
  border-bottom: 2px dashed var(--ag-secondary);
}

.ag-bar {
  position: fixed;
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  border-radius: 999px;
  background: var(--ag-panel);
  border: 1px solid var(--ag-border-accent);
  box-shadow: var(--ag-shadow);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  font-size: 11.5px;
  line-height: 1;
  user-select: none;
  color: var(--ag-text);
}
.ag-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ag-accent);
  box-shadow: 0 0 9px var(--ag-accent);
  flex-shrink: 0;
}
.ag-dot.has-errors {
  background: var(--ag-danger);
  box-shadow: 0 0 9px var(--ag-danger);
}
.ag-dot.has-warnings {
  background: var(--ag-warn);
  box-shadow: 0 0 9px var(--ag-warn);
}

.ag-counts {
  color: var(--ag-text-secondary);
  font-family: var(--ag-font-mono);
  font-size: 11px;
  font-weight: 600;
  padding: 0 2px;
  white-space: nowrap;
}
.ag-btn {
  border: 1px solid var(--ag-border);
  border-radius: 999px;
  padding: 5px 9px;
  font-family: var(--ag-font-mono);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
  color: var(--ag-text);
  background: var(--ag-subtle);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: background 0.13s ease, border-color 0.13s ease, box-shadow 0.13s ease, transform 0.08s ease;
  white-space: nowrap;
}
.ag-btn:hover:not(:disabled) {
  background: var(--ag-subtle-hover);
  border-color: var(--ag-border-accent);
}
.ag-btn:active:not(:disabled) { transform: scale(0.97); }
.ag-btn.primary {
  background: var(--ag-accent);
  border-color: var(--ag-accent);
  color: var(--ag-accent-fg);
  box-shadow: 0 0 12px rgba(var(--ag-accent-rgb), 0.3);
}
.ag-btn.primary:hover:not(:disabled) {
  filter: brightness(1.07);
  box-shadow: 0 0 18px rgba(var(--ag-accent-rgb), 0.48);
}
.ag-btn.spelling {
  background: var(--ag-danger);
  border-color: var(--ag-danger);
  color: #ffffff;
}
.ag-btn.spelling:hover:not(:disabled) { filter: brightness(1.08); }
.ag-btn.mode-tutor {
  background: var(--ag-info-soft);
  border-color: rgba(var(--ag-secondary-rgb), 0.45);
  color: var(--ag-info-text);
}
.ag-btn.ai {
  background: var(--ag-ai-soft);
  border-color: var(--ag-ai-border);
  color: var(--ag-ai-text);
}
.ag-btn.ai:hover:not(:disabled) {
  filter: brightness(1.12);
}
.ag-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.ag-popover {
  position: fixed;
  pointer-events: auto;
  width: 348px;
  max-width: calc(100vw - 24px);
  background: var(--ag-surface);
  color: var(--ag-text);
  border: 1px solid var(--ag-border-accent);
  border-radius: 13px;
  box-shadow: var(--ag-shadow);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  padding: 13px;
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
  font-family: var(--ag-font-mono);
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  padding: 3px 8px;
  border-radius: 999px;
}
.ag-badge.spelling { background: var(--ag-danger-soft); color: var(--ag-danger-text); }
.ag-badge.grammar, .ag-badge.punctuation { background: var(--ag-warn-soft); color: var(--ag-warn-text); }
.ag-badge.style, .ag-badge.clarity { background: var(--ag-info-soft); color: var(--ag-info-text); }

.ag-close {
  background: transparent;
  border: none;
  color: var(--ag-muted);
  cursor: pointer;
  font-size: 16px;
  line-height: 1;
  padding: 2px 5px;
  border-radius: 6px;
}
.ag-close:hover { color: var(--ag-text); background: var(--ag-subtle); }

.ag-problem {
  font-family: var(--ag-font-mono);
  font-size: 12px;
  color: var(--ag-danger-text);
  text-decoration: line-through;
  margin-bottom: 4px;
}
.ag-msg {
  color: var(--ag-text-secondary);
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
  border: 1px solid var(--ag-border-accent);
  background: rgba(var(--ag-accent-rgb), 0.13);
  color: var(--ag-accent);
  border-radius: 8px;
  padding: 5px 10px;
  font-family: var(--ag-font-mono);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.12s ease;
}
.ag-chip:hover {
  background: var(--ag-accent);
  color: var(--ag-accent-fg);
  box-shadow: 0 0 14px rgba(var(--ag-accent-rgb), 0.3);
}

.ag-lesson {
  background: var(--ag-input);
  border: 1px solid rgba(var(--ag-secondary-rgb), 0.3);
  border-radius: 9px;
  padding: 9px 11px;
  margin-bottom: 10px;
  font-size: 12px;
}
.ag-lesson-title {
  font-family: var(--ag-font-mono);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ag-info-text);
  margin-bottom: 5px;
}
.ag-lesson p { margin: 4px 0; color: var(--ag-text-secondary); }
.ag-lesson strong { color: var(--ag-text); }
.ag-example {
  margin-top: 6px;
  padding: 6px 8px;
  border-radius: 7px;
  background: var(--ag-subtle);
  border: 1px solid var(--ag-border);
  font-family: var(--ag-font-mono);
  font-size: 11px;
}
.ag-ex-bad { color: var(--ag-danger-text); display: block; }
.ag-ex-good { color: var(--ag-ok-text); display: block; }

.ag-pop-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  border-top: 1px solid var(--ag-border);
  padding-top: 8px;
}
.ag-link {
  background: transparent;
  border: none;
  color: var(--ag-muted);
  font-family: var(--ag-font-mono);
  font-size: 11px;
  cursor: pointer;
  padding: 3px 6px;
  border-radius: 6px;
}
.ag-link:hover { color: var(--ag-text); background: var(--ag-subtle); }
.ag-link.tutor { color: var(--ag-info-text); font-weight: 700; }

.ag-ai-menu {
  position: fixed;
  pointer-events: auto;
  width: 274px;
  background: var(--ag-surface);
  border: 1px solid var(--ag-border-accent);
  border-radius: 12px;
  box-shadow: var(--ag-shadow);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ag-ai-item {
  border: 1px solid transparent;
  background: transparent;
  color: var(--ag-text);
  text-align: left;
  padding: 7px 9px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  transition: background 0.12s ease, border-color 0.12s ease;
}
.ag-ai-item:hover:not(:disabled) {
  background: rgba(var(--ag-accent-rgb), 0.12);
  border-color: rgba(var(--ag-accent-rgb), 0.3);
}
.ag-ai-item:disabled { opacity: 0.45; cursor: not-allowed; }
.ag-ai-item small { display: block; color: var(--ag-muted); font-size: 10.5px; font-weight: 400; margin-top: 1px; }

.ag-toast {
  position: fixed;
  right: 18px;
  bottom: 18px;
  pointer-events: auto;
  background: var(--ag-surface);
  color: var(--ag-text);
  border: 1px solid var(--ag-border-accent);
  border-radius: 12px;
  padding: 10px 13px;
  box-shadow: var(--ag-shadow);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  max-width: 390px;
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
  border-top: 1px solid var(--ag-border);
  max-height: 180px;
  overflow-y: auto;
  font-size: 11.5px;
}
.ag-receipt-item {
  margin-bottom: 6px;
  color: var(--ag-text-secondary);
  line-height: 1.4;
}
.ag-diff-del {
  background: var(--ag-danger-soft);
  color: var(--ag-danger-text);
  text-decoration: line-through;
  padding: 1px 4px;
  border-radius: 4px;
  font-family: var(--ag-font-mono);
}
.ag-diff-add {
  background: var(--ag-ok-soft);
  color: var(--ag-ok-text);
  padding: 1px 4px;
  border-radius: 4px;
  font-weight: 600;
  font-family: var(--ag-font-mono);
}
.ag-diff-rule {
  color: var(--ag-muted);
  font-size: 10.5px;
  margin-left: 4px;
}
.ag-engine-tag {
  font-family: var(--ag-font-mono);
  font-size: 10px;
  font-weight: 700;
  padding: 3px 7px;
  border-radius: 999px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  background: var(--ag-subtle);
  border: 1px solid var(--ag-border);
  color: var(--ag-text-secondary);
  white-space: nowrap;
}
.ag-engine-tag.neural {
  background: rgba(var(--ag-accent-rgb), 0.14);
  border-color: var(--ag-border-accent);
  color: var(--ag-accent);
}
.ag-engine-tag.ollama {
  background: var(--ag-ok-soft);
  border-color: rgba(var(--ag-accent-rgb), 0.35);
  color: var(--ag-ok-text);
}
.ag-engine-tag.cloud {
  background: var(--ag-info-soft);
  border-color: rgba(var(--ag-secondary-rgb), 0.35);
  color: var(--ag-info-text);
}
.ag-clarity-tag {
  font-family: var(--ag-font-mono);
  font-size: 10px;
  color: var(--ag-muted);
  padding: 0 3px;
  white-space: nowrap;
}
`;

export interface OverlayRenderOptions {
  hasSelection?: boolean;
  selectionLength?: number;
  localStatus?: LocalModelStatus;
  checking?: boolean;
}

export class ShadowOverlay {
  private host: HTMLDivElement;
  private shadow: ShadowRoot;
  private underlinesLayer: HTMLDivElement;
  private barEl: HTMLDivElement;
  private popoverEl: HTMLDivElement;
  private lookupEl: HTMLDivElement;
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
    this.host.setAttribute('data-theme', 'emerald');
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

    this.lookupEl = document.createElement('div');
    this.lookupEl.className = 'ag-popover';
    this.lookupEl.style.display = 'none';

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'ag-toast';
    this.toastEl.style.display = 'none';

    this.shadow.append(
      style,
      this.underlinesLayer,
      this.barEl,
      this.popoverEl,
      this.lookupEl,
      this.aiMenuEl,
      this.toastEl,
    );
    document.documentElement.appendChild(this.host);
  }

  setTheme(theme: ColorTheme): void {
    this.host.setAttribute('data-theme', theme || 'emerald');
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
    this.closeLookup();
    this.closeAiMenu();
  }

  closeLookup(): void {
    this.lookupEl.style.display = 'none';
  }

  showDictionaryLookup(
    sourceWord: string,
    anchor: { x: number; y: number },
    entry: DictionaryLookupResult,
    onReplaceWord?: (replacement: string) => void,
  ): void {
    this.closePopover();
    this.closeAiMenu();
    this.lookupEl.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'ag-pop-head';
    const badge = document.createElement('span');
    badge.className = 'ag-badge clarity';
    badge.textContent = `${entry.pos.toUpperCase()} · OFFLINE THESAURUS`;
    const closeBtn = document.createElement('button');
    closeBtn.className = 'ag-close';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => this.closeLookup());
    head.append(badge, closeBtn);

    const heading = document.createElement('div');
    heading.style.fontFamily = 'var(--ag-font-mono)';
    heading.style.fontWeight = '800';
    heading.style.fontSize = '14px';
    heading.style.color = 'var(--ag-accent)';
    heading.style.marginBottom = '5px';
    heading.textContent = sourceWord;

    const def = document.createElement('p');
    def.className = 'ag-msg';
    def.textContent = entry.definition;

    this.lookupEl.append(head, heading, def);

    if (entry.synonyms.length > 0) {
      const chips = document.createElement('div');
      chips.className = 'ag-chips';
      for (const syn of entry.synonyms) {
        const replacement = matchLeadingCapitalization(sourceWord, syn.word);
        const btn = document.createElement('button');
        btn.className = 'ag-chip';
        btn.textContent = `${replacement} (${syn.register})`;
        btn.title = onReplaceWord
          ? `Replace "${sourceWord}" with "${replacement}"`
          : `${syn.register} synonym`;
        if (onReplaceWord) {
          btn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.closeLookup();
            onReplaceWord(replacement);
          });
        }
        chips.appendChild(btn);
      }
      this.lookupEl.appendChild(chips);
    }

    if (entry.antonyms.length > 0) {
      const ant = document.createElement('div');
      ant.style.fontSize = '11px';
      ant.style.color = 'var(--ag-muted)';
      ant.style.marginBottom = '8px';
      ant.textContent = `Antonyms: ${entry.antonyms.join(', ')}`;
      this.lookupEl.appendChild(ant);
    }

    const footer = document.createElement('div');
    footer.className = 'ag-pop-footer';
    const attr = document.createElement('span');
    attr.style.fontSize = '10px';
    attr.style.color = 'var(--ag-muted)';
    attr.textContent = '100% Offline · WordNet aligned';
    footer.appendChild(attr);
    this.lookupEl.appendChild(footer);

    this.lookupEl.style.display = 'block';
    const popRect = this.lookupEl.getBoundingClientRect();
    const top = Math.max(12, Math.min(window.innerHeight - popRect.height - 12, anchor.y + 14));
    const left = Math.max(12, Math.min(window.innerWidth - popRect.width - 12, anchor.x - 24));
    this.lookupEl.style.top = `${top}px`;
    this.lookupEl.style.left = `${left}px`;
  }

  showSlangLookup(
    term: string,
    anchor: { x: number; y: number },
    payload: {
      loading?: boolean;
      result?: SlangLookupResult | null;
      offlineBlocked?: boolean;
      liveEnabled?: boolean;
    },
  ): void {
    this.closePopover();
    this.closeAiMenu();
    this.lookupEl.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'ag-pop-head';

    const badge = document.createElement('span');
    badge.className = 'ag-badge clarity';
    if (payload.loading) {
      badge.textContent = 'DECODING…';
    } else if (payload.result) {
      const srcLabel =
        payload.result.source === 'urban_dictionary'
          ? 'URBAN DICT'
          : payload.result.source === 'free_dictionary'
            ? 'DICTIONARY'
            : 'OFFLINE GLOSSARY';
      badge.textContent = `${payload.result.register.toUpperCase()} · ${srcLabel}`;
    } else {
      badge.textContent = 'SLANG DECODER';
    }

    const closeBtn = document.createElement('button');
    closeBtn.className = 'ag-close';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => this.closeLookup());
    head.append(badge, closeBtn);

    const heading = document.createElement('div');
    heading.style.fontFamily = 'var(--ag-font-mono)';
    heading.style.fontWeight = '800';
    heading.style.fontSize = '14px';
    heading.style.color = 'var(--ag-accent)';
    heading.style.marginBottom = '6px';
    heading.textContent = payload.result?.term || term;

    this.lookupEl.append(head, heading);

    if (payload.loading) {
      const msg = document.createElement('p');
      msg.className = 'ag-msg';
      msg.textContent = `Looking up "${term}"…`;
      this.lookupEl.appendChild(msg);
    } else if (payload.result) {
      const def = document.createElement('p');
      def.className = 'ag-msg';
      def.textContent = payload.result.definition;
      this.lookupEl.appendChild(def);

      if (payload.result.example) {
        const ex = document.createElement('div');
        ex.className = 'ag-example';
        ex.style.marginBottom = '8px';
        ex.textContent = `"${payload.result.example}"`;
        this.lookupEl.appendChild(ex);
      }

      if (payload.result.professionalSwaps && payload.result.professionalSwaps.length > 0) {
        const swapLabel = document.createElement('div');
        swapLabel.style.fontFamily = 'var(--ag-font-mono)';
        swapLabel.style.fontSize = '10px';
        swapLabel.style.color = 'var(--ag-muted)';
        swapLabel.style.marginBottom = '4px';
        swapLabel.textContent = 'FORMAL ALTERNATIVES:';
        this.lookupEl.appendChild(swapLabel);

        const chips = document.createElement('div');
        chips.className = 'ag-chips';
        for (const swap of payload.result.professionalSwaps) {
          const chip = document.createElement('span');
          chip.className = 'ag-engine-tag';
          chip.textContent = swap;
          chips.appendChild(chip);
        }
        this.lookupEl.appendChild(chips);
      }
    } else {
      const msg = document.createElement('p');
      msg.className = 'ag-msg';
      msg.textContent = payload.offlineBlocked
        ? `"${term}" is not in the offline glossary, and Offline-Only Privacy blocked live Urban Dictionary lookup.`
        : payload.liveEnabled
          ? `No SFW definition found for "${term}".`
          : `"${term}" is not in the offline slang glossary. Enable Opt-In Live Urban Dictionary Lookup in Settings to decode live internet slang.`;
      this.lookupEl.appendChild(msg);
    }

    const footer = document.createElement('div');
    footer.className = 'ag-pop-footer';
    const addBtn = document.createElement('button');
    addBtn.className = 'ag-link tutor';
    addBtn.textContent = '+ Personal Dictionary';
    addBtn.addEventListener('click', () => {
      this.closeLookup();
      this.callbacks.onAddToDictionary(term.trim());
    });
    const cfgBtn = document.createElement('button');
    cfgBtn.className = 'ag-link';
    cfgBtn.textContent = '⚙ Slang Settings';
    cfgBtn.addEventListener('click', () => {
      this.closeLookup();
      this.callbacks.onOpenSettings('prefs');
    });
    footer.append(addBtn, cfgBtn);
    this.lookupEl.appendChild(footer);

    this.lookupEl.style.display = 'block';
    const popRect = this.lookupEl.getBoundingClientRect();
    const top = Math.max(
      12,
      Math.min(window.innerHeight - popRect.height - 12, anchor.y + 14),
    );
    const left = Math.max(
      12,
      Math.min(window.innerWidth - popRect.width - 12, anchor.x - 24),
    );
    this.lookupEl.style.top = `${top}px`;
    this.lookupEl.style.left = `${left}px`;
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
    this.setTheme(settings.theme);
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
    if (options.checking && issues.length === 0) {
      counts.textContent = 'Checking…';
    } else if (issues.length === 0) {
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
      const tonePart =
        settings.showToneRadar && stats.tone !== 'Neutral' ? ` · ${stats.tone}` : '';
      clarity.textContent = `${stats.words}w · ${stats.clarityLabel}${tonePart}`;
      const echoNote =
        stats.wordEchoes.length > 0
          ? ` · echoes: ${stats.wordEchoes.map((e) => `${e.word}(${e.count}x)`).join(', ')}`
          : '';
      clarity.title = `${stats.words} words · ${stats.sentences} sentences · Grade ${stats.gradeLevel} (${stats.clarityLabel}) · Tone: ${stats.tone} · Glue: ${stats.glueIndexPct}% · ${stats.readingTimeLabel}${stats.passiveVoiceCount > 0 ? ` · ${stats.passiveVoiceCount} passive` : ''}${echoNote}`;
      this.barEl.appendChild(clarity);
    }

    // Honest live active engine badge
    const engineTag = document.createElement('span');
    if (settings.ai.provider === 'chrome_builtin') {
      engineTag.className = 'ag-engine-tag neural';
      engineTag.textContent = 'Gemini Nano';
      engineTag.title = 'Chrome Built-In On-Device AI (Gemini Nano)';
    } else if (settings.ai.provider === 'local_browser') {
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
    const chromeBuiltinAvailable = settings.ai.provider === 'chrome_builtin';
    const externalAvailable =
      !settings.offlineOnly &&
      settings.ai.provider !== 'none' &&
      settings.ai.provider !== 'local_browser' &&
      settings.ai.provider !== 'chrome_builtin';
    const aiAvailable = localReadyOrOnline || chromeBuiltinAvailable || externalAvailable;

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
    gearBtn.innerHTML =
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
    gearBtn.title = 'Open AIM Grammar Settings, Themes & AI';
    gearBtn.style.padding = '5px 7px';
    gearBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.closePopover();
      this.closeAiMenu();
      this.callbacks.onOpenSettings('appearance');
    });
    this.barEl.appendChild(gearBtn);

    this.barEl.style.display = 'flex';
    const barRect = this.barEl.getBoundingClientRect();
    const posMode = settings.floatingBarPosition || 'bottom';
    let top: number;
    if (posMode === 'above') {
      top = Math.max(8, editorRect.top - barRect.height - 8);
    } else if (posMode === 'auto') {
      const spaceBelow = window.innerHeight - editorRect.bottom - 8;
      const spaceAbove = editorRect.top - 8;
      if (spaceBelow >= barRect.height + 6) {
        top = editorRect.bottom + 6;
      } else if (spaceAbove >= barRect.height + 6) {
        top = editorRect.top - barRect.height - 8;
      } else {
        top = Math.min(window.innerHeight - barRect.height - 8, editorRect.bottom + 6);
      }
    } else {
      // Default ('bottom'): anchored stably near the bottom edge of the active editor
      top = Math.min(window.innerHeight - barRect.height - 8, editorRect.bottom + 6);
    }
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
          errEl.style.color = 'var(--ag-danger-text)';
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
        err.style.color = 'var(--ag-danger-text)';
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
    cfgBtn.style.borderTop = '1px solid var(--ag-border)';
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
