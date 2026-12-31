import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  buildGrammarLesson,
  toContentScriptSettings,
  type GrammarIssue,
} from '@aim-grammar/core';
import { ShadowOverlay, isEditorVisuallyAccessible } from '../src/content/overlay.js';
import { extractContentEditable } from '../src/content/editorAdapter.js';

function makeRect(overrides: Partial<DOMRect> = {}): DOMRect {
  const left = overrides.left ?? 40;
  const top = overrides.top ?? 80;
  const width = overrides.width ?? 420;
  const height = overrides.height ?? 120;
  return {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: overrides.right ?? left + width,
    bottom: overrides.bottom ?? top + height,
    toJSON: () => ({}),
  } as DOMRect;
}

function makeIssue(): GrammarIssue {
  return {
    id: 'SpellCheck:2:8',
    ruleId: 'SpellCheck',
    lintKind: 'Spelling',
    category: 'spelling',
    severity: 'error',
    span: { start: 2, end: 8 },
    problemText: 'shoudl',
    message: 'Did you mean "should"?',
    suggestions: [{ kind: 'replace', replacementText: 'should', label: 'should' }],
    safeForSpellingFix: true,
    safeForBulkFix: true,
    lesson: buildGrammarLesson('SpellCheck', 'Spelling', 'Spelling'),
  };
}

describe('QA Phase 1 Overlay Visibility, Viewport Guard & Undo Toast (#90, #91)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('#90 (BUG-04) & #91 (BUG-06): detects CSS-hidden, zero-opacity ancestors, and offscreen scrolled editors', () => {
    const wrapper = document.createElement('div');
    const ta = document.createElement('textarea');
    ta.value = 'I shoudl test this.';
    wrapper.appendChild(ta);
    document.body.appendChild(wrapper);

    vi.spyOn(ta, 'getBoundingClientRect').mockReturnValue(makeRect());
    expect(isEditorVisuallyAccessible(ta)).toBe(true);

    // Ancestor display:none / collapsed rect
    vi.spyOn(ta, 'getBoundingClientRect').mockReturnValue(makeRect({ width: 0, height: 0 }));
    expect(isEditorVisuallyAccessible(ta)).toBe(false);

    // Ancestor visibility:hidden while connected and non-zero rect
    vi.spyOn(ta, 'getBoundingClientRect').mockReturnValue(makeRect());
    wrapper.style.visibility = 'hidden';
    expect(isEditorVisuallyAccessible(ta)).toBe(false);
    wrapper.style.visibility = '';

    // Ancestor opacity:0 while connected and non-zero rect
    wrapper.style.opacity = '0';
    expect(isEditorVisuallyAccessible(ta)).toBe(false);
    wrapper.style.opacity = '1';
    expect(isEditorVisuallyAccessible(ta)).toBe(true);

    // Scrolled completely above viewport
    vi.spyOn(ta, 'getBoundingClientRect').mockReturnValue(
      makeRect({ top: -300, bottom: -180, height: 120 }),
    );
    expect(isEditorVisuallyAccessible(ta)).toBe(false);

    // Scrolled completely below viewport
    vi.spyOn(ta, 'getBoundingClientRect').mockReturnValue(
      makeRect({ top: window.innerHeight + 50, bottom: window.innerHeight + 170, height: 120 }),
    );
    expect(isEditorVisuallyAccessible(ta)).toBe(false);
  });

  it('#90 (BUG-04, BUG-05) & #91 (BUG-06): closes orphaned popovers on hide/offscreen and dismisses stale Undo toasts', () => {
    const ta = document.createElement('textarea');
    ta.value = 'I shoudl test this.';
    document.body.appendChild(ta);
    const rectSpy = vi.spyOn(ta, 'getBoundingClientRect').mockReturnValue(makeRect());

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

    const settings = toContentScriptSettings(DEFAULT_SETTINGS);
    overlay.render(ta, [makeIssue()], settings, {});

    const host = document.getElementById('aim-grammar-root');
    const shadow = host?.shadowRoot;
    expect(shadow).toBeTruthy();

    const barEl = shadow!.querySelector('.ag-bar') as HTMLDivElement;
    const popoverEl = shadow!.querySelector('.ag-popover') as HTMLDivElement;
    const toastEl = shadow!.querySelector('.ag-toast') as HTMLDivElement;
    expect(barEl.style.display).toBe('flex');

    // Simulate a pinned open popover and then hide editor via display:none (0x0 rect)
    popoverEl.style.display = 'block';
    rectSpy.mockReturnValue(makeRect({ width: 0, height: 0 }));
    overlay.render(ta, [makeIssue()], settings, {});
    expect(barEl.style.display).toBe('none');
    expect(popoverEl.style.display).toBe('none');

    // Re-show editor, open popover, then scroll editor offscreen above viewport
    rectSpy.mockReturnValue(makeRect());
    overlay.render(ta, [makeIssue()], settings, {});
    expect(barEl.style.display).toBe('flex');
    popoverEl.style.display = 'block';
    rectSpy.mockReturnValue(makeRect({ top: -600, bottom: -480, height: 120 }));
    overlay.render(ta, [makeIssue()], settings, {});
    expect(barEl.style.display).toBe('none');
    expect(popoverEl.style.display).toBe('none');

    // Undo toast is dismissed by hideUndoToast(), whereas non-undo toast stays visible
    overlay.showToast('Fixed 1 issue', { canUndo: true });
    expect(toastEl.style.display).toBe('block');
    overlay.hideUndoToast();
    expect(toastEl.style.display).toBe('none');

    overlay.showToast('Settings saved');
    expect(toastEl.style.display).toBe('block');
    overlay.hideUndoToast();
    expect(toastEl.style.display).toBe('block');
  });

  it('skips inter-block HTML source indentation text nodes in contenteditable containers', () => {
    const root = document.createElement('div');
    root.contentEditable = 'true';
    root.innerHTML = '\n      <div data-contents="true">\n        <div>Line one.</div>\n        <div>Line two.</div>\n      </div>\n    ';
    document.body.appendChild(root);

    const extracted = extractContentEditable(root);
    expect(extracted.text).toBe('Line one.\nLine two.\n');
  });
});
