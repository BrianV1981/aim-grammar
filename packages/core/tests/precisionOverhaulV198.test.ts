import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { binary } from 'harper.js/binary';
import {
  AimLinter,
  computeBulkFix,
  DEFAULT_SETTINGS,
  detectTextLanguage,
} from '../src/index.js';

describe('v1.9.8 Architectural Precision Overhaul (#111, #112, #113, #114)', () => {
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

  it('#111: Fix Safe Do-No-Harm gate, Unicode proper-noun/title shield, and narrow grammar allowlist preserve valid names, medical/legal terms, and grammar', async () => {
    const unchangedCases = [
      'Amir came over for dinner last night.',
      'Mei and I are going to the beach tomorrow.',
      'Pax and I are going to the beach tomorrow.',
      'Sumi came over for dinner last night.',
      'Deland is a nice place to live.',
      'We visited Maitland last summer.',
      'van der Berg signed the contract this morning.',
      'Mr. Eze spoke with Dr. Ueda and Hi Orla.',
      'André walked across the Howard Frankland Bridge.',
      'To whom it may concern, please review the packet.',
      'Acme Inc. held an HOA meeting yesterday.',
      'The patient is afebrile and takes lisinopril, albuterol, and sertraline.',
      'Order an echocardiogram and watch for nausea or emesis.',
      'Refer to gastroenterology and endocrinology.',
      'Use sodium hypochlorite on the exterior masonry.',
      'The grantor conveyed title to the grantee and the claim is barred by laches.',
      "I'ma call him later.",
      "What're you doing tonight?",
      "'Tis the season for giving.",
      'I updated aim-joshua and aim-memory.',
    ];

    for (const input of unchangedCases) {
      const issues = await linter.lint(input, defaultOpts);
      const fixed = computeBulkFix(input, issues, 'safe').fixedText;
      expect(fixed, `Unexpected Fix Safe mutation on: ${input}`).toBe(input);
    }
  });

  it('#112: Expanded technical & structured-data masking preserves UUIDs, hashes, IDs, paths, code/HTML, dotted identifiers, and abbreviations', async () => {
    const unchangedCases = [
      'Track request 550e8400-e29b-41d4-a716-446655440000 and commit 21f49ea.',
      'Board flight DL123 in FY2026 and take 5mL q6h.',
      'Export PATH=$PATH:/usr/local/bin and edit ~/.bashrc or ~/Documents/notes.txt.',
      'Open .gitignore and unpack archive.tar.gz or report.docx.',
      'Use .\\scripts\\run.bat and \\\\fileserver\\share\\notes.txt.',
      'Visit www.example.org/teh-page or bit.ly/abc123 or mailto:test@example.com.',
      'Use &nbsp; inside <code>teh value</code> and <!-- teh comment -->.',
      'Write H<sub>2</sub>O and E = mc<sup>2</sup>.',
      'Call os.path.join and foo.bar() with *args, stderr, stdin, argc, scanf, sizeof, and instanceof.',
      'Parse {"name": "teh", "count": 3} with %s and ${user} and {{env}}.',
      'Run npm run build:firefox with pandas and zsh.',
      'Cite 42 U.S.C., A.D. 476, P.O. Box 12, Sen. Garcia, Est. 1998, and J. R. R. Tolkien.',
      'Meet me at 5th Ave. near the library; the drive takes approx. five minutes.',
      'Cf. the earlier report. Ibid. refers to the same source.',
      'Dot your i\'s and cross your t\'s. She got all A\'s on her report card.',
      '| Name | Value | Other |',
      'This has two trailing spaces  ',
    ];

    for (const input of unchangedCases) {
      const issues = await linter.lint(input, defaultOpts);
      const fixed = computeBulkFix(input, issues, 'safe').fixedText;
      expect(fixed, `Unexpected technical corruption on: ${input}`).toBe(input);
    }
  });

  it('#113: Preserves diacritic loanwords, embedded foreign/Latin phrases, British variants, everyday slang, and full foreign sentences', async () => {
    const unchangedCases = [
      'We ordered crème brûlée, à la carte, au gratin, and hors d\'oeuvres.',
      'My fiancée enjoys papier-mâché and a quiet tête-à-tête.',
      'The contract includes force majeure, lis pendens, in personam, and in rem clauses.',
      'The judge ruled pendente lite, ex parte, per curiam, and cited obiter dictum.',
      'She argued respondeat superior, ultra vires, and graduated magna cum laude.',
      'Carpe diem, nota bene, ipso facto, persona non grata, terra firma, and fait accompli.',
      'Laissez-faire economics has a certain joie de vivre and dolce far niente.',
      'Grazie mille, buon provecho, tutto bene, eh bien, muy bien, and no problemo.',
      'Mi casa es su casa. Veni, vidi, vici. Memento mori. Tempus fugit.',
      'E. coli contaminated the sample.',
      'I want to apologise for being late, summarise the report, and prioritise this task.',
      'She spelt her name correctly and I dreamt about the harbour near the kerb.',
      'The sceptic questioned the pretence over Wi-Fi.',
      'oof woah eww b4 we go ppl r weird gg wp',
      'im gonna head out, rlly good, obvi not, probs fine, aight bet, jk lol',
      'we\'re chillin, just vibin, goin home now, nothin much',
      'Ayer fuimos al mercado con mis amigos.',
      'Mi hermana trabaja en un hospital.',
      'Wir fahren morgen nach Berlin.',
      'Meine Eltern wohnen in einem kleinen Dorf.',
      'Nous allons au cinéma ce soir.',
    ];

    for (const input of unchangedCases) {
      const issues = await linter.lint(input, defaultOpts);
      const fixed = computeBulkFix(input, issues, 'safe').fixedText;
      expect(fixed, `Unexpected multilingual/variant/slang corruption on: ${input}`).toBe(input);
    }

    expect(detectTextLanguage('Ayer fuimos al mercado con mis amigos.')).toBe('es');
    expect(detectTextLanguage('Mi hermana trabaja en un hospital.')).toBe('es');
    expect(detectTextLanguage('Wir fahren morgen nach Berlin.')).toBe('de');
    expect(detectTextLanguage('Meine Eltern wohnen in einem kleinen Dorf.')).toBe('de');
  });

  it('#114: Fixes real English typos, homophones, agreement errors, and merged phrases without collateral name rewrites', async () => {
    const fixCases: Array<[string, string]> = [
      ['My collegue bought fourty potatos and strawberrys.', 'My colleague bought forty potatoes and strawberries.'],
      ['I bit my tounge accidently and fell foward.', 'I bit my tongue accidentally and fell forward.'],
      ['The moniter flickerd and she cryed.', 'The monitor flickered and she cried.'],
      ['The dog chaised the cat off the mattt.', 'The dog chased the cat off the mat.'],
      ['Please rember wich one we are greatfull for.', 'Please remember which one we are grateful for.'],
      ['There is a a problem overthere, thanks verymuch.', 'There is a problem over there, thanks very much.'],
      ['She use to live here and we had to much food.', 'She used to live here and we had too much food.'],
      ['I went too the store yesterday.', 'I went to the store yesterday.'],
      ['She is taller then her brother.', 'She is taller than her brother.'],
      ['He is loosing the game.', 'He is losing the game.'],
      ['She dont like spicy food.', "She doesn't like spicy food."],
      ["I don't no the answer. I no that guy from school.", "I don't know the answer. I know that guy from school."],
      ['Can you here me now? Come hear right now.', 'Can you hear me now? Come here right now.'],
      ['There coming to dinner tonight.', "They're coming to dinner tonight."],
      ['They is coming over later.', 'They are coming over later.'],
      ["The dog wagged it's tail. They put on they're coats.", 'The dog wagged its tail. They put on their coats.'],
      ["He didn't went to school.", "He didn't go to school."],
      ['The meeting is on Firday and Tueday in Octber, and we speak Enlish.', 'The meeting is on Friday and Tuesday in October, and we speak English.'],
      ['It will probly rain, that is definetly extreamly weird.', 'It will probably rain, that is definitely extremely weird.'],
      ['He felt embaressed when the maintainance crew arrived.', 'He felt embarrassed when the maintenance crew arrived.'],
      ['Unfortunatly, accomodations in Flordia are full. Whre are my keys?', 'Unfortunately, accommodations in Florida are full. Where are my keys?'],
      ['Jaxon said he would definately come.', 'Jaxon said he would definitely come.'],
    ];

    for (const [input, expected] of fixCases) {
      const issues = await linter.lint(input, defaultOpts);
      const fixed = computeBulkFix(input, issues, 'safe').fixedText;
      expect(fixed, `Failed real-typo fix for: ${input}`).toBe(expected);
    }
  });

  it('#137 (BUG-20 & BUG-22): 1-click spelling fix heals SAFE_BULK_FIX_RULES typos ("teh") and AnA guard preserves lowercase-initial vowel CamelCase brands', async () => {
    // BUG-20: "teh" (ruleId: The, lintKind: Typo) must have safeForSpellingFix: true so 1-click red pill & Alt+Shift+S fix it alongside SpellCheck typos
    const mixed = 'I shoudl fix teh bug int he code.';
    const mixedIssues = await linter.lint(mixed, defaultOpts);
    const tehIssue = mixedIssues.find((i) => i.problemText.toLowerCase() === 'teh');
    expect(tehIssue, 'Expected "teh" to be flagged').toBeTruthy();
    expect(tehIssue?.safeForSpellingFix).toBe(true);
    expect(tehIssue?.safeForBulkFix).toBe(true);
    expect(computeBulkFix(mixed, mixedIssues, 'spelling').fixedText).toBe(
      'I should fix the bug in the code.',
    );

    const soloTeh = 'Fix teh bug.';
    const soloIssues = await linter.lint(soloTeh, defaultOpts);
    expect(computeBulkFix(soloTeh, soloIssues, 'spelling').fixedText).toBe('Fix the bug.');

    // BUG-22: Lowercase-initial vowel CamelCase brands must not be corrupted by AnA
    const brandCases = [
      'Render a <span>tag</span> inside an iPhone viewport.',
      'She brought an iPad and an eBook to the cafe.',
      'Sync the note over an iCloud drive on an iMac.',
    ];
    for (const input of brandCases) {
      const issues = await linter.lint(input, defaultOpts);
      expect(computeBulkFix(input, issues, 'safe').fixedText, `Corrupted brand: ${input}`).toBe(
        input,
      );
    }
  });

  it('#135, #136, #138: suggests/fixes "iot"->"it" (preserving IoT/IOT), accepts "surfactant(s)", and heals "do te"->"do the" instead of "dote"', async () => {
    // #135: lowercase "iot" augments and ranks "it" #1 while preserving mixed-case IoT & ALL-CAPS IOT
    const iotProse = 'I thought iot was working.';
    const iotIssues = await linter.lint(iotProse, defaultOpts);
    const iotIssue = iotIssues.find((i) => i.problemText === 'iot');
    expect(iotIssue).toBeTruthy();
    expect(iotIssue?.suggestions[0]?.replacementText).toBe('it');
    expect(computeBulkFix(iotProse, iotIssues, 'safe').fixedText).toBe(
      'I thought it was working.',
    );

    const iotTech = 'Connect IoT sensors and IOT gateways.';
    const iotTechIssues = await linter.lint(iotTech, defaultOpts);
    expect(iotTechIssues).toHaveLength(0);

    // Contextual 2-char "ot" recovery ("ot should" -> "it should", "want ot go" -> "want to go")
    const otIt = 'ot shoudl give me an option.';
    const otItIssues = await linter.lint(otIt, defaultOpts);
    expect(
      otItIssues
        .find((i) => i.problemText === 'ot')
        ?.suggestions.map((s) => s.replacementText.toLowerCase()),
    ).toContain('it');

    const otTo = 'We want ot go home.';
    const otToIssues = await linter.lint(otTo, defaultOpts);
    expect(computeBulkFix(otTo, otToIssues, 'safe').fixedText).toBe('We want to go home.');

    // #136: legitimate word "surfactant" / "surfactants" emits 0 false-positive SpellCheck lints
    const surfText = 'Apply a biodegradable surfactant; nonionic surfactants reduce surface tension.';
    const surfIssues = await linter.lint(surfText, defaultOpts);
    expect(
      surfIssues.filter((i) => i.problemText.toLowerCase().startsWith('surfactant')),
    ).toHaveLength(0);
    expect(computeBulkFix(surfText, surfIssues, 'safe').fixedText).toBe(surfText);

    // #138: "do te" must NOT collapse into "dote" via AccidentalWordSplit — "te" heals to "the"
    const doTe = 'Please do te next step.';
    const doTeIssues = await linter.lint(doTe, defaultOpts);
    expect(doTeIssues.filter((i) => i.ruleId === 'AccidentalWordSplit')).toHaveLength(0);
    expect(computeBulkFix(doTe, doTeIssues, 'safe').fixedText).toBe('Please do the next step.');
  });

  it('#140: safelists lowercase "tui"/"tuis" (and peer UI/CLI acronyms) from SpellCheck ("ti"/"to"/"this") while preserving canonical uppercase acronym normalization and blocking non-core 2-letter SpellCheck auto-rewrites', async () => {
    const acronymCases: Array<[string, string]> = [
      ['tui', 'TUI'],
      ['I built a tui for the terminal app.', 'I built a TUI for the terminal app.'],
      [
        'We tested several tuis and guis alongside our clis and sdks.',
        'We tested several TUIs and GUIs alongside our CLIs and SDKs.',
      ],
      ['The TUI and GUI render smoothly.', 'The TUI and GUI render smoothly.'],
    ];
    for (const [sentence, expectedSafe] of acronymCases) {
      const issues = await linter.lint(sentence, defaultOpts);
      expect(
        issues.filter((i) => i.category === 'spelling'),
        `Unexpected spelling lint on: ${sentence}`,
      ).toHaveLength(0);
      expect(computeBulkFix(sentence, issues, 'spelling').fixedText).toBe(sentence);
      expect(computeBulkFix(sentence, issues, 'safe').fixedText).toBe(expectedSafe);
    }

    // Non-core 2-letter Scrabble/solfege dictionary words ("ti", "mi", "fi") must never
    // receive C4 web-abbreviation unigram boosts or auto-fix unknown words via Fix Safe / Fix Spelling.
    for (const unknownToken of ['zui', 'tii', 'mii']) {
      const draft = `Check ${unknownToken} now.`;
      const issues = await linter.lint(draft, defaultOpts);
      const spellIssue = issues.find((i) => i.problemText === unknownToken);
      if (spellIssue && spellIssue.suggestions[0]?.replacementText.length === 2) {
        const topTwoChar = spellIssue.suggestions[0].replacementText.toLowerCase();
        if (!['to', 'it', 'in', 'is', 'on', 'or', 'at', 'as', 'an', 'am', 'be', 'by', 'do', 'go', 'he', 'hi', 'if', 'me', 'my', 'no', 'of', 'oh', 'ok', 'so', 'up', 'us', 'we'].includes(topTwoChar)) {
          expect(spellIssue.safeForBulkFix).toBe(false);
          expect(spellIssue.safeForSpellingFix).toBe(false);
          expect(spellIssue.severity).toBe('suggestion');
        }
      }
      expect(computeBulkFix(draft, issues, 'safe').fixedText).not.toContain(' ti ');
      expect(computeBulkFix(draft, issues, 'spelling').fixedText).not.toContain(' ti ');
    }

    // Genuine typos targeting core 2-letter English words ("am", "it", "to") continue to auto-fix cleanly.
    const amTypo = 'I amm ready to ship.';
    const amIssues = await linter.lint(amTypo, defaultOpts);
    expect(computeBulkFix(amTypo, amIssues, 'safe').fixedText).toBe('I am ready to ship.');
  });

  it('#141: protects clinical/scientific morphology, SI slash-units, hyphen space-shifts, medical "an IV", transitive "effect", and singular "-s" proper nouns without regressing real typos', async () => {
    const cleanSentences = [
      'Typically, a dose of morphine that is approximately three times the previous daily parenteral morphine requirement is sufficient.',
      'To induce a diuresis or remission of proteinuria in idiopathic nephrotic syndrome or that due to lupus erythematosus.',
      'Sympathetic ophthalmia, temporal arteritis, uveitis and ocular inflammatory conditions unresponsive to topical corticosteroids.',
      'Do not use intra-articularly, intrabursally, or for intratendinous administration for local effect in the presence of an acute infection.',
      'This amount is likely to produce circumoral pallor, palpitations and nervousness in the unsedated and unzoomed patient.',
      'Studies have not distinguished drugs affecting the renin-angiotensin system from other antihypertensive agents.',
      'A single injection causes a marked decrease in the size of the cystic tumor and may effect disappearance or remission.',
      'It has a molecular weight of 290.22 g/mol and a concentration of 4.5 mmol/L at 5 mg/kg.',
      'The album was re-released on January 14, 2008, and pre-ordered on Friday.',
      'One multicenter study with methylprednisolone hemisuccinate, an IV corticosteroid, showed clear results.',
      'Starbuck stood beside the harpooneers on the quarter-deck.',
    ];

    for (const sentence of cleanSentences) {
      const issues = await linter.lint(sentence, defaultOpts);
      expect(
        computeBulkFix(sentence, issues, 'safe').fixedText,
        `Unexpected Fix Safe rewrite on: ${sentence}`,
      ).toBe(sentence);
      expect(
        computeBulkFix(sentence, issues, 'spelling').fixedText,
        `Unexpected Fix Spelling rewrite on: ${sentence}`,
      ).toBe(sentence);
    }

    // Verify genuine typos across all 6 guarded subsystems still auto-fix cleanly
    const mustStillFix: Array<[string, string]> = [
      ['I recomend this restaurant tommorow.', 'I recommend this restaurant tomorrow.'],
      ['He had a gastric ulcsr and we reworkied the chart.', 'He had a gastric ulcer and we reworked the chart.'],
      ['The Coporate team nee dto ship.', 'The Corporate team need to ship.'],
      ['Stress may effect your health.', 'Stress may affect your health.'],
    ];
    for (const [input, expected] of mustStillFix) {
      const issues = await linter.lint(input, defaultOpts);
      expect(computeBulkFix(input, issues, 'safe').fixedText).toBe(expected);
    }
  });

  it('#142: augments and ranks 1-edit typos of 7+ char 30k-LM words, safelisted domain terms ("surfactan"->"surfactant"), and personalDictionary entries #1', async () => {
    const surfactanText = 'Apply a biodegradable surfactan to the panel.';
    const surfactanIssues = await linter.lint(surfactanText, defaultOpts);
    const surfactanIssue = surfactanIssues.find((i) => i.problemText === 'surfactan');
    expect(surfactanIssue).toBeTruthy();
    expect(surfactanIssue?.suggestions[0]?.replacementText).toBe('surfactant');
    expect(computeBulkFix(surfactanText, surfactanIssues, 'safe').fixedText).toBe(
      'Apply a biodegradable surfactant to the panel.',
    );

    const pluralTypo = 'Nonionic surfactans reduce surface tension.';
    const pluralIssues = await linter.lint(pluralTypo, defaultOpts);
    expect(
      pluralIssues.find((i) => i.problemText === 'surfactans')?.suggestions[0]?.replacementText,
    ).toBe('surfactants');
    expect(computeBulkFix(pluralTypo, pluralIssues, 'safe').fixedText).toBe(
      'Nonionic surfactants reduce surface tension.',
    );

    //Safelisted UI/clinical terms & user personalDictionary entries also surface #1 on 1-edit drops
    const uiTypo = 'Pin the statusba and check parenterl dosing.';
    const uiIssues = await linter.lint(uiTypo, defaultOpts);
    expect(
      uiIssues.find((i) => i.problemText === 'statusba')?.suggestions[0]?.replacementText,
    ).toBe('statusbar');
    expect(
      uiIssues.find((i) => i.problemText === 'parenterl')?.suggestions[0]?.replacementText,
    ).toBe('parenteral');

    const customDictIssues = await linter.lint('Open cloudledgr dashboard.', {
      ...defaultOpts,
      personalDictionary: ['CloudLedger'],
    });
    expect(
      customDictIssues.find((i) => i.problemText === 'cloudledgr')?.suggestions[0]?.replacementText,
    ).toBe('CloudLedger');
  });
});
