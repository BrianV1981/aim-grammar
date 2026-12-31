import type { AppliedFix, SuggestionActionKind, TextSpan } from '@aim-grammar/core';

export type EditableElement = HTMLTextAreaElement | HTMLInputElement | HTMLElement;

const EXCLUDED_INPUT_TYPES = new Set([
  'password',
  'email',
  'hidden',
  'number',
  'date',
  'datetime-local',
  'month',
  'week',
  'time',
  'url',
  'tel',
  'color',
  'file',
  'range',
  'checkbox',
  'radio',
  'submit',
  'button',
  'reset',
  'search',
]);

const SENSITIVE_AUTOCOMPLETE_PREFIXES = ['cc-', 'current-password', 'new-password', 'one-time-code'];

const COMPACT_UTILITY_ROLES = new Set(['searchbox', 'combobox', 'spinbutton']);
const COMPACT_UTILITY_INPUTMODES = new Set([
  'numeric',
  'decimal',
  'tel',
  'email',
  'url',
  'search',
]);
const COMPACT_UTILITY_HINT_RE =
  /\b(search|filter|query|find|zip|postal|otp|passcode|captcha|coupon|promo|voucher|username|login|handle|phone|ssn|cvv|routing|iban)\b/i;

export const COMPACT_INPUT_MIN_WIDTH_PX = 120;

const BLOCK_TAGS = new Set([
  'DIV',
  'P',
  'LI',
  'BLOCKQUOTE',
  'PRE',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'TR',
]);

const SKIP_ELEMENT_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'TEMPLATE']);

function isContentEditableNode(el: HTMLElement): boolean {
  if (el.isContentEditable) return true;
  const attr = el.getAttribute?.('contenteditable');
  if (attr === '' || attr === 'true' || attr === 'plaintext-only') return true;
  return el.contentEditable === 'true' || el.contentEditable === 'plaintext-only';
}

/**
 * Returns true if `node` is `#aim-grammar-root` or sits anywhere inside its ShadowRoot tree.
 * Note: `Element.prototype.closest()` does NOT cross Shadow DOM boundaries, so walking
 * `getRootNode()` is required to prevent popover inputs from being treated as webpage editors.
 */
export function isInsideAimOverlay(node: EventTarget | null): boolean {
  if (!(node instanceof Node)) return false;
  if (node instanceof HTMLElement && node.closest('#aim-grammar-root')) return true;
  let root: Node = node.getRootNode();
  while (root instanceof ShadowRoot) {
    if (root.host?.id === 'aim-grammar-root') return true;
    root = root.host.getRootNode();
  }
  return false;
}

export function findEditableRoot(node: EventTarget | null): EditableElement | null {
  if (!(node instanceof HTMLElement)) return null;
  if (isInsideAimOverlay(node)) return null;

  if (node instanceof HTMLTextAreaElement) {
    if (node.disabled || node.readOnly || node.dataset.aimGrammarIgnore === 'true') return null;
    return node;
  }

  if (node instanceof HTMLInputElement) {
    const type = (node.type || 'text').toLowerCase();
    const ac = (node.autocomplete || '').toLowerCase();
    if (
      node.disabled ||
      node.readOnly ||
      EXCLUDED_INPUT_TYPES.has(type) ||
      node.dataset.aimGrammarIgnore === 'true' ||
      SENSITIVE_AUTOCOMPLETE_PREFIXES.some((p) => ac.includes(p))
    ) {
      return null;
    }
    return node;
  }

  if (isContentEditableNode(node)) {
    let root: HTMLElement = node;
    while (root.parentElement && isContentEditableNode(root.parentElement)) {
      root = root.parentElement;
    }
    if (root.dataset.aimGrammarIgnore === 'true') return null;
    return root;
  }

  return null;
}

export function isValueInput(el: EditableElement): el is HTMLTextAreaElement | HTMLInputElement {
  return el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement;
}

/**
 * Returns true if `el` is a Draft.js controlled editor (used by X.com/Twitter and legacy Meta surfaces)
 * whose React-owned `<span data-text="true">` tree crashes or duplicates lines on raw DOM mutation.
 */
export function isDraftJsEditor(el: HTMLElement): boolean {
  if (el.classList.contains('public-DraftEditor-content')) return true;
  if (el.closest('.DraftEditor-root, .DraftEditor-editorContainer')) return true;
  return Boolean(
    el.querySelector('[data-contents="true"], [data-block="true"], [data-offset-key], [data-text="true"]'),
  );
}

/**
 * Returns true if `el` is controlled by a virtual-DOM / model-driven rich editor framework
 * (Draft.js, Lexical, Slate, ProseMirror/TipTap, Quill, CKEditor, CodeMirror) where raw DOM
 * mutations (`replaceData`, `deleteContents`, `normalize`, `el.textContent = ...`) desync state.
 */
export function isFrameworkManagedEditor(el: HTMLElement): boolean {
  if (isValueInput(el)) return false;
  if (isDraftJsEditor(el)) return true;
  if (
    el.hasAttribute('data-lexical-editor') ||
    el.hasAttribute('data-slate-editor') ||
    el.classList.contains('ProseMirror') ||
    el.classList.contains('ql-editor') ||
    el.classList.contains('ck-content') ||
    el.classList.contains('cm-content')
  ) {
    return true;
  }
  if (el.closest('.ProseMirror, .ql-container, .ck-editor, .cm-editor')) return true;
  return Boolean(
    el.querySelector('[data-lexical-text="true"], [data-slate-node], [data-slate-string]'),
  );
}

