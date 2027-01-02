import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { binary } from 'harper.js/binary';
import {
  AimLinter,
  DEFAULT_SETTINGS,
  ENGLISH_PROFILE_PRESETS,
  applyEnglishProfilePreset,
  applyEnglishProfileToIssues,
  bcp47ToDialect,
  buildGrammarLesson,
  computeBulkFix,
  dialectToBcp47,
  filterIssuesByContext,
  inferEnglishProfilePreset,
  mergeEnglishProfileLayers,
  mergeSettings,
  parseEnglishProfileLayerJson,
  resolveRequiredProfileLayerIds,
  resolveSiteEnglishProfile,
  validateEnglishProfileLayer,
  type EnglishDialect,
  type EnglishProfileLayer,
  type GrammarIssue,
} from '../src/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');

function makeValidLayer(overrides: Partial<EnglishProfileLayer> = {}): EnglishProfileLayer {
  return {
    schemaVersion: 1,
    layerId: 'era_19th',
    layerVersion: '1.0.0',
    axis: 'era',
    bcp47: null,
    era: '19th',
    genre: null,
    title: '19th-Century Prose & Victorian Literature',
    protectWords: ['connexion', 'connexions', 'shew', 'shewed', 'to-day', "'tis", "o'er", 'waggon'],
    demoteEdits: [
      {
        kind: 'replace',
        from: 'teh',
        to: 'the',
        rules: ['The', 'SpellCheck'],
        note: 'Synthetic test demotion verifying BOTH safeForBulkFix and safeForSpellingFix clear.',
      },
      {
        kind: 'replace',
        from: 'every one',
        to: 'everyone',
        rules: ['CompoundNouns', 'SplitWords'],
        note: "Two-word 'every one' was standard 19th-century usage.",
      },
    ],
    suppressRules: [
      {
        ruleId: 'SentenceCapitalization',
        when: 'verse_line_break',
        action: 'suppress',
      },
    ],
    provenance: {
      sources: [
        { name: 'Standard Ebooks', snapshot: '2027-01', license: 'CC0-1.0' },
        { name: 'PG-19 Public-Domain Corpus', license: 'Public-Domain-US / Apache-2.0-metadata' },
      ],
      build: {
        repo: 'BrianV1981/aim-grammar-lab',
        script: 'profiles/scripts/build-era-layer.mjs',
        labCommit: '2e5b20f',
        engineCommit: '4115701',
        thresholds: { minBooks: 25, minEraRatio: 5.0, maxModernTypoCollision: 0 },
        candidateCount: 412,
        acceptedCount: 148,
        reviewedAt: '2027-01-02',
      },
    },
    ...overrides,
  };
}

