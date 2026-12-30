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

export interface FloatingBarLayoutOptions {
  /** Optional bounding box of the outer chat composer card (editor + toolbar row). */
  composerRect?: BoxRect;
  /** True when interactive buttons (emoji, attach, send) sit in the strip immediately below the editor/composer. */
  hasBottomObstruction?: boolean;
}

export interface ResolvedAnchorContext {
  editorRect: BoxRect;
  composerRect: BoxRect;
  hasBottomObstruction: boolean;
}

export interface SnapTargetSpec {
  position: Exclude<FloatingBarPosition, 'auto'>;
  label: string;
  top: number;
  left: number;
  centerX: number;
  centerY: number;
}

export const BAR_POSITION_LABELS: Record<FloatingBarPosition, string> = {
  inside_br: 'Inside Bottom-Right (Grammarly Smart-Shrink)',
  auto: 'Smart Auto (Bottom-Right · Flips Above Toolbars)',
  bottom: 'Anchored Bottom-Right (Outer Composer)',
  bottom_left: 'Anchored Bottom-Left (Outer Composer)',
  above: 'Above Editor (Top-Right)',
  above_left: 'Above Editor (Top-Left)',
  corner_br: 'Fixed Screen Corner (Bottom-Right · Docked)',
  corner_bl: 'Fixed Screen Corner (Bottom-Left · Docked)',
};

/**
 * Returns true when the last visible line of text extends into the bottom-right capsule zone
 * inside `editorRect` (e.g., typing all the way to the right margin), signaling that the
 * inside-bottom-right HUD should automatically shrink to a tiny unobtrusive status dot.
 */
export function isBottomRightTextCrowded(
  editorRect: BoxRect,
  lastCharRect: BoxRect | null | undefined,
  capsuleWidth = 96,
): boolean {
  if (!lastCharRect) return false;
  const inBottomBand = lastCharRect.bottom >= editorRect.bottom - 42;
  const reachesRightZone = lastCharRect.right >= editorRect.right - capsuleWidth - 14;
  return inBottomBand && reachesRightZone;
}

function toBoxRect(r: DOMRect | BoxRect): BoxRect {
  return {
    top: r.top,
    left: r.left,
    right: r.right,
    bottom: r.bottom,
    width: r.width,
    height: r.height,
  };
}

function rectsOverlapHorizontally(a: BoxRect, b: BoxRect): boolean {
  return a.left < b.right && a.right > b.left;
}

/**
 * Inspects up to 4 DOM ancestors above an active editor to detect a wrapping chat composer card
 * (e.g. Slack, ChatGPT, Discord, X/Twitter, Gmail compose) and detects whether interactive buttons
 * (emoji, attach, send) sit underneath the editable field or in the strip immediately below the box.
 */