function hasNativeExecCommand(doc: Document): boolean {
  return typeof doc.execCommand === 'function';
}

function yieldForFrameworkReconcile(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        window.setTimeout(resolve, 0);
      });
    } else {
      setTimeout(resolve, 16);
    }
  });
}

/**
 * Returns true when an editable element is a single-line utility input (short form field
 * < 120px wide, search/combobox/filter, or non-prose inputmode) that should stay dormant
 * unless explicitly summoned by the user (Alt+Shift+H).
 */
export function shouldAutoSkipCompactInput(
  el: EditableElement,
  rectOverride?: { width: number; height: number },
): boolean {
  if (!(el instanceof HTMLInputElement)) return false;

  const width = rectOverride ? rectOverride.width : el.getBoundingClientRect().width;
  if (width > 0 && width < COMPACT_INPUT_MIN_WIDTH_PX) {
    return true;
  }

  const role = (el.getAttribute('role') || '').trim().toLowerCase();
  if (COMPACT_UTILITY_ROLES.has(role)) return true;

  const ariaAuto = (el.getAttribute('aria-autocomplete') || '').trim().toLowerCase();
  if (ariaAuto === 'list' || ariaAuto === 'both') return true;

  const inputMode = (el.getAttribute('inputmode') || '').trim().toLowerCase();
  if (COMPACT_UTILITY_INPUTMODES.has(inputMode)) return true;

  const hintText = [
    el.name || '',
    el.id || '',
    el.placeholder || '',
    el.getAttribute('aria-label') || '',
  ]
    .join(' ')
    .replace(/[_-]+/g, ' ');
  if (COMPACT_UTILITY_HINT_RE.test(hintText)) return true;

  return false;
}

export interface TextSegment {
  node: Text;
  start: number;
  end: number;
}

export interface ExtractedEditorContent {
  text: string;
  segments: TextSegment[];
}

function isInterBlockHtmlIndentation(textNode: Text): boolean {
  const value = textNode.data;
  if (!/^[\t \r\n]*\r?\n[\t \r\n]*$/.test(value)) return false;
  const parent = textNode.parentElement;
  if (!parent || parent.tagName === 'PRE') return false;
  const prevEl = textNode.previousElementSibling;
  const nextEl = textNode.nextElementSibling;
  return Boolean(
    (prevEl && BLOCK_TAGS.has(prevEl.tagName)) || (nextEl && BLOCK_TAGS.has(nextEl.tagName)),
  );
}

