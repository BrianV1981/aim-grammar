import { describe, expect, it } from 'vitest';
import { clampPopoverCoords, computeFloatingBarCoords } from '../src/content/overlayPosition.js';

describe('Overlay Positioning Helpers', () => {
  const viewport = { width: 1280, height: 720 };
  const bottomComposer = { top: 662, left: 12, right: 1148, bottom: 704, width: 1136, height: 42 };
  const barSize = { width: 320, height: 34 };

  it('anchors stably near bottom in bottom mode and flips cleanly above in above/auto modes', () => {
    const bottomPos = computeFloatingBarCoords(bottomComposer, barSize, viewport, 'bottom');
    expect(bottomPos.top).toBe(678);

    const abovePos = computeFloatingBarCoords(bottomComposer, barSize, viewport, 'above');
    expect(abovePos.top).toBe(620);
    expect(abovePos.top + barSize.height).toBeLessThanOrEqual(bottomComposer.top);

    const autoPos = computeFloatingBarCoords(bottomComposer, barSize, viewport, 'auto');
    expect(autoPos.top).toBe(620);
  });

  it('clamps popover coordinates safely inside viewport bounds', () => {
    const clamped = clampPopoverCoords(
      { x: 1270, y: 710 },
      { width: 340, height: 220 },
      viewport,
    );
    expect(clamped.left).toBeLessThanOrEqual(viewport.width - 340 - 12);
    expect(clamped.top).toBeLessThanOrEqual(viewport.height - 220 - 12);
  });
});
