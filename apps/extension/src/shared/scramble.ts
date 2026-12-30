export const SCRAMBLE_CHARS = '01ABCDEF/>_#$%&*+=?AIM';
export const MATRIX_SCRAMBLE_TICK_MS = 22;
export const MATRIX_SCRAMBLE_STEP = 0.62;

export const STANDALONE_SELECTOR =
  'button, a.coffee-cta-btn, a.bracket-link-btn, a.subbar-util-btn';

export const EXCLUDED_CONTAINER_SELECTORS = [
  '[data-scramble-manual="1"]',
  '.theme-option-card',
  '.theme-dot-btn',
  '.drill-opt',
  '.chip',
  '.settings-rail-hit',
  '.search-clear-btn',
];

const SKIP_CHILD_CLASSES = ['theme-card-active-tag', 'pulse-led', 'kbd'];

interface TextNodeEntry {
  node: Text;
  original: string;
  lastWritten: string;
}

function prefersReducedMotion(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}

/**
 * Computes one Matrix Character Scramble frame for `text` with `doneChars` locked from the left.
 */
export function computeScrambleFrame(text: string, doneChars: number): string {
  if (!text) return '';
  let out = '';
  for (let idx = 0; idx < text.length; idx += 1) {
    const ch = text[idx];
    if (ch === ' ' || ch === '\n' || ch === '\t' || idx < doneChars) {
      out += ch;
    } else {
      out += SCRAMBLE_CHARS[(idx * 11 + doneChars * 5) % SCRAMBLE_CHARS.length];
    }
  }
  return out;
}

export function isStandaloneScrambleCandidate(el: Element | null): boolean {
  if (!el || typeof el.closest !== 'function') return false;
  if ('disabled' in el && Boolean((el as HTMLButtonElement).disabled)) return false;
  return !EXCLUDED_CONTAINER_SELECTORS.some((sel) => el.closest(sel));
}

