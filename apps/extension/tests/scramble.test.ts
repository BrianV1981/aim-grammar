// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
  MATRIX_SCRAMBLE_TICK_MS,
  attachElementScramble,
  attachGlobalStandaloneButtonScrambles,
  computeScrambleFrame,
  isStandaloneScrambleCandidate,
} from '../src/shared/scramble.js';

describe('Matrix Character Scramble (AIM-Connect signature hover)', () => {
  it('locks characters progressively from left to right and preserves whitespace', () => {
    const src = "Don't rent a seat.";
    const frame0 = computeScrambleFrame(src, 0);
    expect(frame0.length).toBe(src.length);
    expect(frame0[5]).toBe(' ');
    expect(frame0[10]).toBe(' ');
    expect(frame0[12]).toBe(' ');
    expect(frame0).not.toBe(src);

    const frame5 = computeScrambleFrame(src, 5);
    expect(frame5.startsWith("Don't")).toBe(true);
    expect(computeScrambleFrame(src, src.length)).toBe(src);
  });

  it('excludes dense interactive cards/chips while allowing standalone buttons', () => {
    const okBtn = document.createElement('button');
    okBtn.textContent = 'SAVE SETTINGS';
    document.body.appendChild(okBtn);
    expect(isStandaloneScrambleCandidate(okBtn)).toBe(true);

    const themeCard = document.createElement('button');
    themeCard.className = 'theme-option-card';
    themeCard.textContent = 'Emerald Matrix';
    document.body.appendChild(themeCard);
    expect(isStandaloneScrambleCandidate(themeCard)).toBe(false);

    okBtn.remove();
    themeCard.remove();
  });

  it('scrambles on hover and cleanly restores original text on mouseleave', () => {
    vi.useFakeTimers();
    try {
      const span = document.createElement('span');
      span.textContent = "Don't rent a seat.";
      document.body.appendChild(span);

      const detach = attachElementScramble(span);
      span.dispatchEvent(new MouseEvent('mouseenter'));
      vi.advanceTimersByTime(MATRIX_SCRAMBLE_TICK_MS * 2);
      expect(span.textContent).not.toBe("Don't rent a seat.");

      span.dispatchEvent(new MouseEvent('mouseleave'));
      expect(span.textContent).toBe("Don't rent a seat.");

      detach();
      span.remove();

      const btn = document.createElement('button');
      btn.textContent = 'TEST ENGINE';
      document.body.appendChild(btn);
      const detachGlobal = attachGlobalStandaloneButtonScrambles(document);
      btn.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      vi.advanceTimersByTime(MATRIX_SCRAMBLE_TICK_MS * 2);
      expect(btn.textContent).not.toBe('TEST ENGINE');
      btn.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
      expect(btn.textContent).toBe('TEST ENGINE');
      detachGlobal();
      btn.remove();

      // Color Scheme card hover scrambles only the title span when triggered from parent card
      const card = document.createElement('button');
      card.className = 'theme-option-card';
      const titleSpan = document.createElement('span');
      titleSpan.className = 'theme-card-title';
      titleSpan.textContent = 'Emerald Matrix';
      const activeTag = document.createElement('span');
      activeTag.className = 'theme-card-active-tag';
      activeTag.textContent = 'ACTIVE';
      card.append(titleSpan, activeTag);
      document.body.appendChild(card);

      const detachCard = attachElementScramble(titleSpan, card);
      card.dispatchEvent(new MouseEvent('mouseenter'));
      vi.advanceTimersByTime(MATRIX_SCRAMBLE_TICK_MS * 2);
      expect(titleSpan.textContent).not.toBe('Emerald Matrix');
      expect(activeTag.textContent).toBe('ACTIVE');

      card.dispatchEvent(new MouseEvent('mouseleave'));
      expect(titleSpan.textContent).toBe('Emerald Matrix');
      detachCard();
      card.remove();
    } finally {
      vi.useRealTimers();
    }
  });
});
