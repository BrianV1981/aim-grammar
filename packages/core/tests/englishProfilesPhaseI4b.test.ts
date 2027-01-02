import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { binaryInlined as binary } from 'harper.js/binaryInlined';
import {
  AimLinter,
  AimLinterDialectPool,
  DEFAULT_SETTINGS,
  computeBulkFix,
  mergeSettings,
  parseEnglishDialectOrBcp47,
  parseEnglishProfileLayerJson,
  resolveSiteEnglishProfile,
  toContentScriptSettings,
  type EnglishDialect,
} from '../src/index.js';

describe('Phase I.4b (#132): AimLinterDialectPool & Per-Site Dialect Overrides', () => {
  it(
    'switches between en-US and en-GB with zero setDialect() WASM resets and preserves paragraph cache hits',
    async () => {
      const createdLinterDialects: EnglishDialect[] = [];
      const setDialectSpies: Array<ReturnType<typeof vi.spyOn>> = [];

      const pool = new AimLinterDialectPool({
        maxDialects: 3,
        linterFactory: (dialect) => {
          createdLinterDialects.push(dialect);
          const instance = new AimLinter({ binary, dialect });
          setDialectSpies.push(vi.spyOn(instance, 'setDialect'));
          return instance;
        },
      });

      const gbLayerRaw = readFileSync(
        resolve(process.cwd(), 'profiles/dialect_en_gb.json'),
        'utf8',
      );
      const gbLayer = parseEnglishProfileLayerJson(gbLayerRaw);

      try {
        const usDraft =
          'The team organized the project color palette carefully.\n\nWe shoudl ship teh update tomorrow.';
        const ukDraft =
          'Pedestrians stepped off the pavement onto the kerb near the centre.\n\nWe admire the color while we shoudl fix teh sign.';

        // 1. First en-US pass (2 paragraphs -> 2 cache misses)
        const usLinter1 = await pool.getLinter('American');
        expect(usLinter1.getDialect()).toBe('American');
        const usIssues1 = await usLinter1.lint(usDraft);
        expect(usIssues1.filter((i) => i.problemText.toLowerCase() === 'color')).toHaveLength(0);
        expect(usLinter1.getCacheStats().misses).toBe(2);
        expect(usLinter1.getCacheStats().hits).toBe(0);

        // 2. Switch to en-GB pass (warms British instance without touching American instance)
        const ukLinter1 = await pool.getLinter('British');
        expect(ukLinter1.getDialect()).toBe('British');
        expect(ukLinter1).not.toBe(usLinter1);
        const ukIssues1 = await ukLinter1.lint(ukDraft, { profileLayers: [gbLayer] });
        expect(
          ukIssues1.filter((i) =>
            ['pavement', 'kerb', 'centre'].includes(i.problemText.toLowerCase()),
          ),
        ).toHaveLength(0);
        const colorIssue = ukIssues1.find((i) => i.problemText.toLowerCase() === 'color');
        expect(colorIssue?.safeForBulkFix).toBe(false);
        expect(colorIssue?.safeForSpellingFix).toBe(false);
        expect(colorIssue?.severity).toBe('suggestion');

        // 3. Ping-pong back to en-US (edited paragraph 2, unchanged paragraph 1 -> paragraph cache HIT!)
        const usLinter2 = await pool.getLinter('American');
        expect(usLinter2).toBe(usLinter1);
        const usDraftEdited =
          'The team organized the project color palette carefully.\n\nEverything works smoothly today.';
        await usLinter2.lint(usDraftEdited);
        expect(usLinter2.getCacheStats().hits).toBeGreaterThanOrEqual(1);

        // 4. Ping-pong back to en-GB (re-linting ukDraft -> 2 paragraph cache HITs!)
        const ukLinter2 = await pool.getLinter('British');
        expect(ukLinter2).toBe(ukLinter1);
        await ukLinter2.lint(ukDraft, { profileLayers: [gbLayer] });
        expect(ukLinter2.getCacheStats().hits).toBe(2);

        // Zero setDialect() WASM rebuilds occurred across all switches
        for (const spy of setDialectSpies) {
          expect(spy).not.toHaveBeenCalled();
        }
        expect(createdLinterDialects).toEqual(['American', 'British']);
        expect(pool.getStats()).toEqual({
          activeDialects: ['American', 'British'],
          maxDialects: 3,
          hits: 2,
          misses: 2,
          evictions: 0,
        });
      } finally {
        await pool.dispose();
      }
    },
    20_000,
  );

  it(
    'enforces bounded LRU eviction at maxDialects and deterministically disposes evicted WASM instances',
    async () => {
      const disposedDialects: EnglishDialect[] = [];
      const pool = new AimLinterDialectPool({
        maxDialects: 2,
        linterFactory: (dialect) => {
          const inst = new AimLinter({ binary, dialect });
          const origDispose = inst.dispose.bind(inst);
          vi.spyOn(inst, 'dispose').mockImplementation(async () => {
            disposedDialects.push(dialect);
            await origDispose();
          });
          return inst;
        },
      });

      try {
        // Deduplicates concurrent cold requests for the same dialect
        const [usA, usB] = await Promise.all([
          pool.getLinter('American'),
          pool.getLinter('American'),
        ]);
        expect(usA).toBe(usB);
        expect(pool.getStats().misses).toBe(1);

        await pool.getLinter('British');
        // Touch American again so British becomes the oldest LRU entry
        await pool.getLinter('American');
        expect(pool.getStats().activeDialects).toEqual(['British', 'American']);

        // Acquiring Canadian at maxDialects=2 must evict & dispose British while retaining American
        await pool.getLinter('Canadian');
        expect(disposedDialects).toEqual(['British']);
        expect(pool.getStats()).toEqual({
          activeDialects: ['American', 'Canadian'],
          maxDialects: 2,
          hits: 1,
          misses: 3,
          evictions: 1,
        });
      } finally {
        await pool.dispose();
      }
      // Pool disposal cleans up remaining American + Canadian instances
      expect(disposedDialects).toEqual(['British', 'American', 'Canadian']);
    },
    20_000,
  );

  it('resolves, sanitizes, and serializes optional per-site dialect overrides while guarding prototype keys', () => {
    expect(parseEnglishDialectOrBcp47('British')).toBe('British');
    expect(parseEnglishDialectOrBcp47('en-GB')).toBe('British');
    expect(parseEnglishDialectOrBcp47('en_ca')).toBe('Canadian');
    expect(parseEnglishDialectOrBcp47('EN-AU')).toBe('Australian');
    expect(parseEnglishDialectOrBcp47('en-IN')).toBe('Indian');
    expect(parseEnglishDialectOrBcp47('en-US')).toBe('American');
    expect(parseEnglishDialectOrBcp47('fr')).toBeNull();
    expect(parseEnglishDialectOrBcp47('')).toBeNull();

    const sanitized = mergeSettings({
      ...DEFAULT_SETTINGS,
      dialect: 'American',
      siteProfiles: {
        'www.BBC.co.uk': { dialect: 'British', era: 'modern', genres: [] },
        'gutenberg.org': { era: '19th', genres: ['verse'] },
        'invalid-dialect.example': {
          dialect: 'Martian' as unknown as EnglishDialect,
          era: '18th',
          genres: [],
        },
        ['__proto__']: { dialect: 'British', era: '18th', genres: [] },
      },
    });

    expect(Object.hasOwn(sanitized.siteProfiles, '__proto__')).toBe(false);
    expect(sanitized.siteProfiles['bbc.co.uk']).toEqual({
      dialect: 'British',
      era: 'modern',
      genres: [],
    });
    // Legacy overrides without dialect remain byte-identical without an extraneous undefined key
    expect(sanitized.siteProfiles['gutenberg.org']).toEqual({
      era: '19th',
      genres: ['verse'],
    });
    expect(sanitized.siteProfiles['invalid-dialect.example']).toEqual({
      era: '18th',
      genres: [],
    });

    expect(resolveSiteEnglishProfile('www.bbc.co.uk', sanitized)).toEqual({
      dialect: 'British',
      era: 'modern',
      genres: [],
      isSiteOverride: true,
    });
    expect(resolveSiteEnglishProfile('gutenberg.org', sanitized)).toEqual({
      dialect: 'American',
      era: '19th',
      genres: ['verse'],
      isSiteOverride: true,
    });
    expect(resolveSiteEnglishProfile('gmail.com', sanitized)).toEqual({
      dialect: 'American',
      era: 'modern',
      genres: [],
      isSiteOverride: false,
    });
    expect(resolveSiteEnglishProfile('__proto__', sanitized).isSiteOverride).toBe(false);

    const contentSafe = toContentScriptSettings(sanitized);
    expect(contentSafe.siteProfiles['bbc.co.uk']).toEqual({
      dialect: 'British',
      era: 'modern',
      genres: [],
    });
    expect(contentSafe.siteProfiles['gutenberg.org']).toEqual({
      era: '19th',
      genres: ['verse'],
    });
  });

  it(
    'keeps default Modern US behavior with zero overrides 100% byte-identical between pooled and standalone AimLinter',
    async () => {
      const standalone = new AimLinter({ binary, dialect: 'American' });
      await standalone.setup();
      const pool = new AimLinterDialectPool({ binary, maxDialects: 3 });

      try {
        const sample =
          'Our team organized the color catalog at the center while we shoudl fix teh typo.';
        const pooledUs = await pool.getLinter('American');
        const [standaloneIssues, pooledIssues] = await Promise.all([
          standalone.lint(sample),
          pooledUs.lint(sample),
        ]);
        expect(pooledIssues).toEqual(standaloneIssues);
        expect(computeBulkFix(sample, pooledIssues, 'safe')).toEqual(
          computeBulkFix(sample, standaloneIssues, 'safe'),
        );
      } finally {
        await Promise.all([standalone.dispose(), pool.dispose()]);
      }
    },
    20_000,
  );
});
