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

  it('#118: suppresses AnA before silent-h roots & structural [FHLMNRSX] initialisms, protects HUD/HIPAA/SQL/FAQ, and demotes contested-h words', async () => {
    const silentHAndInitialisms = [
      'It is an honour I did not solicit.',
      'He gave an honourable answer within an hour.',
      'She is an heir to an honest fortune and an herb garden.',
      'We paid an homage with an hors d\'oeuvre.',
      'We hired an HR lead, an HD screen, an HTML parser, an HTTP client, and an HTTPS proxy.',
      'The building needs an HVAC unit, an HMO plan, an HBCU grant, and an HOA vote.',
      'She earned an MBA, an MFA, and an LSAT score before joining an FBI task force.',
      'He ordered an MRI, signed an NDA, configured an SSO login, and built an LLM on an XML feed.',
      'We connected via an SSH tunnel, an SSL cert, an FTP server, and an LED panel.',
      'She won an MIT fellowship, an NIH grant, an NEA award, an SLA credit, and watched an NFL game.',
      'We wrote a SQL query and an SQL query plus a FAQ page and an FAQ page.',
      'Launch a HUD overlay, sign a HIPAA form, and replace a HEPA filter.',
      'We wore a STRAP, used a SHRED tool, trained a SWAT team, and tried a SCUBA dive.',
    ];

    for (const input of silentHAndInitialisms) {
      const issues = await linter.lint(input, defaultOpts);
      expect(
        issues.filter((i) => i.ruleId === 'AnA'),
        `Unexpected AnA issue on: ${input}`,
      ).toHaveLength(0);
    }

    // Contested unstressed-h words stay out of Fix Safe (suggestion-only if Harper flags them)
    for (const input of [
      'It was an historical occasion.',
      'They booked an hotel room.',
      'He made an humble request.',
    ]) {
      const issues = await linter.lint(input, defaultOpts);
      const fixed = computeBulkFix(input, issues, 'safe').fixedText;
      expect(fixed, `Unexpected Fix Safe AnA mutation on: ${input}`).toBe(input);
      for (const ana of issues.filter((i) => i.ruleId === 'AnA')) {
        expect(ana.safeForBulkFix).toBe(false);
        expect(ana.severity).toBe('suggestion');
        expect(ana.lesson.title).toBe('Articles Before Unstressed "h" Words');
      }
    }

    // Unambiguous AnA errors still fix automatically in Fix Safe
    const realError = 'She wrote a email and read an book.';
    const realIssues = await linter.lint(realError, defaultOpts);
    expect(computeBulkFix(realError, realIssues, 'safe').fixedText).toBe(
      'She wrote an email and read a book.',
    );
  });

  it('#119: demotes pure en-GB -> en-US dialect variants out of Fix Safe with educational Tutor cards while honoring British dialect mode', async () => {
    const britishSentences = [
      'Afterwards, they walked towards the centre of town for the defence hearing.',
      'He took no offence while travelling to the theatre in his favourite colour.',
      'It is an honour to assist our neighbour with her behaviour and judgement.',
      'She began to enquire about the civilisation and its moustache traditions.',
    ];

    for (const input of britishSentences) {
      const issues = await linter.lint(input, defaultOpts);
      const fixed = computeBulkFix(input, issues, 'safe').fixedText;
      expect(fixed, `Unexpected Fix Safe dialect rewrite on: ${input}`).toBe(input);
    }

    // Verify educational suggestion card is still surfaced under American dialect (demote, don't delete)
    const sample = 'The defence met at the centre while travelling.';
    const usIssues = await linter.lint(sample, defaultOpts);
    const dialectIssues = usIssues.filter(
      (i) => i.ruleId === 'SpellCheck' && i.lesson.title === 'American vs. British English Spelling',
    );
    expect(dialectIssues.length).toBeGreaterThanOrEqual(2);
    for (const di of dialectIssues) {
      expect(di.safeForBulkFix).toBe(false);
      expect(di.safeForSpellingFix).toBe(false);
      expect(di.severity).toBe('suggestion');
      expect(di.category).toBe('style');
      expect(di.lesson.tip).toContain('English Dialect');
    }

    // Verify real typo "fourty" -> "forty" is NOT misclassified as British -our/-or
    const typoInput = 'She bought fourty apples.';
    const typoIssues = await linter.lint(typoInput, defaultOpts);
    expect(computeBulkFix(typoInput, typoIssues, 'safe').fixedText).toBe('She bought forty apples.');

    // Verify switching dialect to British accepts British spellings natively without dialect warnings
    const ukLinter = new AimLinter({ binary, dialect: 'British' });
    await ukLinter.setup();
    try {
      const ukIssues = await ukLinter.lint(sample, defaultOpts);
      expect(ukIssues.filter((i) => i.ruleId === 'SpellCheck')).toHaveLength(0);
    } finally {
      await ukLinter.dispose();
    }
  });

  it('#120: demotes blanket-Typo rules (QuiteQuiet/ThatThan), guards ContextModalOfToHave idioms, hyphenated compounds, and ModalBeAdjective', async () => {
    const unchangedCases = [
      'He stayed here quite four years.',
      'I would sooner that you would ask.',
      'I would rather stay home tonight.',
      'You had better finish the report before noon.',
      'She had sooner resign than compromise.',
      'He had rather wait outside.',
      'She could of herself do little.',
      'He would of course agree to the terms.',
      'It must of necessity follow from the premise.',
      'They would of all people understand.',
      'He is an ill-natured and hard-hearted critic, though cold-blooded and wide-eyed.',
      'She remained level-headed, soft-spoken, and well-meaning.',
    ];

    for (const input of unchangedCases) {
      const issues = await linter.lint(input, defaultOpts);
      const fixed = computeBulkFix(input, issues, 'safe').fixedText;
      expect(fixed, `Unexpected Fix Safe mutation on: ${input}`).toBe(input);
    }

    // Verify QuiteQuiet and ThatThan stay visible as educational suggestions (demoted, not deleted)
    const quiteIssues = await linter.lint('He stayed here quite four years.', defaultOpts);
    const quiteIssue = quiteIssues.find((i) => i.ruleId === 'QuiteQuiet');
    expect(quiteIssue).toBeDefined();
    expect(quiteIssue?.safeForBulkFix).toBe(false);
    expect(quiteIssue?.safeForSpellingFix).toBe(false);
    expect(quiteIssue?.severity).toBe('suggestion');

    const thatIssues = await linter.lint('I would sooner that you would ask.', defaultOpts);
    const thatIssue = thatIssues.find((i) => i.ruleId === 'ThatThan');
    expect(thatIssue).toBeDefined();
    expect(thatIssue?.safeForBulkFix).toBe(false);
    expect(thatIssue?.severity).toBe('suggestion');

    // Verify real ContextModalOfToHave errors still fix cleanly in Fix Safe
    for (const [input, expected] of [
      ['We should of tested that first.', 'We should have tested that first.'],
      ['She could of been there on time.', 'She could have been there on time.'],
      ['They would of gone if invited.', 'They would have gone if invited.'],
    ] as const) {
      const issues = await linter.lint(input, defaultOpts);
      expect(computeBulkFix(input, issues, 'safe').fixedText).toBe(expected);
    }
  });

  it('#123: fixes hyphenated AnA initialisms (HTML-like), Roman-numeral SentenceCap, A. outline markers, and clinical/rare-target Fix Safe corruptions', async () => {
    const unchangedCases = [
      "You'll notice that we used an HTML-like syntax; we call it JSX.",
      'We built an HTTP-based client, an MRI-guided scanner, an hour-long demo, and a HUD-style overlay.',
      'Louis XIV. was then king of France.',
      'Volume II. contains the letters.',
      'A. Introduction to the system.',
      'A) Overview of the architecture.',
      'Betamethasone, an analog of prednisolone, has a high degree of corticosteroid activity.',
      'In life-threatening situations due to either aerobes or anaerobes, these doses may be increased.',
      'Intra-abdominal infections including peritonitis and intra-abdominal abscess caused by susceptible anaerobic organisms.',
      'Administer per spray in an isotonic aqueous solution.',
      'The dose may be titrated up to 0.6 mg to achieve the desired response.',
      'Anaphylactoid reactions may occur in patients without prior exposure.',
      'Avoid use on the face, groin, or axillae, or if skin atrophy is present.',
      'Patients were selected using the hypertonic saline infusion test.',
      'It also contains benzalkonium chloride, edetate disodium, sodium chloride, and purified water.',
    ];

    for (const input of unchangedCases) {
      const issues = await linter.lint(input, defaultOpts);
      const fixed = computeBulkFix(input, issues, 'safe').fixedText;
      expect(fixed, `Unexpected Fix Safe mutation on: ${input}`).toBe(input);
    }

    // Verify mechanical slip on rare target ("flickerd" -> "flickered") still fixes automatically
    const mechanicalSlip = 'The moniter flickerd and she cryed.';
    const slipIssues = await linter.lint(mechanicalSlip, defaultOpts);
    expect(computeBulkFix(mechanicalSlip, slipIssues, 'safe').fixedText).toBe(
      'The monitor flickered and she cried.',
    );
  });

  it('#124: fixes miniscule & internal adjacent-key typos onto out-of-core targets + CamelCase AllMusic AnA without re-breaking clinical holds', async () => {
    const fixCases: Array<[string, string]> = [
      ['There was a miniscule chance of rain.', 'There was a minuscule chance of rain.'],
      ['She wwpt after the cgaps left.', 'She wept after the chaps left.'],
      ['He felt afitated by the ulcsr.', 'He felt agitated by the ulcer.'],
      ['The untestwd odorless gel was odotless.', 'The untested odorless gel was odorless.'],
      ['Do not expstulate during a gqle.', 'Do not expostulate during a gale.'],
      ['The pjanists stopped muzing after the footbaloer spoke.', 'The pianists stopped musing after the footballer spoke.'],
      ['She tried to enlihhten the fonented crowd.', 'She tried to enlighten the fomented crowd.'],
      ['Their sipremacy left a glimmdring trail.', 'Their supremacy left a glimmering trail.'],
    ];

    for (const [input, expected] of fixCases) {
      const issues = await linter.lint(input, defaultOpts);
      expect(computeBulkFix(input, issues, 'safe').fixedText, `Failed #124 typo fix on: ${input}`).toBe(expected);
    }

    // Never silently rewrite misspelled rare drug "prednisollne" into a DIFFERENT drug ("prednisone")
    const drugTypo = 'The doctor prescribed prednisollne yesterday.';
    const drugIssues = await linter.lint(drugTypo, defaultOpts);
    expect(computeBulkFix(drugTypo, drugIssues, 'safe').fixedText).not.toContain('prednisone');

    // CamelCase vowel-start brand ("an AllMusic review") stays untouched
    const brandInput = 'In an AllMusic review, she praised the album.';
    const brandIssues = await linter.lint(brandInput, defaultOpts);
    expect(computeBulkFix(brandInput, brandIssues, 'safe').fixedText).toBe(brandInput);
  });

  it('#134: tightens isInternalAdjacentKeySub (holds parlour->parkour, final-char rare swaps & ALL-CAPS tokens)', async () => {
    // British -our word "parlour" must never be auto-rewritten to non--or "parkour"
    const parlourInput = 'They waited quietly in the parlour downstairs.';
    const parlourIssues = await linter.lint(parlourInput, defaultOpts);
    const parlourFixed = computeBulkFix(parlourInput, parlourIssues, 'safe').fixedText;
    expect(parlourFixed).not.toContain('parkour');
    expect(parlourFixed).toBe(parlourInput);

    // ALL-CAPS unknown/domain tokens must not be auto-rewritten via adjacent-key sub onto rare targets
    const capsInput = 'Check the ULCSR and GLIMMDRING registers before rebooting.';
    const capsIssues = await linter.lint(capsInput, defaultOpts);
    expect(computeBulkFix(capsInput, capsIssues, 'safe').fixedText).toBe(capsInput);

    // Final-letter adjacent-key swap on an out-of-core rare word ("ulcee" -> "ulcer" is final-char diff) stays held
    const tailInput = 'The specimen showed a rare ulcee pattern.';
    const tailIssues = await linter.lint(tailInput, defaultOpts);
    expect(computeBulkFix(tailInput, tailIssues, 'safe').fixedText).toBe(tailInput);
  });
});
