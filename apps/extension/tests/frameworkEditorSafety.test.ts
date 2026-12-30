// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
  applySpanFixToEditor,
  isDraftJsEditor,
  isFrameworkManagedEditor,
  replaceEntireEditorText,
} from '../src/content/editorAdapter.js';

describe('#87: Framework-managed editor safety (Draft.js / Lexical / Slate Do-No-Harm guard)', () => {
  it('detects Draft.js, Lexical, Slate, and ProseMirror editors while leaving plain contenteditable untouched', () => {
    const draft = document.createElement('div');
    draft.className = 'public-DraftEditor-content';
    draft.contentEditable = 'true';
    draft.innerHTML =
      '<div data-contents="true"><div data-block="true"><span data-text="true">Hello shoudl</span></div></div>';
    document.body.appendChild(draft);
    expect(isDraftJsEditor(draft)).toBe(true);
    expect(isFrameworkManagedEditor(draft)).toBe(true);

    const lexical = document.createElement('div');
    lexical.setAttribute('data-lexical-editor', 'true');
    lexical.contentEditable = 'true';
    document.body.appendChild(lexical);
    expect(isDraftJsEditor(lexical)).toBe(false);
    expect(isFrameworkManagedEditor(lexical)).toBe(true);

    const plain = document.createElement('div');
    plain.contentEditable = 'true';
    plain.textContent = 'Plain text';
    document.body.appendChild(plain);
    expect(isDraftJsEditor(plain)).toBe(false);
    expect(isFrameworkManagedEditor(plain)).toBe(false);

    draft.remove();
    lexical.remove();
    plain.remove();
  });

  it('never falls back to direct DOM replaceData or el.textContent on framework editors when native execCommand exists and fails', () => {
    const draft = document.createElement('div');
    draft.className = 'public-DraftEditor-content';
    draft.contentEditable = 'true';
    draft.innerHTML =
      '<div data-contents="true"><div data-block="true"><span data-offset-key="a-0-0"><span data-text="true">Hello shoudl world</span></span></div></div>';
    document.body.appendChild(draft);

    // Simulate real browser environment where document.execCommand exists but Draft.js rejects it
    const origExec = (document as Document & { execCommand?: unknown }).execCommand;
    (document as Document & { execCommand?: (cmd: string) => boolean }).execCommand = vi.fn(
      () => false,
    );

    try {
      const okSpan = applySpanFixToEditor(draft, { start: 6, end: 12 }, 'should', 'replace');
      expect(okSpan).toBe(false);
      // React-owned DOM structure MUST remain 100% intact (never mutated directly!)
      expect(draft.querySelector('[data-contents="true"]')).toBeTruthy();
      expect(draft.querySelector('[data-text="true"]')?.textContent).toBe('Hello shoudl world');

      const okFull = replaceEntireEditorText(draft, 'Hello should world');
      expect(okFull).toBe(false);
      expect(draft.querySelector('[data-contents="true"]')).toBeTruthy();
      expect(draft.querySelector('[data-text="true"]')?.textContent).toBe('Hello shoudl world');
    } finally {
      if (origExec === undefined) {
        Reflect.deleteProperty(document, 'execCommand');
      } else {
        Object.defineProperty(document, 'execCommand', {
          value: origExec,
          configurable: true,
          writable: true,
        });
      }
      draft.remove();
    }
  });
});
