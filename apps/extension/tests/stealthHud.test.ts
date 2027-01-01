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
});
