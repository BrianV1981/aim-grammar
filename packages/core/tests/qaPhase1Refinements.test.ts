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

  it('#117: demotes SentenceCapitalization after ?/!/:;/— with Tutor card, guards offset-0 tech/brand/ellipsis tokens, and keeps normal offset-0 active', async () => {
    const demotedOrUnchanged = [
      'Alas! this happiness of hers was not to last much longer.',
      'Reader! hark you, my friend! Do not begin the story of my life till I have told you a short tale.',
      '“Ah, is it you, Dantès?” cried the man in the skiff. “What’s the matter? and why have you such an air of sadness aboard?”',
      'Ought the public, therefore, to give no attention, it may be asked, to the education of the people? Or if it ought to give any, what are the different parts of education which it ought to attend to in the different orders of the people? and in what manner ought it to attend to them?',
      '(why couldn’t he have told her the crude and brutal truth straight out? she knew it, after all)',
      'She had one goal: find the missing ledger.',
      'He paused—and then walked away.',
      'We met Mme. de Valois and viz. the committee on st. James Road.',
      'iPhone battery life improved this year.',
      'eBay shipped the package early.',
      'macOS runs the local engine cleanly.',
      'x86 machines still work fine.',
      'npm runs our build scripts.',
      'user@host replied to the thread.',
      'src/main builds cleanly.',
      '...and then we left the hall.',
      '“…and then she smiled.”',
    ];

    for (const input of demotedOrUnchanged) {
      const issues = await linter.lint(input, defaultOpts);
      const fixed = computeBulkFix(input, issues, 'safe').fixedText;
      expect(fixed, `Unexpected Fix Safe capitalization on: ${input}`).toBe(input);
    }

    // Verify demoted ?/! issue still provides an educational suggestion card rather than deleting the signal
    const exclamIssues = await linter.lint(
      'Alas! this happiness of hers was not to last much longer.',
      defaultOpts,
    );
    const capIssue = exclamIssues.find((i) => i.ruleId === 'SentenceCapitalization');
    expect(capIssue).toBeDefined();
    expect(capIssue?.safeForBulkFix).toBe(false);
    expect(capIssue?.severity).toBe('suggestion');
    expect(capIssue?.lesson.title).toBe('Capitalization After Punctuation');

    // Verify everyday real-user offset-0 and post-period capitalization STILL fixes in Fix Safe
    const realUserInput = 'this is a test. next we ship.';
    const realUserIssues = await linter.lint(realUserInput, defaultOpts);
    expect(computeBulkFix(realUserInput, realUserIssues, 'safe').fixedText).toBe(
      'This is a test. Next we ship.',
    );
  });
});