export function extractContentEditable(root: HTMLElement): ExtractedEditorContent {
  const segments: TextSegment[] = [];
  let text = '';

  function walk(node: Node): void {
    if (node.nodeType === Node.TEXT_NODE) {
      const textNode = node as Text;
      const value = textNode.data;
      if (value.length > 0 && !isInterBlockHtmlIndentation(textNode)) {
        const start = text.length;
        text += value;
        segments.push({ node: textNode, start, end: text.length });
      }
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    if (
      SKIP_ELEMENT_TAGS.has(el.tagName) ||
      el.hidden ||
      el.getAttribute('aria-hidden') === 'true' ||
      el.style.display === 'none'
    ) {
      return;
    }

    if (el.tagName === 'BR') {
      text += '\n';
      return;
    }

    const isBlock = el !== root && BLOCK_TAGS.has(el.tagName);
    if (isBlock && text.length > 0 && !text.endsWith('\n')) {
      text += '\n';
    }

    for (let i = 0; i < el.childNodes.length; i++) {
      walk(el.childNodes[i]);
    }

    if (isBlock && text.length > 0 && !text.endsWith('\n')) {
      text += '\n';
    }
  }

  walk(root);
  return { text, segments };
}

export function getEditorText(el: EditableElement): string {
  if (isValueInput(el)) {
    return el.value;
  }
  return extractContentEditable(el).text;
}

function locateOffsetInSegments(
  segments: TextSegment[],
  offset: number,
  boundary: 'start' | 'end',
): { node: Text; nodeOffset: number } | null {
  for (const seg of segments) {
    if (boundary === 'start') {
      if (offset >= seg.start && offset < seg.end) {
        return { node: seg.node, nodeOffset: offset - seg.start };
      }
    } else {
      if (offset > seg.start && offset <= seg.end) {
        return { node: seg.node, nodeOffset: offset - seg.start };
      }
    }
  }
  // Fallback for zero-length offsets or synthetic newline boundaries
  for (const seg of segments) {
    if (offset >= seg.start && offset <= seg.end) {
      return { node: seg.node, nodeOffset: offset - seg.start };
    }
  }
  // Snap past synthetic '\n' to nearest adjacent text segment
  if (boundary === 'start') {
    const nextSeg = segments.find((s) => s.start >= offset);
    if (nextSeg) return { node: nextSeg.node, nodeOffset: 0 };
  } else {
    for (let i = segments.length - 1; i >= 0; i--) {
      if (segments[i].end <= offset) {
        return { node: segments[i].node, nodeOffset: segments[i].end - segments[i].start };
      }
    }
  }
  return null;
}

function createDomRangeFromSegments(
  doc: Document,
  segments: TextSegment[],
  span: TextSpan,
): Range | null {
  const startPos = locateOffsetInSegments(segments, span.start, 'start');
  const endPos = locateOffsetInSegments(segments, span.end, 'end');
  if (!startPos || !endPos) return null;
  const range = doc.createRange();
  range.setStart(startPos.node, startPos.nodeOffset);
  range.setEnd(endPos.node, endPos.nodeOffset);
  return range;
}

function getSelectionForElement(root: HTMLElement): Selection | null {
  const rootNode = root.getRootNode();
  if (
    typeof ShadowRoot !== 'undefined' &&
    rootNode instanceof ShadowRoot &&
    typeof (rootNode as ShadowRoot & { getSelection?: () => Selection | null }).getSelection ===
      'function'
  ) {
    const shadowSel = (rootNode as ShadowRoot & { getSelection: () => Selection | null }).getSelection();
    if (shadowSel) return shadowSel;
  }
  return root.ownerDocument.defaultView?.getSelection() ?? null;
}

function isElementFocused(root: HTMLElement): boolean {
  const rootNode = root.getRootNode();
  const active =
    typeof ShadowRoot !== 'undefined' && rootNode instanceof ShadowRoot
      ? rootNode.activeElement
      : root.ownerDocument.activeElement;
  return active === root || (active !== null && root.contains(active));
}

function selectDomRangeAndNotify(
  root: HTMLElement,
  range: Range,
  kind: SuggestionActionKind,
): boolean {
  const sel = getSelectionForElement(root);
  if (!sel) return false;
  try {
    if (!isElementFocused(root)) {
      root.focus({ preventScroll: true });
    }
    const targetRange = range.cloneRange();
    if (kind === 'insert_after') {
      targetRange.collapse(false);
    }
    sel.removeAllRanges();
    sel.addRange(targetRange);
    root.ownerDocument.dispatchEvent(new Event('selectionchange'));
    return true;
  } catch {
    return false;
  }
}

function dispatchSyntheticPaste(
  root: HTMLElement,
  replacementText: string,
  kind: SuggestionActionKind,
): { attempted: boolean; defaultPrevented: boolean; changedSync: boolean } {
  if (kind === 'remove' || !replacementText) {
    return { attempted: false, defaultPrevented: false, changedSync: false };
  }
  if (typeof ClipboardEvent === 'undefined' || typeof DataTransfer === 'undefined') {
    return { attempted: false, defaultPrevented: false, changedSync: false };
  }
  try {
    const beforeText = extractContentEditable(root).text;
    const dt = new DataTransfer();
    dt.setData('text/plain', replacementText);
    const pasteEvent = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
      clipboardData: dt,
    });
    root.dispatchEvent(pasteEvent);
    const afterText = extractContentEditable(root).text;
    return {
      attempted: true,
      defaultPrevented: pasteEvent.defaultPrevented,
      changedSync: afterText !== beforeText,
    };
  } catch {
    return { attempted: false, defaultPrevented: false, changedSync: false };
  }
}

function tryExecCommandInsert(
  root: HTMLElement,
  range: Range,
  replacementText: string,
  kind: SuggestionActionKind,
): boolean {
  const doc = root.ownerDocument;
  if (!hasNativeExecCommand(doc)) return false;

  try {
    if (!selectDomRangeAndNotify(root, range, kind)) return false;

    const beforeText = extractContentEditable(root).text;
    const executed =
      kind === 'remove'
        ? doc.execCommand('delete', false)
        : doc.execCommand('insertText', false, replacementText);
    const afterText = extractContentEditable(root).text;

    if (executed && afterText !== beforeText) {
      return true;
    }
  } catch {
    // Fall through cleanly
  }
  return false;
}

function tryExecCommandOnValueInput(
  el: HTMLTextAreaElement | HTMLInputElement,
  span: TextSpan,
  replacementText: string,
  kind: SuggestionActionKind,
): boolean {
  const doc = el.ownerDocument;
  if (typeof doc.execCommand !== 'function') return false;
  const prevScrollTop = el.scrollTop;
  const prevScrollLeft = el.scrollLeft;
  const before = el.value;
  try {
    if (!isElementFocused(el)) {
      el.focus({ preventScroll: true });
    }
    if (kind === 'insert_after') {
      el.setSelectionRange(span.end, span.end);
    } else {
      el.setSelectionRange(span.start, span.end);
    }
    const executed =
      kind === 'remove'
        ? doc.execCommand('delete', false)
        : doc.execCommand('insertText', false, replacementText);
    if (executed && el.value !== before) {
      el.scrollTop = prevScrollTop;
      el.scrollLeft = prevScrollLeft;
      return true;
    }
  } catch {
    // Fall back to descriptor value setter below
  }
  return false;
}

