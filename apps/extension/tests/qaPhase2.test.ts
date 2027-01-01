import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, buildGrammarLesson, toContentScriptSettings } from '@aim-grammar/core';
import { getAllSpanClientRects } from '../src/content/editorAdapter.js';
import { ShadowOverlay } from '../src/content/overlay.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');

describe('QA Phase 2 Extension Overlay, Scale Geometry & Build Parity (#93, #95)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('#93 (BUG-08): dismissOpenOverlay returns true only when an AIM overlay surface was actually open', () => {
    const ta = document.createElement('textarea');
    ta.value = 'Testing escape behavior.';
    document.body.appendChild(ta);
    vi.spyOn(ta, 'getBoundingClientRect').mockReturnValue({
      x: 40,
      y: 80,
      left: 40,
      top: 80,
      width: 400,
      height: 100,
      right: 440,
      bottom: 180,
      toJSON: () => ({}),
    } as DOMRect);

    const overlay = new ShadowOverlay({
      onApplySuggestion: vi.fn(),
      onBulkFix: vi.fn(),
      onSmartFix: vi.fn(),
      onFixAdvisoryIssue: vi.fn(),
      onUndoLastBulk: vi.fn(),
      onAddToDictionary: vi.fn(),
      onDisableRule: vi.fn(),
      onToggleMode: vi.fn(),
      onToggleHidden: vi.fn(),
      onOpenSettings: vi.fn(),
      onRequestRewrite: vi.fn(),
      onRequestAiExplain: vi.fn(),
    });

    overlay.render(ta, [], toContentScriptSettings(DEFAULT_SETTINGS), {});
    const shadow = document.getElementById('aim-grammar-root')!.shadowRoot!;
    const popoverEl = shadow.querySelector('.ag-popover') as HTMLDivElement;

    // Nothing open -> returns false so Escape propagates to host modal
    expect(overlay.dismissOpenOverlay()).toBe(false);

    // Open popover -> returns true and closes it so host modal stays open
    popoverEl.style.display = 'block';
    expect(overlay.dismissOpenOverlay()).toBe(true);
    expect(popoverEl.style.display).toBe('none');

    // Second Escape -> nothing open anymore, returns false
    expect(overlay.dismissOpenOverlay()).toBe(false);
  });

  it('#96 (BUG-18): 2-step Escape closes inline popover sub-form first, then closes base popover on 2nd Escape', () => {
    const ta = document.createElement('textarea');
    ta.value = 'This shoudl work.';
    document.body.appendChild(ta);
    vi.spyOn(ta, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 80, 400, 100));

    const overlay = new ShadowOverlay({
      onApplySuggestion: vi.fn(),
      onSavePersonalFix: vi.fn(),
      onSaveIssueReport: vi.fn(),
      onBulkFix: vi.fn(),
      onSmartFix: vi.fn(),
      onFixAdvisoryIssue: vi.fn(),
      onUndoLastBulk: vi.fn(),
      onAddToDictionary: vi.fn(),
      onDisableRule: vi.fn(),
      onToggleMode: vi.fn(),
      onToggleHidden: vi.fn(),
      onOpenSettings: vi.fn(),
      onRequestRewrite: vi.fn(),
      onRequestAiExplain: vi.fn(),
    });

    const issue = {
      id: 'SpellCheck:5:11',
      ruleId: 'SpellCheck',
      lintKind: 'Spelling',
      category: 'spelling' as const,
      severity: 'error' as const,
      span: { start: 5, end: 11 },
      problemText: 'shoudl',
      message: 'Did you mean "should"?',
      suggestions: [{ kind: 'replace' as const, replacementText: 'should', label: 'should' }],
      safeForSpellingFix: true,
      safeForBulkFix: true,
      lesson: buildGrammarLesson('SpellCheck', 'Spelling', 'Spelling'),
    };

    const settings = toContentScriptSettings(DEFAULT_SETTINGS);
    overlay.render(ta, [issue], settings, {});

    // Open popover directly via internal openPopover (mirrors underline mousedown)
    (
      overlay as unknown as {
        openPopover: (
          i: typeof issue,
          a: { top: number; left: number; width: number; height: number },
          s: typeof settings,
        ) => void;
      }
    ).openPopover(issue, { top: 90, left: 80, width: 50, height: 18 }, settings);

    const shadow = document.getElementById('aim-grammar-root')!.shadowRoot!;
    const popoverEl = shadow.querySelector('.ag-popover') as HTMLDivElement;
    expect(popoverEl.style.display).toBe('block');

    // Open inline "Wrong / Type my own fix" sub-form
    const wrongBtn = Array.from(shadow.querySelectorAll('.ag-learn-btn')).find((b) =>
      b.textContent?.includes('Wrong'),
    ) as HTMLButtonElement;
    expect(wrongBtn).toBeTruthy();
    wrongBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(shadow.querySelector('.ag-custom-fix-box')).toBeTruthy();

    // 1st Escape: closes inline sub-form ONLY; base popover remains open; consumed (returns true)
    expect(overlay.dismissOpenOverlay()).toBe(true);
    expect(popoverEl.style.display).toBe('block');
    expect(shadow.querySelector('.ag-custom-fix-box')).toBeNull();

    // 2nd Escape: closes base popover; consumed (returns true)
    expect(overlay.dismissOpenOverlay()).toBe(true);
    expect(popoverEl.style.display).toBe('none');

    // 3rd Escape: nothing open; passes through (returns false)
    expect(overlay.dismissOpenOverlay()).toBe(false);
  });

  it('#115: clicking outside automatically closes pinned suggestion popover, lookup card, and menus while keeping inside clicks intact', () => {
    const ta = document.createElement('textarea');
    ta.value = 'This shoudl work.';
    document.body.appendChild(ta);
    const outsideBtn = document.createElement('button');
    outsideBtn.textContent = 'Outside page element';
    document.body.appendChild(outsideBtn);
    vi.spyOn(ta, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 80, 400, 100));

    const overlay = new ShadowOverlay({
      onApplySuggestion: vi.fn(),
      onSavePersonalFix: vi.fn(),
      onSaveIssueReport: vi.fn(),
      onBulkFix: vi.fn(),
      onSmartFix: vi.fn(),
      onFixAdvisoryIssue: vi.fn(),
      onUndoLastBulk: vi.fn(),
      onAddToDictionary: vi.fn(),
      onDisableRule: vi.fn(),
      onToggleMode: vi.fn(),
      onToggleHidden: vi.fn(),
      onOpenSettings: vi.fn(),
      onRequestRewrite: vi.fn(),
      onRequestAiExplain: vi.fn(),
    });

    const issue = {
      id: 'SpellCheck:5:11',
      ruleId: 'SpellCheck',
      lintKind: 'Spelling',
      category: 'spelling' as const,
      severity: 'error' as const,
      span: { start: 5, end: 11 },
      problemText: 'shoudl',
      message: 'Did you mean "should"?',
      suggestions: [{ kind: 'replace' as const, replacementText: 'should', label: 'should' }],
      safeForSpellingFix: true,
      safeForBulkFix: true,
      lesson: buildGrammarLesson('SpellCheck', 'Spelling', 'Spelling'),
    };

    const settings = toContentScriptSettings(DEFAULT_SETTINGS);
    overlay.render(ta, [issue], settings, {});

    // Simulate clicking a red underline (pinned popover)
    (
      overlay as unknown as {
        popoverPinned: boolean;
        openPopover: (
          i: typeof issue,
          a: { top: number; left: number; width: number; height: number },
          s: typeof settings,
        ) => void;
      }
    ).popoverPinned = true;
    (
      overlay as unknown as {
        openPopover: (
          i: typeof issue,
          a: { top: number; left: number; width: number; height: number },
          s: typeof settings,
        ) => void;
      }
    ).openPopover(issue, { top: 90, left: 80, width: 50, height: 18 }, settings);

    const shadow = document.getElementById('aim-grammar-root')!.shadowRoot!;
    const popoverEl = shadow.querySelector('.ag-popover') as HTMLDivElement;
    expect(popoverEl.style.display).toBe('block');

    // Clicking inside the popover keeps it open
    popoverEl.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    expect(popoverEl.style.display).toBe('block');

    // Clicking outside on the page closes the pinned popover immediately
    outsideBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    expect(popoverEl.style.display).toBe('none');

    // Re-open pinned popover, then click back in the textarea away from underline -> closes
    (
      overlay as unknown as {
        popoverPinned: boolean;
        openPopover: (
          i: typeof issue,
          a: { top: number; left: number; width: number; height: number },
          s: typeof settings,
        ) => void;
      }
    ).popoverPinned = true;
    (
      overlay as unknown as {
        openPopover: (
          i: typeof issue,
          a: { top: number; left: number; width: number; height: number },
          s: typeof settings,
        ) => void;
      }
    ).openPopover(issue, { top: 90, left: 80, width: 50, height: 18 }, settings);
    expect(popoverEl.style.display).toBe('block');
    ta.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    expect(popoverEl.style.display).toBe('none');

    // Lookup card also closes on outside click
    overlay.showSlangLookup('rizz', { x: 120, y: 120 }, { loading: true });
    const allPopovers = shadow.querySelectorAll('.ag-popover');
    const lookupEl = allPopovers[1] as HTMLDivElement;
    expect(lookupEl.style.display).toBe('block');
    outsideBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    expect(lookupEl.style.display).toBe('none');
  });

  it('#93 (BUG-09): getAllSpanClientRects scales mirror rect coordinates under CSS transform: scale(1.25)', () => {
    const ta = document.createElement('textarea');
    ta.value = 'Testing long prefix words here shoudl';
    document.body.appendChild(ta);

    // Unscaled layout is 400x100; visually scaled 1.25x -> 500x125 at (40, 80)
    Object.defineProperty(ta, 'offsetWidth', { value: 400, configurable: true });
    Object.defineProperty(ta, 'offsetHeight', { value: 100, configurable: true });
    Object.defineProperty(ta, 'clientWidth', { value: 398, configurable: true });
    vi.spyOn(ta, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(40, 80, 500, 125),
    );

    // Mock mirror and span client rects in unscaled coordinates
    const origAppend = document.body.appendChild.bind(document.body);
    vi.spyOn(document.body, 'appendChild').mockImplementation((node: Node) => {
      const appended = origAppend(node);
      if (node instanceof HTMLDivElement && node.style.position === 'fixed') {
        vi.spyOn(node, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 80, 400, 100));
        const span = node.querySelector('span');
        if (span) {
          // Local unscaled offset: 300px from left, 10px from top, 48x20 box
          vi.spyOn(span, 'getClientRects').mockReturnValue(
            [new DOMRect(340, 90, 48, 20)] as unknown as DOMRectList,
          );
        }
      }
      return appended;
    });

    const [rects] = getAllSpanClientRects(ta, [{ start: 31, end: 37 }]);
    expect(rects).toHaveLength(1);
    // Expected visual left = 40 + 300 * 1.25 = 415, top = 80 + 10 * 1.25 = 92.5, width = 60, height = 25
    expect(rects[0].left).toBeCloseTo(415, 1);
    expect(rects[0].top).toBeCloseTo(92.5, 1);
    expect(rects[0].width).toBeCloseTo(60, 1);
    expect(rects[0].height).toBeCloseTo(25, 1);
  });

  it('#95 (BUG-15, BUG-17): enables all_frames + match_about_blank in manifest.json and wires desktop build into root build', () => {
    const manifest = JSON.parse(
      readFileSync(resolve(repoRoot, 'apps/extension/public/manifest.json'), 'utf8'),
    ) as {
      content_scripts: Array<{ all_frames?: boolean; match_about_blank?: boolean }>;
    };
    expect(manifest.content_scripts[0].all_frames).toBe(true);
    expect(manifest.content_scripts[0].match_about_blank).toBe(true);

    const rootPkg = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(rootPkg.scripts.build).toContain('aim-grammar-desktop');
  });
});
