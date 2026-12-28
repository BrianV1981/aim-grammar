import { describe, expect, it } from 'vitest';
import { maskTechnicalSyntax, overlapsMaskedRange } from '../src/masking.js';

describe('maskTechnicalSyntax', () => {
  it('preserves exact length and newlines while masking code, URLs, handles, and identifiers', () => {
    const input = [
      'Check `const x = getUserData();` and https://example.com/foo/bar?q=1',
      'Ping @brian_dev about user_profile_id and camelCaseVar.',
      '```ts',
      'const mispelledVar = "do not lint inside code";',
      '```',
      'Actual mispeled prose here.',
    ].join('\n');

    const { maskedText, maskedRanges } = maskTechnicalSyntax(input);

    expect(maskedText.length).toBe(input.length);
    expect(maskedText.split('\n').length).toBe(input.split('\n').length);
    expect(maskedText).not.toContain('getUserData');
    expect(maskedText).not.toContain('https://example.com');
    expect(maskedText).not.toContain('@brian_dev');
    expect(maskedText).not.toContain('user_profile_id');
    expect(maskedText).not.toContain('camelCaseVar');
    expect(maskedText).not.toContain('mispelledVar');
    expect(maskedText).toContain('Actual mispeled prose here.');
    expect(maskedRanges.length).toBeGreaterThan(0);

    const proseIdx = input.indexOf('mispeled');
    expect(
      overlapsMaskedRange({ start: proseIdx, end: proseIdx + 'mispeled'.length }, maskedRanges),
    ).toBe(false);

    const codeIdx = input.indexOf('mispelledVar');
    expect(
      overlapsMaskedRange({ start: codeIdx, end: codeIdx + 'mispelledVar'.length }, maskedRanges),
    ).toBe(true);
  });

  it('keeps markdown link label prose visible while masking only the URL', () => {
    const input = 'Read [this mispeled guide](https://example.com/docs/mispelled) now.';
    const { maskedText } = maskTechnicalSyntax(input);

    expect(maskedText.length).toBe(input.length);
    expect(maskedText).toContain('this mispeled guide');
    expect(maskedText).not.toContain('https://example.com');
  });
});
