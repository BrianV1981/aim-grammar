import {
  computeReadabilityStats,
  matchLeadingCapitalization,
  type AppliedFix,
  type BulkFixScope,
  type CheckMode,
  type ColorTheme,
  type ContentScriptSettings,
  type DictionaryLookupResult,
  type FloatingBarPosition,
  type GrammarIssue,
  type HistoricalGlossaryEntry,
  type IssueSuggestion,
  type LocalModelStatus,
  type ReadingCompanionMatch,
  type RewritePreset,
  type SiteLanguagePreference,
  type SlangLookupResult,
  type TutorExplanationResult,
} from '@aim-grammar/core';
import { getAllSpanClientRects, getEditorText, type EditableElement } from './editorAdapter.js';
import {
  clampPopoverCoords,
  computeFloatingBarCoords,
  computeSnapTargets,
  findNearestSnapTarget,
  isBottomRightTextCrowded,
  resolveAnchorContext,
  type ResolvedAnchorContext,
  type SnapTargetSpec,
} from './overlayPosition.js';
import { SHADOW_STYLES } from './overlayStyles.js';

export interface OverlayCallbacks {
  onApplySuggestion: (
    issue: GrammarIssue,
    suggestion: IssueSuggestion,
    suggestionIndex?: number,
  ) => void;
  onSavePersonalFix?: (issue: GrammarIssue, customFix: string) => void;
  onSaveIssueReport?: (issue: GrammarIssue, expectedFix: string, note: string) => Promise<void>;
  onChangeBarPosition?: (position: Exclude<FloatingBarPosition, 'auto'>) => void;
  onBulkFix: (scope: BulkFixScope) => void;
  onSmartFix: () => Promise<void>;
  onFixAdvisoryIssue: (issue: GrammarIssue) => Promise<{ replacementText: string; engineLabel: string }>;
  onUndoLastBulk: () => void;
  onAddToDictionary: (word: string, issue?: GrammarIssue) => void;
  onDisableRule: (ruleId: string) => void;
  onToggleMode: (mode: CheckMode) => void;
  onToggleHidden: () => void;
  getHostname?: () => string;
  onDisableSite?: () => Promise<void>;
  onChangeLanguage?: (lang: SiteLanguagePreference) => void;
  onOpenSettings: (tab?: 'appearance' | 'tutor' | 'ai' | 'prefs') => void;
  onSaveVocabularyWord?: (payload: {
    surfaceText: string;
    entry: HistoricalGlossaryEntry;
    eraNote: string;
    contextSnippet?: string;
  }) => Promise<void>;
  onRequestRewrite: (preset: RewritePreset) => Promise<void>;
  onRequestAiExplain: (issue: GrammarIssue) => Promise<TutorExplanationResult>;
}


export interface OverlayRenderOptions {
  hasSelection?: boolean;
  selectionLength?: number;
  localStatus?: LocalModelStatus;
  checking?: boolean;
  overlayHidden?: boolean;
  activeLanguage?: SiteLanguagePreference;
  activeBarPosition?: FloatingBarPosition;
  readingCompanionMatches?: ReadingCompanionMatch[];
}

export class ShadowOverlay {
  private host: HTMLDivElement;
  private shadow: ShadowRoot;
  private underlinesLayer: HTMLDivElement;
  private snapLayer: HTMLDivElement;
  private barShellEl: HTMLDivElement;
  private barEl: HTMLDivElement;
  private restorePipEl: HTMLButtonElement;
  private popoverEl: HTMLDivElement;
  private lookupEl: HTMLDivElement;
  private aiMenuEl: HTMLDivElement;
  private powerMenuEl: HTMLDivElement;
  private toastEl: HTMLDivElement;

  private activeIssue: GrammarIssue | null = null;
  private activePopoverAnchor: { top: number; left: number; width: number; height: number } | null =
    null;
  private showLessonInFastMode = false;
  private aiExplanation: TutorExplanationResult | null = null;
  private aiExplainLoading = false;
  private aiExplainError = '';
  private advisoryFixResult: { replacementText: string; engineLabel: string } | null = null;
  private advisoryFixLoading = false;
  private advisoryFixError = '';
  private customFixOpen = false;
  private customFixDraft = '';
  private reportIssueOpen = false;
  private reportExpectedDraft = '';
  private reportNoteDraft = '';
  private reportSubmitting = false;
  private aiMenuOpen = false;
  private powerMenuOpen = false;
  private aiRewriteBusy = false;
  private draggingBar = false;
  private lastAnchorContext: ResolvedAnchorContext | null = null;
  private toastTimer: number | null = null;
  private toastHasUndo = false;
  private hoverOpenTimer: number | null = null;
  private hoverCloseTimer: number | null = null;
  private lookupHoverCloseTimer: number | null = null;
  private lookupPinned = false;
  private activeGlossWordKey = '';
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
    this.snapLayer = document.createElement('div');
    this.snapLayer.className = 'ag-snap-layer';
    this.snapLayer.style.display = 'none';
    this.barShellEl = document.createElement('div');
    this.barShellEl.className = 'ag-bar-shell';
    this.barShellEl.style.display = 'none';
    this.barEl = document.createElement('div');
    this.barEl.className = 'ag-bar';
    this.barEl.style.display = 'none';
    this.barShellEl.appendChild(this.barEl);

