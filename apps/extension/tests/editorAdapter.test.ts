import { describe, expect, it, vi } from 'vitest';
import { buildGrammarLesson, type AppliedFix } from '@aim-grammar/core';
import {
  applyBulkFixesToEditor,
  applyInversePatchesToEditor,
  applySpanFixToEditor,
  buildInversePatches,
  findEditableRoot,
  getAllSpanClientRects,
  getEditorSelection,
  getEditorText,
  replaceEditorSelection,
} from '../src/content/editorAdapter.js';

describe('editorAdapter', () => {
  it('excludes password, email, search, and credit-card fields for privacy', () => {
    const pw = document.createElement('input');
    pw.type = 'password';
    expect(findEditableRoot(pw)).toBeNull();

    const cc = document.createElement('input');
    cc.type = 'text';
    cc.autocomplete = 'cc-number';
    expect(findEditableRoot(cc)).toBeNull();

    const normal = document.createElement('input');
    normal.type = 'text';
    expect(findEditableRoot(normal)).toBe(normal);

    const ta = document.createElement('textarea');
    expect(findEditableRoot(ta)).toBe(ta);
  });

  it('applies single and bulk spelling fixes cleanly to textarea without offset corruption', () => {
    const ta = document.createElement('textarea');
    ta.value = 'I shoudl corect all misspells fast.';
    document.body.appendChild(ta);

    const lesson = buildGrammarLesson('SpellCheck', 'Spelling', 'Possible typo');
    const fixes: AppliedFix[] = [
      {
        issueId: '1',
        ruleId: 'SpellCheck',
        category: 'spelling',
        problemText: 'shoudl',
        replacementText: 'should',
        originalSpan: { start: 2, end: 8 },
        message: 'typo',
        lesson,
      },
      {
        issueId: '2',
        ruleId: 'SpellCheck',
        category: 'spelling',
        problemText: 'corect',
        replacementText: 'correct',
        originalSpan: { start: 9, end: 15 },
        message: 'typo',
        lesson,
      },
      {
        issueId: '3',
        ruleId: 'SpellCheck',
        category: 'spelling',
        problemText: 'misspells',
        replacementText: 'misspellings',
        originalSpan: { start: 20, end: 29 },
        message: 'typo',
        lesson,
      },
    ];

    const ok = applyBulkFixesToEditor(
      ta,
      fixes,
      'I should correct all misspellings fast.',
    );
    expect(ok).toBe(true);
    expect(getEditorText(ta)).toBe('I should correct all misspellings fast.');
    ta.remove();
  });

  it('applies back-to-front bulk fixes inside contenteditable while preserving rich HTML markup', () => {
    const div = document.createElement('div');
    div.contentEditable = 'true';
    div.innerHTML = 'We <b>shoudl</b> <i>corect</i> this fast.';
    document.body.appendChild(div);

    const text = getEditorText(div);
    expect(text).toBe('We shoudl corect this fast.');

    const lesson = buildGrammarLesson('SpellCheck', 'Spelling', 'Possible typo');
    const fixes: AppliedFix[] = [
      {
        issueId: '1',
        ruleId: 'SpellCheck',
        category: 'spelling',
        problemText: 'shoudl',
        replacementText: 'should',
        originalSpan: { start: 3, end: 9 },
        message: 'typo',
        lesson,
      },
      {
        issueId: '2',
        ruleId: 'SpellCheck',
        category: 'spelling',
        problemText: 'corect',
        replacementText: 'correct',
        originalSpan: { start: 10, end: 16 },
        message: 'typo',
        lesson,
      },
    ];

    const ok = applyBulkFixesToEditor(div, fixes, 'We should correct this fast.');
    expect(ok).toBe(true);
    expect(getEditorText(div)).toBe('We should correct this fast.');
    // Bold and italic nodes preserved!
    expect(div.querySelector('b')?.textContent).toBe('should');
    expect(div.querySelector('i')?.textContent).toBe('correct');

    // Also test single span replacement
    const singleOk = applySpanFixToEditor(div, { start: 23, end: 27 }, 'quickly', 'replace');
    expect(singleOk).toBe(true);
    expect(getEditorText(div)).toBe('We should correct this quickly.');
    div.remove();
  });

  it('extracts and replaces only the selected range in textarea and contenteditable', () => {
    const ta = document.createElement('textarea');
    ta.value = 'Keep this first part. Fix this messy part. Keep the end.';
    document.body.appendChild(ta);
    ta.setSelectionRange(22, 42);

    const sel = getEditorSelection(ta);
    expect(sel.isCollapsed).toBe(false);
    expect(sel.text).toBe('Fix this messy part.');

    const replaced = replaceEditorSelection(ta, sel, 'Keep this clean part.');
    expect(replaced).toBe(true);
    expect(ta.value).toBe('Keep this first part. Keep this clean part. Keep the end.');
    ta.remove();

    const div = document.createElement('div');
    div.contentEditable = 'true';
    div.innerHTML = 'Intro text. <span>Bad sentence here.</span> Outro text.';
    document.body.appendChild(div);
    const spanText = div.querySelector('span')?.firstChild as Text;
    const range = document.createRange();
    range.setStart(spanText, 0);
    range.setEnd(spanText, spanText.data.length);
    const winSel = window.getSelection();
    winSel?.removeAllRanges();
    winSel?.addRange(range);

    const ceSel = getEditorSelection(div);
    expect(ceSel.isCollapsed).toBe(false);
    expect(ceSel.text).toBe('Bad sentence here.');
    expect(replaceEditorSelection(div, ceSel, 'Clean sentence here.')).toBe(true);
    expect(getEditorText(div)).toBe('Intro text. Clean sentence here. Outro text.');
    div.remove();
  });

  it('M1/M3: preserves rich HTML on inverse-patch Undo, skips hidden/style/script nodes, and cleans up batched DOM mirrors', () => {
    const div = document.createElement('div');
    div.contentEditable = 'true';
    div.innerHTML = '<style>.x{}</style><span style="display:none">hidden</span>We <b>shoudl</b> <i>corect</i> this.';
    document.body.appendChild(div);

    // Hidden & style nodes excluded from extracted text
    expect(getEditorText(div)).toBe('We shoudl corect this.');

    const lesson = buildGrammarLesson('SpellCheck', 'Spelling', 'typo');
    const fixes: AppliedFix[] = [
      {
        issueId: '1',
        ruleId: 'SpellCheck',
        category: 'spelling',
        problemText: 'shoudl',
        replacementText: 'should',
        originalSpan: { start: 3, end: 9 },
        message: 'typo',
        lesson,
      },
      {
        issueId: '2',
        ruleId: 'SpellCheck',
        category: 'spelling',
        problemText: 'corect',
        replacementText: 'correct',
        originalSpan: { start: 10, end: 16 },
        message: 'typo',
        lesson,
      },
    ];

    applyBulkFixesToEditor(div, fixes, 'We should correct this.');
    expect(getEditorText(div)).toBe('We should correct this.');

    // Undo via inverse patches preserves <b> and <i> tags!
    const inverse = buildInversePatches(fixes);
    applyInversePatchesToEditor(div, inverse, 'We shoudl corect this.');
    expect(getEditorText(div)).toBe('We shoudl corect this.');
    expect(div.querySelector('b')?.textContent).toBe('shoudl');
    expect(div.querySelector('i')?.textContent).toBe('corect');
    div.remove();

    // Batched mirror measurement always cleans up its temporary DOM element
    const ta = document.createElement('textarea');
    ta.value = 'Testing batched mirror measurement.';
    vi.spyOn(ta, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 200, 60));
    document.body.appendChild(ta);
    const beforeChildren = document.body.children.length;
    getAllSpanClientRects(ta, [
      { start: 0, end: 7 },
      { start: 8, end: 15 },
    ]);
    expect(document.body.children.length).toBe(beforeChildren);
    ta.remove();
  });

  it('#49: supports nested ProseMirror/Lexical/Slate spans, collapsed caret offsets, and Shadow DOM composers', () => {
    // Deep Slate-style nested leaf spans across paragraphs
    const slate = document.createElement('div');
    slate.setAttribute('data-slate-editor', 'true');
    slate.contentEditable = 'true';
    slate.innerHTML =
      '<div data-slate-node="element"><span data-slate-node="text"><span data-slate-leaf="true"><span data-slate-string="true">We shoudl ship fast.</span></span></span></div>' +
      '<div data-slate-node="element"><span data-slate-node="text"><span data-slate-leaf="true"><span data-slate-string="true">It works <strong>decent</strong> today.</span></span></span></div>';
    document.body.appendChild(slate);

    const extracted = getEditorText(slate);
    expect(extracted).toBe('We shoudl ship fast.\nIt works decent today.\n');

    const lesson = buildGrammarLesson('SpellCheck', 'Spelling', 'typo');
    const shoudlStart = extracted.indexOf('shoudl');
    const decentStart = extracted.indexOf('decent');
    const fixes: AppliedFix[] = [
      {
        issueId: 's1',
        ruleId: 'SpellCheck',
        category: 'spelling',
        problemText: 'shoudl',
        replacementText: 'should',
        originalSpan: { start: shoudlStart, end: shoudlStart + 6 },
        message: 'typo',
        lesson,
      },
      {
        issueId: 's2',
        ruleId: 'ContextAdverbForm',
        category: 'grammar',
        problemText: 'decent',
        replacementText: 'decently',
        originalSpan: { start: decentStart, end: decentStart + 6 },
        message: 'adverb',
        lesson,
      },
    ];

    expect(applyBulkFixesToEditor(slate, fixes, '')).toBe(true);
    expect(getEditorText(slate)).toBe('We should ship fast.\nIt works decently today.\n');
    expect(slate.querySelector('strong')?.textContent).toBe('decently');

    // Collapsed caret offset reports exact index (enabling Slash Snippets in contenteditable!)
    const strongText = slate.querySelector('strong')?.firstChild as Text;
    const caretRange = document.createRange();
    caretRange.setStart(strongText, strongText.data.length);
    caretRange.collapse(true);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(caretRange);
    const caretPos = getEditorSelection(slate);
    expect(caretPos.isCollapsed).toBe(true);
    expect(caretPos.end).toBe(getEditorText(slate).indexOf('decently') + 'decently'.length);

    // Inverse-patch Undo restores both paragraphs cleanly while preserving <strong>
    const inverse = buildInversePatches(fixes);
    applyInversePatchesToEditor(slate, inverse, extracted);
    expect(getEditorText(slate)).toBe(extracted);
    expect(slate.querySelector('strong')?.textContent).toBe('decent');
    slate.remove();

    // Shadow DOM nested composer
    const host = document.createElement('div');
    const shadow = host.attachShadow({ mode: 'open' });
    const shadowCe = document.createElement('div');
    shadowCe.contentEditable = 'true';
    shadowCe.innerHTML = 'We <b>shoudl</b> test Shadow DOM.';
    shadow.appendChild(shadowCe);
    document.body.appendChild(host);

    expect(shadowCe.isConnected).toBe(true);
    expect(findEditableRoot(shadowCe)).toBe(shadowCe);
    expect(applySpanFixToEditor(shadowCe, { start: 3, end: 9 }, 'should', 'replace')).toBe(true);
    expect(getEditorText(shadowCe)).toBe('We should test Shadow DOM.');
    expect(shadowCe.querySelector('b')?.textContent).toBe('should');
    host.remove();
  });
});