describe('Phase I.1 (#128): Tolerance-Only English Profiles Schema, Merger & Core Engine Plumbing', () => {
  let linter: AimLinter;

  beforeAll(async () => {
    linter = new AimLinter({ binary, dialect: 'American' });
    await linter.setup();
  }, 20_000);

  afterAll(async () => {
    await linter.dispose();
  });

  it('ships dedicated schemas/aim-english-profile-layer.schema.json with additionalProperties: false and zero edit-adding fields', () => {
    const schemaPath = resolve(repoRoot, 'schemas/aim-english-profile-layer.schema.json');
    const schema = JSON.parse(readFileSync(schemaPath, 'utf8')) as {
      additionalProperties?: boolean;
      required?: string[];
      properties?: Record<string, unknown>;
    };
    expect(schema.additionalProperties).toBe(false);
    expect(schema.required).toEqual([
      'schemaVersion',
      'layerId',
      'layerVersion',
      'axis',
      'title',
      'protectWords',
      'demoteEdits',
      'suppressRules',
      'provenance',
    ]);
    // Zero edit-adding fields allowed
    expect(schema.properties?.termReplacements).toBeUndefined();
    expect(schema.properties?.exactCasingTerms).toBeUndefined();
    expect(schema.properties?.typoMap).toBeUndefined();
    expect(schema.properties?.grammarRules).toBeUndefined();
  });

  it('validates clean profile layers and fails closed on unknown properties, wildcards, regexes, unknown ruleIds, unknown predicates, and workstation paths', () => {
    const valid = validateEnglishProfileLayer(makeValidLayer(), {
      knownRuleIds: linter.getKnownRuleIds(),
    });
    expect(valid.valid).toBe(true);
    expect(valid.errors).toEqual([]);

    // 1. Unknown edit-adding root property
    expect(
      validateEnglishProfileLayer({ ...makeValidLayer(), termReplacements: [] }).valid,
    ).toBe(false);

    // 2. Wildcard "*" or singular `rule` or unknown ruleId in demoteEdits
    expect(
      validateEnglishProfileLayer({
        ...makeValidLayer(),
        demoteEdits: [{ kind: 'replace', from: 'shew', to: 'show', rules: ['*'] }],
      }).valid,
    ).toBe(false);
    expect(
      validateEnglishProfileLayer({
        ...makeValidLayer(),
        demoteEdits: [
          {
            kind: 'replace',
            from: 'shew',
            to: 'show',
            rule: 'SpellCheck',
            rules: ['SpellCheck'],
          } as unknown as EnglishProfileLayer['demoteEdits'][number],
        ],
      }).valid,
    ).toBe(false);
    expect(
      validateEnglishProfileLayer({
        ...makeValidLayer(),
        demoteEdits: [{ kind: 'replace', from: 'shew', to: 'show', rules: ['HallucinatedRule99'] }],
      }).valid,
    ).toBe(false);

    // 3. Regex / unexpanded space / uppercase in protectWords
    expect(
      validateEnglishProfileLayer({ ...makeValidLayer(), protectWords: ['shew.*'] }).valid,
    ).toBe(false);
    expect(
      validateEnglishProfileLayer({ ...makeValidLayer(), protectWords: ['every one'] }).valid,
    ).toBe(false);
    expect(
      validateEnglishProfileLayer({ ...makeValidLayer(), protectWords: ['Connexion'] }).valid,
    ).toBe(false);

    // 4. Unknown predicate in suppressRules
    expect(
      validateEnglishProfileLayer({
        ...makeValidLayer(),
        suppressRules: [
          {
            ruleId: 'SentenceCapitalization',
            when: 'arbitrary_js_eval' as unknown as EnglishProfileLayer['suppressRules'][number]['when'],
          },
        ],
      }).valid,
    ).toBe(false);

    // 5. Workstation path leak in provenance.build.script (Guardrail 3)
    const homePrefix = ['/ho', 'me/user/build.mjs'].join('');
    expect(
      validateEnglishProfileLayer({
        ...makeValidLayer(),
        provenance: {
          ...makeValidLayer().provenance,
          build: { ...makeValidLayer().provenance.build, script: homePrefix },
        },
      }).valid,
    ).toBe(false);
    expect(
      validateEnglishProfileLayer({
        ...makeValidLayer(),
        provenance: {
          ...makeValidLayer().provenance,
          build: { ...makeValidLayer().provenance.build, script: 'C:\\tools\\build.mjs' },
        },
      }).valid,
    ).toBe(false);

    // Round-trip JSON parser
    const parsed = parseEnglishProfileLayerJson(JSON.stringify(makeValidLayer()));
    expect(parsed.layerId).toBe('era_19th');
  });

  it('maps Dialect <-> BCP-47 1:1, enforces all 5 deterministic presets (verse OFF in classic_texts), and guards siteProfiles against prototype pollution', () => {
    const dialects: EnglishDialect[] = ['American', 'British', 'Canadian', 'Australian', 'Indian'];
    for (const d of dialects) {
      expect(bcp47ToDialect(dialectToBcp47(d))).toBe(d);
    }

    expect(ENGLISH_PROFILE_PRESETS.map((p) => p.id)).toEqual([
      'modern_us',
      'uk_writer',
      'classic_texts',
      'fiction',
      'technical',
    ]);

    // Default Modern US resolves 0 lazy layers (Guardrail 5: 0 KB cold-boot overhead)
    expect(
      resolveRequiredProfileLayerIds({
        dialect: DEFAULT_SETTINGS.dialect,
        era: DEFAULT_SETTINGS.englishEra,
        genres: DEFAULT_SETTINGS.englishGenres,
      }),
    ).toEqual([]);

    // Cumulative era resolution (Q3) + Indian English v1 has 0 dialect corpus layer (Q2)
    expect(
      resolveRequiredProfileLayerIds({
        dialect: 'Indian',
        era: 'early_modern',
        genres: ['technical', 'verse'],
      }),
    ).toEqual(['era_19th', 'era_18th', 'era_early_modern', 'genre_verse', 'genre_technical']);

    // classic_texts preserves current dialect and keeps verse OFF by default (Q5)
    const ukBase = mergeSettings({ dialect: 'British' });
    expect(ukBase.englishPreset).toBe('uk_writer');
    const classicApplied = applyEnglishProfilePreset(ukBase, 'classic_texts');
    expect(classicApplied).toEqual({
      dialect: 'British',
      englishEra: '18th',
      englishGenres: [],
      englishPreset: 'classic_texts',
    });

    // Mutating any axis away from a preset relabels to 'custom'
    expect(inferEnglishProfilePreset('British', '18th', ['verse'])).toBe('custom');

    // siteProfiles sanitization blocks __proto__/constructor/toString and strips unknown fields
    const dirty = JSON.parse(
      '{"siteProfiles":{"__proto__":{"era":"19th","genres":["verse"]},"constructor":{"era":"18th","genres":[]},"www.Gutenberg.org":{"era":"19th","genres":["verse","verse","invalid"]}}}',
    );
    const sanitized = mergeSettings(dirty);
    expect(Object.hasOwn(sanitized.siteProfiles, '__proto__')).toBe(false);
    expect(Object.hasOwn(sanitized.siteProfiles, 'constructor')).toBe(false);
    expect(({} as Record<string, unknown>).era).toBeUndefined();
    expect(sanitized.siteProfiles['gutenberg.org']).toEqual({
      era: '19th',
      genres: ['verse'],
    });

    const resolvedSite = resolveSiteEnglishProfile('www.gutenberg.org', sanitized);
    expect(resolvedSite).toEqual({
      dialect: 'American',
      era: '19th',
      genres: ['verse'],
      isSiteOverride: true,
    });
  });

  it('produces byte-identical output on default Modern US and enforces Guardrail 1 & 2 (dual FixSafe + FixSpelling monotonicity, post-Wave-0 order, cache invalidation, and Tier 1-3 filterIssuesByContext parity)', async () => {
    const sampleCorpus = [
      'We noted the connexion and waggon to-day while reading.',
      'I shoudl fix teh bug in every one of these chapters.',
      'Shall I compare thee to a summer day\nthou art more lovely and more temperate.',
      'Please do te next step with a biodegradable surfactant.',
    ];

    // 1. Default Modern US (profileLayers: []) MUST be 100% byte-identical to omitted profileLayers
    for (const doc of sampleCorpus) {
      const baseline = await linter.lint(doc);
      const withEmptyLayers = await linter.lint(doc, { profileLayers: [] });
      expect(withEmptyLayers).toEqual(baseline);
      expect(computeBulkFix(doc, withEmptyLayers, 'safe').fixedText).toBe(
        computeBulkFix(doc, baseline, 'safe').fixedText,
      );
      expect(computeBulkFix(doc, withEmptyLayers, 'spelling').fixedText).toBe(
        computeBulkFix(doc, baseline, 'spelling').fixedText,
      );
    }

    // 2. Active tolerance layer protects period words ("connexion", "waggon", "to-day"),
    //    suppresses verse enjambment SentenceCapitalization, demotes BOTH safeForBulkFix AND
    //    safeForSpellingFix on demoteEdits ("teh" -> "the") without promoting suggestions[1],
    //    and invalidates paragraph cache cleanly via layerId@layerVersion without resetting WASM.
    const layer = makeValidLayer();
    const eraDoc = sampleCorpus.join('\n\n');

    const baseIssues = await linter.lint(eraDoc);
    const layerIssues = await linter.lint(eraDoc, { profileLayers: [layer] });

    // Protected words ("connexion", "waggon", "to-day") must produce 0 issues when layer is active
    for (const protectedToken of ['connexion', 'waggon', 'to-day']) {
      expect(
        layerIssues.filter((i) => i.problemText.toLowerCase().includes(protectedToken)),
      ).toHaveLength(0);
    }

    // Verse line break ("...\nthou art more lovely...") suppressed under verse_line_break predicate
    expect(
      layerIssues.filter(
        (i) => i.ruleId === 'SentenceCapitalization' && i.problemText.toLowerCase() === 'thou',
      ),
    ).toHaveLength(0);

    // Guardrail 1: demoted "teh" clears BOTH safeForBulkFix AND safeForSpellingFix while keeping "the" at suggestions[0]
    const demotedTeh = layerIssues.find((i) => i.problemText.toLowerCase() === 'teh');
    expect(demotedTeh).toBeTruthy();
    expect(demotedTeh?.safeForBulkFix).toBe(false);
    expect(demotedTeh?.safeForSpellingFix).toBe(false);
    expect(demotedTeh?.severity).toBe('suggestion');
    expect(demotedTeh?.suggestions[0]?.replacementText.toLowerCase()).toBe('the');
    expect(demotedTeh?.lesson.summary).toContain('Synthetic test demotion');

    // Non-demoted real typo ("shoudl" -> "should") STILL fixes!
    const safeAppliedBase = new Set(
      computeBulkFix(eraDoc, baseIssues, 'safe').applied.map(
        (a) => `${a.originalSpan.start}:${a.originalSpan.end}:${a.replacementText}`,
      ),
    );
    const safeAppliedLayer = new Set(
      computeBulkFix(eraDoc, layerIssues, 'safe').applied.map(
        (a) => `${a.originalSpan.start}:${a.originalSpan.end}:${a.replacementText}`,
      ),
    );
    for (const editKey of safeAppliedLayer) {
      expect(safeAppliedBase.has(editKey), `Layer added unexpected FixSafe edit: ${editKey}`).toBe(
        true,
      );
    }
    expect(safeAppliedLayer.size).toBeLessThan(safeAppliedBase.size);

    const spellAppliedBase = new Set(
      computeBulkFix(eraDoc, baseIssues, 'spelling').applied.map(
        (a) => `${a.originalSpan.start}:${a.originalSpan.end}:${a.replacementText}`,
      ),
    );
    const spellAppliedLayer = new Set(
      computeBulkFix(eraDoc, layerIssues, 'spelling').applied.map(
        (a) => `${a.originalSpan.start}:${a.originalSpan.end}:${a.replacementText}`,
      ),
    );
    for (const editKey of spellAppliedLayer) {
      expect(
        spellAppliedBase.has(editKey),
        `Layer added unexpected FixSpelling edit: ${editKey}`,
      ).toBe(true);
    }
    expect(spellAppliedLayer.size).toBeLessThan(spellAppliedBase.size);

    // 3. Monotonicity across ALL 5 EnglishDialects: FixSafe(d, L) <= FixSafe(d, empty) AND FixSpelling(d, L) <= FixSpelling(d, empty)
    const dialects: EnglishDialect[] = ['American', 'British', 'Canadian', 'Australian', 'Indian'];
    for (const d of dialects) {
      await linter.setDialect(d);
      const dBase = await linter.lint(eraDoc);
      const dLayer = await linter.lint(eraDoc, { profileLayers: [layer] });
      const baseSafeSet = new Set(
        computeBulkFix(eraDoc, dBase, 'safe').applied.map(
          (a) => `${a.originalSpan.start}:${a.originalSpan.end}:${a.replacementText}`,
        ),
      );
      for (const a of computeBulkFix(eraDoc, dLayer, 'safe').applied) {
        expect(baseSafeSet.has(`${a.originalSpan.start}:${a.originalSpan.end}:${a.replacementText}`)).toBe(true);
      }
      const baseSpellSet = new Set(
        computeBulkFix(eraDoc, dBase, 'spelling').applied.map(
          (a) => `${a.originalSpan.start}:${a.originalSpan.end}:${a.replacementText}`,
        ),
      );
      for (const a of computeBulkFix(eraDoc, dLayer, 'spelling').applied) {
        expect(baseSpellSet.has(`${a.originalSpan.start}:${a.originalSpan.end}:${a.replacementText}`)).toBe(true);
      }
    }
    await linter.setDialect('American');

    // 4. Guardrail 2: Post-Wave-0 + Context rule coverage & Tier 1-3 filterIssuesByContext parity
    const aiText = 'We saw the connexion and every one agreed.';
    const syntheticTier3Issues: GrammarIssue[] = [
      {
        id: 'ContextAI:11:20',
        ruleId: 'ContextAI',
        lintKind: 'Spelling',
        category: 'spelling',
        severity: 'error',
        span: { start: 11, end: 20 },
        problemText: 'connexion',
        message: 'Modernize spelling',
        suggestions: [{ kind: 'replace', replacementText: 'connection', label: 'connection' }],
        safeForBulkFix: true,
        safeForSpellingFix: true,
        lesson: buildGrammarLesson('ContextAI', 'Spelling', 'Modernize spelling'),
      },
      {
        id: 'CompoundNouns:25:34',
        ruleId: 'CompoundNouns',
        lintKind: 'Grammar',
        category: 'grammar',
        severity: 'warning',
        span: { start: 25, end: 34 },
        problemText: 'every one',
        message: 'Join compound pronoun',
        suggestions: [
          { kind: 'replace', replacementText: 'everyone', label: 'everyone' },
          { kind: 'replace', replacementText: 'everybody', label: 'everybody' },
        ],
        safeForBulkFix: true,
        safeForSpellingFix: false,
        lesson: buildGrammarLesson('CompoundNouns', 'Grammar', 'Join compound pronoun'),
      },
    ];

    const tier3Filtered = filterIssuesByContext(syntheticTier3Issues, aiText, {
      profileLayers: [layer],
    });
    expect(tier3Filtered).toHaveLength(1);
    expect(tier3Filtered[0].problemText).toBe('every one');
    expect(tier3Filtered[0].safeForBulkFix).toBe(false);
    expect(tier3Filtered[0].safeForSpellingFix).toBe(false);
    // suggestions[0] MUST remain 'everyone' (never promoting suggestions[1] 'everybody')
    expect(tier3Filtered[0].suggestions[0].replacementText).toBe('everyone');

    // Non-mutating guarantee on input array
    const merged = mergeEnglishProfileLayers([layer]);
    const copyCheck = applyEnglishProfileToIssues(syntheticTier3Issues, aiText, merged);
    expect(syntheticTier3Issues[1].safeForBulkFix).toBe(true);
    expect(copyCheck[0].safeForBulkFix).toBe(false);
  });
});