    this.restorePipEl = document.createElement('button');
    this.restorePipEl.type = 'button';
    this.restorePipEl.className = 'ag-restore-pip';
    this.restorePipEl.style.display = 'none';
    this.restorePipEl.title = 'Show AIM Grammar overlay (Alt+Shift+H)';
    this.restorePipEl.setAttribute('aria-label', 'Show AIM Grammar overlay');
    this.restorePipEl.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onToggleHidden();
    });

    this.popoverEl = document.createElement('div');
    this.popoverEl.className = 'ag-popover';
    this.popoverEl.style.display = 'none';
    // Prevent clicks/focus inside the popover from bubbling out to site modal focus-traps (e.g. X.com)
    for (const evName of ['mousedown', 'pointerdown', 'click', 'focusin'] as const) {
      this.popoverEl.addEventListener(evName, (e) => {
        e.stopPropagation();
      });
    }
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

    this.powerMenuEl = document.createElement('div');
    this.powerMenuEl.className = 'ag-power-menu';
    this.powerMenuEl.style.display = 'none';

    this.lookupEl = document.createElement('div');
    this.lookupEl.className = 'ag-popover';
    this.lookupEl.style.display = 'none';
    for (const evName of ['mousedown', 'pointerdown', 'click', 'focusin'] as const) {
      this.lookupEl.addEventListener(evName, (e) => {
        e.stopPropagation();
      });
    }
    this.lookupEl.addEventListener('mouseenter', () => {
      if (this.lookupHoverCloseTimer !== null) {
        window.clearTimeout(this.lookupHoverCloseTimer);
        this.lookupHoverCloseTimer = null;
      }
    });
    this.lookupEl.addEventListener('mouseleave', () => {
      if (!this.lookupPinned) {
        this.scheduleUnpinnedLookupClose();
      }
    });

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'ag-toast';
    this.toastEl.style.display = 'none';

    this.shadow.append(
      style,
      this.underlinesLayer,
      this.snapLayer,
      this.barShellEl,
      this.restorePipEl,
      this.popoverEl,
      this.lookupEl,
      this.aiMenuEl,
      this.powerMenuEl,
      this.toastEl,
    );
    document.documentElement.appendChild(this.host);
    // #115: Auto-close pinned suggestion popovers, lookup cards, and menus on any outside click/tap
    document.addEventListener('mousedown', this.handleOutsidePointerDown, { capture: true });
    document.addEventListener('touchstart', this.handleOutsidePointerDown, {
      capture: true,
      passive: true,
    });
  }

  private readonly handleOutsidePointerDown = (e: Event): void => {
    if (!this.host.isConnected) {
      document.removeEventListener('mousedown', this.handleOutsidePointerDown, { capture: true });
      document.removeEventListener('touchstart', this.handleOutsidePointerDown, { capture: true });
      return;
    }
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [e.target];
    if (
      this.popoverEl.style.display !== 'none' &&
      !path.includes(this.popoverEl) &&
      !path.includes(this.underlinesLayer)
    ) {
      this.closePopover();
    }
    if (this.lookupEl.style.display !== 'none' && !path.includes(this.lookupEl)) {
      this.closeLookup();
    }
    if (
      this.aiMenuOpen &&
      !path.includes(this.aiMenuEl) &&
      !path.includes(this.barEl)
    ) {
      this.closeAiMenu();
    }
    if (
      this.powerMenuOpen &&
      !path.includes(this.powerMenuEl) &&
      !path.includes(this.barEl)
    ) {
      this.closePowerMenu();
    }
  };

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

  hideUndoToast(): void {
    if (!this.toastHasUndo) return;
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.toastHasUndo = false;
    this.toastEl.style.display = 'none';
  }

  dismissOpenOverlay(): boolean {
    // Two-step Escape for inline popover sub-forms ("Wrong / Type my own fix" & "Report Issue"):
    // 1st Escape exits the active sub-form back to the base suggestion card; 2nd Escape closes
    // the popover; 3rd Escape propagates normally to host SPA modals (#96 BUG-18).
    if (
      this.popoverEl.style.display !== 'none' &&
      (this.customFixOpen || this.reportIssueOpen)
    ) {
      this.customFixOpen = false;
      this.reportIssueOpen = false;
      if (this.activeIssue && this.activePopoverAnchor && this.lastSettings) {
        this.renderPopoverContent(this.activeIssue, this.activePopoverAnchor, this.lastSettings);
      }
      return true;
    }

    const wasOpen =
      this.popoverEl.style.display !== 'none' ||
      this.lookupEl.style.display !== 'none' ||
      this.aiMenuOpen ||
      this.powerMenuOpen;
    if (!wasOpen) return false;
    this.closePopover();
    this.closeLookup();
    this.closeAiMenu();
    this.closePowerMenu();
    return true;
  }

  hideAll(): void {
    this.underlinesLayer.innerHTML = '';
    this.barShellEl.style.display = 'none';
    this.barEl.style.display = 'none';
    this.restorePipEl.style.display = 'none';
    this.closePopover();
    this.closeLookup();
    this.closeAiMenu();
    this.closePowerMenu();
  }

  closeLookup(): void {
    if (this.lookupHoverCloseTimer !== null) {
      window.clearTimeout(this.lookupHoverCloseTimer);
      this.lookupHoverCloseTimer = null;
    }
    this.lookupPinned = false;
    this.activeGlossWordKey = '';
    this.lookupEl.style.display = 'none';
  }

  scheduleUnpinnedLookupClose(): void {
    if (this.lookupPinned || this.lookupEl.style.display === 'none') return;
    if (this.lookupHoverCloseTimer !== null) {
      window.clearTimeout(this.lookupHoverCloseTimer);
    }
    this.lookupHoverCloseTimer = window.setTimeout(() => {
      this.lookupHoverCloseTimer = null;
      if (!this.lookupPinned) {
        this.closeLookup();
      }
    }, 240);
  }

  containsEventTarget(target: EventTarget | null, path?: EventTarget[]): boolean {
    if (path && (path.includes(this.host) || path.includes(this.lookupEl) || path.includes(this.popoverEl))) {
      return true;
    }
    if (target instanceof Node) {
      if (target === this.host) return true;
      const root = target.getRootNode?.();
      if (root === this.shadow) return true;
    }
    return false;
  }

  showReadingCompanionGloss(
    payload: {
      surfaceText: string;
      entry: HistoricalGlossaryEntry;
      eraNote: string;
      contextSnippet?: string;
    },
    anchorRect: { top: number; left: number; width: number; height: number },
    settings: ContentScriptSettings,
    options: { pinned?: boolean } = {},
  ): void {
    this.setTheme(settings.theme);
    this.closePopover();
    this.closeAiMenu();
    this.closePowerMenu();
    if (this.lookupHoverCloseTimer !== null) {
      window.clearTimeout(this.lookupHoverCloseTimer);
      this.lookupHoverCloseTimer = null;
    }

    const nextPinned = Boolean(options.pinned);
    const wordKey = `${payload.entry.word}:${payload.surfaceText}`;
    if (
      this.lookupEl.style.display !== 'none' &&
      this.activeGlossWordKey === wordKey &&
      !nextPinned
    ) {
      return;
    }
    this.lookupPinned = this.lookupPinned || nextPinned;
    this.activeGlossWordKey = wordKey;
    this.lookupEl.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'ag-pop-head';
    const badge = document.createElement('span');
    badge.className = 'ag-badge clarity';
    const eraTag =
      payload.entry.era === 'early_modern'
        ? 'EARLY MODERN'
        : payload.entry.era === '18th'
          ? '18TH C.'
          : '19TH C.';
    badge.textContent = `${payload.entry.pos.toUpperCase()} · ${eraTag} COMPANION`;
    const closeBtn = document.createElement('button');
    closeBtn.className = 'ag-close';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => this.closeLookup());
    head.append(badge, closeBtn);

    const heading = document.createElement('div');
    heading.style.fontFamily = 'var(--ag-font-mono)';
    heading.style.fontWeight = '800';
    heading.style.fontSize = '14px';
    heading.style.color = 'var(--ag-secondary)';
    heading.style.marginBottom = '5px';
    const normLower = payload.surfaceText.toLowerCase().replace(/\u2019/g, "'");
    heading.textContent =
      normLower !== payload.entry.word
        ? `${payload.surfaceText} (${payload.entry.word})`
        : payload.surfaceText;

    const def = document.createElement('p');
    def.className = 'ag-msg';
    def.textContent = payload.entry.gloss;

    this.lookupEl.append(head, heading, def);

    if (payload.entry.synonyms.length > 0) {
      const synLabel = document.createElement('div');
      synLabel.style.fontFamily = 'var(--ag-font-mono)';
      synLabel.style.fontSize = '10px';
      synLabel.style.color = 'var(--ag-muted)';
      synLabel.style.marginBottom = '4px';
      synLabel.textContent = 'MODERN SYNONYMS:';
      this.lookupEl.appendChild(synLabel);

      const chips = document.createElement('div');
      chips.className = 'ag-chips';
      for (const syn of payload.entry.synonyms) {
        const chip = document.createElement('span');
        chip.className = 'ag-engine-tag';
        chip.textContent = syn;
        chips.appendChild(chip);
      }
      this.lookupEl.appendChild(chips);
    }

    const eraBox = document.createElement('div');
    eraBox.className = 'ag-example';
    eraBox.style.marginBottom = '8px';
    eraBox.style.fontSize = '11.5px';
    eraBox.textContent = payload.eraNote;
    this.lookupEl.appendChild(eraBox);

    const footer = document.createElement('div');
    footer.className = 'ag-pop-footer';

    const alreadySaved = (settings.savedVocabularyWords ?? []).includes(payload.entry.word);
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'ag-link tutor';
    saveBtn.textContent = alreadySaved ? '✓ Saved in Vocab Bank' : '★ Save to Vocabulary Bank';
    saveBtn.addEventListener('click', async () => {
      if (!this.callbacks.onSaveVocabularyWord) return;
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving…';
      try {
        await this.callbacks.onSaveVocabularyWord(payload);
        saveBtn.textContent = '✓ Saved in Vocab Bank';
      } catch {
        saveBtn.disabled = false;
        saveBtn.textContent = '★ Save to Vocabulary Bank';
      }
    });

    const attr = document.createElement('span');
    attr.style.fontSize = '9.5px';
    attr.style.color = 'var(--ag-muted)';
    attr.textContent = "Webster's 1913 (PD) + OEWN (CC BY 4.0) · 0 B";
    footer.append(saveBtn, attr);
    this.lookupEl.appendChild(footer);

    this.lookupEl.style.display = 'block';
    const popRect = this.lookupEl.getBoundingClientRect();
    let top = anchorRect.top + anchorRect.height + 8;
    if (top + popRect.height > window.innerHeight - 12) {
      top = Math.max(12, anchorRect.top - popRect.height - 8);
    }
    const left = Math.max(
      12,
      Math.min(window.innerWidth - popRect.width - 12, anchorRect.left),
    );
    this.lookupEl.style.top = `${top}px`;
    this.lookupEl.style.left = `${left}px`;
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
    const { top, left } = clampPopoverCoords(anchor, popRect, {
      width: window.innerWidth,
      height: window.innerHeight,
    });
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
    this.activePopoverAnchor = null;
    this.showLessonInFastMode = false;
    this.aiExplanation = null;
    this.aiExplainLoading = false;
    this.aiExplainError = '';
    this.advisoryFixResult = null;
    this.advisoryFixLoading = false;
    this.advisoryFixError = '';
    this.customFixOpen = false;
    this.customFixDraft = '';
    this.reportIssueOpen = false;
    this.reportExpectedDraft = '';
    this.reportNoteDraft = '';
    this.reportSubmitting = false;
    this.popoverEl.style.display = 'none';
  }

  private shieldPopoverInput(el: HTMLInputElement | HTMLTextAreaElement): void {
    el.dataset.aimGrammarIgnore = 'true';
    for (const evName of [
      'mousedown',
      'pointerdown',
      'click',
      'focusin',
      'focusout',
      'input',
      'keyup',
      'keypress',
    ] as const) {
      el.addEventListener(evName, (e) => {
        e.stopPropagation();
      });
    }
    el.addEventListener('mousedown', () => {
      // Re-assert focus on the next microtask in case a site modal focus-trap tries to yank it back
      window.setTimeout(() => {
        if (el.isConnected && this.shadow.activeElement !== el) {
          el.focus({ preventScroll: true });
        }
      }, 0);
    });
  }

  private startBarDrag(e: MouseEvent): void {
    if (!this.lastEditor || !this.lastEditor.isConnected) return;
    e.preventDefault();
    e.stopPropagation();

    const viewport = { width: window.innerWidth, height: window.innerHeight };
    const anchorCtx = this.lastAnchorContext ?? resolveAnchorContext(this.lastEditor, viewport);
    const barRect = this.barEl.getBoundingClientRect();
    const targets = computeSnapTargets(
      anchorCtx.editorRect,
      barRect,
      viewport,
      anchorCtx.composerRect,
    );

    this.draggingBar = true;
    this.closePopover();
    this.closeAiMenu();
    this.closePowerMenu();
    this.snapLayer.innerHTML = '';
    this.snapLayer.style.display = 'block';

    const dotEls = new Map<SnapTargetSpec['position'], HTMLDivElement>();
    for (const t of targets) {
      const dot = document.createElement('div');
      dot.className = 'ag-snap-dot';
      dot.textContent = t.label;
      dot.style.top = `${t.top}px`;
      dot.style.left = `${t.left}px`;
      this.snapLayer.appendChild(dot);
      dotEls.set(t.position, dot);
    }

    const offsetX = e.clientX - barRect.left;
    const offsetY = e.clientY - barRect.top;
    let activeTarget: SnapTargetSpec | null = findNearestSnapTarget(
      { x: e.clientX, y: e.clientY },
      targets,
    );

    const highlightTarget = (target: SnapTargetSpec | null) => {
      dotEls.forEach((el, pos) => {
        el.classList.toggle('active', target?.position === pos);
      });
    };
    highlightTarget(activeTarget);

    const onMove = (ev: MouseEvent) => {
      const nextLeft = Math.max(8, Math.min(viewport.width - barRect.width - 8, ev.clientX - offsetX));
      const nextTop = Math.max(8, Math.min(viewport.height - barRect.height - 8, ev.clientY - offsetY));
      this.barShellEl.style.right = 'auto';
      this.barShellEl.style.left = `${nextLeft}px`;
      this.barShellEl.style.top = `${nextTop}px`;
      activeTarget = findNearestSnapTarget({ x: ev.clientX, y: ev.clientY }, targets);
      highlightTarget(activeTarget);
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove, true);
      window.removeEventListener('mouseup', onUp, true);
      this.draggingBar = false;
      this.snapLayer.style.display = 'none';
      this.snapLayer.innerHTML = '';
      if (activeTarget) {
        this.barShellEl.style.right = 'auto';
        this.barShellEl.style.top = `${activeTarget.top}px`;
        this.barShellEl.style.left = `${activeTarget.left}px`;
        this.callbacks.onChangeBarPosition?.(activeTarget.position);
      }
    };

    window.addEventListener('mousemove', onMove, true);
    window.addEventListener('mouseup', onUp, true);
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
    this.barShellEl.style.display = 'none';
    this.barEl.style.display = 'none';
    this.restorePipEl.style.display = 'none';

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
    this.barEl.setAttribute('data-menu-open', this.powerMenuOpen ? 'true' : 'false');
  }

  closePowerMenu(): void {
    this.powerMenuOpen = false;
    this.powerMenuEl.style.display = 'none';
    this.barEl.setAttribute('data-menu-open', this.aiMenuOpen ? 'true' : 'false');
  }

  private openPowerMenu(): void {
    this.closePopover();
    this.closeAiMenu();
    this.powerMenuOpen = true;
    this.barEl.setAttribute('data-menu-open', 'true');
    this.powerMenuEl.innerHTML = '';

    let host = (this.callbacks.getHostname?.() || '').trim();
    if (!host && typeof window !== 'undefined') {
      host = window.location?.hostname || '';
      if (!host) {
        try {
          if (window.parent && window.parent !== window && window.parent.location?.hostname) {
            host = window.parent.location.hostname;
          }
        } catch {
          // cross-origin parent
        }
      }
      if (!host) {
        try {
          if (window.top && window.top !== window && window.top.location?.hostname) {
            host = window.top.location.hostname;
          }
        } catch {
          // cross-origin top
        }
      }
      if (!host && typeof document !== 'undefined' && document.referrer) {
        try {
          host = new URL(document.referrer).hostname;
        } catch {
          // ignore invalid referrer
        }
      }
    }
    host = host || 'this site';
    const title = document.createElement('div');
    title.className = 'ag-power-title';
    title.textContent = `Pause AIM Grammar on ${host}?`;
    this.powerMenuEl.appendChild(title);

    const hideTabBtn = document.createElement('button');
    hideTabBtn.type = 'button';
    hideTabBtn.className = 'ag-btn primary ag-power-btn-primary';
    hideTabBtn.textContent = 'Hide for this session';
    hideTabBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.closePowerMenu();
      this.callbacks.onToggleHidden();
    });
    this.powerMenuEl.appendChild(hideTabBtn);

    if (this.callbacks.onDisableSite) {
      const disableSiteBtn = document.createElement('button');
      disableSiteBtn.type = 'button';
      disableSiteBtn.className = 'ag-btn ag-power-btn-primary';
      disableSiteBtn.textContent = `Disable on ${host}`;
      disableSiteBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.closePowerMenu();
        void this.callbacks.onDisableSite?.();
      });
      this.powerMenuEl.appendChild(disableSiteBtn);
    }

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'ag-btn ag-power-btn-primary';
    settingsBtn.textContent = 'Open HUD & AI Settings';
    settingsBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.closePowerMenu();
      this.callbacks.onOpenSettings('appearance');
    });
    this.powerMenuEl.appendChild(settingsBtn);

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'ag-link';
    cancelBtn.style.alignSelf = 'center';
    cancelBtn.textContent = "No, don't turn off";
    cancelBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.closePowerMenu();
    });
    this.powerMenuEl.appendChild(cancelBtn);

    const barRect = this.barEl.getBoundingClientRect();
    this.powerMenuEl.style.display = 'flex';
    const menuRect = this.powerMenuEl.getBoundingClientRect();
    const spaceAbove = barRect.top - 12;
    const top =
      spaceAbove >= menuRect.height + 6
        ? barRect.top - menuRect.height - 6
        : Math.min(window.innerHeight - menuRect.height - 12, barRect.bottom + 6);
    const left = Math.max(
      12,
      Math.min(window.innerWidth - menuRect.width - 12, barRect.right - menuRect.width),
    );
    this.powerMenuEl.style.top = `${Math.max(12, top)}px`;
    this.powerMenuEl.style.left = `${left}px`;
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
    if (!editor || !editor.isConnected) {
      this.hideAll();
      return;
    }

    const editorRect = editor.getBoundingClientRect();
    if (!isEditorVisuallyAccessible(editor, editorRect)) {
      this.hideAll();
      return;
    }

    // 0. Ephemeral Eyeball Quick-Hide Mode (Alt+Shift+H) — collapse into unobtrusive corner re-show pip
    if (options.overlayHidden) {
      this.barShellEl.style.display = 'none';
      this.barEl.style.display = 'none';
      this.closePopover();
      this.closeLookup();
      this.closeAiMenu();
      const spellingCount = issues.filter((i) => i.safeForSpellingFix).length;
      const dotClass =
        spellingCount > 0 ? 'has-errors' : issues.length > 0 ? 'has-warnings' : '';
      this.restorePipEl.innerHTML =
        `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>` +
        (issues.length > 0
          ? `<span class="ag-dot ${dotClass}" style="width:6px;height:6px;"></span><span>${issues.length}</span>`
          : '');
      this.restorePipEl.style.display = 'inline-flex';
      return;
    }
    this.restorePipEl.style.display = 'none';

    // 1. Batched single-reflow measurement + bottom hit rail (thicker 7-10px click target on spelling errors)
    const allRects = getAllSpanClientRects(
      editor,
      issues.map((i) => i.span),
    );
    issues.forEach((issue, idx) => {
      const rects = allRects[idx] ?? [];
      const isSpellingSuggestion =
        issue.category === 'spelling' && issue.severity === 'suggestion' && !issue.safeForSpellingFix;
      for (const rect of rects) {
        const railHeight =
          issue.category === 'spelling' && !isSpellingSuggestion
            ? Math.min(10, Math.max(7, rect.height))
            : Math.min(7, Math.max(5, rect.height));
        const mark = document.createElement('div');
        mark.className = isSpellingSuggestion
          ? 'ag-underline spelling suggestion'
          : `ag-underline ${issue.category}`;
        mark.style.top = `${rect.top + rect.height - railHeight + 2}px`;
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

    // 1b. Optional non-error Historical Reading Companion marks inside active editors (#133):
    // visually distinct dotted sky underline; changes 0 GrammarIssue counts and 0 Fix Safe edits.
    const companionMatches = options.readingCompanionMatches ?? [];
    if (companionMatches.length > 0 && !settings.examSafeMode) {
      const editorVal = getEditorText(editor);
      const compRects = getAllSpanClientRects(
        editor,
        companionMatches.map((m) => m.span),
      );
      companionMatches.forEach((match, mIdx) => {
        const rects = compRects[mIdx] ?? [];
        const leftCtx = Math.max(0, match.span.start - 50);
        const rightCtx = Math.min(editorVal.length, match.span.end + 50);
        const contextSnippet = editorVal.slice(leftCtx, rightCtx).replace(/\s+/g, ' ').trim();
        for (const rect of rects) {
          const railHeight = Math.min(6, Math.max(5, rect.height));
          const mark = document.createElement('div');
          mark.className = 'ag-underline reading-companion';
          mark.style.top = `${rect.top + rect.height - railHeight + 2}px`;
          mark.style.left = `${rect.left}px`;
          mark.style.width = `${rect.width}px`;
          mark.style.height = `${railHeight}px`;
          mark.title = `Reading Companion (${match.entry.pos}): ${match.entry.gloss}`;
          mark.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.showReadingCompanionGloss(
              {
                surfaceText: match.surfaceText,
                entry: match.entry,
                eraNote: match.eraNote,
                contextSnippet,
              },
              rect,
              settings,
              { pinned: true },
            );
          });
          mark.addEventListener('mouseenter', () => {
            this.showReadingCompanionGloss(
              {
                surfaceText: match.surfaceText,
                entry: match.entry,
                eraNote: match.eraNote,
                contextSnippet,
              },
              rect,
              settings,
              { pinned: false },
            );
          });
          mark.addEventListener('mouseleave', () => {
            this.scheduleUnpinnedLookupClose();
          });
          this.underlinesLayer.appendChild(mark);
        }
      });
    }

    // 2. Render Floating Action Pill
    if (!settings.showFloatingBadge) {
      this.barShellEl.style.display = 'none';
      this.barEl.style.display = 'none';
      return;
    }

    const density = settings.hudDensity || 'badge';
    const scalePct = Math.min(110, Math.max(75, settings.hudScale ?? 100));
    const idleOpacityPct = Math.min(100, Math.max(15, settings.hudIdleOpacity ?? 100));
    const transparentBg = Boolean(settings.hudTransparentBg || density === 'stealth');
    const quietCleanHide =
      Boolean(settings.quietMode) &&
      issues.length === 0 &&
      !this.aiRewriteBusy &&
      !this.aiMenuOpen &&
      !this.powerMenuOpen;
    const quietDot =
      Boolean(settings.quietMode) &&
      issues.length > 0 &&
      !this.aiRewriteBusy &&
      !this.aiMenuOpen &&
      !this.powerMenuOpen;

    if (quietCleanHide) {
      this.barShellEl.style.display = 'none';
      this.barEl.style.display = 'none';
      return;
    }

    const activeMode = options.activeBarPosition || settings.floatingBarPosition || 'inside_br';
    const editorText = getEditorText(editor);

    // Smart-Shrink (inside-bottom-right corner logic):
    // When anchored inside the text box and the last typed line reaches the bottom-right capsule zone,
    // automatically shrink to a tiny 12px status dot so we don't cover the user's text until hovered.
    let textCrowded = false;
    if (activeMode === 'inside_br' && (density === 'badge' || density === 'compact')) {
      if (options.checking && issues.length === 0 && editorText.trim().length > 0) {
        textCrowded = true;
      } else {
        const trimmedEnd = editorText.replace(/[ \t\r\n]+$/, '');
        if (trimmedEnd.length > 0) {
          const lastIdx = trimmedEnd.length - 1;
          const [lastRects] = getAllSpanClientRects(editor, [{ start: lastIdx, end: lastIdx + 1 }]);
          const lastRect = lastRects?.[lastRects.length - 1] ?? null;
          const lastBox = lastRect
            ? {
                top: lastRect.top,
                left: lastRect.left,
                width: lastRect.width,
                height: lastRect.height,
                right: lastRect.left + lastRect.width,
                bottom: lastRect.top + lastRect.height,
              }
            : null;
          textCrowded = isBottomRightTextCrowded(editorRect, lastBox, 96);
        }
      }
    }

    this.barEl.setAttribute('data-density', density);
    this.barEl.setAttribute('data-transparent-bg', transparentBg ? 'true' : 'false');
    this.barEl.setAttribute('data-quiet-dot', quietDot ? 'true' : 'false');
    this.barEl.setAttribute('data-text-crowded', textCrowded ? 'true' : 'false');
    this.barEl.setAttribute('data-menu-open', this.aiMenuOpen || this.powerMenuOpen ? 'true' : 'false');
    this.barEl.style.setProperty('--ag-bar-scale', String(scalePct / 100));
    this.barEl.style.setProperty('--ag-bar-idle-opacity', String(idleOpacityPct / 100));

    const spellingCount = issues.filter((i) => i.safeForSpellingFix).length;
    const safeCount = issues.filter((i) => i.safeForBulkFix).length;
    const grammarCount = issues.length - spellingCount;

    const localReadyOrOnline =
      !settings.examSafeMode &&
      settings.ai.provider === 'local_browser' &&
      (!settings.offlineOnly || options.localStatus?.state === 'ready');
    const chromeBuiltinAvailable =
      !settings.examSafeMode && settings.ai.provider === 'chrome_builtin';
    const configuredHttpAvailable =
      !settings.examSafeMode &&
      settings.ai.provider !== 'none' &&
      settings.ai.provider !== 'local_browser' &&
      settings.ai.provider !== 'chrome_builtin' &&
      (!settings.offlineOnly || Boolean(settings.ai.isLocalLoopback));
    const systemOneAvailable =
      !settings.examSafeMode &&
      Boolean(settings.systemOne?.provider) &&
      settings.systemOne.provider !== 'none' &&
      (!settings.offlineOnly || Boolean(settings.systemOne?.isLocalLoopback));
    const aiAvailable = localReadyOrOnline || chromeBuiltinAvailable || configuredHttpAvailable;

    this.barEl.innerHTML = '';

    // 1. Crowded-text / typing smart-shrink status dot (12px red/amber/green dot)
    const crowdedDot = document.createElement('span');
    crowdedDot.className = `ag-crowded-dot ${spellingCount > 0 ? 'has-errors' : issues.length > 0 ? 'has-warnings' : ''}`;
    crowdedDot.title =
      issues.length > 0
        ? `${issues.length} issue${issues.length === 1 ? '' : 's'} — hover to expand or drag ⋮⋮ to dock`
        : options.checking
          ? 'Checking…'
          : 'AIM Grammar · Clean — hover to expand or drag ⋮⋮ to dock';
    this.barEl.appendChild(crowdedDot);

    // 2. Always-present seamless Drag-to-Dock handle (⋮⋮)
    const dragHandle = document.createElement('button');
    dragHandle.type = 'button';
    dragHandle.className = 'ag-drag-handle';
    dragHandle.title = 'Drag to dock HUD to any corner or edge (saved per site)';
    dragHandle.setAttribute('aria-label', 'Drag to reposition AIM Grammar HUD');
    dragHandle.innerHTML =
      '<svg width="8" height="12" viewBox="0 0 10 14" fill="currentColor" aria-hidden="true"><circle cx="3" cy="3" r="1.15"/><circle cx="7" cy="3" r="1.15"/><circle cx="3" cy="7" r="1.15"/><circle cx="7" cy="7" r="1.15"/><circle cx="3" cy="11" r="1.15"/><circle cx="7" cy="11" r="1.15"/></svg>';
    dragHandle.addEventListener('mousedown', (e) => {
      this.startBarDrag(e);
    });
    this.barEl.appendChild(dragHandle);

    // 3. Compact Power button (⏻) — hover-revealed in badge/compact (Pause/Disable/Settings)
    const powerBtn = document.createElement('button');
    powerBtn.type = 'button';
    powerBtn.className = 'ag-icon-btn ag-power-btn ag-hover-ctrl';
    powerBtn.title = 'Pause or disable AIM Grammar on this site';
    powerBtn.setAttribute('aria-label', 'Pause or disable AIM Grammar');
    powerBtn.innerHTML =
      '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>';
    powerBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.powerMenuOpen) {
        this.closePowerMenu();
      } else {
        this.openPowerMenu();
      }
    });
    this.barEl.appendChild(powerBtn);

    // 4. Compact Hide button (👁) — hover-revealed in badge/compact, always shown in standard/stealth
    const eyeBtn = document.createElement('button');
    eyeBtn.type = 'button';
    eyeBtn.className = 'ag-btn ag-eye-btn ag-hover-ctrl';
    eyeBtn.innerHTML =
      '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
    eyeBtn.title = 'Hide overlay on this page (Alt+Shift+H)';
    eyeBtn.setAttribute('aria-label', 'Hide AIM Grammar overlay');
    eyeBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.closePowerMenu();
      this.callbacks.onToggleHidden();
    });
    this.barEl.appendChild(eyeBtn);

    // 5. Compact AIM Spark / G-equivalent Action Button (shown in unobstructed badge & compact capsule)
    const capsuleAiBtn = document.createElement('button');
    capsuleAiBtn.type = 'button';
    capsuleAiBtn.className = 'ag-icon-btn aim-spark ag-capsule-only';
    capsuleAiBtn.disabled = this.aiRewriteBusy;
    capsuleAiBtn.title =
      aiAvailable || systemOneAvailable
        ? 'Smart Fix & AI Rewrites (Alt+Shift+A)'
        : 'AIM Grammar Settings & Local AI';
    capsuleAiBtn.setAttribute('aria-label', 'AIM Grammar Smart Fix and AI');
    capsuleAiBtn.innerHTML =
      '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/></svg>';
    capsuleAiBtn.addEventListener('mousedown', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.aiRewriteBusy) return;
      this.closePowerMenu();
      if (aiAvailable && !settings.examSafeMode) {
        if (this.aiMenuOpen) this.closeAiMenu();
        else this.openAiMenu(settings);
      } else if (systemOneAvailable) {
        this.setBusy(true);
        try {
          await this.callbacks.onSmartFix();
        } finally {
          this.setBusy(false);
        }
      } else {
        this.callbacks.onOpenSettings('appearance');
      }
    });
    this.barEl.appendChild(capsuleAiBtn);

    // 6. Compact Issue Count / Clean Checkmark Pill (badge & compact capsule — clicking fixes issues!)
    const countPill = document.createElement('button');
    countPill.type = 'button';
    if (spellingCount > 0) {
      countPill.className = 'ag-btn spelling ag-count-pill ag-capsule-only';
      countPill.textContent = issues.length > 99 ? '99+' : String(issues.length);
      countPill.title = `Fix ${spellingCount} typo${spellingCount === 1 ? '' : 's'} in 1 click (Alt+Shift+S)`;
      countPill.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.closePopover();
        this.closePowerMenu();
        this.callbacks.onBulkFix('spelling');
      });
    } else if (issues.length > 0) {
      countPill.className = 'ag-btn ag-count-pill has-warnings ag-capsule-only';
      countPill.textContent = issues.length > 99 ? '99+' : String(issues.length);
      countPill.title =
        safeCount > 0
          ? `Fix ${safeCount} grammar/style issue${safeCount === 1 ? '' : 's'} in 1 click (Alt+Shift+F)`
          : `Review ${issues.length} suggestion${issues.length === 1 ? '' : 's'} — click to step through`;
      countPill.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.closePowerMenu();
        if (safeCount > 0) {
          this.closePopover();
          this.callbacks.onBulkFix('safe');
        } else {
          this.focusNextIssue();
        }
      });
    } else {
      countPill.className = 'ag-count-pill clean ag-capsule-only';
      countPill.title = 'AIM Grammar · Clean';
      countPill.innerHTML =
        '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
      countPill.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.callbacks.onOpenSettings('appearance');
      });
    }
    this.barEl.appendChild(countPill);

    // 7. Standard / Stealth / Quiet full-bar elements (.ag-std-ctrl)
    const dot = document.createElement('span');
    dot.className = `ag-dot ag-std-ctrl ag-primary-ctrl ${spellingCount > 0 ? 'has-errors' : issues.length > 0 ? 'has-warnings' : ''}`;

    const counts = document.createElement('span');
    counts.className = 'ag-counts ag-std-ctrl ag-primary-ctrl';
    if (quietDot) {
      counts.textContent = String(issues.length);
      counts.title = `${issues.length} issue${issues.length === 1 ? '' : 's'} — hover to fix`;
    } else if (density === 'stealth' && issues.length === 0 && !options.checking) {
      counts.textContent = '✓';
      counts.title = 'Clean — hover for AIM Grammar controls';
    } else if (density === 'stealth' && issues.length > 0) {
      counts.textContent = String(issues.length);
    } else if (options.checking && issues.length === 0) {
      counts.textContent = 'Checking…';
    } else if (issues.length === 0) {
      counts.textContent = 'Clean';
    } else if (spellingCount > 0 && grammarCount > 0) {
      counts.textContent = `${spellingCount} typo${spellingCount === 1 ? '' : 's'} · ${grammarCount} grammar`;
    } else if (spellingCount > 0) {
      counts.textContent = `${spellingCount} typo${spellingCount === 1 ? '' : 's'}`;
    } else if (safeCount === 0) {
      counts.textContent = `${issues.length} suggestion${issues.length === 1 ? '' : 's'}`;
    } else {
      counts.textContent = `${grammarCount} grammar`;
    }
    this.barEl.append(dot, counts);

    const stats = computeReadabilityStats(editorText);
    if (stats.words >= 8) {
      const clarity = document.createElement('span');
      clarity.className = 'ag-clarity-tag ag-std-ctrl';
      const tonePart =
        settings.showToneRadar && stats.tone !== 'Neutral' ? ` · ${stats.tone}` : '';
      const cadencePart =
        settings.showToneRadar && stats.sentences >= 3 && stats.cadenceLabel === 'Uniform / AI-Like'
          ? ` · Uniform (${stats.burstinessScore})`
          : '';
      clarity.textContent = `${stats.words}w · ${stats.clarityLabel}${tonePart}${cadencePart}`;
      const echoNote =
        stats.wordEchoes.length > 0
          ? ` · echoes: ${stats.wordEchoes.map((e) => `${e.word}(${e.count}x)`).join(', ')}`
          : '';
      const cadenceNote =
        stats.sentences >= 3
          ? ` · Cadence: ${stats.cadenceLabel} (Burstiness ${stats.burstinessScore}/100, σ=${stats.sentenceLengthStdDev}w)`
          : '';
      clarity.title = `${stats.words} words · ${stats.sentences} sentences · Grade ${stats.gradeLevel} (${stats.clarityLabel}) · Tone: ${stats.tone}${cadenceNote} · Glue: ${stats.glueIndexPct}% · ${stats.readingTimeLabel}${stats.passiveVoiceCount > 0 ? ` · ${stats.passiveVoiceCount} passive` : ''}${echoNote}`;
      this.barEl.appendChild(clarity);
    }

    // Honest live active engine badge
    const engineTag = document.createElement('span');
    if (settings.examSafeMode) {
      engineTag.className = 'ag-engine-tag ollama ag-std-ctrl';
      engineTag.textContent = 'Exam-Safe';
      engineTag.title = 'Academic Exam-Safe Lock: Tier 0 deterministic rules only · 0 generative AI · 0 B WAN';
    } else if (settings.ai.provider === 'chrome_builtin') {
      engineTag.className = 'ag-engine-tag neural ag-std-ctrl';
      engineTag.textContent = 'Gemini Nano';
      engineTag.title = 'Chrome Built-In On-Device AI (Gemini Nano)';
    } else if (settings.ai.provider === 'local_browser') {
      const st = options.localStatus;
      engineTag.className = 'ag-engine-tag neural ag-std-ctrl';
      if (st?.state === 'ready' && st.device === 'webgpu') {
        engineTag.textContent = 'WebGPU';
      } else if (st?.state === 'ready' && st.device === 'wasm') {
        engineTag.textContent = 'WASM AI';
      } else {
        engineTag.textContent = 'Local AI';
      }
      engineTag.title = st?.message || `Built-In Browser Neural (${settings.ai.model})`;
    } else if (configuredHttpAvailable && settings.ai.isLocalLoopback) {
      engineTag.className = 'ag-engine-tag ollama ag-std-ctrl';
      engineTag.textContent =
        settings.ai.provider === 'llama_cpp'
          ? 'llama.cpp'
          : settings.ai.provider === 'lm_studio'
            ? 'LM Studio'
            : settings.ai.provider === 'ollama'
              ? 'Ollama'
              : 'Local API';
      engineTag.title = `Local Loopback AI (${settings.ai.model}) · 0 B WAN`;
    } else if (configuredHttpAvailable) {
      engineTag.className = 'ag-engine-tag cloud ag-std-ctrl';
      engineTag.textContent =
        settings.ai.provider === 'openai_compatible'
          ? 'API'
          : settings.ai.provider === 'gemini'
            ? 'Gemini'
            : settings.ai.provider === 'anthropic'
              ? 'Claude'
              : settings.ai.provider;
      engineTag.title = `Configured AI (${settings.ai.model})`;
    } else if (systemOneAvailable) {
      engineTag.className = 'ag-engine-tag ollama ag-std-ctrl';
      engineTag.textContent = 'System-1';
      engineTag.title = `System-1 Decision Router (${settings.systemOne.model})`;
    } else {
      engineTag.className = 'ag-engine-tag ag-std-ctrl';
      engineTag.textContent = 'Harper';
      engineTag.title = '100% Offline Harper WASM + Context Rules';
    }
    this.barEl.appendChild(engineTag);

    if (spellingCount > 0) {
      const fixSpellingBtn = document.createElement('button');
      fixSpellingBtn.className = 'ag-btn spelling ag-std-ctrl ag-primary-ctrl';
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
      fixSafeBtn.className = 'ag-btn primary ag-std-ctrl ag-primary-ctrl';
      fixSafeBtn.textContent = `Fix Safe (${safeCount})`;
      fixSafeBtn.title = 'Fix all high-confidence spelling & grammar errors (Alt+Shift+F)';
      fixSafeBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.closePopover();
        this.callbacks.onBulkFix('safe');
      });
      this.barEl.appendChild(fixSafeBtn);
    } else if (spellingCount === 0 && safeCount === 0 && issues.length > 0) {
      const reviewBtn = document.createElement('button');
      reviewBtn.className = 'ag-btn ag-std-ctrl ag-primary-ctrl ag-review-btn';
      reviewBtn.textContent = `Review (${issues.length})`;
      reviewBtn.title = 'Step through underlined suggestions one by one';
      reviewBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.focusNextIssue();
      });
      this.barEl.appendChild(reviewBtn);
    }

    const modeBtn = document.createElement('button');
    modeBtn.className = `ag-btn ag-secondary-ctrl ag-std-ctrl ${settings.mode === 'tutor' ? 'mode-tutor' : ''}`;
    modeBtn.textContent = settings.mode === 'tutor' ? 'Tutor' : 'Fast';
    modeBtn.title = 'Switch between Fast Mode (hover fixes) and Tutor Mode (grammar lessons) (Alt+Shift+M)';
    modeBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onToggleMode(settings.mode === 'tutor' ? 'fast' : 'tutor');
    });
    this.barEl.appendChild(modeBtn);

    if (settings.enabledLanguages && settings.enabledLanguages.length > 0 && this.callbacks.onChangeLanguage) {
      const cycle: SiteLanguagePreference[] = ['auto', 'en', ...settings.enabledLanguages];
      const currentLang: SiteLanguagePreference = options.activeLanguage ?? 'auto';
      const langBtn = document.createElement('button');
      langBtn.className = 'ag-btn ag-secondary-ctrl ag-std-ctrl';
      langBtn.textContent = currentLang.toUpperCase();
      langBtn.title = `Language for this site (${currentLang.toUpperCase()}) — click to switch (${cycle.map((c) => c.toUpperCase()).join(' → ')})`;
      langBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const idx = cycle.indexOf(currentLang);
        const nextLang = cycle[(idx + 1) % cycle.length];
        this.callbacks.onChangeLanguage?.(nextLang);
      });
      this.barEl.appendChild(langBtn);
    }

    if (aiAvailable || systemOneAvailable) {
      const smartBtn = document.createElement('button');
      smartBtn.className = 'ag-btn ai ag-secondary-ctrl ag-std-ctrl';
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

    if (!settings.examSafeMode) {
      const aiBtn = document.createElement('button');
      aiBtn.className = 'ag-btn ai ag-secondary-ctrl ag-std-ctrl';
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
    }

    const gearBtn = document.createElement('button');
    gearBtn.className = 'ag-btn ag-secondary-ctrl ag-std-ctrl';
    gearBtn.innerHTML =
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
    gearBtn.title = 'Open AIM Grammar Settings, Themes & AI';
    gearBtn.style.padding = '5px 7px';
    gearBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.closePopover();
      this.closeAiMenu();
      this.closePowerMenu();
      this.callbacks.onOpenSettings('appearance');
    });
    this.barEl.appendChild(gearBtn);

    this.barShellEl.style.display = 'inline-flex';
    this.barEl.style.display = 'flex';
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    const anchorCtx = resolveAnchorContext(editor, viewport);
    this.lastAnchorContext = anchorCtx;
    if (!this.draggingBar) {
      const barRect = this.barEl.getBoundingClientRect();
      const { top, left, resolvedPlacement } = computeFloatingBarCoords(
        anchorCtx.editorRect,
        barRect,
        viewport,
        activeMode,
        {
          composerRect: anchorCtx.composerRect,
          hasBottomObstruction: anchorCtx.hasBottomObstruction,
        },
      );
      this.barShellEl.style.top = `${top}px`;
      const isLeftAligned =
        resolvedPlacement === 'above_left' ||
        resolvedPlacement === 'bottom_left' ||
        resolvedPlacement === 'corner_bl';
      this.barEl.setAttribute('data-anchor-side', isLeftAligned ? 'left' : 'right');
      if (isLeftAligned) {
        this.barShellEl.style.left = `${left}px`;
        this.barShellEl.style.right = 'auto';
        this.barEl.style.transformOrigin = 'left center';
      } else {
        const rightOffset = Math.max(8, viewport.width - (left + barRect.width));
        this.barShellEl.style.right = `${rightOffset}px`;
        this.barShellEl.style.left = 'auto';
        this.barEl.style.transformOrigin = 'right center';
      }
    }

    const editingPopoverForm = this.popoverPinned && (this.customFixOpen || this.reportIssueOpen);
    if (
      !editingPopoverForm &&
      this.activeIssue &&
      !issues.some((i) => i.id === this.activeIssue?.id)
    ) {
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
    this.activePopoverAnchor = anchor;
    this.showLessonInFastMode = settings.mode === 'tutor';
    this.aiExplanation = null;
    this.aiExplainLoading = false;
    this.aiExplainError = '';
    this.advisoryFixResult = null;
    this.advisoryFixLoading = false;
    this.advisoryFixError = '';
    this.customFixOpen = false;
    this.customFixDraft = '';
    this.reportIssueOpen = false;
    this.reportExpectedDraft = '';
    this.reportNoteDraft = '';
    this.reportSubmitting = false;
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
      issue.suggestions.forEach((sug, sugIdx) => {
        const chip = document.createElement('button');
        chip.className = 'ag-chip';
        chip.textContent = sug.label || '(remove)';
        chip.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.closePopover();
          this.callbacks.onApplySuggestion(issue, sug, sugIdx);
        });
        chips.appendChild(chip);
      });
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
          !settings.examSafeMode &&
          settings.ai.capabilities.simplify &&
          (settings.ai.provider === 'local_browser'
            ? !settings.offlineOnly || this.lastOptions.localStatus?.state === 'ready'
            : !settings.offlineOnly || Boolean(settings.ai.isLocalLoopback));

        const fixBtn = document.createElement('button');
        fixBtn.className = 'ag-chip';
        fixBtn.disabled = this.advisoryFixLoading || settings.examSafeMode;
        fixBtn.textContent = this.advisoryFixLoading
          ? 'Generating fix…'
          : settings.examSafeMode
            ? '🎓 Exam-Safe Lock active (AI fixes disabled)'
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
          if (this.advisoryFixLoading || settings.examSafeMode) return;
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

    // Active-Learning & Issue Reporting Controls (#76, #84)
    const cleanProblem = issue.problemText.trim();
    const canTeachWord =
      issue.category === 'spelling' &&
      cleanProblem.length > 0 &&
      cleanProblem.length <= 48 &&
      !cleanProblem.includes('\n');

    const learnRow = document.createElement('div');
    learnRow.className = 'ag-active-learn-row';

    if (canTeachWord) {
      const wrongBtn = document.createElement('button');
      wrongBtn.className = 'ag-learn-btn';
      wrongBtn.textContent = this.customFixOpen ? 'Cancel custom fix' : '✎ Wrong / Type my own fix';
      wrongBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.popoverPinned = true;
        this.customFixOpen = !this.customFixOpen;
        if (this.customFixOpen) this.reportIssueOpen = false;
        this.renderPopoverContent(issue, anchor, settings);
      });
      learnRow.appendChild(wrongBtn);

      const keepBtn = document.createElement('button');
      keepBtn.className = 'ag-learn-btn';
      keepBtn.textContent = '✓ Keep my word';
      keepBtn.title = 'Save this word to your local Personal Dictionary so it is never flagged again';
      keepBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.closePopover();
        this.callbacks.onAddToDictionary(cleanProblem, issue);
      });
      learnRow.appendChild(keepBtn);
    }

    if (this.callbacks.onSaveIssueReport) {
      const reportBtn = document.createElement('button');
      reportBtn.className = 'ag-learn-btn report';
      reportBtn.textContent = this.reportIssueOpen ? 'Cancel report' : '⚑ Report Issue';
      reportBtn.title =
        'Log a wrong span, bad suggestion, or false positive locally (0 B WAN) to export or share for fixing';
      reportBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.popoverPinned = true;
        this.reportIssueOpen = !this.reportIssueOpen;
        if (this.reportIssueOpen) this.customFixOpen = false;
        this.renderPopoverContent(issue, anchor, settings);
      });
      learnRow.appendChild(reportBtn);
    }

    if (learnRow.childElementCount > 0) {
      this.popoverEl.appendChild(learnRow);
    }

    if (canTeachWord && this.customFixOpen) {
      const box = document.createElement('div');
      box.className = 'ag-custom-fix-box';

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'ag-custom-fix-input';
      input.placeholder = `Replace "${cleanProblem}" with…`;
      input.value = this.customFixDraft;
      this.shieldPopoverInput(input);
      input.addEventListener('input', () => {
        this.customFixDraft = input.value;
      });

      const submitFix = () => {
        const val = input.value.trim();
        if (!val) return;
        this.closePopover();
        if (this.callbacks.onSavePersonalFix) {
          this.callbacks.onSavePersonalFix(issue, val);
        } else {
          this.callbacks.onApplySuggestion(issue, {
            kind: 'replace',
            replacementText: val,
            label: val,
          });
        }
      };

      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          submitFix();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this.customFixOpen = false;
          this.renderPopoverContent(issue, anchor, settings);
        }
      });

      const saveBtn = document.createElement('button');
      saveBtn.className = 'ag-chip';
      saveBtn.textContent = 'Save';
      saveBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        submitFix();
      });

      box.append(input, saveBtn);
      this.popoverEl.appendChild(box);
      window.setTimeout(() => input.focus({ preventScroll: true }), 0);
    }

    if (this.reportIssueOpen && this.callbacks.onSaveIssueReport) {
      const box = document.createElement('div');
      box.className = 'ag-report-box';

      const expInput = document.createElement('input');
      expInput.type = 'text';
      expInput.className = 'ag-custom-fix-input';
      expInput.placeholder = 'Expected fix / what you meant (optional)';
      expInput.value = this.reportExpectedDraft;
      this.shieldPopoverInput(expInput);
      expInput.addEventListener('input', () => {
        this.reportExpectedDraft = expInput.value;
      });

      const noteArea = document.createElement('textarea');
      noteArea.className = 'ag-report-textarea';
      noteArea.rows = 2;
      noteArea.placeholder = "What went wrong? (e.g. typed it';s, only flagged s)";
      noteArea.value = this.reportNoteDraft;
      this.shieldPopoverInput(noteArea);
      noteArea.addEventListener('input', () => {
        this.reportNoteDraft = noteArea.value;
      });

      const submitReport = async () => {
        if (this.reportSubmitting) return;
        this.reportSubmitting = true;
        this.renderPopoverContent(issue, anchor, settings);
        try {
          await this.callbacks.onSaveIssueReport?.(
            issue,
            this.reportExpectedDraft.trim(),
            this.reportNoteDraft.trim(),
          );
          this.closePopover();
        } finally {
          this.reportSubmitting = false;
        }
      };

      const onKey = (e: KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          void submitReport();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this.reportIssueOpen = false;
          this.renderPopoverContent(issue, anchor, settings);
        }
      };
      expInput.addEventListener('keydown', onKey);
      noteArea.addEventListener('keydown', onKey);

      const actionsRow = document.createElement('div');
      actionsRow.className = 'ag-report-actions';
      const hint = document.createElement('span');
      hint.className = 'ag-report-hint';
      hint.textContent = '0 B automatic · Save locally or open a GitHub ticket';

      const btnGroup = document.createElement('div');
      btnGroup.style.display = 'inline-flex';
      btnGroup.style.gap = '6px';
      btnGroup.style.flexWrap = 'wrap';

      const submitBtn = document.createElement('button');
      submitBtn.className = 'ag-chip';
      submitBtn.disabled = this.reportSubmitting;
      submitBtn.textContent = this.reportSubmitting ? 'Saving…' : 'Save Report';
      submitBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        void submitReport();
      });

      const portalTicketBtn = document.createElement('button');
      portalTicketBtn.className = 'ag-chip ag-chip-portal';
      portalTicketBtn.title = 'Submit anonymously via AIM Grammar Ticket Portal (no GitHub account needed)';
      portalTicketBtn.textContent = 'Submit Ticket (No GitHub)';
      portalTicketBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const exp = this.reportExpectedDraft.trim();
        const note = this.reportNoteDraft.trim();
        const title = `${issue.ruleId}: "${issue.problemText}"${exp ? ` -> "${exp}"` : ''}`;
        const sugg = issue.suggestions.map((s) => s.label).slice(0, 5).join(', ') || '(none)';
        const params = new URLSearchParams({
          category: 'false_positive',
          title,
          flagged: issue.problemText,
          rule: issue.ruleId,
          suggestions: sugg,
          ...(exp ? { expected: exp } : {}),
          details: note || `Flagged "${issue.problemText}" under rule ${issue.ruleId}.`,
        });
        window.open(
          `https://aim-grammar-tickets.aim-ecosystem.workers.dev/?${params.toString()}`,
          '_blank',
          'noopener,noreferrer',
        );
        this.closePopover();
      });

      const ghTicketBtn = document.createElement('button');
      ghTicketBtn.className = 'ag-chip ag-chip-github';
      ghTicketBtn.title = 'Open a pre-filled GitHub issue in a new tab (review before submitting)';
      ghTicketBtn.textContent = 'Open GitHub Ticket';
      ghTicketBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const scrubMentions = (raw: string): string =>
          String(raw ?? '')
            .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
            .replace(/(^|[^A-Za-z0-9_])@([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?)/g, '$1@\u200B$2')
            .replace(/\b([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)\b/g, '$1/\u200B$2#\u200B$3');
        const formatCodeSpan = (raw: string): string => {
          const cleaned = scrubMentions(raw).replace(/[\r\n]+/g, ' ').trim();
          if (!cleaned) return '';
          let maxRun = 0;
          for (const m of cleaned.matchAll(/`+/g)) {
            if (m[0].length > maxRun) maxRun = m[0].length;
          }
          const fence = '`'.repeat(maxRun + 1);
          const pad = cleaned.startsWith('`') || cleaned.endsWith('`') ? ' ' : '';
          return `${fence}${pad}${cleaned}${pad}${fence}`;
        };
        const exp = this.reportExpectedDraft.trim();
        const note = scrubMentions(this.reportNoteDraft).replace(/[\r\n]+/g, ' ').trim();
        const title = scrubMentions(
          `[Report] ${issue.ruleId}: "${issue.problemText}"${exp ? ` -> "${exp}"` : ''}`,
        )
          .replace(/[\r\n]+/g, ' ')
          .trim();
        const sugg =
          issue.suggestions
            .map((s) => scrubMentions(s.label).replace(/[\r\n]+/g, ' ').trim())
            .filter(Boolean)
            .slice(0, 5)
            .join(', ') || '(none)';
        const flaggedSpan = formatCodeSpan(issue.problemText);
        const ruleSpan = formatCodeSpan(issue.ruleId);
        const expectedSpan = formatCodeSpan(exp);
        const bodyLines = [
          '### AIM Grammar Issue Report',
          '',
          ...(flaggedSpan ? [`- **Flagged Text:** ${flaggedSpan}`] : []),
          ...(ruleSpan ? [`- **Rule:** ${ruleSpan} (${issue.category})`] : []),
          `- **Suggestions Shown:** ${sugg}`,
          ...(expectedSpan ? [`- **Expected Fix:** ${expectedSpan}`] : []),
          ...(note ? [`- **Notes:** ${note}`] : []),
          '',
          '> _Please review this report and remove any private details before clicking **Submit new issue**._',
        ];
        const url = `https://github.com/BrianV1981/aim-grammar/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(bodyLines.join('\n'))}`;
        window.open(url, '_blank', 'noopener,noreferrer');
        this.closePopover();
      });

      btnGroup.append(submitBtn, portalTicketBtn, ghTicketBtn);
      actionsRow.append(hint, btnGroup);
      box.append(expInput, noteArea, actionsRow);
      this.popoverEl.appendChild(box);
      window.setTimeout(() => noteArea.focus({ preventScroll: true }), 0);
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
      } else if (
        !settings.examSafeMode &&
        settings.ai.capabilities.explain &&
        (settings.ai.provider === 'local_browser'
          ? !settings.offlineOnly || this.lastOptions.localStatus?.state === 'ready'
          : !settings.offlineOnly || Boolean(settings.ai.isLocalLoopback))
      ) {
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
        this.callbacks.onAddToDictionary(issue.problemText.trim(), issue);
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

  /**
   * Opens (or cycles to the next) pinned suggestion popover for remaining underlined issues (#139),
   * ensuring users always have a 1-click button path when only review-required suggestions remain.
   */
  focusNextIssue(): boolean {
    const editor = this.lastEditor;
    const issues = this.lastIssues;
    const settings = this.lastSettings;
    if (!editor || !editor.isConnected || !settings || issues.length === 0) {
      return false;
    }
    const currentIdx = this.activeIssue
      ? issues.findIndex((i) => i.id === this.activeIssue?.id)
      : -1;
    const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % issues.length : 0;
    const targetIssue = issues[nextIdx];
    const [rects] = getAllSpanClientRects(editor, [targetIssue.span]);
    const fallbackRect = this.barEl.getBoundingClientRect();
    const anchorRect =
      rects && rects.length > 0 && rects[0].width > 0
        ? rects[0]
        : {
            top: fallbackRect.top,
            left: fallbackRect.left,
            width: Math.max(24, fallbackRect.width),
            height: Math.max(18, fallbackRect.height),
          };
    this.popoverPinned = true;
    this.openPopover(targetIssue, anchorRect, settings);
    return true;
  }

  private openAiMenu(settings: ContentScriptSettings): void {
    this.closePopover();
    this.aiMenuOpen = true;
    this.barEl.setAttribute('data-menu-open', 'true');
    this.aiMenuEl.innerHTML = '';

    // 1-click Smart Fix All always available at top of ✨ menu (runs deterministic Stage-1 anchor
    // fixes offline immediately + optional Stage-2 AI when cached/configured, Alt+Shift+A) (#139).
    const smartFixBtn = document.createElement('button');
    smartFixBtn.className = 'ag-ai-item ag-ai-smart-fix';
    smartFixBtn.disabled = this.aiRewriteBusy;
    const sfTitle = document.createTextNode('✨ Smart Fix All (Alt+Shift+A)');
    const sfSub = document.createElement('small');
    sfSub.textContent = 'Fixes all safe typos & grammar in 1 click';
    smartFixBtn.append(sfTitle, sfSub);
    smartFixBtn.addEventListener('mousedown', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.aiRewriteBusy) return;
      this.closeAiMenu();
      this.setBusy(true);
      try {
        await this.callbacks.onSmartFix();
      } finally {
        this.setBusy(false);
      }
    });
    this.aiMenuEl.appendChild(smartFixBtn);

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

  showToast(
    message: string,
    options?: { canUndo?: boolean; applied?: AppliedFix[]; copyText?: string; copyLabel?: string },
  ): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastHasUndo = Boolean(options?.canUndo);

    this.toastEl.innerHTML = '';
    const row = document.createElement('div');
    row.className = 'ag-toast-row';

    const label = document.createElement('span');
    label.textContent = message;
    label.style.flex = '1';
    row.appendChild(label);

    if (options?.copyText) {
      const copyBtn = document.createElement('button');
      copyBtn.className = 'ag-btn primary';
      copyBtn.textContent = options.copyLabel || 'Copy MD';
      copyBtn.addEventListener('click', () => {
        navigator.clipboard?.writeText(options.copyText!).then(
          () => {
            copyBtn.textContent = 'Copied ✓';
          },
          () => {
            copyBtn.textContent = 'Copy in Settings';
          },
        );
      });
      row.appendChild(copyBtn);
    }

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
      this.toastHasUndo = false;
      this.toastEl.style.display = 'none';
    }, 6500);
  }
}

