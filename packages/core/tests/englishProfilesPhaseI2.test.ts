import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Dialect } from 'harper.js';
import { binary } from 'harper.js/binary';
import {
  AMERICAN_TO_COMMONWEALTH_EXACT_PAIRS,
  AimLinter,
  DEFAULT_SETTINGS,
  MOBILE_EVERYDAY_SAFELIST,
  TECH_ACRONYM_SAFELIST,
  UNIVERSAL_VARIANT_SAFELIST,
  bcp47ToDialect,
  buildGrammarLesson,
  computeBulkFix,
  dialectToBcp47,
  filterIssuesByContext,
  isAmericanToCommonwealthVariant,
  isBritishToAmericanVariant,
  parseEnglishProfileLayerJson,
  resolveRequiredProfileLayerIds,
  toHarperDialect,
  validateEnglishProfileLayer,
  type EnglishDialect,
  type EnglishProfileLayer,
  type GrammarIssue,
} from '../src/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const profilesDir = resolve(__dirname, '../profiles');

describe('Phase I.2 (#129): Symmetric Non-US Dialects (en-GB, en-CA, en-AU, en-IN), UNIVERSAL_VARIANT_SAFELIST Reconciliation & Dialect Layers', () => {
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
  }, 20_000);

  afterAll(async () => {
    await linter.dispose();
  });

  it('maps BCP-47 tags 1:1 with EnglishDialect and Harper.Dialect, keeping Indian (en-IN) selectable with 0 v1 corpus layers (Q1, Q2)', () => {
    const pairs: Array<[EnglishDialect, 'en-US' | 'en-GB' | 'en-CA' | 'en-AU' | 'en-IN', Dialect]> = [
      ['American', 'en-US', Dialect.American],
      ['British', 'en-GB', Dialect.British],
      ['Canadian', 'en-CA', Dialect.Canadian],
      ['Australian', 'en-AU', Dialect.Australian],
      ['Indian', 'en-IN', Dialect.Indian],
    ];
    const seenHarper = new Set<Dialect>();
    for (const [dialect, bcp47, harper] of pairs) {
      expect(dialectToBcp47(dialect)).toBe(bcp47);
      expect(bcp47ToDialect(bcp47)).toBe(dialect);
      expect(toHarperDialect(dialect)).toBe(harper);
      seenHarper.add(harper);
    }
    expect(seenHarper.size).toBe(5);

    expect(resolveRequiredProfileLayerIds({ dialect: 'American', era: 'modern', genres: [] })).toEqual([]);
    expect(resolveRequiredProfileLayerIds({ dialect: 'British', era: 'modern', genres: [] })).toEqual([
      'dialect_en_gb',
    ]);
    expect(resolveRequiredProfileLayerIds({ dialect: 'Canadian', era: 'modern', genres: [] })).toEqual([
      'dialect_en_ca',
    ]);
    expect(resolveRequiredProfileLayerIds({ dialect: 'Australian', era: 'modern', genres: [] })).toEqual([
      'dialect_en_au',
    ]);
    expect(resolveRequiredProfileLayerIds({ dialect: 'Indian', era: 'modern', genres: [] })).toEqual([]);
  });

  it('demotes valid US spellings symmetrically across British, Canadian, Australian, and Indian with 0 Fix Safe / Fix Spelling rewrites, accurate Commonwealth suggestions, silent-h preservation, and 100% real-typo recall (Q4, Guardrail 1)', async () => {
    const validAmericanProse = [
      'The neighborhood center hosted a colorful theater exhibit on pediatric behavior and orthopedic care.',
      'Our counselor traveled across the harbor to organize the defense catalog and summarize the dialog.',
      'The rumor about the faint odor in the parlor was met with humor, candor, and marvelous vigor.',
      'She measured two liters of yogurt, checked the aluminum fiber, and admired the gray jewelry.',
      'They fulfilled their enrollment installment, ate an omelet with mom, and remained skeptical.',
      'We noted the centered artifact, plowed the mold, and read a monolog and epilog afterward.',
      'Please check the story of the first draft before you tire of the program near the curb and practice with a valid license.',
      'It is an honor and an honorable duty within an hour for an heir with an honest heart and an herb garden.',
    ].join(' ');

    const asymmetricHomographs = [
      'check',
      'story',
      'draft',
      'tire',
      'program',
      'curb',
      'practice',
      'license',
    ];

    const genuineTypos =
      'Please recieve teh adress tommorow becuase we shoudl fix fourty moniter bugs and controled compeled mediocer errors.';
    const expectedTypoFix =
      'Please receive the address tomorrow because we should fix forty monitor bugs and controlled compelled mediocre errors.';

    await linter.setDialect('American');
    const usBaselineIssues = await linter.lint(validAmericanProse, defaultOpts);
    expect(computeBulkFix(validAmericanProse, usBaselineIssues, 'safe').applied).toHaveLength(0);
    expect(computeBulkFix(validAmericanProse, usBaselineIssues, 'spelling').applied).toHaveLength(0);

    const nonUsDialects: Array<Exclude<EnglishDialect, 'American'>> = [
      'British',
      'Canadian',
      'Australian',
      'Indian',
    ];

    for (const dialect of nonUsDialects) {
      await linter.setDialect(dialect);
      const issues = await linter.lint(validAmericanProse, defaultOpts);

      // Acceptance Gate 1: Switching en-US -> en-GB / en-CA / en-AU / en-IN adds 0 Fix Safe OR Fix Spelling rewrites of valid US spellings
      const safeFix = computeBulkFix(validAmericanProse, issues, 'safe');
      const spellFix = computeBulkFix(validAmericanProse, issues, 'spelling');
      expect(safeFix.applied, `${dialect} added unexpected Fix Safe edits`).toEqual([]);
      expect(safeFix.fixedText).toBe(validAmericanProse);
      expect(spellFix.applied, `${dialect} added unexpected Fix Spelling edits`).toEqual([]);
      expect(spellFix.fixedText).toBe(validAmericanProse);

      // Asymmetric homographs must NEVER synthesize fake lints
      for (const homograph of asymmetricHomographs) {
        expect(
          issues.filter((i) => i.problemText.trim().toLowerCase() === homograph),
          `${dialect} synthesized unexpected lint on valid homograph "${homograph}"`,
        ).toHaveLength(0);
      }

      // Silent-h articles ("an honor", "an honorable", "an hour", "an heir", "an honest", "an herb") must NEVER trigger AnA
      expect(
        issues.filter((i) => i.ruleId === 'AnA'),
        `${dialect} unexpectedly flagged "an" before silent h`,
      ).toHaveLength(0);

      // Educational Dialect Tutor cards must surface with accurate Commonwealth suggestions (never US-LM collisions like "odor"->"door" or "rumor"->"tumor")
      const tutorCards = issues.filter(
        (i) => i.lesson.title === `${dialect} vs. American English Spelling`,
      );
      expect(tutorCards.length).toBeGreaterThanOrEqual(15);
      for (const card of tutorCards) {
        expect(card.safeForBulkFix).toBe(false);
        expect(card.safeForSpellingFix).toBe(false);
        expect(card.severity).toBe('suggestion');
        expect(card.category).toBe('style');
      }

      const odorCard = issues.find((i) => i.problemText.toLowerCase() === 'odor');
      expect(odorCard?.suggestions[0]?.replacementText).toBe('odour');
      const rumorCard = issues.find((i) => i.problemText.toLowerCase() === 'rumor');
      expect(rumorCard?.suggestions[0]?.replacementText).toBe('rumour');
      const litersCard = issues.find((i) => i.problemText.toLowerCase() === 'liters');
      expect(litersCard?.suggestions[0]?.replacementText).toBe('litres');
      const jewelryCard = issues.find((i) => i.problemText.toLowerCase() === 'jewelry');
      expect(jewelryCard?.suggestions[0]?.replacementText).toBe('jewellery');
      const omeletCard = issues.find((i) => i.problemText.toLowerCase() === 'omelet');
      expect(omeletCard?.suggestions[0]?.replacementText).toBe('omelette');

      // Universal valid inflection "fulfilled" must not be flagged as "unfilled"
      expect(issues.filter((i) => i.problemText.toLowerCase() === 'fulfilled')).toHaveLength(0);

      // Genuine misspellings must still auto-fix at 100% recall under all non-US dialects
      const typoIssues = await linter.lint(genuineTypos, defaultOpts);
      expect(computeBulkFix(genuineTypos, typoIssues, 'safe').fixedText).toBe(expectedTypoFix);
    }

    // Tier 1-3 filterIssuesByContext parity: AI-emitted US->Commonwealth conversions are also demoted under non-US dialects
    const aiText = 'Please check the color of the center.';
    const syntheticAiIssues: GrammarIssue[] = [
      {
        id: 'ContextAI:7:12',
        ruleId: 'ContextAI',
        lintKind: 'Spelling',
        category: 'spelling',
        severity: 'error',
        span: { start: 7, end: 12 },
        problemText: 'check',
        message: 'Use UK spelling',
        suggestions: [{ kind: 'replace', replacementText: 'cheque', label: 'cheque' }],
        safeForBulkFix: true,
        safeForSpellingFix: true,
        lesson: buildGrammarLesson('ContextAI', 'Spelling', 'Use UK spelling'),
      },
      {
        id: 'ContextAI:17:22',
        ruleId: 'ContextAI',
        lintKind: 'Spelling',
        category: 'spelling',
        severity: 'error',
        span: { start: 17, end: 22 },
        problemText: 'color',
        message: 'Use UK spelling',
        suggestions: [{ kind: 'replace', replacementText: 'colour', label: 'colour' }],
        safeForBulkFix: true,
        safeForSpellingFix: true,
        lesson: buildGrammarLesson('ContextAI', 'Spelling', 'Use UK spelling'),
      },
    ];
    const filteredUk = filterIssuesByContext(syntheticAiIssues, aiText, { dialect: 'British' });
    expect(filteredUk).toHaveLength(2);
    for (const iss of filteredUk) {
      expect(iss.safeForBulkFix).toBe(false);
      expect(iss.safeForSpellingFix).toBe(false);
      expect(iss.severity).toBe('suggestion');
      expect(iss.category).toBe('style');
    }

    await linter.setDialect('American');
  });

  it('reconciles UNIVERSAL_VARIANT_SAFELIST cleanly so default American output stays 100% byte-identical (Q4)', async () => {
    await linter.setDialect('American');

    // Tier A (UNIVERSAL_VARIANT_SAFELIST): silently accepted under American with 0 lints
    const silentCommonwealth =
      'She wore a grey coat near the harbour kerb by the programme office to apologise for the burst tyre and cheque.';
    const silentIssues = await linter.lint(silentCommonwealth, defaultOpts);
    expect(silentIssues.filter((i) => i.ruleId === 'SpellCheck')).toHaveLength(0);
    expect(computeBulkFix(silentCommonwealth, silentIssues, 'safe').fixedText).toBe(
      silentCommonwealth,
    );

    // Tier B (isBritishToAmericanVariant): surfaced as non-auto educational Tutor suggestions under American
    const tutorCommonwealth = 'The defence met at the centre while travelling in his favourite colour.';
    const tutorIssues = await linter.lint(tutorCommonwealth, defaultOpts);
    expect(computeBulkFix(tutorCommonwealth, tutorIssues, 'safe').fixedText).toBe(
      tutorCommonwealth,
    );
    expect(computeBulkFix(tutorCommonwealth, tutorIssues, 'spelling').fixedText).toBe(
      tutorCommonwealth,
    );
    const cards = tutorIssues.filter(
      (i) => i.lesson.title === 'American vs. British English Spelling',
    );
    expect(cards.length).toBeGreaterThanOrEqual(4);

    // Bidirectional variant predicate symmetry & typo non-collision checks
    expect(isBritishToAmericanVariant('colour', 'color')).toBe(true);
    expect(isAmericanToCommonwealthVariant('color', 'colour')).toBe(true);
    expect(isAmericanToCommonwealthVariant('cheque', 'check')).toBe(false);
    expect(isAmericanToCommonwealthVariant('check', 'cheque')).toBe(true);
    expect(isAmericanToCommonwealthVariant('devor', 'devour')).toBe(false);
    expect(isAmericanToCommonwealthVariant('compeled', 'compelled')).toBe(false);
    expect(isAmericanToCommonwealthVariant('controled', 'controlled')).toBe(false);
    expect(isAmericanToCommonwealthVariant('mediocer', 'mediocre')).toBe(false);
    expect(isAmericanToCommonwealthVariant('award', 'awards')).toBe(false);
    expect(Object.keys(AMERICAN_TO_COMMONWEALTH_EXACT_PAIRS).length).toBeGreaterThan(150);
  });

  it('validates shipped dialect_en_gb, dialect_en_ca, and dialect_en_au layers with zero safelist duplicates and enforces FixSafe(d, layer) <= FixSafe(d, empty) monotonicity', async () => {
    const expectedFiles = ['dialect_en_au.json', 'dialect_en_ca.json', 'dialect_en_gb.json'];
    const actualFiles = readdirSync(profilesDir)
      .filter((f) => f.startsWith('dialect_') && f.endsWith('.json'))
      .sort();
    expect(actualFiles).toEqual(expectedFiles);

    const layersById = new Map<string, EnglishProfileLayer>();
    const knownRuleIds = linter.getKnownRuleIds();

    for (const file of actualFiles) {
      const raw = readFileSync(resolve(profilesDir, file), 'utf8');
      const layer = parseEnglishProfileLayerJson(raw, { knownRuleIds });
      const check = validateEnglishProfileLayer(layer, { knownRuleIds });
      expect(check.valid, `${file} errors: ${check.errors.join(', ')}`).toBe(true);
      expect(layer.axis).toBe('dialect');
      expect(layer.protectWords.length).toBeGreaterThan(15);

      // Plan-Body Item 2: zero duplicate entries with built-in safelists
      const seenInLayer = new Set<string>();
      for (const word of layer.protectWords) {
        expect(seenInLayer.has(word), `Duplicate "${word}" inside ${file}`).toBe(false);
        seenInLayer.add(word);
        expect(
          MOBILE_EVERYDAY_SAFELIST.has(word),
          `${file} duplicates MOBILE_EVERYDAY_SAFELIST word "${word}"`,
        ).toBe(false);
        expect(
          TECH_ACRONYM_SAFELIST.has(word),
          `${file} duplicates TECH_ACRONYM_SAFELIST word "${word}"`,
        ).toBe(false);
        expect(
          UNIVERSAL_VARIANT_SAFELIST.has(word),
          `${file} duplicates UNIVERSAL_VARIANT_SAFELIST word "${word}"`,
        ).toBe(false);
      }

      layersById.set(layer.layerId, layer);
    }

    // Authentic regional sentences + real typo to verify both regional protection AND strict subset monotonicity
    const dialectFixtures: Array<{
      dialect: EnglishDialect;
      layerId: string;
      regionalDoc: string;
      protectedTokens: string[];
    }> = [
      {
        dialect: 'British',
        layerId: 'dialect_en_gb',
        regionalDoc:
          'The backbencher and theatregoer met on matchday near the sliproad verandah, and we shoudl fix teh report.',
        protectedTokens: ['backbencher', 'theatregoer', 'matchday', 'sliproad', 'verandah'],
      },
      {
        dialect: 'Canadian',
        layerId: 'dialect_en_ca',
        regionalDoc:
          'Voters across federal ridings parked in the parkade with a toonie and tuque while the skeptic distilled notes, and we shoudl fix teh report.',
        protectedTokens: ['ridings', 'parkade', 'toonie', 'tuque', 'skeptic', 'distilled'],
      },
      {
        dialect: 'Australian',
        layerId: 'dialect_en_au',
        regionalDoc:
          'The tradie and bushwalker spotted a kookaburra near the eucalypt billabong verandah over a lamington at smoko, and we shoudl fix teh report.',
        protectedTokens: [
          'tradie',
          'bushwalker',
          'kookaburra',
          'eucalypt',
          'billabong',
          'verandah',
          'lamington',
          'smoko',
        ],
      },
    ];

    for (const item of dialectFixtures) {
      await linter.setDialect(item.dialect);
      const layer = layersById.get(item.layerId)!;
      const withoutLayer = await linter.lint(item.regionalDoc, defaultOpts);
      const withLayer = await linter.lint(item.regionalDoc, {
        ...defaultOpts,
        profileLayers: [layer],
      });

      for (const tok of item.protectedTokens) {
        expect(
          withLayer.filter((i) => i.problemText.toLowerCase() === tok),
          `${item.layerId} failed to protect "${tok}"`,
        ).toHaveLength(0);
      }

      // Real typos ("shoudl"->"should", "teh"->"the") still fix cleanly with the dialect layer active
      const fixedWithLayer = computeBulkFix(item.regionalDoc, withLayer, 'safe').fixedText;
      expect(fixedWithLayer).toContain('we should fix the report.');

      // Acceptance Gate 3: FixSafe(d, dialectLayer) <= FixSafe(d, empty) AND FixSpelling(d, dialectLayer) <= FixSpelling(d, empty)
      const baseSafe = new Set(
        computeBulkFix(item.regionalDoc, withoutLayer, 'safe').applied.map(
          (a) => `${a.originalSpan.start}:${a.originalSpan.end}:${a.replacementText}`,
        ),
      );
      for (const edit of computeBulkFix(item.regionalDoc, withLayer, 'safe').applied) {
        expect(
          baseSafe.has(`${edit.originalSpan.start}:${edit.originalSpan.end}:${edit.replacementText}`),
        ).toBe(true);
      }

      const baseSpell = new Set(
        computeBulkFix(item.regionalDoc, withoutLayer, 'spelling').applied.map(
          (a) => `${a.originalSpan.start}:${a.originalSpan.end}:${a.replacementText}`,
        ),
      );
      for (const edit of computeBulkFix(item.regionalDoc, withLayer, 'spelling').applied) {
        expect(
          baseSpell.has(`${edit.originalSpan.start}:${edit.originalSpan.end}:${edit.replacementText}`),
        ).toBe(true);
      }
    }

    await linter.setDialect('American');
  });
});
