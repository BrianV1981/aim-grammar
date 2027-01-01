import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  buildGrammarLesson,
  mergeSettings,
  toContentScriptSettings,
  type GrammarIssue,
} from '@aim-grammar/core';
import { findEditableRoot, isInsideAimOverlay } from '../src/content/editorAdapter.js';
import { ShadowOverlay } from '../src/content/overlay.js';
import {
  computeFloatingBarCoords,
  computeSnapTargets,
  findNearestSnapTarget,
  isBottomRightTextCrowded,
  resolveAnchorContext,
} from '../src/content/overlayPosition.js';
import { ADMIN_ONLY_REQUEST_TYPES } from '../src/background/index.js';

function makeIssue(overrides: Partial<GrammarIssue> = {}): GrammarIssue {
  return {
    id: 'SpellCheck:2:8',
    ruleId: 'SpellCheck',
    lintKind: 'Spelling',
    category: 'spelling',
    severity: 'error',
    span: { start: 2, end: 8 },
    problemText: 'shoudl',
    message: 'Possible spelling mistake.',
    suggestions: [{ kind: 'replace', replacementText: 'should', label: 'should' }],
    safeForBulkFix: true,
    safeForSpellingFix: true,
    lesson: buildGrammarLesson('SpellCheck', 'Spelling', 'Possible typo'),
    ...overrides,
  };
}