/**
 * Verifies that an active editor is connected, non-collapsed, intersecting the visible
 * viewport, and not hidden by CSS display/visibility/opacity on itself or an ancestor (#90, #91).
 */
export function isEditorVisuallyAccessible(
  editor: EditableElement | null,
  precomputedRect?: DOMRect,
): boolean {
  if (!editor || !editor.isConnected) return false;
  const rect = precomputedRect ?? editor.getBoundingClientRect();
  if (rect.width < 40 || rect.height < 18) return false;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const right = Number.isFinite(rect.right) ? rect.right : rect.left + rect.width;
  const bottom = Number.isFinite(rect.bottom) ? rect.bottom : rect.top + rect.height;
  if (bottom <= 0 || rect.top >= vh || right <= 0 || rect.left >= vw) {
    return false;
  }

  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    let cur: Element | null = editor;
    let depth = 0;
    while (cur && depth < 24) {
      const style = window.getComputedStyle(cur);
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        style.visibility === 'collapse'
      ) {
        return false;
      }
      if (style.opacity !== '') {
        const op = Number.parseFloat(style.opacity);
        if (Number.isFinite(op) && op <= 0) {
          return false;
        }
      }
      if (cur.parentElement) {
        cur = cur.parentElement;
      } else {
        const root = cur.getRootNode?.();
        cur = root instanceof ShadowRoot ? root.host : null;
      }
      depth++;
    }
  }

  return true;
}
