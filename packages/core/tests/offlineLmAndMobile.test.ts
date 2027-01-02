import { describe, expect, it } from 'vitest';
import { binaryInlined } from 'harper.js/binaryInlined';
import {
  AimLinter,
  computeBulkFix,
  getOfflineBigramStrength,
  getOfflineLmStats,
  getWordFrequencyRank,
  getWordZipfScore,
} from '../src/index.js';

describe('#81: 30K/50K Quantized Offline LM, Universal Mobile SMS Fixes & Precision Shield', () => {
  it('loads 30,000 unigrams and 50,000 quantized bigrams offline with O(log N) lookup accuracy', () => {
    const t0 = performance.now();
    const stats = getOfflineLmStats();
    const initMs = performance.now() - t0;

    expect(stats.unigrams).toBe(30_000);
    expect(stats.bigrams).toBe(50_000);
    expect(initMs).toBeLessThan(250);

    // Top unigram ranks & Zipf scores
    expect(getWordFrequencyRank('the')).toBe(0);
    expect(getWordZipfScore('the')).toBeGreaterThanOrEqual(7.0);
    expect(getWordFrequencyRank('diseases')).toBeGreaterThan(0);
    expect(getWordFrequencyRank('diseases')).toBeLessThan(10_000);
    expect(getWordFrequencyRank('nonexistentxyztoken')).toBe(-1);

    // High-signal English bigrams present in the 50k quantized table
    expect(getOfflineBigramStrength('of', 'the')).toBeGreaterThanOrEqual(6);
    expect(getOfflineBigramStrength('hands', 'on')).toBeGreaterThanOrEqual(2);
    expect(getOfflineBigramStrength('nonexistentxyz', 'the')).toBe(0);

    // GRAM-031: All 16 REQUIRED_WORDS must survive in the 30k unigram lexicon (no tail-slot eviction)
    const requiredWords = [
      'pavers', 'rummage', 'methodically', 'misspelling', 'misspellings', 'autocorrect',
      'spellchecker', 'spellcheckers', 'infrastructures', 'likeability', 'unforeseen',
      'mischievous', 'questionnaire', 'perseverance', 'supersede', 'skillful',
    ];
    for (const w of requiredWords) {
      expect(getWordFrequencyRank(w), `Missing REQUIRED_WORD: ${w}`).toBeGreaterThanOrEqual(0);
    }

    // GRAM-032: Bare contraction stems and web/ordinal noise must NEVER enter the 30k lexicon
    const excludedStems = [
      'didn', 'doesn', 'isn', 'aren', 'wasn', 'weren', 'hasn', 'haven', 'hadn',
      'wouldn', 'couldn', 'shouldn', 've', 'll', 'th', 'com', 'org', 'edu', 'gov', 'net',
    ];
    for (const bad of excludedStems) {
      expect(getWordFrequencyRank(bad), `Unexpected excluded stem in LM: ${bad}`).toBe(-1);
    }
  });

  it('fixes all 8 universal mobile SMS patterns without mangling casual shorthands or "you guys"', async () => {
    const linter = new AimLinter({ binary: binaryInlined, dialect: 'American' });
    await linter.setup();
    try {
      const cases: Array<[string, string]> = [
        ['Are you guys coming over in 10 mins?', 'Are you guys coming over in 10 mins?'],
        ['You guys should check the backyard pavers rn.', 'You guys should check the backyard pavers rn.'],
        ['Imma grab tej keys idk if u want anything btw thx.', 'Imma grab the keys idk if u want anything btw thx.'],
        ['We need to get hgand son experience with this.', 'We need to get hands on experience with this.'],
        ['I will be there in 15 mins if u guys are ready.', 'I will be there in 15 mins if u guys are ready.'],
        ['This is 2400 sqft and I can venmo u later.', 'This is 2400 sqft and I can venmo u later.'],
        ['Look at tej new update on tej dashboard everyweek.', 'Look at the new update on the dashboard every week.'],
        // GRAM-031: companion mobile SMS shorthands preserved intact
        ['Can u check ur messages pls?', 'Can u check ur messages pls?'],
        ['Plz send me the pic tmrw.', 'Plz send me the pic tmrw.'],
        ['See u next wk or in 2 wks.', 'See u next wk or in 2 wks.'],
        ['Happy bday, lmk when ur here!', 'Happy bday, lmk when ur here!'],
        ["I prolly wont make it tho.", "I prolly won't make it tho."],
      ];

      for (const [input, expected] of cases) {
        const issues = await linter.lint(input);
        const bulk = computeBulkFix(input, issues, 'safe');
        expect(bulk.fixedText, `Failed on: ${input}`).toBe(expected);
      }
    } finally {
      await linter.dispose();
    }
  }, 30_000);

  it('leverages the 30k/50k offline LM to rank real English words above obscure Harper guesses', async () => {
    const linter = new AimLinter({ binary: binaryInlined, dialect: 'American' });
    await linter.setup();
    try {
      const cases: Array<[string, string]> = [
        ['They are conferting the files now.', 'They are converting the files now.'],
        ['The eldery residents need better access.', 'The elderly residents need better access.'],
        ['Prevent common diseses with clean water.', 'Prevent common diseases with clean water.'],
        ['The solution contains magnesim ions.', 'The solution contains magnesium ions.'],
        ['House maked sauce was served warm.', 'House made sauce was served warm.'],
      ];

      for (const [input, expected] of cases) {
        const issues = await linter.lint(input);
        const bulk = computeBulkFix(input, issues, 'safe');
        expect(bulk.fixedText, `Failed on: ${input}`).toBe(expected);
      }
      // GRAM-032: 1-edit typos near contractions must NEVER corrupt into bare non-word stems ("didn"/"doesn")
      const didmIssues = await linter.lint('I didm know what happened.');
      const didmBulk = computeBulkFix('I didm know what happened.', didmIssues, 'safe');
      expect(didmBulk.fixedText).not.toContain('didn ');
      expect(didmIssues.flatMap((i) => i.suggestions.map((s) => s.replacementText.toLowerCase()))).not.toContain('didn');

      const doesmIssues = await linter.lint('He doesm want to go.');
      const doesmBulk = computeBulkFix('He doesm want to go.', doesmIssues, 'safe');
      expect(doesmBulk.fixedText).not.toContain('doesn ');
      expect(doesmIssues.flatMap((i) => i.suggestions.map((s) => s.replacementText.toLowerCase()))).not.toContain('doesn');
    } finally {
      await linter.dispose();
    }
  }, 30_000);

  it('protects mid-sentence proper nouns, AcronymPascalCase, CLI flags, and stylistic dashes while fixing real capitalized typos', async () => {
    const linter = new AimLinter({ binary: binaryInlined, dialect: 'American' });
    await linter.setup();
    try {
      // Proper nouns, AcronymPascalCase, CLI flags, and ASCII ranges stay untouched in 1-click bulk fix
      const protectedProse =
        'Michael Livesey and Kalamata Olives use CSVEditor with --save-baseline for 10-20 items... also check Knowsley.';
      const protectedBulk = computeBulkFix(
        protectedProse,
        await linter.lint(protectedProse),
        'safe',
      );
      expect(protectedBulk.fixedText).toBe(protectedProse);

      // Genuine capitalized word typos (including curated writing/safelist words, GRAM-031) still auto-fix cleanly
      const realCapTypos =
        'Review Coporate Budgets, Chapionship Articles, Spellcheckr, Autocorret, and Misspeling today.';
      const capBulk = computeBulkFix(realCapTypos, await linter.lint(realCapTypos), 'safe');
      expect(capBulk.fixedText).toBe(
        'Review Corporate Budgets, Championship Articles, Spellchecker, Autocorrect, and Misspelling today.',
      );
    } finally {
      await linter.dispose();
    }
  }, 30_000);
});
