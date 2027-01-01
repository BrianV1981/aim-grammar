import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { binary } from 'harper.js/binary';
import { AimLinter, computeBulkFix, DEFAULT_SETTINGS } from '../src/index.js';

describe('QA Phase 1 Precision & Educational Refinements (#116-#120)', () => {
  let linter: AimLinter;
  const defaultOpts = {
    enabledLexiconPacks: DEFAULT_SETTINGS.enabledLexiconPacks,
    personalDictionary: DEFAULT_SETTINGS.personalDictionary,
    disabledRules: DEFAULT_SETTINGS.disabledRules,
    syntaxMasking: DEFAULT_SETTINGS.syntaxMasking,
  };

  beforeAll(async () => {
    linter = new AimLinter({ binary, dialect: 'American' });
    await linter.setup();
  });

  afterAll(async () => {
    await linter.dispose();
  });

  it('#116: suppresses SpellCheck on sentence-final "I.", Roman numeral lists, and scoped single-letter markers', async () => {
    const unchangedCases = [
      'Nor I. I have not seen him.',
      'He was even more timid than I. It seemed as though he were holding on to me.',
      'The heads into which this member of the government may be considered are: I. The qualification of senators; II. The appointment of them by the state legislatures; III. The equality of representation in the Senate; IV. The powers of the House.',
      '“D’Artagnan and I. Or rather, to observe the chronological order, I and d’Artagnan,” replied Athos.',
      'A. First item.\nB. Second item.',
      'J. Smith attended the meeting.',
    ];

    for (const input of unchangedCases) {
      const issues = await linter.lint(input, defaultOpts);
      expect(
        issues.filter((i) => i.ruleId === 'SpellCheck' && /^[A-Z]+\.$/.test(i.problemText.trim())),
        `Unexpected SpellCheck on marker/Roman numeral in: ${input}`,
      ).toHaveLength(0);
      const fixed = computeBulkFix(input, issues, 'safe').fixedText;
      expect(fixed, `Unexpected Fix Safe mutation on: ${input}`).toBe(input);
    }
  });
});
