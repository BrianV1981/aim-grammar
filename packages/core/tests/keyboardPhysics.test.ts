import { describe, expect, it } from 'vitest';
import { binaryInlined } from 'harper.js/binaryInlined';
import {
  AimLinter,
  computeBulkFix,
  exportPersonalTypoProfile,
  importPersonalTypoProfile,
  mergeSettings,
  toContentScriptSettings,
} from '../src/index.js';

describe('#76: Keyboard-Physics Healer, v1.6.0 Regressions & Personal Adaptive Learning', () => {
  it('heals Wave 0 ±1 Space-Shift boundaries without corrupting clean prose', async () => {
    const linter = new AimLinter({ binary: binaryInlined, dialect: 'American' });
    await linter.setup();
    try {
      const cases: Array<[string, string]> = [
        ['We may nee dto build a new page.', 'We may need to build a new page.'],
        ['The header is suppose dto align left.', 'The header is supposed to align left.'],
        ['The inbox need sto be refreshed.', 'The inbox needs to be refreshed.'],
        ['My original idea wa sto keep it simple.', 'My original idea was to keep it simple.'],
        ['Get this website upa nd running today.', 'Get this website up and running today.'],
        ['The drafts we use dto ship looked great.', 'The drafts we used to ship looked great.'],
        ['We have a good ide aof what changed.', 'We have a good idea of what changed.'],
        ['That failed becaus eof bad input.', 'That failed because of bad input.'],
        ['I nee dyou to review the draft.', 'I need you to review the draft.'],
        ['We nee dthe report by noon.', 'We need the report by noon.'],
        ['Theyw ill review the changes soon.', 'They will review the changes soon.'],
        ['We weaite dfor the build to finish.', 'We waited for the build to finish.'],
        ['I needt o check the logs.', 'I need to check the logs.'],
        ['She agreed witht he plan.', 'She agreed with the plan.'],
        ['Add a chart a nd a table.', 'Add a chart and a table.'],
      ];

      for (const [input, expected] of cases) {
        const issues = await linter.lint(input);
        const bulk = computeBulkFix(input, issues, 'safe');
        expect(bulk.fixedText, `Failed on: ${input}`).toBe(expected);
      }

      // Clean prose Do-No-Harm guard: zero space-shift false positives
      const clean =
        'Of the four options we reviewed, in the end, for the team with the cleanest workflow, nothing shifted.';
      const cleanIssues = await linter.lint(clean);
      expect(cleanIssues.filter((i) => i.ruleId === 'SpaceShiftBoundary')).toHaveLength(0);
    } finally {
      await linter.dispose();
    }
  }, 30_000);

  it('fixes v1.6.0 masking possessive/unit bugs, capitalized Im-split bypass, and universal false positives', async () => {
    const linter = new AimLinter({ binary: binaryInlined, dialect: 'American' });
    await linter.setup();
    try {
      const text =
        "Standard CRM's and '80s music hit 0.4s latency in v2. " +
        'Im assuming we keep etc and lol intact, run pytest on server.py and photo.png, press Ctrl and Cmd, ' +
        'and check b2b sms workflows on antigravity with qwen models and cel shading.';
      const issues = await linter.lint(text);
      const bulk = computeBulkFix(text, issues, 'safe');

      expect(bulk.fixedText).toContain("CRM's");
      expect(bulk.fixedText).toContain("'80s");
      expect(bulk.fixedText).toContain('0.4s');
      expect(bulk.fixedText).toContain('in v2.');
      expect(bulk.fixedText).toContain("I'm assuming");
      expect(bulk.fixedText).not.toContain('Imassuming');
      expect(bulk.fixedText).toContain('etc and lol');
      expect(bulk.fixedText).not.toContain('eta');
      expect(bulk.fixedText).not.toContain('loll');
      expect(bulk.fixedText).toContain('pytest');
      expect(bulk.fixedText).toContain('server.py');
      expect(bulk.fixedText).toContain('photo.png');
      expect(bulk.fixedText).toContain('Ctrl and Cmd');
      expect(bulk.fixedText.toLowerCase()).toContain('b2b sms');
      expect(bulk.fixedText).not.toContain('Bob');
      expect(bulk.fixedText).not.toContain('Seems');
      expect(bulk.fixedText).toContain('antigravity');
      expect(bulk.fixedText).toContain('qwen');
      expect(bulk.fixedText).toContain('cel shading');

      // Ok should not be silently auto-rewritten to Okay in 1-click bulk fix
      const okSample = 'Ok, let us start with Im thinking and Im just checking.';
      const okBulk = computeBulkFix(okSample, await linter.lint(okSample), 'safe');
      expect(okBulk.fixedText.startsWith('Ok,')).toBe(true);
      expect(okBulk.fixedText).toContain("I'm thinking");
      expect(okBulk.fixedText).toContain("I'm just");
    } finally {
      await linter.dispose();
    }
  }, 30_000);

  it('heals Wave 0 stray semicolons/commas (1-char tails, ;->p, trailing ,m) and missing spaces after punctuation', async () => {
    const linter = new AimLinter({ binary: binaryInlined, dialect: 'American' });
    await linter.setup();
    try {
      const cases: Array<[string, string]> = [
        ['I would l;ike to finish as much as possibl;e.', 'I would like to finish as much as possible.'],
        ['Make sure they al;l work and the whol;e list wil;l sync.', 'Make sure they all work and the whole list will sync.'],
        ['Mark that suggestion as com;letely wrong.', 'Mark that suggestion as completely wrong.'],
        ['Leaning toward m,y first plan and the sam,e layout.', 'Leaning toward my first plan and the same layout.'],
        ['Talk to m,e before we m,ove the button.', 'Talk to me before we move the button.'],
        ['Right now,m our goal is clear, but,m we should test again,m soon.', 'Right now, our goal is clear, but, we should test again, soon.'],
        ['That explains how it starts out.Depending on the route, we pivot.', 'That explains how it starts out. Depending on the route, we pivot.'],
        ['Sync emails,calendar updates every morning.', 'Sync emails, calendar updates every morning.'],
      ];

      for (const [input, expected] of cases) {
        const issues = await linter.lint(input);
        const bulk = computeBulkFix(input, issues, 'safe');
        expect(bulk.fixedText, `Failed on: ${input}`).toBe(expected);
      }

      // Guardrails: brace globs and file names must stay untouched
      const guarded = 'Check packages/core/src/index.{ts,test.ts} and app.config.json.';
      const guardedBulk = computeBulkFix(guarded, await linter.lint(guarded), 'safe');
      expect(guardedBulk.fixedText).toContain('{ts,test.ts}');
      expect(guardedBulk.fixedText).toContain('app.config.json');
    } finally {
      await linter.dispose();
    }
  }, 30_000);

  it('recovers 1-2 char drops, mis-ranked vowel drops, Shift-hold fat-fingers, and doubled words', async () => {
    const linter = new AimLinter({ binary: binaryInlined, dialect: 'American' });
    await linter.setup();
    try {
      const cases: Array<[string, string]> = [
        ['Update the docs nd the tests.', 'Update the docs and the tests.'],
        ['I only need th final numbers.', 'I only need the final numbers.'],
        ['I am trying o balance the schedule.', 'I am trying to balance the schedule.'],
        ['Lock all f this down before launch.', 'Lock all of this down before launch.'],
        ['Make sure you ae using the latest build.', 'Make sure you are using the latest build.'],
        ['Can you check everything ou before noon?', 'Can you check everything out before noon?'],
        ['It does nt exist on that host.', 'It does not exist on that host.'],
        ['Get our brand ot there this week.', 'Get our brand out there this week.'],
        ['Clear old files, logs, et.', 'Clear old files, logs, etc.'],
        ['A spare phone wth the client installed.', 'A spare phone with the client installed.'],
        ['Check the team calander and gameplan.', 'Check the team calendar and game plan.'],
        ['Make a minor tweek to the ingame leage menu wheras old builds failed.', 'Make a minor tweak to the in-game league menu whereas old builds failed.'],
        ['WEe should ship. DSo you agree? IU would test it first.', 'We should ship. Do you agree? I would test it first.'],
        ['Maybe we can can flag ones that it it misses.', 'Maybe we can flag ones that it misses.'],
      ];

      for (const [input, expected] of cases) {
        const issues = await linter.lint(input);
        const bulk = computeBulkFix(input, issues, 'safe');
        expect(bulk.fixedText, `Failed on: ${input}`).toBe(expected);
      }

      // Preserve legitimate mixed-case tech terms & grammatical doubles
      const safe = 'OAuth and FFmpeg worked after they had had time to confirm that that worked.';
      const safeBulk = computeBulkFix(safe, await linter.lint(safe), 'safe');
      expect(safeBulk.fixedText).toBe(safe);
    } finally {
      await linter.dispose();
    }
  }, 30_000);

  it('applies personalReplacements, suggestionBoosts, and safely round-trips PersonalTypoProfile JSON', async () => {
    const linter = new AimLinter({ binary: binaryInlined, dialect: 'American' });
    await linter.setup();
    try {
      // 1. Personal replacement rule overrides default suggestions cleanly
      const text = 'Please review the florb report for florb metrics.';
      const issues = await linter.lint(text, {
        personalReplacements: { florb: 'quarterly' },
      });
      const bulk = computeBulkFix(text, issues, 'safe');
      expect(bulk.fixedText).toBe('Please review the quarterly report for quarterly metrics.');

      // 2. Suggestion boost promotes an alternate candidate to #1
      const baseIssues = await linter.lint('Check the wrd count.');
      const baseSpell = baseIssues.find((i) => i.problemText.toLowerCase() === 'wrd');
      expect(baseSpell && baseSpell.suggestions.length >= 2).toBe(true);
      const altChoice = baseSpell!.suggestions[1].replacementText;
      const boostedIssues = await linter.lint('Check the wrd count.', {
        suggestionBoosts: { wrd: { [altChoice.toLowerCase()]: 3 } },
      });
      const boostedSpell = boostedIssues.find((i) => i.problemText.toLowerCase() === 'wrd');
      expect(boostedSpell?.suggestions[0]?.replacementText.toLowerCase()).toBe(
        altChoice.toLowerCase(),
      );

      // 3. Profile JSON export/import merges safely without leaking or overwriting API keys
      const baseSettings = mergeSettings({
        ai: { provider: 'openai_compatible', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-keep-me', model: 'gpt-4o-mini' },
        personalDictionary: ['existingword'],
        personalReplacements: { florb: 'quarterly' },
        suggestionBoosts: { wrd: { ward: 2 } },
      });
      const exported = exportPersonalTypoProfile(baseSettings);
      expect('ai' in (exported as unknown as Record<string, unknown>)).toBe(false);

      const imported = importPersonalTypoProfile(
        JSON.stringify({
          version: 1,
          personalDictionary: ['existingword', 'customterm'],
          personalReplacements: { zzztypo: 'fixedword' },
          suggestionBoosts: { wrd: { word: 4 } },
        }),
        baseSettings,
      );
      expect(imported.addedWords).toBe(1);
      expect(imported.addedReplacements).toBe(1);
      expect(imported.addedBoosts).toBe(1);
      expect(imported.settings.ai.apiKey).toBe('sk-keep-me');
      expect(imported.settings.personalDictionary).toEqual(['existingword', 'customterm']);
      expect(imported.settings.personalReplacements).toEqual({
        florb: 'quarterly',
        zzztypo: 'fixedword',
      });
      expect(toContentScriptSettings(imported.settings).personalReplacements).toEqual({
        florb: 'quarterly',
        zzztypo: 'fixedword',
      });
    } finally {
      await linter.dispose();
    }
  }, 30_000);

  it('GRAM-026 & GRAM-027: prevents Object.prototype crashes/pollution and Wave-0/masking bulk-fix corruptions', async () => {
    const linter = new AimLinter({ binary: binaryInlined, dialect: 'American' });
    await linter.setup();
    try {
      // GRAM-026a: Object.prototype property names in prose never crash PersonalTypoMemory or suggestionBoosts
      const protoProse =
        'The class constructor overrides toString, valueOf, and hasOwnProperty on prototype chains.';
      const protoIssues = await linter.lint(protoProse, {
        personalReplacements: { florb: 'quarterly' },
        suggestionBoosts: { wrd: { word: 2 } },
      });
      expect(Array.isArray(protoIssues)).toBe(true);

      // GRAM-026b: importPersonalTypoProfile strips __proto__ / constructor / prototype keys without polluting Object.prototype
      const hostileJson =
        '{"version":1,"personalReplacements":{"__proto__":"pwn","constructor":"bad","prototype":"bad","okfix":"clean"},' +
        '"suggestionBoosts":{"__proto__":{"polluted":9},"constructor":{"bad":5},"wrd":{"word":2}}}';
      const imported = importPersonalTypoProfile(hostileJson, mergeSettings({}));
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      expect(Object.hasOwn(imported.settings.personalReplacements, '__proto__')).toBe(false);
      expect(Object.hasOwn(imported.settings.personalReplacements, 'constructor')).toBe(false);
      expect(imported.settings.personalReplacements.okfix).toBe('clean');
      expect(Object.hasOwn(imported.settings.suggestionBoosts, '__proto__')).toBe(false);
      expect(imported.settings.suggestionBoosts.wrd?.word).toBe(2);

      // GRAM-027a: Wave-0 SpaceShift never inverts negations or mangles 1-transposition words
      const cases: Array<[string, string]> = [
        ['We can nto wait.', 'We can not wait.'],
        ['Do nto touch.', 'Do not touch.'],
        ['It si working well.', 'It is working well.'],
        ['Part fo the plan.', 'Part of the plan.'],
      ];
      for (const [input, expected] of cases) {
        const bulk = computeBulkFix(input, await linter.lint(input), 'safe');
        expect(bulk.fixedText, `Failed on: ${input}`).toBe(expected);
      }

      // GRAM-027b: Sentence-initial masked possessive acronym does NOT capitalize the 2nd word
      const crmSent = "CRM's pipeline in the '80s ran in 0.4s on v2.";
      const crmBulk = computeBulkFix(crmSent, await linter.lint(crmSent), 'safe');
      expect(crmBulk.fixedText).toBe(crmSent);

      // GRAM-027c: Go/C# dotted calls & bare domains stay untouched while real prose missing-space dots still heal
      const codeProse =
        'Call time.Now or errors.New or strings.Join or os.Open. Use Task.Run and File.Open and Console.Write. Visit api.openai.com.';
      const codeBulk = computeBulkFix(codeProse, await linter.lint(codeProse), 'safe');
      expect(codeBulk.fixedText).toBe(codeProse);
    } finally {
      await linter.dispose();
    }
  }, 30_000);
});
