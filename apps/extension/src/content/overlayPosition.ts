import type { FloatingBarPosition } from '@aim-grammar/core';

export interface BoxRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export function computeFloatingBarCoords(
  editorRect: BoxRect,
  barSize: { width: number; height: number },
  viewport: ViewportSize,
  positionMode: FloatingBarPosition = 'bottom',
): { top: number; left: number } {
  let top: number;
  if (positionMode === 'above') {
    top = Math.max(8, editorRect.top - barSize.height - 8);
  } else if (positionMode === 'auto') {
    const spaceBelow = viewport.height - editorRect.bottom - 8;
    const spaceAbove = editorRect.top - 8;
    if (spaceBelow >= barSize.height + 6) {
      top = editorRect.bottom + 6;
    } else if (spaceAbove >= barSize.height + 6) {
      top = editorRect.top - barSize.height - 8;
    } else {
      top = Math.min(viewport.height - barSize.height - 8, editorRect.bottom + 6);
    }
  } else {
    top = Math.min(viewport.height - barSize.height - 8, editorRect.bottom + 6);
  }

  const left = Math.max(
    8,
    Math.min(viewport.width - barSize.width - 8, editorRect.right - barSize.width),
  );
  return { top: Math.max(8, top), left };
}

export function clampPopoverCoords(
  anchor: { x: number; y: number },
  popSize: { width: number; height: number },
  viewport: ViewportSize,
): { top: number; left: number } {
  const top = Math.max(12, Math.min(viewport.height - popSize.height - 12, anchor.y + 14));
  const left = Math.max(12, Math.min(viewport.width - popSize.width - 12, anchor.x - 24));
  return { top, left };
}
