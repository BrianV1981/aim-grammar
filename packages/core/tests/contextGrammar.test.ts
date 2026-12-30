import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { binary } from 'harper.js/binary';
import {
  AimAIClient,
  AimLinter,
  computeBulkFix,
  extractContextWindow,
  getDefaultProviderConfig,
  keyboardWeightedDistance,
  rerankSpellingSuggestions,
} from '../src/index.js';

describe('Context-Aware Grammar Overhaul (real messy typing samples)', () => {
  let linter: AimLinter;

  beforeAll(async () => {
    linter = new AimLinter({ binary, dialect: 'American' });
    await linter.setup();
  }, 20000);

  afterAll(async () => {
    await linter.dispose();
  });

  it('catches "its works decent" and "wort\'s" in full sentence context offline', async () => {
    const input =
      "Okay, I think its works decent but it does make some mistakes on horribly typed wort's (just like word)";
    const issues = await linter.lint(input);
    const bulk = computeBulkFix(input, issues, 'safe');

    expect(bulk.fixedText).toContain('it works decently');
    expect(bulk.fixedText).toContain('horribly typed words');
  });

  it('ranks "learning" over "leaning" and "ideas" over "ode\'s" via QWERTY + transposition reranker', async () => {
    const s1 = 'I am sick of their paywall and gating of leraning poroper grammar';
    const b1 = computeBulkFix(s1, await linter.lint(s1), 'spelling');
    expect(b1.fixedText).toBe('I am sick of their paywall and gating of learning proper grammar');

    const s2 = 'expand into thes eother oideas later?';
    const b2 = computeBulkFix(s2, await linter.lint(s2), 'spelling');
    expect(b2.fixedText).toBe('expand into these other ideas later?');
  });

  it('merges SentenceCapitalization into SpellCheck ("shoudl" -> "Should") and heals "comp;laints"', async () => {
    const s1 = 'shoudl beable to corect all misspells';
    const b1 = computeBulkFix(s1, await linter.lint(s1), 'safe');
    expect(b1.fixedText).toContain('Should be able to correct');

    const s2 = 'We saw some of teh comp;laints and started seperating them.';
    const b2 = computeBulkFix(s2, await linter.lint(s2), 'safe');
    expect(b2.fixedText).toBe('We saw some of the complaints and started separating them.');
  });

  it('fixes "can yo", "context opf the", "should of", "your going", and "faster then"', async () => {
    const s1 = 'can yo install it and decativatye extensions?';
    const b1 = computeBulkFix(s1, await linter.lint(s1), 'spelling');
    expect(b1.fixedText).toBe('can you install it and deactivate extensions?');

    const s2 = 'it needs to take the context opf the sentence into account';
    const b2 = computeBulkFix(s2, await linter.lint(s2), 'spelling');
    expect(b2.fixedText).toBe('it needs to take the context of the sentence into account');

    const s3 = 'We should of noticed your going faster then them and it doesn\'t works.';
    const b3 = computeBulkFix(s3, await linter.lint(s3), 'safe');
    expect(b3.fixedText).toBe(
      "We should have noticed you're going faster than them and it doesn't work.",
    );
  });

  it('handles the real 49-word technical message (Im, wizaard, tecjnically, be round, completlyin, cli/md/ui, emails,calendar)', async () => {
    const input =
      'md and install instructions, setup, etc. Im wondering if we shoudl also wire up our wizaard into this ui as well, but keep the cli wizard, because, tecjnically, this ui is just polish and the system can be round completlyin the background via prompts and emails,calendar updates, etc.';
    const issues = await linter.lint(input);
    const bulk = computeBulkFix(input, issues, 'safe');

    expect(bulk.fixedText).toContain('md and install instructions');
    expect(bulk.fixedText).toContain("I'm wondering if we should also wire up our wizard");
    expect(bulk.fixedText).toContain('keep the CLI wizard');
    expect(bulk.fixedText).toContain('technically');
    expect(bulk.fixedText).toContain('the system can be run completely in the background');
    expect(bulk.fixedText).toContain('emails, calendar updates');
  });

  it('aligns structured Context AI diff edits to exact spans and ignores hallucinated substrings', async () => {
    const payload = [
      {
        problemText: 'its works decent',
        replacementText: 'it works decently',
        category: 'grammar',
        ruleTitle: 'Subject Pronoun & Adverb',
        message: 'Use "it works decently".',
        whyItMatters: 'Use subject pronoun "it" before verbs and adverb "decently".',
        tip: 'Check subject-verb and adverb form.',
      },
      {
        problemText: 'nonexistent hallucinated phrase',
        replacementText: 'ignored',
        category: 'grammar',
      },
      {
        problemText: "wort's",
        replacementText: 'words',
        category: 'spelling',
        ruleTitle: 'Context Typo',
        message: 'Use "words" in a writing context.',
      },
    ];

    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ message: { content: JSON.stringify(payload) } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const client = new AimAIClient(fetchMock as unknown as typeof fetch);
    const text = "I think its works decent on horribly typed wort's.";
    const issues = await client.analyzeWithContext(text, getDefaultProviderConfig('ollama'), false);

    expect(issues).toHaveLength(2);
    const bulk = computeBulkFix(text, issues, 'safe');
    expect(bulk.fixedText).toBe('I think it works decently on horribly typed words.');
    expect(issues[0].lesson.title).toBe('Subject Pronoun & Adverb');
  });

  it('#31 & #32: splits two-word stray semicolons ("the;morning"), heals semicolon contractions ("it;s"), and splits "Thankyou"', async () => {
    const s1 = 'We met in the;morning and it;s clear we need to fix this.';
    const b1 = computeBulkFix(s1, await linter.lint(s1), 'safe');
    expect(b1.fixedText).toBe("We met in the morning and it's clear we need to fix this.");

    const s2 = 'Thankyou for shipping the release rightnow.';
    const b2 = computeBulkFix(s2, await linter.lint(s2), 'spelling');
    expect(b2.fixedText).toBe('Thank you for shipping the release right now.');
  });

  it('#33: suppresses OrthographicConsistency/ExpandConfiguration on enabled lexicon words & prioritizes CodeSwitchingShield', async () => {
    const devText = 'Update the wasm bundle and check the config flag before release.';
    const devIssues = await linter.lint(devText, {
      enabledLexiconPacks: ['dev_ai'],
      siteRegister: 'technical',
    });
    expect(devIssues.map((i) => i.problemText)).not.toContain('wasm');
    expect(devIssues.map((i) => i.problemText)).not.toContain('config');

    const proSlang = 'They need to nerf the sniper meta and buff mobility before finals.';
    const proIssues = await linter.lint(proSlang, {
      enabledLexiconPacks: ['gaming'],
      siteRegister: 'professional',
      codeSwitchingShield: true,
    });
    const shieldTerms = proIssues
      .filter((i) => i.ruleId === 'CodeSwitchingShield')
      .map((i) => i.problemText.toLowerCase());
    expect(shieldTerms).toContain('nerf');
    expect(shieldTerms).toContain('meta');
    expect(shieldTerms).toContain('buff');
  });

  it('#48: catches deterministic ESL agreement, irregular participle, modal base-verb, redundant preposition, and sound-based article errors without code FPs', async () => {
    const s1 = "She don't think they doesn't know, and he can goes after we have went.";
    const b1 = computeBulkFix(s1, await linter.lint(s1), 'safe');
    expect(b1.fixedText).toBe("She doesn't think they don't know, and he can go after we have gone.");

    const s2 = 'Many people is ready to discuss about an university issue for a hour.';
    const b2 = computeBulkFix(s2, await linter.lint(s2), 'safe');
    expect(b2.fixedText).toBe('Many people are ready to discuss a university issue for an hour.');

    // Collective singular head noun must NOT trigger plural agreement false positive
    const collective = 'The number of people is growing every year.';
    const collectiveIssues = await linter.lint(collective);
    expect(collectiveIssues.map((i) => i.ruleId)).not.toContain('ContextPluralNounIsAre');

    // Noun "encounter with" must NOT trigger redundant verb preposition false positive
    const nounEncounter = 'It was a brief encounter with an old friend.';
    const nounIssues = await linter.lint(nounEncounter);
    expect(nounIssues.map((i) => i.ruleId)).not.toContain('ContextRedundantPreposition');

    // Verb "can encounter with" DOES get fixed cleanly
    const verbEncounter = 'Some people can encounter with strangers online.';
    const verbBulk = computeBulkFix(verbEncounter, await linter.lint(verbEncounter), 'safe');
    expect(verbBulk.fixedText).toBe('Some people can encounter strangers online.');
  });

  it('#57: weights dropped doubles & fat-finger slips cleanly and respects sentence boundaries in 4-token context windows', () => {
    // Dropped double letters beat diagonal deletions
    expect(keyboardWeightedDistance('seing', 'seeing')).toBeLessThan(
      keyboardWeightedDistance('seing', 'sing'),
    );
    expect(keyboardWeightedDistance('setings', 'settings')).toBeLessThan(
      keyboardWeightedDistance('setings', 'stings'),
    );
    expect(keyboardWeightedDistance('isue', 'issue')).toBeLessThan(
      keyboardWeightedDistance('isue', 'isle'),
    );
    expect(keyboardWeightedDistance('opf', 'of')).toBeLessThanOrEqual(0.55);
    expect(keyboardWeightedDistance('doesnt', "doesn't")).toBeLessThanOrEqual(0.3);

    // 4-token context extraction stops cleanly at sentence boundaries
    const multi = 'First sentence ends here. Taking into the accuont opf the sentence!';
    const start = multi.indexOf('accuont');
    const ctx = extractContextWindow(multi, start, start + 'accuont'.length);
    expect(ctx.prev2).toBe('into');
    expect(ctx.prev1).toBe('the');
    expect(ctx.next1).toBe('opf');
    expect(ctx.next2).toBe('the');

    const startOfSent = multi.indexOf('Taking');
    const startCtx = extractContextWindow(multi, startOfSent, startOfSent + 6);
    expect(startCtx.prev1).toBeUndefined();
    expect(startCtx.prev2).toBeUndefined();
    expect(startCtx.next1).toBe('into');
    expect(startCtx.next2).toBe('the');

    // Reranker latency well under 2ms budget (100 calls < 50ms)
    const sugs = [
      { kind: 'replace' as const, replacementText: 'sing', label: 'sing' },
      { kind: 'replace' as const, replacementText: 'seine', label: 'seine' },
      { kind: 'replace' as const, replacementText: 'seeing', label: 'seeing' },
    ];
    const t0 = performance.now();
    for (let i = 0; i < 100; i++) {
      const ranked = rerankSpellingSuggestions('seing', sugs, {
        prev2: 'what',
        prev1: 'i',
        next1: 'right',
        next2: 'now',
      });
      expect(ranked[0].replacementText).toBe('seeing');
    }
    expect(performance.now() - t0).toBeLessThan(50);
  });

  it('#57: Gboard-grade contextual reranker fixes seing->seeing, accuont opf->account of, contractions, and SplitWords collisions offline', async () => {
    const cases: Array<[string, string]> = [
      ['This is what I seing right now.', 'This is what I seeing right now.'],
      ['what I am seing in this test.', 'What I am seeing in this test.'],
      ['taking into the accuont opf the sentence', 'Taking into the account of the sentence'],
      [
        'It doesnt work and he didnt know why she wasnt sure.',
        "It doesn't work and he didn't know why she wasn't sure.",
      ],
      [
        'I am runing into an isue with my acount and setings on my broswer.',
        'I am running into an issue with my account and settings on my browser.',
      ],
      [
        'I need to send the adress and mesage before tomorow, and we shouldnt ignore bettr results on his projct.',
        "I need to send the address and message before tomorrow, and we shouldn't ignore better results on his project.",
      ],
      [
        'Thanks alot for taking this into acount — I havent seen that befor!',
        "Thanks a lot for taking this into account — I haven't seen that before!",
      ],
      [
        'Youre going to love what hes doing with his projct.',
        "You're going to love what he's doing with his project.",
      ],
    ];

    for (const [input, expected] of cases) {
      const issues = await linter.lint(input);
      const bulk = computeBulkFix(input, issues, 'safe');
      expect(bulk.fixedText).toBe(expected);
    }
  });
});
