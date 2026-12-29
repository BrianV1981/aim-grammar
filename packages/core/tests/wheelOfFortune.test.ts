import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { binary } from 'harper.js/binary';
import { computeBulkFix } from '../src/bulkFix.js';
import { AimLinter } from '../src/linter.js';
import { augmentSpellingCandidates, solveSpellingIssuesIteratively } from '../src/reranker.js';

describe('#73: Wheel-of-Fortune Multi-Pass Solver (Iterative Anchor Propagation, Augmentation & Structural Healing)', () => {
  let linter: AimLinter;

  beforeAll(async () => {
    linter = new AimLinter({ binary, dialect: 'American' });
    await linter.setup();
  }, 20_000);

  afterAll(async () => {
    await linter.dispose();
  });

  it('Wave 0 heals mid-word stray commas ("com,parisons") without merging real comma lists ("red,blue")', async () => {
    const messy = 'Did you run legitimate test and com,parisons?';
    const issues = await linter.lint(messy);
    const fixed = computeBulkFix(messy, issues, 'safe').fixedText;
    expect(fixed).toBe('Did you run legitimate test and comparisons?');

    const list = 'red,blue and yes,no should stay separate.';
    const listIssues = await linter.lint(list);
    const listFixed = computeBulkFix(list, listIssues, 'safe').fixedText;
    expect(listFixed).toContain('red, blue');
    expect(listFixed).toContain('yes, no');
  });

  it('Wave 0 heals accidental mid-word spaces ("cancel ling", "work ing", "method ically") without touching valid phrases', async () => {
    const draft = 'Instead of method ically cancel ling out the easy fixes, we are work ing cleanly.';
    const issues = await linter.lint(draft);
    const fixed = computeBulkFix(draft, issues, 'safe').fixedText;
    expect(fixed).toBe('Instead of methodically canceling out the easy fixes, we are working cleanly.');
  });

  it('Wave 1 augments dropped-vowel candidates so "it trned out" solves to "turned" instead of "trend"', async () => {
    const augmented = augmentSpellingCandidates('trned', [
      { kind: 'replace', replacementText: 'trend', label: 'trend' },
      { kind: 'replace', replacementText: 'toned', label: 'toned' },
    ]);
    expect(augmented.some((s) => s.replacementText === 'turned')).toBe(true);

    const sentence = 'I used autocorrect right above and look how bad it trned out.';
    const issues = await linter.lint(sentence);
    const trned = issues.find((i) => i.problemText === 'trned');
    expect(trned?.suggestions[0]?.replacementText).toBe('turned');
    expect(computeBulkFix(sentence, issues, 'safe').fixedText).toBe(
      'I used autocorrect right above and look how bad it turned out.',
    );
  });

  it('Waves 2–3 iteratively lock easy anchors first and solve 5 consecutive broken words on first guess', async () => {
    const sentence = 'I dnt thnk taht it trned out wel.';
    const issues = await linter.lint(sentence);
    const fixed = computeBulkFix(sentence, issues, 'safe').fixedText;
    expect(fixed).toBe("I don't think that it turned out well.");
  });

  it('prevents bidirectional CompoundNouns churn ("web store" -> "webstore") and gates weak coin-flip bulk guesses', async () => {
    const sentence = 'Proceed, lets get a web store/release packkage put together.';
    const issues = await linter.lint(sentence);
    const fixed = computeBulkFix(sentence, issues, 'safe').fixedText;
    expect(fixed).toContain('web store');
    expect(fixed).toContain("let's");
    expect(fixed).toContain('package');

    // Weak uncontextualized coin flip (two distant unrelated candidates tied) must stay underlined
    // for hover multi-select but NOT auto-overwrite during bulk fix.
    const [weak] = solveSpellingIssuesIteratively('Inspect xqzplm now.', [
      {
        span: { start: 8, end: 14 },
        problemText: 'xqzplm',
        suggestions: [
          { kind: 'replace', replacementText: 'zombies', label: 'zombies' },
          { kind: 'replace', replacementText: 'zephyrs', label: 'zephyrs' },
        ],
      },
    ]);
    expect(weak.suggestions.length).toBe(2);
    expect(weak.safeForBulk).toBe(false);
  });
});