function replaceSpanInContentEditable(
  root: HTMLElement,
  span: TextSpan,
  replacementText: string,
  kind: SuggestionActionKind,
): { ok: boolean; usedExecCommand: boolean } {
  const { segments } = extractContentEditable(root);
  const startPos = locateOffsetInSegments(segments, span.start, 'start');
  const endPos = locateOffsetInSegments(segments, span.end, 'end');
  if (!startPos || !endPos) return { ok: false, usedExecCommand: false };

  const range = root.ownerDocument.createRange();
  range.setStart(startPos.node, startPos.nodeOffset);
  range.setEnd(endPos.node, endPos.nodeOffset);

  const isFramework = isFrameworkManagedEditor(root);
  const nativeBrowser = hasNativeExecCommand(root.ownerDocument);

  // On Draft.js, try synthetic paste first (atomic DraftModifier.replaceText with zero DOM desync)
  if (isDraftJsEditor(root) && kind !== 'remove' && replacementText) {
    if (selectDomRangeAndNotify(root, range, kind)) {
      const pasteRes = dispatchSyntheticPaste(root, replacementText, kind);
      if (pasteRes.changedSync || pasteRes.defaultPrevented) {
        return { ok: true, usedExecCommand: true };
      }
    }
  }

  if (tryExecCommandInsert(root, range, replacementText, kind)) {
    return { ok: true, usedExecCommand: true };
  }

  // Fallback synthetic paste for Lexical/Slate/ProseMirror if execCommand didn't apply
  if (isFramework && !isDraftJsEditor(root) && kind !== 'remove' && replacementText) {
    if (selectDomRangeAndNotify(root, range, kind)) {
      const pasteRes = dispatchSyntheticPaste(root, replacementText, kind);
      if (pasteRes.changedSync || pasteRes.defaultPrevented) {
        return { ok: true, usedExecCommand: true };
      }
    }
  }

  // CRITICAL DO-NO-HARM GUARD (#87):
  // In real browsers, NEVER mutate React/Draft.js/Lexical/Slate/ProseMirror DOM nodes directly
  // via replaceData/deleteContents/normalize — doing so desyncs virtual DOM and causes Backspace
  // duplication or reconciler crashes.
  if (isFramework && nativeBrowser) {
    return { ok: false, usedExecCommand: false };
  }

  if (startPos.node === endPos.node) {
    let caretNodeOffset = startPos.nodeOffset;
    if (kind === 'insert_after') {
      startPos.node.insertData(endPos.nodeOffset, replacementText);
      caretNodeOffset = endPos.nodeOffset + replacementText.length;
    } else {
      const length = endPos.nodeOffset - startPos.nodeOffset;
      const rep = kind === 'remove' ? '' : replacementText;
      startPos.node.replaceData(startPos.nodeOffset, length, rep);
      caretNodeOffset = startPos.nodeOffset + rep.length;
    }
    const sel = getSelectionForElement(root);
    if (sel) {
      try {
        const caretRange = root.ownerDocument.createRange();
        caretRange.setStart(startPos.node, Math.min(caretNodeOffset, startPos.node.data.length));
        caretRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(caretRange);
      } catch {
        // Ignore selection placement error in synthetic DOM environments
      }
    }
    return { ok: true, usedExecCommand: false };
  }

  if (kind === 'insert_after') {
    range.collapse(false);
    range.insertNode(root.ownerDocument.createTextNode(replacementText));
  } else {
    range.deleteContents();
    if (kind === 'replace' && replacementText.length > 0) {
      range.insertNode(root.ownerDocument.createTextNode(replacementText));
    }
  }
  root.normalize();
  return { ok: true, usedExecCommand: false };
}

/**
 * Async framework-aware span replacement that yields a reconciliation tick after `selectionchange`
 * so Draft.js / React 18 batched editors sync their SelectionState before applying paste/execCommand.
 */
async function replaceSpanInContentEditableAsync(
  root: HTMLElement,
  span: TextSpan,
  replacementText: string,
  kind: SuggestionActionKind,
): Promise<{ ok: boolean; usedExecCommand: boolean }> {
  const isFramework = isFrameworkManagedEditor(root);
  const nativeBrowser = hasNativeExecCommand(root.ownerDocument);
  if (!isFramework || !nativeBrowser) {
    return replaceSpanInContentEditable(root, span, replacementText, kind);
  }

  const { segments, text: beforeText } = extractContentEditable(root);
  const startPos = locateOffsetInSegments(segments, span.start, 'start');
  const endPos = locateOffsetInSegments(segments, span.end, 'end');
  if (!startPos || !endPos) return { ok: false, usedExecCommand: false };

  const range = root.ownerDocument.createRange();
  range.setStart(startPos.node, startPos.nodeOffset);
  range.setEnd(endPos.node, endPos.nodeOffset);

  if (!selectDomRangeAndNotify(root, range, kind)) {
    return { ok: false, usedExecCommand: false };
  }
  // Allow Draft.js / React to commit SelectionState from selectionchange before mutating
  await yieldForFrameworkReconcile();

  // Re-assert range in case framework focus handler nudged it, then apply native event
  const draft = isDraftJsEditor(root);
  if (draft && kind !== 'remove' && replacementText) {
    const pasteRes = dispatchSyntheticPaste(root, replacementText, kind);
    if (pasteRes.changedSync) {
      await yieldForFrameworkReconcile();
      return { ok: true, usedExecCommand: true };
    }
    if (pasteRes.defaultPrevented) {
      await yieldForFrameworkReconcile();
      if (extractContentEditable(root).text !== beforeText) {
        return { ok: true, usedExecCommand: true };
      }
    }
  }

  if (tryExecCommandInsert(root, range, replacementText, kind)) {
    await yieldForFrameworkReconcile();
    return { ok: true, usedExecCommand: true };
  }

  if (!draft && kind !== 'remove' && replacementText) {
    const pasteRes = dispatchSyntheticPaste(root, replacementText, kind);
    if (pasteRes.changedSync) {
      await yieldForFrameworkReconcile();
      return { ok: true, usedExecCommand: true };
    }
    if (pasteRes.defaultPrevented) {
      await yieldForFrameworkReconcile();
      if (extractContentEditable(root).text !== beforeText) {
        return { ok: true, usedExecCommand: true };
      }
    }
  }

  return { ok: false, usedExecCommand: false };
}

