import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { binary } from 'harper.js/binary';
import {
  AimLinter,
  BUILTIN_ENGLISH_PROFILE_LAYER_IDS,
  DEFAULT_SETTINGS,
  ENGLISH_PROFILE_PRESETS,
  MOBILE_EVERYDAY_SAFELIST,
  TECH_ACRONYM_SAFELIST,
  UNIVERSAL_VARIANT_SAFELIST,
  applyEnglishProfilePreset,
  computeBulkFix,
  getCartridgeProfileLayerIds,
  inferEnglishProfilePreset,
  mergeSettings,
  parseEnglishProfileLayerJson,
  parseStyleCartridgeJson,
  resolveRequiredProfileLayerIds,
  validateEnglishProfileLayer,
  validateStyleCartridgeObject,
  type AimStyleCartridge,
  type EnglishDialect,
  type EnglishProfileLayer,
} from '../src/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const profilesDir = resolve(__dirname, '../profiles');
const repoRoot = resolve(__dirname, '../../..');

describe('Phase I.4 (#131): Genre Extras (verse, dialect_fiction, technical), 5 Presets & Cartridge profileLayers Allowlist', () => {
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

  it('validates shipped genre_verse, genre_dialect_fiction, and genre_technical layers with zero safelist duplicates and enforces FixSafe(d, genreLayers) <= FixSafe(d, empty) monotonicity', async () => {
    const genreFiles = ['genre_dialect_fiction.json', 'genre_technical.json', 'genre_verse.json'];
    const actualFiles = readdirSync(profilesDir)
      .filter((f) => f.startsWith('genre_') && f.endsWith('.json'))
      .sort();
    expect(actualFiles).toEqual(genreFiles);

    const knownRuleIds = linter.getKnownRuleIds();
    const byId = new Map<string, EnglishProfileLayer>();

    for (const file of genreFiles) {
      const raw = readFileSync(resolve(profilesDir, file), 'utf8');
      const layer = parseEnglishProfileLayerJson(raw, { knownRuleIds });
      const check = validateEnglishProfileLayer(layer, { knownRuleIds });
      expect(check.valid, `${file} errors: ${check.errors.join(', ')}`).toBe(true);
      expect(layer.axis).toBe('genre');
      expect(layer.protectWords.length).toBeGreaterThan(20);

      const seen = new Set<string>();
      for (const w of layer.protectWords) {
        expect(seen.has(w), `Duplicate "${w}" in ${file}`).toBe(false);
        seen.add(w);
        expect(MOBILE_EVERYDAY_SAFELIST.has(w), `${file} duplicates MOBILE_EVERYDAY_SAFELIST "${w}"`).toBe(false);
        expect(TECH_ACRONYM_SAFELIST.has(w), `${file} duplicates TECH_ACRONYM_SAFELIST "${w}"`).toBe(false);
        expect(UNIVERSAL_VARIANT_SAFELIST.has(w), `${file} duplicates UNIVERSAL_VARIANT_SAFELIST "${w}"`).toBe(false);
      }
      byId.set(layer.layerId, layer);
    }

    // 1. genre_verse: suppresses poetic enjambment SentenceCapitalization & protects elisions ("o'er", "ne'er", "'twixt")
    const verseLayer = byId.get('genre_verse')!;
    const verseDoc =
      "O'er hill and dale we wander 'twixt the stars\nne'er pausing while we shoudl fix teh stanza.";
    const verseIssues = await linter.lint(verseDoc, {
      ...defaultOpts,
      profileLayers: [verseLayer],
    });
    expect(
      verseIssues.filter((i) =>
        ["o'er", "'twixt", "ne'er"].includes(i.problemText.toLowerCase()),
      ),
    ).toHaveLength(0);
    expect(
      verseIssues.filter(
        (i) => i.ruleId === 'SentenceCapitalization' && i.problemText.toLowerCase().startsWith('ne'),
      ),
    ).toHaveLength(0);
    expect(computeBulkFix(verseDoc, verseIssues, 'safe').fixedText).toBe(
      "O'er hill and dale we wander 'twixt the stars\nne'er pausing while we should fix the stanza.",
    );

    // 2. genre_dialect_fiction: protects phonetic dialogue ("wuz", "yer", "'em", "feller", "yonder") & lowercase dialogue tags
    const fictionLayer = byId.get('genre_dialect_fiction')!;
    const fictionDoc =
      '"Where wuz yer feller headed yonder?" she asked \'em quietly, while we shoudl fix teh chapter.';
    const fictionIssues = await linter.lint(fictionDoc, {
      ...defaultOpts,
      profileLayers: [fictionLayer],
    });
    expect(
      fictionIssues.filter((i) =>
        ['wuz', 'yer', 'feller', 'yonder', "'em"].includes(i.problemText.toLowerCase()),
      ),
    ).toHaveLength(0);
    expect(
      fictionIssues.filter(
        (i) => i.ruleId === 'SentenceCapitalization' && i.problemText.toLowerCase() === 'she',
      ),
    ).toHaveLength(0);
    expect(computeBulkFix(fictionDoc, fictionIssues, 'safe').fixedText).toBe(
      '"Where wuz yer feller headed yonder?" she asked \'em quietly, while we should fix the chapter.',
    );

    // 3. genre_technical: protects clinical, math, systems & legal terms ("idempotency", "linearizability", "pharmacokinetics", "estoppel", "heteroscedasticity")
    const techLayer = byId.get('genre_technical')!;
    const techDoc =
      'Verify linearizability, idempotency, heteroscedasticity, pharmacokinetics, and equitable estoppel before we shoudl fix teh spec.';
    const techIssues = await linter.lint(techDoc, {
      ...defaultOpts,
      profileLayers: [techLayer],
    });
    expect(
      techIssues.filter((i) =>
        [
          'linearizability',
          'idempotency',
          'heteroscedasticity',
          'pharmacokinetics',
          'estoppel',
        ].includes(i.problemText.toLowerCase()),
      ),
    ).toHaveLength(0);
    expect(computeBulkFix(techDoc, techIssues, 'safe').fixedText).toBe(
      'Verify linearizability, idempotency, heteroscedasticity, pharmacokinetics, and equitable estoppel before we should fix the spec.',
    );

    // 4. Strict subset monotonicity across all 5 dialects with ALL 3 genre layers combined:
    //    FixSafe(d, genreLayers) <= FixSafe(d, empty) AND FixSpelling(d, genreLayers) <= FixSpelling(d, empty)
    const combinedDoc = [verseDoc, fictionDoc, techDoc].join('\n\n');
    const allGenreLayers = [verseLayer, fictionLayer, techLayer];
    const dialects: EnglishDialect[] = ['American', 'British', 'Canadian', 'Australian', 'Indian'];

    for (const d of dialects) {
      await linter.setDialect(d);
      const base = await linter.lint(combinedDoc, defaultOpts);
      const withGenres = await linter.lint(combinedDoc, {
        ...defaultOpts,
        profileLayers: allGenreLayers,
      });

      const baseSafe = new Set(
        computeBulkFix(combinedDoc, base, 'safe').applied.map(
          (a) => `${a.originalSpan.start}:${a.originalSpan.end}:${a.replacementText}`,
        ),
      );
      for (const edit of computeBulkFix(combinedDoc, withGenres, 'safe').applied) {
        expect(
          baseSafe.has(`${edit.originalSpan.start}:${edit.originalSpan.end}:${edit.replacementText}`),
        ).toBe(true);
      }

      const baseSpell = new Set(
        computeBulkFix(combinedDoc, base, 'spelling').applied.map(
          (a) => `${a.originalSpan.start}:${a.originalSpan.end}:${a.replacementText}`,
        ),
      );
      for (const edit of computeBulkFix(combinedDoc, withGenres, 'spelling').applied) {
        expect(
          baseSpell.has(`${edit.originalSpan.start}:${edit.originalSpan.end}:${edit.replacementText}`),
        ).toBe(true);
      }
    }
    await linter.setDialect('American');
  });

  it('maps all 5 deterministic presets without mutating non-profile settings and relabels diverging axes to "custom" (Q5)', () => {
    const customNonProfile = mergeSettings({
      mode: 'tutor',
      theme: 'cyber',
      offlineOnly: true,
      examSafeMode: true,
      antiAiSlop: false,
      codeSwitchingShield: false,
      personalDictionary: ['bespokeword'],
      dialect: 'Canadian',
    });

    for (const spec of ENGLISH_PROFILE_PRESETS) {
      const patch = applyEnglishProfilePreset(customNonProfile, spec.id);
      const merged = mergeSettings({ ...customNonProfile, ...patch });
      expect(merged.englishPreset).toBe(spec.id);
      expect(merged.englishEra).toBe(spec.era);
      expect(merged.englishGenres).toEqual(spec.genres);
      if (spec.dialect === null) {
        // classic_texts, fiction, technical preserve current dialect ('Canadian')
        expect(merged.dialect).toBe('Canadian');
      } else {
        expect(merged.dialect).toBe(spec.dialect);
      }
      // Classic texts MUST keep verse OFF by default
      if (spec.id === 'classic_texts') {
        expect(merged.englishGenres).toEqual([]);
      }
      // Non-profile settings MUST remain 100% untouched
      expect(merged.mode).toBe('tutor');
      expect(merged.theme).toBe('cyber');
      expect(merged.offlineOnly).toBe(true);
      expect(merged.examSafeMode).toBe(true);
      expect(merged.antiAiSlop).toBe(false);
      expect(merged.codeSwitchingShield).toBe(false);
      expect(merged.personalDictionary).toEqual(['bespokeword']);
    }

    // Diverging any axis relabels to 'custom'
    expect(inferEnglishProfilePreset('American', '18th', ['verse'])).toBe('custom');
    expect(inferEnglishProfilePreset('British', 'modern', ['technical', 'verse'])).toBe('custom');
  });

  it('enforces built-in allowlist on cartridge profileLayers (Q7.4 / GRAM-033), failing closed on arbitrary URLs, path traversal, duplicates, or unknown IDs', () => {
    const schema = JSON.parse(
      readFileSync(resolve(repoRoot, 'schemas/aim-pack.schema.json'), 'utf8'),
    ) as {
      properties?: {
        profileLayers?: { items?: { enum?: string[] } };
      };
    };
    const schemaEnum = schema.properties?.profileLayers?.items?.enum ?? [];
    expect(new Set(schemaEnum)).toEqual(BUILTIN_ENGLISH_PROFILE_LAYER_IDS);

    const validPack: AimStyleCartridge = {
      version: 1,
      id: 'lit-poetry-pack',
      name: 'Poetry & Classic Drama Pack',
      author: 'Studio',
      description: 'Activates built-in verse and fiction tolerance layers.',
      enabled: true,
      dictionaryWords: ['dramaturgy'],
      exactCasingTerms: [],
      termReplacements: [],
      profileLayers: ['genre_dialect_fiction', 'genre_verse'],
    };
    expect(validateStyleCartridgeObject(validPack)).toEqual({ valid: true, errors: [] });

    const parsed = parseStyleCartridgeJson(JSON.stringify(validPack));
    // Canonical ordering: genre_verse before genre_dialect_fiction
    expect(parsed.profileLayers).toEqual(['genre_verse', 'genre_dialect_fiction']);
    expect(getCartridgeProfileLayerIds([parsed])).toEqual([
      'genre_verse',
      'genre_dialect_fiction',
    ]);
    // Disabled cartridge does NOT activate profileLayers
    expect(getCartridgeProfileLayerIds([{ ...parsed, enabled: false }])).toEqual([]);

    // resolveRequiredProfileLayerIds merges active cartridge profileLayers cleanly
    expect(
      resolveRequiredProfileLayerIds({
        dialect: 'American',
        era: 'modern',
        genres: [],
        styleCartridges: [parsed],
      }),
    ).toEqual(['genre_verse', 'genre_dialect_fiction']);

    // Reject hostile / unknown / duplicate profileLayers in BOTH validateStyleCartridgeObject and parseStyleCartridgeJson
    const hostilePayloads = [
      ['https://evil.example/layer.json'],
      ['../../../etc/passwd'],
      ['unknown_custom_layer'],
      ['genre_verse', 'genre_verse'],
    ];
    for (const badLayers of hostilePayloads) {
      const badObj = { ...validPack, profileLayers: badLayers };
      expect(validateStyleCartridgeObject(badObj).valid).toBe(false);
      expect(() => parseStyleCartridgeJson(JSON.stringify(badObj))).toThrow();
    }

    // mergeSettings sanitizeCartridges strips non-allowlisted layer IDs cleanly from untrusted storage
    const sanitized = mergeSettings({
      styleCartridges: [
        {
          ...validPack,
          profileLayers: [
            'genre_technical',
            'https://evil.example/x.json' as unknown as 'genre_verse',
          ],
        },
      ],
    });
    expect(sanitized.styleCartridges[0].profileLayers).toEqual(['genre_technical']);
  });
});