describe('#84 v1.8.1 extension UX: Shadow DOM focus guard, inline Report Issue, and 7-mode HUD positioning', () => {
  it('treats inputs inside #aim-grammar-root ShadowRoot as overlay UI so findEditableRoot returns null', () => {
    const host = document.createElement('div');
    host.id = 'aim-grammar-root';
    const shadow = host.attachShadow({ mode: 'open' });
    const innerInput = document.createElement('input');
    innerInput.type = 'text';
    const innerArea = document.createElement('textarea');
    shadow.append(innerInput, innerArea);
    document.body.appendChild(host);

    expect(isInsideAimOverlay(innerInput)).toBe(true);
    expect(isInsideAimOverlay(innerArea)).toBe(true);
    expect(findEditableRoot(innerInput)).toBeNull();
    expect(findEditableRoot(innerArea)).toBeNull();

    const realPageInput = document.createElement('textarea');
    document.body.appendChild(realPageInput);
    expect(isInsideAimOverlay(realPageInput)).toBe(false);
    expect(findEditableRoot(realPageInput)).toBe(realPageInput);

    realPageInput.remove();
    host.remove();
  });

  it('opens inline Report Issue form on both spelling & grammar popovers, shields inputs, and submits note + expectedFix', async () => {
    const onSaveIssueReport = vi.fn(async () => {});
    const onChangeBarPosition = vi.fn();
    const overlay = new ShadowOverlay({
      onApplySuggestion: vi.fn(),
      onSavePersonalFix: vi.fn(),
      onSaveIssueReport,
      onChangeBarPosition,
      onBulkFix: vi.fn(),
      onSmartFix: vi.fn(async () => {}),
      onFixAdvisoryIssue: vi.fn(async () => ({ replacementText: '', engineLabel: '' })),
      onUndoLastBulk: vi.fn(),
      onAddToDictionary: vi.fn(),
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

    const ta = document.createElement('textarea');
    ta.value = "He has the data on paper, it';s true.";
    vi.spyOn(ta, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 120, 480, 96));
    document.body.appendChild(ta);

    const issue = makeIssue({
      id: 'Grammar:0:4',
      ruleId: 'Agreement',
      category: 'grammar',
      problemText: 'data',
    });
    const settings = toContentScriptSettings(mergeSettings(DEFAULT_SETTINGS));
    overlay.render(ta, [issue], settings, { activeBarPosition: 'auto' });

    const shadow = document.getElementById('aim-grammar-root')?.shadowRoot;
    expect(shadow).toBeTruthy();

    // Drag handle should exist on the floating bar
    expect(shadow?.querySelector('.ag-drag-handle')).toBeTruthy();

    // Open popover directly via internal openPopover on a grammar issue (verify Report button exists even for non-spelling!)
    (
      overlay as unknown as {
        openPopover: (
          issueArg: typeof issue,
          rect: { top: number; left: number; width: number; height: number },
          settingsArg: typeof settings,
        ) => void;
      }
    ).openPopover(
      issue,
      { top: 130, left: 60, width: 40, height: 18 },
      settings,
    );

    const reportBtn = shadow?.querySelector('.ag-learn-btn.report') as HTMLButtonElement;
    expect(reportBtn).toBeTruthy();
    expect(reportBtn.textContent).toContain('Report Issue');

    reportBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

    const expInput = shadow?.querySelector('.ag-report-box input') as HTMLInputElement;
    const noteArea = shadow?.querySelector('.ag-report-textarea') as HTMLTextAreaElement;
    expect(expInput).toBeTruthy();
    expect(noteArea).toBeTruthy();
    expect(expInput.dataset.aimGrammarIgnore).toBe('true');
    expect(noteArea.dataset.aimGrammarIgnore).toBe('true');

    // Verify mousedown on the input does NOT propagate to document (shields against site modal focus-traps)
    const docMouseDown = vi.fn();
    document.addEventListener('mousedown', docMouseDown);
    noteArea.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    expect(docMouseDown).not.toHaveBeenCalled();
    document.removeEventListener('mousedown', docMouseDown);

    expInput.value = "it's";
    expInput.dispatchEvent(new Event('input', { bubbles: true }));
    noteArea.value = "Typed it';s and it only flagged s";
    noteArea.dispatchEvent(new Event('input', { bubbles: true }));

    const saveBtn = shadow?.querySelector('.ag-report-actions .ag-chip') as HTMLButtonElement;
    saveBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await Promise.resolve();

    expect(onSaveIssueReport).toHaveBeenCalledTimes(1);

    // #109: Verify inline "Open GitHub Ticket" button opens a pre-filled GitHub New Issue URL
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    (
      overlay as unknown as {
        openPopover: (
          issueArg: typeof issue,
          rect: { top: number; left: number; width: number; height: number },
          settingsArg: typeof settings,
        ) => void;
      }
    ).openPopover(issue, { top: 130, left: 60, width: 40, height: 18 }, settings);
    const reportBtn2 = shadow?.querySelector('.ag-learn-btn.report') as HTMLButtonElement;
    reportBtn2.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    const ghTicketBtn = shadow?.querySelector('.ag-chip-github') as HTMLButtonElement;
    expect(ghTicketBtn).toBeTruthy();
    expect(ghTicketBtn.textContent).toContain('Open GitHub Ticket');
    ghTicketBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(openSpy).toHaveBeenCalledTimes(1);
    const openedUrl = String(openSpy.mock.calls[0]?.[0] ?? '');
    expect(openedUrl).toContain('https://github.com/BrianV1981/aim-grammar/issues/new?');
    expect(openedUrl).toContain(encodeURIComponent(issue.ruleId));
    openSpy.mockRestore();
    expect(onSaveIssueReport).toHaveBeenCalledWith(
      issue,
      "it's",
      "Typed it';s and it only flagged s",
    );

    ta.remove();
    document.getElementById('aim-grammar-root')?.remove();
  });

  it('computes all 7 FloatingBarPosition modes accurately, flips auto above obstructed toolbars, and snaps to nearest drag anchor', () => {
    const editorRect = { top: 300, left: 200, right: 700, bottom: 380, width: 500, height: 80 };
    const composerRect = { top: 290, left: 190, right: 710, bottom: 430, width: 520, height: 140 };
    const barSize = { width: 220, height: 32 };
    const viewport = { width: 1280, height: 800 };

    // 0. Inside Bottom-Right (default): sits strictly inside editorRect above external toolbars
    const insideBr = computeFloatingBarCoords(editorRect, barSize, viewport, 'inside_br', {
      composerRect,
    });
    expect(insideBr).toEqual({
      top: 380 - 32 - 4,
      left: 700 - 220 - 6,
      resolvedPlacement: 'inside_br',
    });

    // Smart-Shrink collision detection: short line is unobstructed, full-width bottom line crowds the corner
    expect(
      isBottomRightTextCrowded(
        editorRect,
        { top: 356, left: 200, right: 360, bottom: 374, width: 160, height: 18 },
        96,
      ),
    ).toBe(false);
    expect(
      isBottomRightTextCrowded(
        editorRect,
        { top: 356, left: 660, right: 688, bottom: 374, width: 28, height: 18 },
        96,
      ),
    ).toBe(true);

    // 1. Smart Auto on clear composer → bottom-right of outer composer
    const autoClear = computeFloatingBarCoords(editorRect, barSize, viewport, 'auto', {
      composerRect,
      hasBottomObstruction: false,
    });
    expect(autoClear.resolvedPlacement).toBe('bottom');
    expect(autoClear.top).toBe(436);
    expect(autoClear.left).toBe(710 - 220);

    // 2. Smart Auto when emoji/send toolbar obstructs bottom strip → flips cleanly Above Top-Right
    const autoObstructed = computeFloatingBarCoords(editorRect, barSize, viewport, 'auto', {
      composerRect,
      hasBottomObstruction: true,
    });
    expect(autoObstructed.resolvedPlacement).toBe('above');
    expect(autoObstructed.top).toBe(290 - 32 - 8);
    expect(autoObstructed.left).toBe(710 - 220);

    // 3. Explicit Above Left & Bottom Left
    const aboveLeft = computeFloatingBarCoords(editorRect, barSize, viewport, 'above_left', {
      composerRect,
    });
    expect(aboveLeft).toEqual({ top: 250, left: 190, resolvedPlacement: 'above_left' });

    const bottomLeft = computeFloatingBarCoords(editorRect, barSize, viewport, 'bottom_left', {
      composerRect,
    });
    expect(bottomLeft).toEqual({ top: 436, left: 190, resolvedPlacement: 'bottom_left' });

    // 4. Fixed Screen Corners (Bottom-Right & Bottom-Left Docked)
    const cornerBr = computeFloatingBarCoords(editorRect, barSize, viewport, 'corner_br');
    expect(cornerBr).toEqual({
      top: 800 - 32 - 14,
      left: 1280 - 220 - 16,
      resolvedPlacement: 'corner_br',
    });

    const cornerBl = computeFloatingBarCoords(editorRect, barSize, viewport, 'corner_bl');
    expect(cornerBl).toEqual({
      top: 800 - 32 - 14,
      left: 16,
      resolvedPlacement: 'corner_bl',
    });

    // 5. Drag-to-Snap generates 7 concrete targets (including Inside Box) and snaps to closest
    const targets = computeSnapTargets(editorRect, barSize, viewport, composerRect);
    expect(targets).toHaveLength(7);
    expect(findNearestSnapTarget({ x: 1200, y: 780 }, targets)?.position).toBe('corner_br');
    expect(findNearestSnapTarget({ x: 40, y: 780 }, targets)?.position).toBe('corner_bl');
    expect(findNearestSnapTarget({ x: 220, y: 250 }, targets)?.position).toBe('above_left');
    expect(findNearestSnapTarget({ x: 590, y: 360 }, targets)?.position).toBe('inside_br');
  });

  it('resolveAnchorContext detects outer chat composer and bottom-docked emoji/send toolbar obstruction', () => {
    const form = document.createElement('form');
    const ta = document.createElement('textarea');
    const sendBtn = document.createElement('button');
    sendBtn.textContent = 'Send';
    form.append(ta, sendBtn);
    document.body.appendChild(form);

    vi.spyOn(ta, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 680, 500, 50));
    vi.spyOn(form, 'getBoundingClientRect').mockReturnValue(new DOMRect(90, 675, 520, 105));
    vi.spyOn(sendBtn, 'getBoundingClientRect').mockReturnValue(new DOMRect(540, 740, 56, 30));

    const ctx = resolveAnchorContext(ta, { width: 1280, height: 800 });
    expect(ctx.composerRect.bottom).toBe(780);
    expect(ctx.hasBottomObstruction).toBe(true);

    form.remove();
  });

  it('keeps destructive report management admin-only while allowing content scripts to save reports and drag-snap positions', () => {
    expect(ADMIN_ONLY_REQUEST_TYPES.has('DELETE_ISSUE_REPORT')).toBe(true);
    expect(ADMIN_ONLY_REQUEST_TYPES.has('CLEAR_ISSUE_REPORTS')).toBe(true);
    expect(ADMIN_ONLY_REQUEST_TYPES.has('SAVE_ISSUE_REPORT')).toBe(false);
    expect(ADMIN_ONLY_REQUEST_TYPES.has('SET_SITE_BAR_POSITION')).toBe(false);
  });
});