export function collectScrambleEntries(rootEl: Element): TextNodeEntry[] {
  const entries: TextNodeEntry[] = [];
  const walk = (node: Node | null): void => {
    if (!node) return;
    if (node.nodeType === Node.TEXT_NODE) {
      const textNode = node as Text;
      const val = textNode.nodeValue || '';
      if (val.trim()) {
        entries.push({ node: textNode, original: val, lastWritten: val });
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const elem = node as Element;
    const tag = elem.tagName ? elem.tagName.toLowerCase() : '';
    if (tag === 'svg' || SKIP_CHILD_CLASSES.some((cls) => elem.classList?.contains(cls))) {
      return;
    }
    for (let i = 0; i < elem.childNodes.length; i += 1) {
      walk(elem.childNodes[i]);
    }
  };
  walk(rootEl);
  const combined = entries.map((e) => e.original).join('').trim();
  if (combined.length < 2 || combined.length > 44 || !/[A-Za-z0-9]{2}/.test(combined)) {
    return [];
  }
  return entries;
}

/**
 * Attaches explicit Matrix Character Scramble hover behavior to a specific element
 * (such as the "Don't rent a seat." slogan, AIMGRAMMAR brand wordmark, or Color Scheme card titles).
 * Optional `triggerEl` allows hovering a parent card while scrambling only its title span.
 */
export function attachElementScramble(
  el: HTMLElement | null,
  triggerEl?: HTMLElement | null,
): () => void {
  if (!el) return () => {};
  const trigger = triggerEl ?? el;
  let timer: ReturnType<typeof setInterval> | null = null;
  let activeEntries: TextNodeEntry[] = [];

  const restore = (): void => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    for (const entry of activeEntries) {
      if (entry.node.isConnected && entry.node.nodeValue === entry.lastWritten) {
        entry.node.nodeValue = entry.original;
      }
    }
    activeEntries = [];
  };

  const onEnter = (): void => {
    if (prefersReducedMotion()) return;
    restore();
    const entries = collectScrambleEntries(el);
    if (!entries.length) return;
    const fullOriginal = entries.map((e) => e.original).join('');
    const totalLen = fullOriginal.length;
    activeEntries = entries;

    let step = 0;
    timer = setInterval(() => {
      step += MATRIX_SCRAMBLE_STEP;
      const done = Math.floor(step);
      if (done >= totalLen) {
        for (const entry of activeEntries) {
          if (entry.node.isConnected) entry.node.nodeValue = entry.original;
        }
        if (timer !== null) clearInterval(timer);
        timer = null;
        return;
      }
      const frame = computeScrambleFrame(fullOriginal, done);
      let offset = 0;
      for (const entry of activeEntries) {
        const len = entry.original.length;
        const slice = frame.slice(offset, offset + len);
        offset += len;
        entry.node.nodeValue = slice;
        entry.lastWritten = slice;
      }
    }, MATRIX_SCRAMBLE_TICK_MS);
  };

  const onLeave = (): void => {
    restore();
  };

  trigger.addEventListener('mouseenter', onEnter);
  trigger.addEventListener('mouseleave', onLeave);
  return () => {
    trigger.removeEventListener('mouseenter', onEnter);
    trigger.removeEventListener('mouseleave', onLeave);
    restore();
  };
}

/**
 * Attaches delegated Matrix Character Scramble hover behavior to standalone UI buttons & links.
 */
export function attachGlobalStandaloneButtonScrambles(doc: Document): () => void {
  if (!doc) return () => {};
  let activeBtn: Element | null = null;
  let activeEntries: TextNodeEntry[] = [];
  let timer: ReturnType<typeof setInterval> | null = null;

  const cleanupActive = (): void => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    for (const entry of activeEntries) {
      if (entry.node.isConnected && entry.node.nodeValue === entry.lastWritten) {
        entry.node.nodeValue = entry.original;
      }
    }
    activeEntries = [];
    activeBtn = null;
  };

  const startForButton = (btn: Element): void => {
    if (prefersReducedMotion()) return;
    cleanupActive();
    const entries = collectScrambleEntries(btn);
    if (!entries.length) return;
    const fullOriginal = entries.map((e) => e.original).join('');
    const totalLen = fullOriginal.length;
    activeBtn = btn;
    activeEntries = entries;

    let step = 0;
    timer = setInterval(() => {
      step += MATRIX_SCRAMBLE_STEP;
      const done = Math.floor(step);

      for (const entry of activeEntries) {
        if (
          !entry.node.isConnected ||
          (entry.node.nodeValue !== entry.lastWritten && entry.node.nodeValue !== entry.original)
        ) {
          if (timer !== null) clearInterval(timer);
          timer = null;
          activeEntries = [];
          activeBtn = null;
          return;
        }
      }

      if (done >= totalLen) {
        for (const entry of activeEntries) {
          if (entry.node.isConnected) entry.node.nodeValue = entry.original;
        }
        if (timer !== null) clearInterval(timer);
        timer = null;
        return;
      }

      const frame = computeScrambleFrame(fullOriginal, done);
      let offset = 0;
      for (const entry of activeEntries) {
        const len = entry.original.length;
        const slice = frame.slice(offset, offset + len);
        offset += len;
        entry.node.nodeValue = slice;
        entry.lastWritten = slice;
      }
    }, MATRIX_SCRAMBLE_TICK_MS);
  };

  const onMouseOver = (ev: MouseEvent): void => {
    const rawTarget = ev.target as Element | null;
    const target =
      rawTarget && typeof rawTarget.closest === 'function'
        ? rawTarget.closest(STANDALONE_SELECTOR)
        : null;
    if (!target || target === activeBtn) return;
    if (!isStandaloneScrambleCandidate(target)) {
      cleanupActive();
      return;
    }
    startForButton(target);
  };

  const onMouseOut = (ev: MouseEvent): void => {
    if (!activeBtn) return;
    const related = ev.relatedTarget as Node | null;
    if (related && activeBtn.contains(related)) return;
    cleanupActive();
  };

  doc.addEventListener('mouseover', onMouseOver, true);
  doc.addEventListener('mouseout', onMouseOut, true);
  return () => {
    doc.removeEventListener('mouseover', onMouseOver, true);
    doc.removeEventListener('mouseout', onMouseOut, true);
    cleanupActive();
  };
}
