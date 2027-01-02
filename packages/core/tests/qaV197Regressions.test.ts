import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { binary } from 'harper.js/binary';
import {
  AimLinter,
  buildAnonymousTypoContribution,
  compareSemver,
  computeBulkFix,
  DEFAULT_SETTINGS,
  detectTextLanguage,
  lintWithMultilingualPack,
  parseMultilingualPackJson,
} from '../src/index.js';

const PACKS_DIR = resolve(process.cwd(), 'packs');

describe('v1.9.7 External QA Regressions (#100, #102, #104, #105)', () => {
  let linter: AimLinter;

  beforeAll(async () => {
    linter = new AimLinter({ binary, dialect: 'American' });
    await linter.setup();
  });

  afterAll(async () => {
    await linter.dispose();
  });

  it('#105 B1: Fix Safe preserves grey, decades, wont->won\'t, u r, sentence-initial names, HTML/href, Windows paths, Markdown images, tabs, and fixes sooner then', async () => {
    const cases: Array<[string, string]> = [
      ['She wore a grey coat.', 'She wore a grey coat.'],
      ['Grey is my favorite color.', 'Grey is my favorite color.'],
      ['The grey.', 'The grey.'],
      ["The 1990's were great.", "The 1990's were great."],
      ["Back in the 80's we had fun.", "Back in the 80's we had fun."],
      ['They wont listen.', "They won't listen."],
      ['I wont try.', "I won't try."],
      ['She wont.', "She won't."],
      ['He wont be there.', "He won't be there."],
      ['As was his wont, he left early.', 'As was his wont, he left early.'],
      ['u r awesome', 'u r awesome'],
      ['r u ok', 'r u ok'],
      ['Alianna went home.', 'Alianna went home.'],
      ["Alianna's book is here.", "Alianna's book is here."],
      [
        '<p class="teh">Hello teh world</p> <a href="http://x.com/shoudl">link</a>',
        '<p class="teh">Hello the world</p> <a href="http://x.com/shoudl">link</a>',
      ],
      ['Set the href to the docs page.', 'Set the href to the docs page.'],
      ['Open C:\\Users\\teh\\file.txt', 'Open C:\\Users\\teh\\file.txt'],
      ['Open D:\\teh\\notes.md', 'Open D:\\teh\\notes.md'],
      [
        'See [teh docs](https://x.com) and ![teh image](img.png).',
        'See [the docs](https://x.com) and ![the image](img.png).',
      ],
      [
        "He has the data on paper, it';s true. We shoudl check comp;laints and nee dto ship this Thankyou update sooner then expected.",
        "He has the data on paper, it's true. We should check complaints and need to ship this Thank you update sooner than expected.",
      ],
      ['Hello\tteh\tworld', 'Hello\tthe\tworld'],
    ];

    for (const [input, expected] of cases) {
      const issues = await linter.lint(input, { syntaxMasking: true });
      const fixed = computeBulkFix(input, issues, 'safe').fixedText;
      expect(fixed, `Failed for input: ${input}`).toBe(expected);
    }
  });

  it('#100 B2: handles 10,000-character unbroken tokens without crashing Harper WASM and continues linting cleanly afterwards', async () => {
    const longToken = 'a'.repeat(10_000);
    const issuesLongMasked = await linter.lint(longToken, { syntaxMasking: true });
    expect(Array.isArray(issuesLongMasked)).toBe(true);

    const issuesLongUnmasked = await linter.lint('d'.repeat(9_000), { syntaxMasking: false });
    expect(Array.isArray(issuesLongUnmasked)).toBe(true);

    const followUp = 'Please recieve the adress tommorow becuase it is urgent.';
    const followIssues = await linter.lint(followUp, { syntaxMasking: true });
    const fixed = computeBulkFix(followUp, followIssues, 'safe').fixedText;
    expect(fixed).toBe('Please receive the address tomorrow because it is urgent.');
  });

  it('#104 Bugs 2 & 3: holds English Fix Safe on foreign prose and improves es/fr/de detection & pack fixes', async () => {
    const foreignInputs = [
      "Je suis tres heureux de vous rencontrer aujourd'hui.",
      'El niño está en la escuela y la niña también.',
      'Ich möchte einen Kaffee, bitte. Das ist schön.',
    ];
    for (const input of foreignInputs) {
      const issues = await linter.lint(input, { syntaxMasking: true });
      const fixed = computeBulkFix(input, issues, 'safe').fixedText;
      expect(fixed, `Should not mangle foreign prose: ${input}`).toBe(input);
    }

    expect(detectTextLanguage('Il a manger une pomme.')).toBe('fr');
    expect(detectTextLanguage('Yo tengo hambre y quiero comer.')).toBe('es');
    expect(detectTextLanguage('El nino esta en la escuela.')).toBe('es');
    expect(detectTextLanguage('Ich mochte einen kaffee bitte.')).toBe('de');

    const esPack = parseMultilingualPackJson(readFileSync(join(PACKS_DIR, 'es.json'), 'utf8'));
    const esText = 'El nino esta en la escuela.';
    const esFixed = computeBulkFix(esText, lintWithMultilingualPack(esText, esPack), 'safe').fixedText;
    expect(esFixed).toBe('El niño está en la escuela.');

    const frPack = parseMultilingualPackJson(readFileSync(join(PACKS_DIR, 'fr.json'), 'utf8'));
    const frText = 'Il a manger une pomme.';
    const frFixed = computeBulkFix(frText, lintWithMultilingualPack(frText, frPack), 'safe').fixedText;
    expect(frFixed).toBe('Il a mangé une pomme.');

    const dePack = parseMultilingualPackJson(readFileSync(join(PACKS_DIR, 'de.json'), 'utf8'));
    const deText = 'Ich mochte einen kaffee bitte.';
    const deFixed = computeBulkFix(deText, lintWithMultilingualPack(deText, dePack), 'safe').fixedText;
    expect(deFixed).toBe('Ich möchte einen Kaffee bitte.');
  });

  it('#102 Bug 4: Zero-PII export filters lowercase personal names and non-dictionary org tokens', () => {
    const contrib = buildAnonymousTypoContribution({
      ...DEFAULT_SETTINGS,
      personalReplacements: {
        sarah: 'sara',
        jessica: 'jess',
        alianna: 'arianna',
        'acme corp': 'acme',
        shoudl: 'should',
        teh: 'the',
      },
    });
    expect(contrib.pairs).toEqual([
      { typo: 'shoudl', fix: 'should', count: 1 },
      { typo: 'teh', fix: 'the', count: 1 },
    ]);
  });

  it('#108: compareSemver accurately compares version strings with or without v prefix', () => {
    expect(compareSemver('1.9.8', '1.9.7')).toBe(1);
    expect(compareSemver('v1.10.0', '1.9.9')).toBe(1);
    expect(compareSemver('v2.0.0', 'v1.99.99')).toBe(1);
    expect(compareSemver('v1.9.7', '1.9.7')).toBe(0);
    expect(compareSemver('1.9.6', 'v1.9.7')).toBe(-1);
    expect(compareSemver('v1.9.7-beta.1', '1.9.7')).toBe(0);
  });

  it('#139: heals adjacent-key insertions (reworkied), anchored key-stutters (graphghoic), in-word semicolon+typo cascades (an l;age -> a large), preserves UI bar compounds (infobar), and never leaves non-bulk spelling holds at error severity', async () => {
    const sample =
      'I feel like the vertical phone version needs to be reworkied. The bottom infobar needs to be moved up, there is an l;age blank area that should be used for the bottom UI graphghoic ';
    const issues = await linter.lint(sample);

    // UI compound "infobar" must not be flagged
    expect(issues.filter((i) => i.problemText.toLowerCase() === 'infobar')).toHaveLength(0);

    // All 3 typos + cascaded article fix are auto-fixable in 1 click
    const fixed = computeBulkFix(sample, issues, 'safe');
    expect(fixed.fixedText).toBe(
      'I feel like the vertical phone version needs to be reworked. The bottom infobar needs to be moved up, there is a large blank area that should be used for the bottom UI graphic ',
    );

    // Clinical Do-No-Harm targets remain held from bulk rewrite AND demote severity to 'suggestion'
    const clinicalSample =
      'Administer prednisolone with isotonic saline and check the axillae for anaphylactoid reaction.';
    const clinicalIssues = await linter.lint(clinicalSample);
    expect(computeBulkFix(clinicalSample, clinicalIssues, 'safe').fixedText).toBe(clinicalSample);
    for (const ci of clinicalIssues) {
      if (!ci.safeForBulkFix && ci.category === 'spelling') {
        expect(ci.severity).toBe('suggestion');
      }
    }
  });
});