function dispatchEditorInputEvents(el: EditableElement, data?: string): void {
  try {
    el.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        cancelable: true,
        inputType: 'insertReplacementText',
        data: data ?? null,
      }),
    );
  } catch {
    el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
  }
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export interface EditorSelection {
  text: string;
  start: number;
  end: number;
  isCollapsed: boolean;
}

export function getEditorSelection(el: EditableElement): EditorSelection {
  if (isValueInput(el)) {
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? start;
    return {
      text: el.value.slice(start, end),
      start,
      end,
      isCollapsed: start === end,
    };
  }

  const sel = getSelectionForElement(el);
  if (!sel || sel.rangeCount === 0) {
    return { text: '', start: 0, end: 0, isCollapsed: true };
  }

  const range = sel.getRangeAt(0);
  if (!el.contains(range.startContainer) || !el.contains(range.endContainer)) {
    return { text: '', start: 0, end: 0, isCollapsed: true };
  }

  const { text, segments } = extractContentEditable(el);
  const mapPoint = (container: Node, offset: number): number | null => {
    if (container.nodeType === Node.TEXT_NODE) {
      const seg = segments.find((s) => s.node === container);
      return seg ? seg.start + Math.min(offset, seg.end - seg.start) : null;
    }
    const children = container.childNodes;
    if (offset < children.length) {
      const targetChild = children[offset];
      const seg = segments.find((s) => targetChild.contains(s.node));
      if (seg) return seg.start;
    }
    for (let i = Math.min(offset - 1, children.length - 1); i >= 0; i--) {
      const prevChild = children[i];
      const matching = segments.filter((s) => prevChild.contains(s.node));
      if (matching.length > 0) return matching[matching.length - 1].end;
    }
    return segments.length === 0 ? 0 : null;
  };

  const start = mapPoint(range.startContainer, range.startOffset);
  const end = mapPoint(range.endContainer, range.endOffset);
  if (start === null || end === null) {
    return { text: '', start: 0, end: 0, isCollapsed: true };
  }
  if (sel.isCollapsed || start >= end) {
    return { text: '', start, end: start, isCollapsed: true };
  }

  return {
    text: text.slice(start, end),
    start,
    end,
    isCollapsed: false,
  };
}

export function replaceEditorSelection(
  el: EditableElement,
  selection: EditorSelection,
  replacementText: string,
): boolean {
  if (selection.isCollapsed || selection.start >= selection.end) return false;
  return applySpanFixToEditor(
    el,
    { start: selection.start, end: selection.end },
    replacementText,
    'replace',
  );
}

export function setEditorValuePreservingCursor(
  el: HTMLTextAreaElement | HTMLInputElement,
  nextText: string,
  cursorPos?: number,
): void {
  const prevScrollTop = el.scrollTop;
  const prevScrollLeft = el.scrollLeft;
  const targetCursor = Math.min(nextText.length, cursorPos ?? el.selectionEnd ?? nextText.length);

  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, nextText);
  } else {
    el.value = nextText;
  }

  try {
    el.setSelectionRange(targetCursor, targetCursor);
  } catch {
    // Some input types don't allow setSelectionRange
  }
  el.scrollTop = prevScrollTop;
  el.scrollLeft = prevScrollLeft;
  dispatchEditorInputEvents(el, nextText);
}

export function applySpanFixToEditor(
  el: EditableElement,
  span: TextSpan,
  replacementText: string,
  kind: SuggestionActionKind,
): boolean {
  if (isValueInput(el)) {
    const val = el.value;
    if (span.start < 0 || span.end > val.length || span.start > span.end) return false;
    if (tryExecCommandOnValueInput(el, span, replacementText, kind)) {
      return true;
    }
    let nextText = val;
    let cursorPos = span.end;
    if (kind === 'replace') {
      nextText = val.slice(0, span.start) + replacementText + val.slice(span.end);
      cursorPos = span.start + replacementText.length;
    } else if (kind === 'remove') {
      nextText = val.slice(0, span.start) + val.slice(span.end);
      cursorPos = span.start;
    } else {
      nextText = val.slice(0, span.end) + replacementText + val.slice(span.end);
      cursorPos = span.end + replacementText.length;
    }
    setEditorValuePreservingCursor(el, nextText, cursorPos);
    return true;
  }

  const res = replaceSpanInContentEditable(el, span, replacementText, kind);
  if (res.ok && !res.usedExecCommand) {
    dispatchEditorInputEvents(el, replacementText);
  }
  return res.ok;
}

