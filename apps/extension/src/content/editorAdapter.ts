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

export function findEditableRoot(node: EventTarget | null): EditableElement | null {
  if (!(node instanceof HTMLElement)) return null;
  if (node.closest('#aim-grammar-root')) return null;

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

  if (node.isContentEditable) {
    let root: HTMLElement = node;
    while (root.parentElement && root.parentElement.isContentEditable) {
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

export interface TextSegment {
  node: Text;
  start: number;
  end: number;
}

export interface ExtractedEditorContent {
  text: string;
  segments: TextSegment[];
}

export function extractContentEditable(root: HTMLElement): ExtractedEditorContent {
  const segments: TextSegment[] = [];
  let text = '';

  function walk(node: Node): void {
    if (node.nodeType === Node.TEXT_NODE) {
      const textNode = node as Text;
      const value = textNode.data;
      if (value.length > 0) {
        const start = text.length;
        text += value;
        segments.push({ node: textNode, start, end: text.length });
      }
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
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
  // Fallback for zero-length / end-of-document offsets
  for (const seg of segments) {
    if (offset >= seg.start && offset <= seg.end) {
      return { node: seg.node, nodeOffset: offset - seg.start };
    }
  }
  return null;
}

function createDomRangeForSpan(root: HTMLElement, span: TextSpan): Range | null {
  const { segments } = extractContentEditable(root);
  const startPos = locateOffsetInSegments(segments, span.start, 'start');
  const endPos = locateOffsetInSegments(segments, span.end, 'end');
  if (!startPos || !endPos) return null;
  const range = root.ownerDocument.createRange();
  range.setStart(startPos.node, startPos.nodeOffset);
  range.setEnd(endPos.node, endPos.nodeOffset);
  return range;
}

function replaceSpanInContentEditable(
  root: HTMLElement,
  span: TextSpan,
  replacementText: string,
  kind: SuggestionActionKind,
): boolean {
  const { segments } = extractContentEditable(root);
  const startPos = locateOffsetInSegments(segments, span.start, 'start');
  const endPos = locateOffsetInSegments(segments, span.end, 'end');
  if (!startPos || !endPos) return false;

  // Fast path: edit stays inside the exact same Text node, preserving <b>/<i>/links cleanly
  if (startPos.node === endPos.node) {
    if (kind === 'insert_after') {
      startPos.node.insertData(endPos.nodeOffset, replacementText);
    } else {
      const length = endPos.nodeOffset - startPos.nodeOffset;
      startPos.node.replaceData(
        startPos.nodeOffset,
        length,
        kind === 'remove' ? '' : replacementText,
      );
    }
    return true;
  }

  const range = root.ownerDocument.createRange();
  range.setStart(startPos.node, startPos.nodeOffset);
  range.setEnd(endPos.node, endPos.nodeOffset);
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
  return true;
}

function dispatchEditorInputEvents(el: EditableElement): void {
  el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export function setEditorValuePreservingCursor(
  el: HTMLTextAreaElement | HTMLInputElement,
  nextText: string,
  cursorPos?: number,
): void {
  const prevScrollTop = el.scrollTop;
  const prevScrollLeft = el.scrollLeft;
  const targetCursor = Math.min(nextText.length, cursorPos ?? el.selectionEnd ?? nextText.length);

  // Use native value setter so React controlled inputs register the update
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
  dispatchEditorInputEvents(el);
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

  const ok = replaceSpanInContentEditable(el, span, replacementText, kind);
  if (ok) dispatchEditorInputEvents(el);
  return ok;
}

export function applyBulkFixesToEditor(
  el: EditableElement,
  appliedFixes: AppliedFix[],
  fallbackFixedText: string,
): boolean {
  if (appliedFixes.length === 0) return false;

  if (isValueInput(el)) {
    setEditorValuePreservingCursor(el, fallbackFixedText);
    return true;
  }

  // Apply back-to-front directly on text nodes / DOM ranges so rich formatting stays intact
  const descending = [...appliedFixes].sort(
    (a, b) => b.originalSpan.start - a.originalSpan.start,
  );
  let allSucceeded = true;
  for (const fix of descending) {
    const ok = replaceSpanInContentEditable(
      el,
      fix.originalSpan,
      fix.replacementText,
      fix.replacementText.length === 0 ? 'remove' : 'replace',
    );
    if (!ok) {
      allSucceeded = false;
      break;
    }
  }

  if (!allSucceeded) {
    el.textContent = fallbackFixedText;
  }
  dispatchEditorInputEvents(el);
  return true;
}

export function replaceEntireEditorText(el: EditableElement, nextText: string): void {
  if (isValueInput(el)) {
    setEditorValuePreservingCursor(el, nextText, nextText.length);
    return;
  }
  el.textContent = nextText;
  dispatchEditorInputEvents(el);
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

export function getSpanClientRects(el: EditableElement, span: TextSpan): HighlightRect[] {
  const containerRect = el.getBoundingClientRect();
  if (containerRect.width === 0 || containerRect.height === 0) return [];

  if (!isValueInput(el)) {
    const range = createDomRangeForSpan(el, span);
    if (!range) return [];
    const rects: HighlightRect[] = [];
    for (const r of Array.from(range.getClientRects())) {
      const clipped = clipRectToBox(r, containerRect);
      if (clipped) rects.push(clipped);
    }
    return rects;
  }

  const doc = el.ownerDocument;
  const style = window.getComputedStyle(el);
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

  const val = el.value;
  const before = doc.createTextNode(val.slice(0, span.start));
  const mark = doc.createElement('span');
  mark.textContent = val.slice(span.start, span.end) || ' ';
  const after = doc.createTextNode(val.slice(span.end));

  mirror.append(before, mark, after);
  doc.body.appendChild(mirror);

  const rawRects = Array.from(mark.getClientRects());
  mirror.remove();

  const results: HighlightRect[] = [];
  for (const r of rawRects) {
    const shifted = new DOMRect(
      r.left - el.scrollLeft,
      r.top - el.scrollTop,
      r.width,
      r.height,
    );
    const clipped = clipRectToBox(shifted, containerRect);
    if (clipped) results.push(clipped);
  }
  return results;
}