export function resolveAnchorContext(
  editor: HTMLElement,
  viewport: ViewportSize,
): ResolvedAnchorContext {
  const editorRect = toBoxRect(editor.getBoundingClientRect());
  let composerRect: BoxRect = editorRect;
  let composerEl: HTMLElement | null = null;

  let cur: HTMLElement | null = editor.parentElement;
  for (let depth = 0; depth < 4 && cur; depth++) {
    const tag = cur.tagName;
    if (tag === 'BODY' || tag === 'HTML' || tag === 'MAIN') break;
    const rect = toBoxRect(cur.getBoundingClientRect());
    const heightDelta = rect.height - editorRect.height;
    const widthDelta = rect.width - editorRect.width;
    // Stay strictly within a bounded composer card (never climb into full-page containers)
    const fitsComposerBounds =
      rect.width >= editorRect.width &&
      rect.height >= editorRect.height &&
      heightDelta <= 180 &&
      rect.height <= Math.max(editorRect.height + 180, viewport.height * 0.55) &&
      widthDelta <= Math.max(260, editorRect.width * 0.45);

    if (!fitsComposerBounds) break;

    const isFormLike = tag === 'FORM' || cur.getAttribute('role') === 'form';
    const hasButtons = Boolean(
      cur.querySelector('button, [role="button"], input[type="submit"], a[role="button"]'),
    );
    if (isFormLike || hasButtons) {
      composerRect = rect;
      composerEl = cur;
      if (isFormLike) break;
    }
    cur = cur.parentElement;
  }

  let hasBottomObstruction = false;

  // 1. Check whether interactive buttons sit below the typing box inside the composer
  //    or right below the composer's bottom-right edge (where the floating pill would land).
  const candidateRoot = composerEl ?? editor.parentElement;
  if (candidateRoot) {
    const controls = candidateRoot.querySelectorAll<HTMLElement>(
      'button, [role="button"], input[type="submit"], a[role="button"]',
    );
    const belowBandTop = composerRect.bottom - 2;
    const belowBandBottom = composerRect.bottom + 46;
    const innerToolbarTop = editorRect.bottom - 4;
    const innerToolbarBottom = composerRect.bottom + 12;

    for (let i = 0; i < controls.length && i < 40; i++) {
      const btn = controls[i];
      if (editor.contains(btn)) continue;
      const bRect = btn.getBoundingClientRect();
      if (bRect.width < 8 || bRect.height < 8) continue;
      const box = toBoxRect(bRect);
      if (!rectsOverlapHorizontally(box, composerRect)) continue;

      // Button in the strip immediately below the composer's bottom edge
      if (box.top < belowBandBottom && box.bottom > belowBandTop) {
        hasBottomObstruction = true;
        break;
      }
      // Sibling toolbar row inside a bottom-docked composer (less than 64px below composer bottom)
      if (
        viewport.height - composerRect.bottom < 64 &&
        box.top >= innerToolbarTop &&
        box.bottom <= innerToolbarBottom
      ) {
        hasBottomObstruction = true;
        break;
      }
    }
  }

  // 2. Fallback live hit-test right under the composer's bottom-right anchor strip
  if (
    !hasBottomObstruction &&
    typeof document !== 'undefined' &&
    typeof document.elementsFromPoint === 'function'
  ) {
    const probeY = Math.min(viewport.height - 6, composerRect.bottom + 18);
    if (probeY > composerRect.bottom + 2 && probeY < viewport.height - 4) {
      const probeXs = [
        Math.max(8, Math.min(viewport.width - 8, composerRect.right - 24)),
        Math.max(8, Math.min(viewport.width - 8, composerRect.right - 110)),
      ];
      for (const px of probeXs) {
        const els = document.elementsFromPoint(px, probeY);
        for (const el of els) {
          if (!(el instanceof HTMLElement)) continue;
          if (el.id === 'aim-grammar-root' || el.closest('#aim-grammar-root')) continue;
          if (
            el.tagName === 'BUTTON' ||
            el.tagName === 'A' ||
            el.getAttribute('role') === 'button' ||
            el.closest('button, [role="button"]')
          ) {
            hasBottomObstruction = true;
            break;
          }
        }
        if (hasBottomObstruction) break;
      }
    }
  }

  return { editorRect, composerRect, hasBottomObstruction };
}