export async function applySpanFixToEditorAsync(
  el: EditableElement,
  span: TextSpan,
  replacementText: string,
  kind: SuggestionActionKind,
): Promise<boolean> {
  if (isValueInput(el) || !isFrameworkManagedEditor(el) || !hasNativeExecCommand(el.ownerDocument)) {
    return applySpanFixToEditor(el, span, replacementText, kind);
  }
  const res = await replaceSpanInContentEditableAsync(el, span, replacementText, kind);
  if (res.ok && !res.usedExecCommand) {
    dispatchEditorInputEvents(el, replacementText);
  }
  return res.ok;
}

export async function replaceEditorSelectionAsync(
  el: EditableElement,
  selection: EditorSelection,
  replacementText: string,
): Promise<boolean> {
  if (selection.isCollapsed || selection.start >= selection.end) return false;
  return applySpanFixToEditorAsync(
    el,
    { start: selection.start, end: selection.end },
    replacementText,
    'replace',
  );
}

export interface InverseSpanPatch {
  span: TextSpan;
  restoreText: string;
}

/**
 * Computes exact inverse spans in the post-fix coordinate space so Undo in rich
 * contenteditable editors restores original text without destroying bold/italic/links.
 */
export function buildInversePatches(appliedFixes: AppliedFix[]): InverseSpanPatch[] {
  const ascending = [...appliedFixes].sort(
    (a, b) => a.originalSpan.start - b.originalSpan.start,
  );
  const patches: InverseSpanPatch[] = [];
  let delta = 0;

  for (const fix of ascending) {
    const start = fix.originalSpan.start + delta;
    const newLen = fix.replacementText.length;
    const oldLen = fix.originalSpan.end - fix.originalSpan.start;
    patches.push({
      span: { start, end: start + newLen },
      restoreText: fix.problemText,
    });
    delta += newLen - oldLen;
  }
  return patches;
}

export function applyInversePatchesToEditor(
  el: EditableElement,
  patches: InverseSpanPatch[],
  fallbackText: string,
): boolean {
  if (isValueInput(el)) {
    setEditorValuePreservingCursor(el, fallbackText);
    return true;
  }

  // buildInversePatches emits patches in strict ascending order; reversing preserves exact
  // descending application order even for adjacent zero-length deletion Undo patches.
  const descending = [...patches].reverse();
  let allOk = true;
  let anyManual = false;
  for (const p of descending) {
    const res = replaceSpanInContentEditable(
      el,
      p.span,
      p.restoreText,
      p.restoreText.length === 0 ? 'remove' : 'replace',
    );
    if (!res.ok) {
      allOk = false;
      break;
    }
    if (!res.usedExecCommand) anyManual = true;
  }

  if (!allOk) {
    replaceEntireEditorText(el, fallbackText);
  } else if (anyManual) {
    dispatchEditorInputEvents(el);
  }
  return true;
}

export async function applyInversePatchesToEditorAsync(
  el: EditableElement,
  patches: InverseSpanPatch[],
  fallbackText: string,
): Promise<boolean> {
  if (isValueInput(el) || !isFrameworkManagedEditor(el) || !hasNativeExecCommand(el.ownerDocument)) {
    return applyInversePatchesToEditor(el, patches, fallbackText);
  }

  const descending = [...patches].reverse();
  let allOk = true;
  for (const p of descending) {
    const res = await replaceSpanInContentEditableAsync(
      el,
      p.span,
      p.restoreText,
      p.restoreText.length === 0 ? 'remove' : 'replace',
    );
    if (!res.ok) {
      allOk = false;
      break;
    }
  }
  if (!allOk) {
    // On framework-managed editors, NEVER fall back to selectAll + replaceEntireEditorText
    // (which can wipe React/Draft.js/Lexical block wrapper nodes). Abort cleanly instead.
    return false;
  }
  return true;
}

export function applyBulkFixesToEditor(
  el: EditableElement,
  appliedFixes: AppliedFix[],
  fallbackFixedText: string,
): boolean {
  if (appliedFixes.length === 0) return false;

  if (isValueInput(el)) {
    const descending = [...appliedFixes].sort(
      (a, b) => b.originalSpan.start - a.originalSpan.start,
    );
    let allExec = true;
    for (const fix of descending) {
      if (
        !tryExecCommandOnValueInput(
          el,
          fix.originalSpan,
          fix.replacementText,
          fix.replacementText.length === 0 ? 'remove' : 'replace',
        )
      ) {
        allExec = false;
        break;
      }
    }
    if (!allExec || el.value !== fallbackFixedText) {
      setEditorValuePreservingCursor(el, fallbackFixedText);
    }
    return true;
  }

  const descending = [...appliedFixes].sort(
    (a, b) => b.originalSpan.start - a.originalSpan.start,
  );
  let allSucceeded = true;
  let anyManual = false;
  for (const fix of descending) {
    const res = replaceSpanInContentEditable(
      el,
      fix.originalSpan,
      fix.replacementText,
      fix.replacementText.length === 0 ? 'remove' : 'replace',
    );
    if (!res.ok) {
      allSucceeded = false;
      break;
    }
    if (!res.usedExecCommand) anyManual = true;
  }

  if (!allSucceeded) {
    replaceEntireEditorText(el, fallbackFixedText);
  } else if (anyManual) {
    dispatchEditorInputEvents(el);
  }
  return true;
}

