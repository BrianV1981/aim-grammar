import {
  formatReadingCompanionEraNote,
  isEraIncludedInReadingCompanion,
  isReadingCompanionPageEnabled,
  isTierIncludedInReadingCompanion,
  resolveSiteEnglishProfile,
  type CompiledReadingCompanionGlossary,
  type ContentScriptSettings,
  type EnglishEra,
  type HistoricalGlossaryEntry,
  type ReadingCompanionDensity,
} from '@aim-grammar/core';

export const READING_COMPANION_HIGHLIGHT_NAME = 'aim-reading-companion';
export const MAX_PAGE_READING_COMPANION_HIGHLIGHTS = 600;
/** Per-slice idle budget strictly <50 ms (`Guardrail 4.3`) — yields both between and inside large text nodes. */
export const IDLE_SLICE_BUDGET_MS = 10;

const SKIP_ELEMENT_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEMPLATE',
  'CODE',
  'PRE',
  'KBD',
  'SAMP',
  'VAR',
  'SVG',
  'MATH',
  'CANVAS',
  'TEXTAREA',
  'INPUT',
  'SELECT',
  'OPTION',
  'BUTTON',
  'NAV',
  'HEADER',
  'FOOTER',
]);

const PAGE_WORD_RE = /['\u2019][A-Za-z]{2,14}|[A-Za-z]{2,36}(?:['\u2019-][A-Za-z]{1,16})*/g;

export interface PageGlossHit {
  textNode: Text;
  startOffset: number;
  endOffset: number;
  surfaceText: string;
  normalizedWord: string;
  entry: HistoricalGlossaryEntry;
  eraNote: string;
  contextSnippet: string;
}

interface CustomHighlightRegistryLike {
  set(name: string, highlight: unknown): void;
  delete(name: string): boolean;
  has?(name: string): boolean;
}

type IdleDeadlineLike = {
  didTimeout: boolean;
  timeRemaining: () => number;
};

function getHighlightRegistry(): CustomHighlightRegistryLike | null {
  const cssObj = (globalThis as unknown as { CSS?: { highlights?: CustomHighlightRegistryLike } })
    .CSS;
  return cssObj?.highlights ?? null;
}

function getStaticRangeCtor():
  | (new (init: {
      startContainer: Node;
      startOffset: number;
      endContainer: Node;
      endOffset: number;
    }) => AbstractRange)
  | null {
  const ctor = (globalThis as unknown as { StaticRange?: unknown }).StaticRange;
  return typeof ctor === 'function'
    ? (ctor as new (init: {
        startContainer: Node;
        startOffset: number;
        endContainer: Node;
        endOffset: number;
      }) => AbstractRange)
    : null;
}

function getHighlightCtor(): (new (...ranges: AbstractRange[]) => unknown) | null {
  const ctor = (globalThis as unknown as { Highlight?: unknown }).Highlight;
  return typeof ctor === 'function' ? (ctor as new (...ranges: AbstractRange[]) => unknown) : null;
}

function isAllCaps(token: string): boolean {
  const letters = token.replace(/[^A-Za-z]/g, '');
  return letters.length >= 2 && letters === letters.toUpperCase();
}

function extractContextSnippet(fullText: string, start: number, end: number): string {
  const left = Math.max(0, start - 60);
  const right = Math.min(fullText.length, end + 60);
  const prefix = left > 0 ? '…' : '';
  const suffix = right < fullText.length ? '…' : '';
  return `${prefix}${fullText.slice(left, right).replace(/\s+/g, ' ').trim()}${suffix}`;
}

export interface ReadingCompanionPageHighlighterCallbacks {
  loadGlossary: () => Promise<CompiledReadingCompanionGlossary | null>;
  onOpenGloss: (
    hit: PageGlossHit,
    anchorRect: { top: number; left: number; width: number; height: number },
    pinned: boolean,
  ) => void;
  onCloseUnpinnedGloss: () => void;
  isOverlayEvent: (target: EventTarget | null, path?: EventTarget[]) => boolean;
}