export function computeFloatingBarCoords(
  editorRect: BoxRect,
  barSize: { width: number; height: number },
  viewport: ViewportSize,
  positionMode: FloatingBarPosition = 'inside_br',
  options?: FloatingBarLayoutOptions,
): { top: number; left: number; resolvedPlacement: Exclude<FloatingBarPosition, 'auto'> } {
  const anchorRect = options?.composerRect ?? editorRect;
  const maxLeft = Math.max(8, viewport.width - barSize.width - 8);
  const maxTop = Math.max(8, viewport.height - barSize.height - 8);

  if (positionMode === 'inside_br') {
    const insideTop = Math.max(editorRect.top + 2, editorRect.bottom - barSize.height - 4);
    const insideLeft = Math.max(editorRect.left + 4, editorRect.right - barSize.width - 6);
    return {
      top: Math.max(8, Math.min(maxTop, insideTop)),
      left: Math.max(8, Math.min(maxLeft, insideLeft)),
      resolvedPlacement: 'inside_br',
    };
  }

  if (positionMode === 'corner_br') {
    return {
      top: Math.max(8, viewport.height - barSize.height - 14),
      left: Math.max(8, viewport.width - barSize.width - 16),
      resolvedPlacement: 'corner_br',
    };
  }

  if (positionMode === 'corner_bl') {
    return {
      top: Math.max(8, viewport.height - barSize.height - 14),
      left: 16,
      resolvedPlacement: 'corner_bl',
    };
  }

  const clampX = (x: number) => Math.max(8, Math.min(maxLeft, x));
  const clampY = (y: number) => Math.max(8, Math.min(maxTop, y));

  if (positionMode === 'above') {
    return {
      top: clampY(anchorRect.top - barSize.height - 8),
      left: clampX(anchorRect.right - barSize.width),
      resolvedPlacement: 'above',
    };
  }

  if (positionMode === 'above_left') {
    return {
      top: clampY(anchorRect.top - barSize.height - 8),
      left: clampX(anchorRect.left),
      resolvedPlacement: 'above_left',
    };
  }

  if (positionMode === 'bottom_left') {
    return {
      top: clampY(anchorRect.bottom + 6),
      left: clampX(anchorRect.left),
      resolvedPlacement: 'bottom_left',
    };
  }

  if (positionMode === 'bottom') {
    return {
      top: clampY(anchorRect.bottom + 6),
      left: clampX(anchorRect.right - barSize.width),
      resolvedPlacement: 'bottom',
    };
  }

  // 'auto' (Grammarly-familiar Bottom-Right default with toolbar collision avoidance):
  // Prefers cleanly below the outer composer's bottom-right edge when clear; automatically
  // flips to Above Top-Right when bottom buttons (emoji/send) would be obstructed or space runs out.
  const spaceBelow = viewport.height - anchorRect.bottom - 8;
  const spaceAbove = anchorRect.top - 8;
  const clearBelow = !options?.hasBottomObstruction && spaceBelow >= barSize.height + 6;

  if (clearBelow) {
    return {
      top: clampY(anchorRect.bottom + 6),
      left: clampX(anchorRect.right - barSize.width),
      resolvedPlacement: 'bottom',
    };
  }

  if (spaceAbove >= barSize.height + 6) {
    return {
      top: clampY(anchorRect.top - barSize.height - 8),
      left: clampX(anchorRect.right - barSize.width),
      resolvedPlacement: 'above',
    };
  }

  return {
    top: Math.max(8, viewport.height - barSize.height - 14),
    left: Math.max(8, viewport.width - barSize.width - 16),
    resolvedPlacement: 'corner_br',
  };
}

/**
 * Computes all 6 concrete drag-and-snap targets around the active composer and viewport corners
 * (inspired by Grammarly Desktop's snap anchor points).
 */
export function computeSnapTargets(
  editorRect: BoxRect,
  barSize: { width: number; height: number },
  viewport: ViewportSize,
  composerRect?: BoxRect,
): SnapTargetSpec[] {
  const candidates: Array<{ position: Exclude<FloatingBarPosition, 'auto'>; label: string }> = [
    { position: 'inside_br', label: 'Inside Box' },
    { position: 'above_left', label: 'Above Left' },
    { position: 'above', label: 'Above Right' },
    { position: 'bottom_left', label: 'Bottom Left' },
    { position: 'bottom', label: 'Bottom Right' },
    { position: 'corner_bl', label: 'Dock Left' },
    { position: 'corner_br', label: 'Dock Right' },
  ];

  return candidates.map(({ position, label }) => {
    const coords = computeFloatingBarCoords(editorRect, barSize, viewport, position, {
      composerRect,
    });
    return {
      position,
      label,
      top: coords.top,
      left: coords.left,
      centerX: coords.left + barSize.width / 2,
      centerY: coords.top + barSize.height / 2,
    };
  });
}

export function findNearestSnapTarget(
  point: { x: number; y: number },
  targets: readonly SnapTargetSpec[],
): SnapTargetSpec | null {
  if (targets.length === 0) return null;
  let best = targets[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const t of targets) {
    const dx = point.x - t.centerX;
    const dy = point.y - t.centerY;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = t;
    }
  }
  return best;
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