export async function applyBulkFixesToEditorAsync(
  el: EditableElement,
  appliedFixes: AppliedFix[],
  fallbackFixedText: string,
): Promise<boolean> {
  if (appliedFixes.length === 0) return false;
  if (isValueInput(el) || !isFrameworkManagedEditor(el) || !hasNativeExecCommand(el.ownerDocument)) {
    return applyBulkFixesToEditor(el, appliedFixes, fallbackFixedText);
  }

  const descending = [...appliedFixes].sort(
    (a, b) => b.originalSpan.start - a.originalSpan.start,
  );
  let allSucceeded = true;
  for (const fix of descending) {
    // Abort cleanly if the user mutated/cleared the editor mid-batch between async frames
    const liveText = extractContentEditable(el).text;
    if (liveText.slice(fix.originalSpan.start, fix.originalSpan.end) !== fix.problemText) {
      allSucceeded = false;
      break;
    }
    const res = await replaceSpanInContentEditableAsync(
      el,
      fix.originalSpan,
      fix.replacementText,
      fix.replacementText.length === 0 ? 'remove' : 'replace',
    );
    if (!res.ok) {
      allSucceeded = false;
      break;
    }
  }

  if (!allSucceeded) {
    // CRITICAL DO-NO-HARM GUARD (#87): On framework-managed editors (Draft.js, Lexical, Slate,
    // ProseMirror), NEVER fall back to selectAll + replaceEntireEditorText when a span patch fails;
    // doing so can wipe framework block/leaf wrappers and crash React's reconciler.
    return false;
  }
  return true;
}

/**
 * Replaces the entire editor text non-destructively where possible (via selectAll + paste/insertText
 * in rich contenteditable editors so React/Lexical/Draft.js state stays synced).
 * Returns `false` instead of wiping `el.textContent` when a framework-managed editor rejects the edit.
 */
export function replaceEntireEditorText(el: EditableElement, nextText: string): boolean {
  if (isValueInput(el)) {
    setEditorValuePreservingCursor(el, nextText, nextText.length);
    return true;
  }

  const doc = el.ownerDocument;
  const isFramework = isFrameworkManagedEditor(el);
  const nativeBrowser = hasNativeExecCommand(doc);
  const sel = getSelectionForElement(el);

  if (sel) {
    const range = doc.createRange();
    range.selectNodeContents(el);
    if (isDraftJsEditor(el) && nextText) {
      if (selectDomRangeAndNotify(el, range, 'replace')) {
        const pasteRes = dispatchSyntheticPaste(el, nextText, 'replace');
        if (pasteRes.changedSync || pasteRes.defaultPrevented) {
          return true;
        }
      }
    }
    if (nativeBrowser) {
      try {
        if (selectDomRangeAndNotify(el, range, 'replace')) {
          const beforeText = extractContentEditable(el).text;
          const executed = doc.execCommand('insertText', false, nextText);
          if (executed && (extractContentEditable(el).text !== beforeText || beforeText === nextText)) {
            return true;
          }
        }
      } catch {
        // fall through
      }
    }
    if (isFramework && !isDraftJsEditor(el) && nextText) {
      if (selectDomRangeAndNotify(el, range, 'replace')) {
        const pasteRes = dispatchSyntheticPaste(el, nextText, 'replace');
        if (pasteRes.changedSync || pasteRes.defaultPrevented) {
          return true;
        }
      }
    }
  }

  // CRITICAL DO-NO-HARM GUARD (#87): NEVER nuke React/Draft.js/Lexical/Slate DOM via el.textContent!
  if (isFramework && nativeBrowser) {
    return false;
  }

  el.textContent = nextText;
  dispatchEditorInputEvents(el, nextText);
  return true;
}

export async function replaceEntireEditorTextAsync(
  el: EditableElement,
  nextText: string,
): Promise<boolean> {
  if (isValueInput(el) || !isFrameworkManagedEditor(el) || !hasNativeExecCommand(el.ownerDocument)) {
    return replaceEntireEditorText(el, nextText);
  }

  const doc = el.ownerDocument;
  const range = doc.createRange();
  range.selectNodeContents(el);
  if (!selectDomRangeAndNotify(el, range, 'replace')) {
    return false;
  }
  await yieldForFrameworkReconcile();

  const beforeText = extractContentEditable(el).text;
  // On framework-managed editors, full-document replacement MUST go through synthetic `paste`
  // so Draft.js/Lexical/Slate rebuilds its own block/leaf nodes cleanly. Never run Chromium's
  // selectAll + execCommand('insertText') across root wrapper elements (which wipes [data-contents]).
  if (nextText) {
    const pasteRes = dispatchSyntheticPaste(el, nextText, 'replace');
    if (pasteRes.changedSync) {
      await yieldForFrameworkReconcile();
      return true;
    }
    if (pasteRes.defaultPrevented) {
      await yieldForFrameworkReconcile();
      if (extractContentEditable(el).text !== beforeText || beforeText === nextText) {
        return true;
      }
    }
  }

  return false;
}