/**
 * Opt-in, off-by-default read-only web-page highlighter for classic literature (`Phase I.5` `#133`).
 *
 * Architectural & Security Invariants (`Guardrail 4`):
 * - Uses `CSS.highlights` + `StaticRange` + `document.adoptedStyleSheets` — **0 DOM mutations**
 *   (never splits or wraps host webpage text nodes in `<span>` or `<mark>` elements).
 * - Automatically disables itself whenever `settings.examSafeMode === true` or `density === 'off'`.
 * - Walks text nodes in `<25 ms` `requestIdleCallback` slices, skipping editable fields,
 *   `<script>`, `<style>`, `<code>`, `<pre>`, and hidden subtrees.
 */
export class ReadingCompanionPageHighlighter {
  private active = false;
  private lastConfigKey = '';
  private idleHandle: number | null = null;
  private idleUsingTimeout = false;
  private hoverTimer: number | null = null;
  private adoptedSheet: CSSStyleSheet | null = null;
  private hitsByNode = new WeakMap<Text, PageGlossHit[]>();
  private totalHighlights = 0;
  private lastSliceMaxMs = 0;
  private listenersAttached = false;

  constructor(private readonly callbacks: ReadingCompanionPageHighlighterCallbacks) {}

  getStats(): { active: boolean; totalHighlights: number; lastSliceMaxMs: number } {
    return {
      active: this.active,
      totalHighlights: this.totalHighlights,
      lastSliceMaxMs: this.lastSliceMaxMs,
    };
  }

  async sync(settings: ContentScriptSettings, hostname: string): Promise<void> {
    const shouldEnable = isReadingCompanionPageEnabled(settings, hostname);
    if (!shouldEnable) {
      this.disable();
      return;
    }

    const registry = getHighlightRegistry();
    const StaticRangeCtor = getStaticRangeCtor();
    const HighlightCtor = getHighlightCtor();
    if (!registry || !StaticRangeCtor || !HighlightCtor || !document.body) {
      this.disable();
      return;
    }

    const resolvedEra = resolveSiteEnglishProfile(hostname, settings).era;
    const configKey = `${hostname}|${settings.readingCompanionDensity}|${resolvedEra}|${location.href}`;
    if (this.active && this.lastConfigKey === configKey) {
      return;
    }

    const glossary = await this.callbacks.loadGlossary();
    // Re-check after async load in case settings changed (e.g. Exam-Safe flipped ON mid-load)
    if (!glossary || !isReadingCompanionPageEnabled(settings, hostname)) {
      this.disable();
      return;
    }

    this.cancelPendingIdle();
    this.active = true;
    this.lastConfigKey = configKey;
    this.ensureAdoptedHighlightStyle();
    this.attachPointerListeners();
    this.startChunkedScan(
      glossary,
      settings.readingCompanionDensity,
      resolvedEra,
      registry,
      StaticRangeCtor,
      HighlightCtor,
    );
  }

  rescan(settings: ContentScriptSettings, hostname: string): void {
    this.lastConfigKey = '';
    void this.sync(settings, hostname);
  }

  disable(): void {
    this.cancelPendingIdle();
    if (this.hoverTimer !== null) {
      clearTimeout(this.hoverTimer);
      this.hoverTimer = null;
    }
    this.active = false;
    this.lastConfigKey = '';
    this.totalHighlights = 0;
    this.hitsByNode = new WeakMap<Text, PageGlossHit[]>();

    const registry = getHighlightRegistry();
    registry?.delete(READING_COMPANION_HIGHLIGHT_NAME);
    this.removeAdoptedHighlightStyle();
    this.detachPointerListeners();
  }

  private ensureAdoptedHighlightStyle(): void {
    if (this.adoptedSheet) return;
    try {
      if (
        typeof CSSStyleSheet !== 'undefined' &&
        Array.isArray(document.adoptedStyleSheets)
      ) {
        const sheet = new CSSStyleSheet();
        if (typeof sheet.replaceSync === 'function') {
          sheet.replaceSync(
            `::highlight(${READING_COMPANION_HIGHLIGHT_NAME}) { text-decoration: underline dotted rgba(56, 189, 248, 0.85); background-color: rgba(56, 189, 248, 0.09); }`,
          );
          document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
          this.adoptedSheet = sheet;
        }
      }
    } catch {
      // Ignore environments without constructable stylesheets; CSS.highlights still registers ranges cleanly
    }
  }

