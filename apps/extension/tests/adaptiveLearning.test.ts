import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  buildGrammarLesson,
  toContentScriptSettings,
  type GrammarIssue,
} from '@aim-grammar/core';
import { ShadowOverlay } from '../src/content/overlay.js';
import { SHADOW_STYLES } from '../src/content/overlayStyles.js';

function makeSpellingIssue(): GrammarIssue {
  return {
    id: 'SpellCheck:4:9',
    ruleId: 'SpellCheck',
    lintKind: 'Spelling',
    category: 'spelling',
    severity: 'error',
    span: { start: 4, end: 9 },
    problemText: 'florb',
    message: 'Possible spelling mistake.',
    suggestions: [
      { kind: 'replace', replacementText: 'floor', label: 'floor' },
      { kind: 'replace', replacementText: 'flora', label: 'flora' },
    ],
    safeForBulkFix: true,
    safeForSpellingFix: true,
    lesson: buildGrammarLesson('SpellCheck', 'Spelling', 'Possible typo'),
  };
}

describe('#76: Active-Learning Popup & Thicker Red Underlines', () => {
  it('renders thicker 3px red spelling underlines and hover feedback in SHADOW_STYLES', () => {
    expect(SHADOW_STYLES).toContain('border-bottom: 3px solid var(--ag-danger);');
    expect(SHADOW_STYLES).toContain('.ag-underline.spelling:hover');
    expect(SHADOW_STYLES).toContain('.ag-custom-fix-input');
  });

  it('passes suggestionIndex on chip click and supports inline "Wrong / Type my own fix" + "Keep my word"', () => {
    const onApplySuggestion = vi.fn();
    const onSavePersonalFix = vi.fn();
    const onAddToDictionary = vi.fn();

    const overlay = new ShadowOverlay({
      onApplySuggestion,
      onSavePersonalFix,
      onBulkFix: vi.fn(),
      onSmartFix: vi.fn(async () => {}),
      onFixAdvisoryIssue: vi.fn(async () => ({ replacementText: '', engineLabel: '' })),
      onUndoLastBulk: vi.fn(),
      onAddToDictionary,
      onDisableRule: vi.fn(),
      onToggleMode: vi.fn(),
      onToggleHidden: vi.fn(),
      onOpenSettings: vi.fn(),
      onRequestRewrite: vi.fn(async () => {}),
      onRequestAiExplain: vi.fn(async () => ({
        issueId: '1',
        explanation: '',
        correctedSentence: '',
        ruleTakeaway: '',
        provider: 'none' as const,
        model: '',
      })),
    });

    try {
      const textarea = document.createElement('textarea');
      textarea.value = 'The florb works.';
      document.body.appendChild(textarea);
      const mockRect = {
        top: 100,
        left: 50,
        width: 400,
        height: 120,
        right: 450,
        bottom: 220,
        x: 50,
        y: 100,
        toJSON: () => ({}),
      } as DOMRect;
      vi.spyOn(textarea, 'getBoundingClientRect').mockReturnValue(mockRect);

      const issue = makeSpellingIssue();
      const settings = toContentScriptSettings(DEFAULT_SETTINGS);

      // Open popover directly via internal renderPopoverContent helper for deterministic jsdom verification
      (overlay as unknown as {
        renderPopoverContent: (
          i: GrammarIssue,
          a: { top: number; left: number; width: number; height: number },
          s: typeof settings,
        ) => void;
      }).renderPopoverContent(issue, { top: 120, left: 80, width: 42, height: 18 }, settings);

      const { shadow, host } = overlay as unknown as { shadow: ShadowRoot; host: HTMLElement };

      // 1. Clicking 2nd suggestion chip passes suggestionIndex === 1
      const chips = shadow.querySelectorAll<HTMLButtonElement>('.ag-chip');
      expect(chips.length).toBe(2);
      chips[1].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      expect(onApplySuggestion).toHaveBeenCalledWith(issue, issue.suggestions[1], 1);

      // 2. Re-open and click "Keep my word"
      (overlay as unknown as {
        renderPopoverContent: (
          i: GrammarIssue,
          a: { top: number; left: number; width: number; height: number },
          s: typeof settings,
        ) => void;
      }).renderPopoverContent(issue, { top: 120, left: 80, width: 42, height: 18 }, settings);

      const learnBtns = shadow.querySelectorAll<HTMLButtonElement>('.ag-learn-btn');
      expect(learnBtns.length).toBe(2);
      expect(learnBtns[0].textContent).toContain('Wrong / Type my own fix');
      expect(learnBtns[1].textContent).toContain('Keep my word');
      learnBtns[1].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      expect(onAddToDictionary).toHaveBeenCalledWith('florb', issue);

      // 3. Re-open, click "Wrong / Type my own fix", type custom fix, and click Save
      (overlay as unknown as {
        renderPopoverContent: (
          i: GrammarIssue,
          a: { top: number; left: number; width: number; height: number },
          s: typeof settings,
        ) => void;
      }).renderPopoverContent(issue, { top: 120, left: 80, width: 42, height: 18 }, settings);

      const wrongBtn = shadow.querySelectorAll<HTMLButtonElement>('.ag-learn-btn')[0];
      wrongBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));

      const customInput = shadow.querySelector<HTMLInputElement>('.ag-custom-fix-input');
      expect(customInput).not.toBeNull();
      customInput!.value = 'quarterly';
      customInput!.dispatchEvent(new Event('input', { bubbles: true }));

      const saveBtn = shadow.querySelector<HTMLButtonElement>('.ag-custom-fix-box .ag-chip');
      expect(saveBtn).not.toBeNull();
      saveBtn!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      expect(onSavePersonalFix).toHaveBeenCalledWith(issue, 'quarterly');

      textarea.remove();
      host.remove();
    } finally {
      overlay.hideAll();
    }
  });
});