const MIRROR_STYLE_PROPS = [
  'boxSizing',
  'width',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'letterSpacing',
  'lineHeight',
  'textTransform',
  'textIndent',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'wordSpacing',
  'tabSize',
] as const;

export interface HighlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function clipRectToBox(rect: DOMRect, container: DOMRect): HighlightRect | null {
  const left = Math.max(rect.left, container.left);
  const right = Math.min(rect.right, container.right);
  const top = Math.max(rect.top, container.top);
  const bottom = Math.min(rect.bottom, container.bottom);
  if (right - left < 2 || bottom - top < 2) return null;
  return { top, left, width: right - left, height: bottom - top };
}

/**
 * Batched single-reflow coordinate measurement for all spans in an editor.
 * - For contenteditable: walks DOM once and reuses `segments` for all spans.
 * - For textarea/input: builds ONE hidden mirror div containing all span markers in a single
 *   DOM append + measure + finally cleanup (1 forced layout instead of N).
 */
export function getAllSpanClientRects(
  el: EditableElement,
  spans: TextSpan[],
): HighlightRect[][] {
  if (spans.length === 0) return [];
  const containerRect = el.getBoundingClientRect();
  if (containerRect.width === 0 || containerRect.height === 0) {
    return spans.map(() => []);
  }

  if (!isValueInput(el)) {
    const doc = el.ownerDocument;
    const { segments } = extractContentEditable(el);
    return spans.map((span) => {
      const range = createDomRangeFromSegments(doc, segments, span);
      if (!range) return [];
      const rects: HighlightRect[] = [];
      for (const r of Array.from(range.getClientRects())) {
        const clipped = clipRectToBox(r, containerRect);
        if (clipped) rects.push(clipped);
      }
      return rects;
    });
  }

  const doc = el.ownerDocument;
  const style = window.getComputedStyle(el);
  const layoutW = el.offsetWidth;
  const layoutH = el.offsetHeight;
  // Account for ancestor CSS transform: scale(...) so mirror coordinates & wrapping stay
  // aligned with the visually scaled textarea/input (#93 BUG-09).
  const scaleX = layoutW > 0 ? containerRect.width / layoutW : 1;
  const scaleY = layoutH > 0 ? containerRect.height / layoutH : 1;

  const mirror = doc.createElement('div');
  mirror.style.position = 'fixed';
  mirror.style.visibility = 'hidden';
  mirror.style.pointerEvents = 'none';
  mirror.style.top = `${containerRect.top}px`;
  mirror.style.left = `${containerRect.left}px`;
  mirror.style.overflow = 'hidden';
  mirror.style.whiteSpace = el instanceof HTMLInputElement ? 'pre' : 'pre-wrap';
  mirror.style.wordWrap = 'break-word';
  mirror.style.borderStyle = 'solid';

  for (const prop of MIRROR_STYLE_PROPS) {
    mirror.style[prop] = style[prop];
  }

  const borderLeft = Number.parseFloat(style.borderLeftWidth) || 0;
  const borderRight = Number.parseFloat(style.borderRightWidth) || 0;
  if (el.clientWidth > 0) {
    mirror.style.boxSizing = 'border-box';
    mirror.style.width = `${el.clientWidth + borderLeft + borderRight}px`;
  } else if (layoutW > 0) {
    mirror.style.boxSizing = 'border-box';
    mirror.style.width = `${layoutW}px`;
  }

  // Sort spans by start while tracking original indices
  const indexed = spans
    .map((span, idx) => ({ span, idx }))
    .sort((a, b) => a.span.start - b.span.start || a.span.end - b.span.end);

  const val = el.value;
  const markers = new Map<number, HTMLSpanElement>();
  let cursor = 0;

  for (const { span, idx } of indexed) {
    if (span.start < cursor || span.end > val.length) continue;
    if (span.start > cursor) {
      mirror.append(doc.createTextNode(val.slice(cursor, span.start)));
    }
    const mark = doc.createElement('span');
    mark.textContent = val.slice(span.start, span.end) || ' ';
    mirror.append(mark);
    markers.set(idx, mark);
    cursor = span.end;
  }
  if (cursor < val.length) {
    mirror.append(doc.createTextNode(val.slice(cursor)));
  }

  const results: HighlightRect[][] = spans.map(() => []);
  doc.body.appendChild(mirror);
  try {
    const mirrorRect = mirror.getBoundingClientRect();
    for (const [idx, mark] of markers.entries()) {
      const rawRects = Array.from(mark.getClientRects());
      for (const r of rawRects) {
        const localLeft = r.left - mirrorRect.left - el.scrollLeft;
        const localTop = r.top - mirrorRect.top - el.scrollTop;
        const shifted = new DOMRect(
          containerRect.left + localLeft * scaleX,
          containerRect.top + localTop * scaleY,
          r.width * scaleX,
          r.height * scaleY,
        );
        const clipped = clipRectToBox(shifted, containerRect);
        if (clipped) results[idx].push(clipped);
      }
    }
  } finally {
    mirror.remove();
  }

  return results;
}

export function getSpanClientRects(el: EditableElement, span: TextSpan): HighlightRect[] {
  return getAllSpanClientRects(el, [span])[0] ?? [];
}