  private removeAdoptedHighlightStyle(): void {
    if (!this.adoptedSheet) return;
    try {
      if (Array.isArray(document.adoptedStyleSheets)) {
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
          (s) => s !== this.adoptedSheet,
        );
      }
    } catch {
      // ignore
    }
    this.adoptedSheet = null;
  }

  private cancelPendingIdle(): void {
    if (this.idleHandle === null) return;
    const w = globalThis as unknown as {
      cancelIdleCallback?: (id: number) => void;
    };
    if (!this.idleUsingTimeout && typeof w.cancelIdleCallback === 'function') {
      w.cancelIdleCallback(this.idleHandle);
    } else {
      clearTimeout(this.idleHandle);
    }
    this.idleHandle = null;
  }

  private scheduleIdleSlice(cb: (deadline: IdleDeadlineLike) => void): void {
    const w = globalThis as unknown as {
      requestIdleCallback?: (
        fn: (deadline: IdleDeadlineLike) => void,
        opts?: { timeout: number },
      ) => number;
    };
    if (typeof w.requestIdleCallback === 'function') {
      this.idleUsingTimeout = false;
      this.idleHandle = w.requestIdleCallback(cb, { timeout: 250 });
    } else {
      this.idleUsingTimeout = true;
      this.idleHandle = setTimeout(() => {
        const t0 = performance.now();
        cb({
          didTimeout: false,
          timeRemaining: () => Math.max(0, IDLE_SLICE_BUDGET_MS - (performance.now() - t0)),
        });
      }, 0) as unknown as number;
    }
  }

  private isElementExcluded(
    el: Element | null,
    visibilityCache: WeakMap<Element, boolean>,
  ): boolean {
    const visited: Element[] = [];
    let cur: Element | null = el;
    let depth = 0;
    while (cur && cur !== document.documentElement && depth < 32) {
      const cached = visibilityCache.get(cur);
      if (cached !== undefined) {
        for (const v of visited) visibilityCache.set(v, cached);
        return cached;
      }
      visited.push(cur);
      let excluded = false;
      if (
        cur.id === 'aim-grammar-root' ||
        SKIP_ELEMENT_TAGS.has(cur.tagName) ||
        cur.hasAttribute('hidden') ||
        cur.getAttribute('aria-hidden') === 'true' ||
        cur.hasAttribute('data-aim-grammar-ignore')
      ) {
        excluded = true;
      } else {
        const ce = cur.getAttribute('contenteditable');
        if (
          (ce !== null && ce.toLowerCase() !== 'false') ||
          cur.getAttribute('role') === 'textbox'
        ) {
          excluded = true;
        } else {
          const inlineStyle = (cur as HTMLElement).style;
          if (
            inlineStyle &&
            (inlineStyle.display === 'none' ||
              inlineStyle.visibility === 'hidden' ||
              inlineStyle.visibility === 'collapse')
          ) {
            excluded = true;
          } else {
            const withCheckVis = cur as Element & {
              checkVisibility?: (opts?: { checkVisibilityCSS?: boolean }) => boolean;
            };
            if (typeof withCheckVis.checkVisibility === 'function') {
              if (!withCheckVis.checkVisibility({ checkVisibilityCSS: true })) {
                excluded = true;
              }
            }
          }
        }
      }
      if (excluded) {
        for (const v of visited) visibilityCache.set(v, true);
        return true;
      }
      cur = cur.parentElement;
      depth++;
    }
    for (const v of visited) visibilityCache.set(v, false);
    return false;
  }

  private startChunkedScan(
    glossary: CompiledReadingCompanionGlossary,
    density: ReadingCompanionDensity,
    era: EnglishEra,
    registry: CustomHighlightRegistryLike,
    StaticRangeCtor: new (init: {
      startContainer: Node;
      startOffset: number;
      endContainer: Node;
      endOffset: number;
    }) => AbstractRange,
    HighlightCtor: new (...ranges: AbstractRange[]) => unknown,
  ): void {
    const root = document.body;
    if (!root) return;

    const visibilityCache = new WeakMap<Element, boolean>();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nextHitsByNode = new WeakMap<Text, PageGlossHit[]>();
    const ranges: AbstractRange[] = [];
    let currentNode: Text | null = null;
    let currentText = '';
    let currentOffset = 0;
    let currentNodeHits: PageGlossHit[] | null = null;
    this.lastSliceMaxMs = 0;

    const flushCurrentNodeHits = () => {
      if (currentNode && currentNodeHits && currentNodeHits.length > 0) {
        const existing = nextHitsByNode.get(currentNode);
        nextHitsByNode.set(
          currentNode,
          existing ? [...existing, ...currentNodeHits] : currentNodeHits,
        );
      }
      currentNodeHits = null;
    };

    const yieldToNextIdleSlice = (elapsed: number) => {
      this.lastSliceMaxMs = Math.max(this.lastSliceMaxMs, elapsed);
      flushCurrentNodeHits();
      this.hitsByNode = nextHitsByNode;
      this.totalHighlights = ranges.length;
      if (ranges.length > 0) {
        registry.set(READING_COMPANION_HIGHLIGHT_NAME, new HighlightCtor(...ranges));
      }
      this.scheduleIdleSlice(processSlice);
    };

    const processSlice = (deadline: IdleDeadlineLike) => {
      this.idleHandle = null;
      if (!this.active) return;

      const sliceStart = performance.now();
      let tokensCheckedInSlice = 0;

      while (ranges.length < MAX_PAGE_READING_COMPANION_HIGHLIGHTS) {
        const elapsed = performance.now() - sliceStart;
        if (
          elapsed >= IDLE_SLICE_BUDGET_MS ||
          (!deadline.didTimeout && deadline.timeRemaining() < 2 && elapsed > 4)
        ) {
          yieldToNextIdleSlice(elapsed);
          return;
        }

        if (!currentNode) {
          const nextNode = walker.nextNode() as Text | null;
          if (!nextNode) {
            break;
          }
          const text = nextNode.nodeValue;
          if (!text || text.length < 3 || !/[A-Za-z]/.test(text)) continue;
          if (this.isElementExcluded(nextNode.parentElement, visibilityCache)) continue;
          currentNode = nextNode;
          currentText = text;
          currentOffset = 0;
          currentNodeHits = null;
          const postStyleElapsed = performance.now() - sliceStart;
          if (postStyleElapsed >= IDLE_SLICE_BUDGET_MS) {
            yieldToNextIdleSlice(postStyleElapsed);
            return;
          }
        }

        PAGE_WORD_RE.lastIndex = currentOffset;
        let yieldedMidNode = false;
        let m: RegExpExecArray | null;

        while (
          (m = PAGE_WORD_RE.exec(currentText)) !== null &&
          ranges.length < MAX_PAGE_READING_COMPANION_HIGHLIGHTS
        ) {
          currentOffset = PAGE_WORD_RE.lastIndex;
          tokensCheckedInSlice++;

          const start = m.index;
          let tok = m[0];
          if (
            !(
              (tok.startsWith("'") || tok.startsWith('\u2019')) &&
              start > 0 &&
              /[A-Za-z0-9]/.test(currentText[start - 1])
            )
          ) {
            while ((tok.endsWith("'") || tok.endsWith('\u2019')) && tok.length > 2) {
              tok = tok.slice(0, -1);
            }
            if (tok.length >= 2 && !isAllCaps(tok)) {
              const entry = glossary.lookup(tok);
              if (
                entry &&
                isTierIncludedInReadingCompanion(entry.tier, density) &&
                isEraIncludedInReadingCompanion(entry.era, era)
              ) {
                const end = start + tok.length;
                try {
                  ranges.push(
                    new StaticRangeCtor({
                      startContainer: currentNode,
                      startOffset: start,
                      endContainer: currentNode,
                      endOffset: end,
                    }),
                  );
                  if (!currentNodeHits) currentNodeHits = [];
                  currentNodeHits.push({
                    textNode: currentNode,
                    startOffset: start,
                    endOffset: end,
                    surfaceText: tok,
                    normalizedWord: entry.word,
                    entry,
                    eraNote: formatReadingCompanionEraNote(entry.era, entry.ratio),
                    contextSnippet: extractContextSnippet(currentText, start, end),
                  });
                } catch {
                  // ignore detached range race
                }
              }
            }
          }

          if ((tokensCheckedInSlice & 7) === 0) {
            const innerElapsed = performance.now() - sliceStart;
            if (innerElapsed >= IDLE_SLICE_BUDGET_MS) {
              yieldedMidNode = true;
              yieldToNextIdleSlice(innerElapsed);
              return;
            }
          }
        }

        if (!yieldedMidNode) {
          flushCurrentNodeHits();
          currentNode = null;
          currentText = '';
          currentOffset = 0;
        }
      }

      flushCurrentNodeHits();
      const finalElapsed = performance.now() - sliceStart;
      this.lastSliceMaxMs = Math.max(this.lastSliceMaxMs, finalElapsed);
      this.hitsByNode = nextHitsByNode;
      this.totalHighlights = ranges.length;
      if (ranges.length > 0) {
        registry.set(READING_COMPANION_HIGHLIGHT_NAME, new HighlightCtor(...ranges));
      } else {
        registry.delete(READING_COMPANION_HIGHLIGHT_NAME);
      }
    };

    this.scheduleIdleSlice(processSlice);
  }

  private attachPointerListeners(): void {
    if (this.listenersAttached) return;
    this.listenersAttached = true;
    document.addEventListener('mousemove', this.handleMouseMove, { passive: true });
    document.addEventListener('click', this.handleClick, { passive: true });
  }

  private detachPointerListeners(): void {
    if (!this.listenersAttached) return;
    this.listenersAttached = false;
    document.removeEventListener('mousemove', this.handleMouseMove);
    document.removeEventListener('click', this.handleClick);
  }

  private hitTestPoint(
    clientX: number,
    clientY: number,
  ): { hit: PageGlossHit; rect: { top: number; left: number; width: number; height: number } } | null {
    const docAny = document as Document & {
      caretPositionFromPoint?: (
        x: number,
        y: number,
      ) => { offsetNode: Node | null; offset: number } | null;
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
    };

    let node: Node | null = null;
    let offset = -1;
    if (typeof docAny.caretPositionFromPoint === 'function') {
      const pos = docAny.caretPositionFromPoint(clientX, clientY);
      if (pos) {
        node = pos.offsetNode;
        offset = pos.offset;
      }
    } else if (typeof docAny.caretRangeFromPoint === 'function') {
      const rng = docAny.caretRangeFromPoint(clientX, clientY);
      if (rng) {
        node = rng.startContainer;
        offset = rng.startOffset;
      }
    }

    if (!node || node.nodeType !== Node.TEXT_NODE) return null;
    const textNode = node as Text;
    if (!textNode.isConnected) return null;
    const hits = this.hitsByNode.get(textNode);
    if (!hits || hits.length === 0) return null;

    const matched = hits.find((h) => offset >= h.startOffset && offset <= h.endOffset);
    if (!matched) return null;

    try {
      const measureRange = document.createRange();
      measureRange.setStart(textNode, matched.startOffset);
      measureRange.setEnd(textNode, matched.endOffset);
      const r = measureRange.getBoundingClientRect();
      // Verify pointer actually lies near the word bounding box (caretPositionFromPoint snaps across whitespace!)
      if (
        r.width <= 0 ||
        clientX < r.left - 8 ||
        clientX > r.right + 8 ||
        clientY < r.top - 8 ||
        clientY > r.bottom + 8
      ) {
        return null;
      }
      return {
        hit: matched,
        rect: { top: r.top, left: r.left, width: r.width, height: r.height },
      };
    } catch {
      return null;
    }
  }

  private readonly handleMouseMove = (e: MouseEvent): void => {
    if (!this.active) return;
    const path = typeof e.composedPath === 'function' ? e.composedPath() : undefined;
    if (this.callbacks.isOverlayEvent(e.target, path)) {
      if (this.hoverTimer !== null) {
        clearTimeout(this.hoverTimer);
        this.hoverTimer = null;
      }
      return;
    }

    if (this.hoverTimer !== null) clearTimeout(this.hoverTimer);
    const { clientX, clientY } = e;
    this.hoverTimer = setTimeout(() => {
      this.hoverTimer = null;
      if (!this.active) return;
      const found = this.hitTestPoint(clientX, clientY);
      if (found) {
        this.callbacks.onOpenGloss(found.hit, found.rect, false);
      } else {
        this.callbacks.onCloseUnpinnedGloss();
      }
    }, 150) as unknown as number;
  };

  private readonly handleClick = (e: MouseEvent): void => {
    if (!this.active) return;
    const path = typeof e.composedPath === 'function' ? e.composedPath() : undefined;
    if (this.callbacks.isOverlayEvent(e.target, path)) return;
    // Never hijack hyperlink clicks on classic book tables of contents or footnotes
    if (e.target instanceof Element && e.target.closest('a[href]')) return;

    const found = this.hitTestPoint(e.clientX, e.clientY);
    if (found) {
      this.callbacks.onOpenGloss(found.hit, found.rect, true);
    }
  };
}
