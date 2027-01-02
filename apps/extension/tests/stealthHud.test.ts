import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  buildGrammarLesson,
  mergeSettings,
  toContentScriptSettings,
  type GrammarIssue,
} from '@aim-grammar/core';
import { shouldAutoSkipCompactInput } from '../src/content/editorAdapter.js';
import { ShadowOverlay } from '../src/content/overlay.js';
import { SHADOW_STYLES } from '../src/content/overlayStyles.js';

function makeTypoIssue(): GrammarIssue {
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
  };
}

function makeCallbacks(onToggleHidden = vi.fn()) {
  return {
    onApplySuggestion: vi.fn(),
    onBulkFix: vi.fn(),
    onSmartFix: vi.fn(async () => {}),
    onFixAdvisoryIssue: vi.fn(async () => ({ replacementText: '', engineLabel: '' })),
    onUndoLastBulk: vi.fn(),
    onAddToDictionary: vi.fn(),
    onDisableRule: vi.fn(),
    onToggleMode: vi.fn(),
    onToggleHidden,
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
  };
}

describe('#61: Stealth HUD, Quiet Mode, Eyeball Hide Toggle & Compact-Form Auto-Skip', () => {
  it('auto-skips short (<120px) and utility single-line inputs while keeping prose inputs & textareas active', () => {
    const narrowInput = document.createElement('input');
    narrowInput.type = 'text';
    expect(shouldAutoSkipCompactInput(narrowInput, { width: 96, height: 28 })).toBe(true);

    const filterInput = document.createElement('input');
    filterInput.type = 'text';
    filterInput.placeholder = 'Filter issues by keyword';
    expect(shouldAutoSkipCompactInput(filterInput, { width: 260, height: 32 })).toBe(true);

    const combobox = document.createElement('input');
    combobox.type = 'text';
    combobox.setAttribute('role', 'combobox');
    expect(shouldAutoSkipCompactInput(combobox, { width: 260, height: 32 })).toBe(true);

    const numericMode = document.createElement('input');
    numericMode.type = 'text';
    numericMode.setAttribute('inputmode', 'numeric');
    expect(shouldAutoSkipCompactInput(numericMode, { width: 220, height: 32 })).toBe(true);

    const proseSubject = document.createElement('input');
    proseSubject.type = 'text';
    proseSubject.name = 'subject';
    proseSubject.placeholder = 'Email subject line';
    expect(shouldAutoSkipCompactInput(proseSubject, { width: 320, height: 34 })).toBe(false);

    const ta = document.createElement('textarea');
    expect(shouldAutoSkipCompactInput(ta, { width: 90, height: 60 })).toBe(false);

    const ce = document.createElement('div');
    ce.contentEditable = 'true';
    expect(shouldAutoSkipCompactInput(ce, { width: 90, height: 40 })).toBe(false);
  });

  it('renders Eyeball hide button, collapses to corner restore pip when hidden, and applies Stealth/Scale/Opacity/Quiet Mode attributes', () => {
    const onToggleHidden = vi.fn();
    const overlay = new ShadowOverlay(makeCallbacks(onToggleHidden));

    const ta = document.createElement('textarea');
    ta.value = 'I shoudl test stealth mode.';
    vi.spyOn(ta, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 40, 420, 90));
    document.body.appendChild(ta);

    const issue = makeTypoIssue();
    const stealthSettings = toContentScriptSettings(
      mergeSettings({
        ...DEFAULT_SETTINGS,
        hudDensity: 'stealth',
        hudScale: 80,
        hudIdleOpacity: 35,
        hudTransparentBg: true,
        quietMode: false,
      }),
    );

    overlay.render(ta, [issue], stealthSettings, { overlayHidden: false });
    const shadow = document.getElementById('aim-grammar-root')?.shadowRoot;
    expect(shadow).toBeTruthy();

    const bar = shadow?.querySelector('.ag-bar') as HTMLDivElement;
    const pip = shadow?.querySelector('.ag-restore-pip') as HTMLButtonElement;
    const eyeBtn = shadow?.querySelector('.ag-eye-btn') as HTMLButtonElement;

    expect(bar.style.display).toBe('flex');
    expect(pip.style.display).toBe('none');
    expect(bar.getAttribute('data-density')).toBe('stealth');
    expect(bar.getAttribute('data-transparent-bg')).toBe('true');
    expect(bar.style.getPropertyValue('--ag-bar-scale')).toBe('0.8');
    // #126: Verify HUD scaling uses crisp native zoom (not blurry transform: scale())
    // and compact 20px native capsule buttons so 100% fits cleanly below the preceding text line.
    const styleEl = shadow?.querySelector('style');
    expect(styleEl?.textContent).toContain('zoom: var(--ag-bar-scale, 1)');
    expect(styleEl?.textContent).not.toContain('transform: scale(var(--ag-bar-scale, 1))');
    expect(styleEl?.textContent).toContain('width: 20px;\n  height: 20px;');
    expect(bar.style.getPropertyValue('--ag-bar-idle-opacity')).toBe('0.35');
    expect(eyeBtn).toBeTruthy();

    // Clicking Eyeball triggers onToggleHidden
    eyeBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(onToggleHidden).toHaveBeenCalledTimes(1);

    // Hidden state hides bar & underlines and surfaces corner restore pip with issue count
    overlay.render(ta, [issue], stealthSettings, { overlayHidden: true });
    expect(bar.style.display).toBe('none');
    expect(pip.style.display).toBe('inline-flex');
    expect(pip.textContent).toContain('1');

    pip.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(onToggleHidden).toHaveBeenCalledTimes(2);

    // Quiet Mode hides bar completely on clean text, surfaces quiet-dot badge when issues exist
    const quietSettings = toContentScriptSettings(
      mergeSettings({ ...DEFAULT_SETTINGS, quietMode: true }),
    );
    overlay.render(ta, [], quietSettings, { overlayHidden: false });
    expect(bar.style.display).toBe('none');

    overlay.render(ta, [issue], quietSettings, { overlayHidden: false });
    expect(bar.style.display).toBe('flex');
    expect(bar.getAttribute('data-quiet-dot')).toBe('true');
    expect(shadow?.querySelector('.ag-counts')?.textContent).toBe('1');

    // #85/#86 Smart-Shrink Compact Capsule is the default density with always-present drag handle,
    // hover Power button, compact AIM spark + red count pill (or clean checkmark)
    const defaultBadgeSettings = toContentScriptSettings(mergeSettings(DEFAULT_SETTINGS));
    expect(defaultBadgeSettings.hudDensity).toBe('badge');
    expect(defaultBadgeSettings.floatingBarPosition).toBe('inside_br');
    overlay.render(ta, [issue], defaultBadgeSettings, { overlayHidden: false });
    expect(bar.getAttribute('data-density')).toBe('badge');
    expect(shadow?.querySelector('.ag-drag-handle')).toBeTruthy();
    expect(shadow?.querySelector('.ag-power-btn')).toBeTruthy();
    expect(shadow?.querySelector('.ag-crowded-dot')).toBeTruthy();
    const countWithErr = shadow?.querySelector('.ag-count-pill') as HTMLButtonElement;
    expect(countWithErr).toBeTruthy();
    expect(countWithErr.classList.contains('spelling')).toBe(true);
    expect(countWithErr.textContent).toBe('1');

    overlay.render(ta, [], defaultBadgeSettings, { overlayHidden: false });
    const cleanPill = shadow?.querySelector('.ag-count-pill') as HTMLButtonElement;
    expect(cleanPill.classList.contains('clean')).toBe(true);
    expect(cleanPill.querySelector('svg')).toBeTruthy();

    // #98: data-anchor-side reflects right vs left anchoring for zero-shift hover expansion
    expect(bar.getAttribute('data-anchor-side')).toBe('right');
    const leftSettings = toContentScriptSettings(
      mergeSettings({ ...DEFAULT_SETTINGS, floatingBarPosition: 'bottom_left' }),
    );
    overlay.render(ta, [issue], leftSettings, { overlayHidden: false });
    expect(bar.getAttribute('data-anchor-side')).toBe('left');

    ta.remove();
    document.getElementById('aim-grammar-root')?.remove();
  });

  it('#98: scopes Quiet Mode CSS away from Compact Capsule and enforces zero-shift hover flex order in overlay and Dashboard preview', () => {
    // Overlay styles must scope quiet-dot strictly to non-capsule modes so Compact Capsule never explodes standard buttons on hover
    expect(SHADOW_STYLES).toContain(
      '.ag-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"])',
    );
    expect(SHADOW_STYLES).not.toMatch(/\.ag-bar\[data-quiet-dot="true"\]:hover\s+\.ag-btn/);
    expect(SHADOW_STYLES).toContain('.ag-bar[data-density="badge"][data-anchor-side="right"] .ag-hover-ctrl');
    expect(SHADOW_STYLES).toContain('.ag-bar[data-density="badge"][data-anchor-side="left"] .ag-hover-ctrl');

    // Dashboard Live Preview must share the same Quiet-Mode scoping and zero duplicate eyeball buttons
    const dashHtml = readFileSync(resolve(process.cwd(), 'public/dashboard.html'), 'utf8');
    expect(dashHtml).toContain(
      '.preview-bar[data-quiet-dot="true"]:not([data-density="badge"]):not([data-density="compact"])',
    );
    expect(dashHtml).not.toContain('title="Eyeball Quick-Hide (Alt+Shift+H)"');
    expect(dashHtml.match(/preview-eye-btn/g)?.length).toBe(1);
    expect(dashHtml).toContain('.preview-bar[data-density="badge"][data-anchor-side="right"] .preview-hover-ctrl');
  });

  it('#137 (BUG-21 & BUG-26): isolates position:fixed on unzoomed .ag-bar-shell and scrubs @mentions/cross-repo refs/newlines in inline Open GitHub Ticket URLs', () => {
    // BUG-21: .ag-bar-shell holds position:fixed (unzoomed), inner .ag-bar holds zoom without position:fixed
    expect(SHADOW_STYLES).toMatch(/\.ag-bar-shell\s*\{[^}]*position:\s*fixed;/);
    expect(SHADOW_STYLES).not.toMatch(/\.ag-bar\s*\{[^}]*position:\s*fixed;/);

    const ta = document.createElement('textarea');
    ta.value = 'Check teh line.';
    vi.spyOn(ta, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 40, 420, 90));
    document.body.appendChild(ta);

    const issue: GrammarIssue = {
      id: 'SpellCheck:6:9',
      ruleId: 'SpellCheck',
      lintKind: 'Spelling',
      category: 'spelling',
      severity: 'error',
      span: { start: 6, end: 9 },
      problemText: 'teh @torvalds',
      message: 'Did you mean the?',
      suggestions: [
        { kind: 'replace', replacementText: 'the', label: 'the @octocat\n### BadHeading' },
      ],
      safeForSpellingFix: true,
      safeForBulkFix: true,
      lesson: buildGrammarLesson('SpellCheck', 'Spelling', 'Did you mean the?'),
    };

    const overlay = new ShadowOverlay({
      ...makeCallbacks(vi.fn()),
      onSaveIssueReport: vi.fn(async () => {}),
    });

    const scaledSettings = toContentScriptSettings(
      mergeSettings({ ...DEFAULT_SETTINGS, hudScale: 75 }),
    );
    overlay.render(ta, [issue], scaledSettings, { overlayHidden: false });
    const shadow = document.getElementById('aim-grammar-root')?.shadowRoot;
    const shell = shadow?.querySelector('.ag-bar-shell') as HTMLDivElement;
    const bar = shadow?.querySelector('.ag-bar') as HTMLDivElement;
    expect(shell).toBeTruthy();
    expect(shell.contains(bar)).toBe(true);
    expect(shell.style.display).toBe('inline-flex');
    expect(shell.style.top).toMatch(/px$/);
    expect(bar.style.top).toBe('');
    expect(bar.style.left).toBe('');
    expect(bar.style.right).toBe('');
    expect(bar.style.getPropertyValue('--ag-bar-scale')).toBe('0.75');

    // BUG-26: Inline popover Open GitHub Ticket scrubs title, suggestions, and notes
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    try {
      (
        overlay as unknown as {
          openPopover: (
            issueArg: GrammarIssue,
            rect: { top: number; left: number; width: number; height: number },
            settingsArg: typeof scaledSettings,
          ) => void;
        }
      ).openPopover(issue, { top: 50, left: 60, width: 40, height: 18 }, scaledSettings);

      const reportBtn = shadow?.querySelector('.ag-learn-btn.report') as HTMLButtonElement;
      expect(reportBtn).toBeTruthy();
      reportBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

      const noteArea = shadow?.querySelector('.ag-report-box textarea') as HTMLTextAreaElement;
      expect(noteArea).toBeTruthy();
      noteArea.value = 'Check @BrianV1981 and foo/bar#99\n### InjectedHeading';
      noteArea.dispatchEvent(new Event('input', { bubbles: true }));

      const ghBtn = shadow?.querySelector('.ag-chip-github') as HTMLButtonElement;
      expect(ghBtn).toBeTruthy();
      ghBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

      expect(openSpy).toHaveBeenCalledTimes(1);
      const openedUrl = String(openSpy.mock.calls[0][0]);
      const parsed = new URL(openedUrl);
      const titleParam = parsed.searchParams.get('title') ?? '';
      const bodyParam = parsed.searchParams.get('body') ?? '';

      expect(titleParam).not.toMatch(/@torvalds/);
      expect(titleParam).toContain('@\u200Btorvalds');
      expect(titleParam).not.toContain('\n');

      expect(bodyParam).not.toMatch(/@BrianV1981/);
      expect(bodyParam).not.toMatch(/@octocat/);
      expect(bodyParam).not.toMatch(/\bfoo\/bar#99\b/);
      expect(bodyParam).not.toMatch(/^###\s+BadHeading/m);
      expect(bodyParam).not.toMatch(/^###\s+InjectedHeading/m);
      expect(bodyParam).toContain('@\u200BBrianV1981');
      expect(bodyParam).toContain('foo/\u200Bbar#\u200B99');
    } finally {
      openSpy.mockRestore();
      ta.remove();
      document.getElementById('aim-grammar-root')?.remove();
    }
  });

  it('#139: styles non-auto spelling suggestions distinctly, steps through review-only popovers on pill/Review clicks, and exposes Smart Fix All in the ✨ menu', async () => {
    const ce = document.createElement('div');
    ce.setAttribute('contenteditable', 'true');
    ce.textContent = 'Check FooBarBaz and QuxQuux.';
    vi.spyOn(ce, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 40, 420, 90));
    const origGetClientRects = Range.prototype.getClientRects;
    Range.prototype.getClientRects = () =>
      [new DOMRect(40, 55, 64, 18)] as unknown as DOMRectList;
    document.body.appendChild(ce);

    const reviewIssue1: GrammarIssue = {
      id: 'SpellCheck:6:15',
      ruleId: 'SpellCheck',
      lintKind: 'Spelling',
      category: 'spelling',
      severity: 'suggestion',
      span: { start: 6, end: 15 },
      problemText: 'FooBarBaz',
      message: 'Possible proper noun or typo.',
      suggestions: [{ kind: 'replace', replacementText: 'Foobar', label: 'Foobar' }],
      safeForSpellingFix: false,
      safeForBulkFix: false,
      lesson: buildGrammarLesson('SpellCheck', 'Spelling', 'Review suggestion.'),
    };
    const reviewIssue2: GrammarIssue = {
      ...reviewIssue1,
      id: 'SpellCheck:20:27',
      span: { start: 20, end: 27 },
      problemText: 'QuxQuux',
      suggestions: [{ kind: 'replace', replacementText: 'Quux', label: 'Quux' }],
    };

    const onBulkFix = vi.fn();
    const onSmartFix = vi.fn(async () => {});
    const overlay = new ShadowOverlay({
      ...makeCallbacks(vi.fn()),
      onBulkFix,
      onSmartFix,
    });

    try {
      const badgeSettings = toContentScriptSettings(mergeSettings(DEFAULT_SETTINGS));
      overlay.render(ce, [reviewIssue1, reviewIssue2], badgeSettings, { overlayHidden: false });
      const shadow = document.getElementById('aim-grammar-root')?.shadowRoot;

      // 1. Review-only spelling suggestions render dashed amber .ag-underline.spelling.suggestion
      const marks = Array.from(shadow?.querySelectorAll('.ag-underline') ?? []);
      expect(marks.length).toBeGreaterThanOrEqual(2);
      expect(marks[0].classList.contains('spelling')).toBe(true);
      expect(marks[0].classList.contains('suggestion')).toBe(true);

      // 2. Clicking countPill when safeCount === 0 opens & cycles through review popovers
      const pill = shadow?.querySelector('.ag-count-pill') as HTMLButtonElement;
      expect(pill.classList.contains('has-warnings')).toBe(true);
      pill.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      expect(shadow?.querySelector('.ag-problem')?.textContent).toBe('FooBarBaz');

      pill.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      expect(shadow?.querySelector('.ag-problem')?.textContent).toBe('QuxQuux');
      expect(onBulkFix).not.toHaveBeenCalled();

      // 3. Standard mode renders actionable Review (2) button when safeCount === 0
      const stdSettings = toContentScriptSettings(
        mergeSettings({ ...DEFAULT_SETTINGS, hudDensity: 'standard' }),
      );
      overlay.render(ce, [reviewIssue1, reviewIssue2], stdSettings, { overlayHidden: false });
      const reviewBtn = shadow?.querySelector('.ag-review-btn') as HTMLButtonElement;
      expect(reviewBtn).toBeTruthy();
      expect(reviewBtn.textContent).toBe('Review (2)');

      // 4. ✨ menu exposes 1-click Smart Fix All at top
      overlay.render(ce, [reviewIssue1], badgeSettings, { overlayHidden: false });
      const sparkBtn = shadow?.querySelector('.aim-spark') as HTMLButtonElement;
      sparkBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      const smartItem = shadow?.querySelector('.ag-ai-smart-fix') as HTMLButtonElement;
      expect(smartItem).toBeTruthy();
      smartItem.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      await Promise.resolve();
      expect(onSmartFix).toHaveBeenCalledTimes(1);
    } finally {
      Range.prototype.getClientRects = origGetClientRects;
      ce.remove();
      document.getElementById('aim-grammar-root')?.remove();
    }
  });
});
