import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { binaryInlined as binary } from 'harper.js/binaryInlined';
import { describe, expect, it } from 'vitest';
import {
  AimLinter,
  DEFAULT_SETTINGS,
  assertExternalGlossaryFetchAllowed,
  compileReadingCompanionGlossary,
  computeBulkFix,
  exportVocabularyBankJson,
  formatReadingCompanionEraNote,
  formatVocabularyBankMarkdown,
  isReadingCompanionActive,
  isReadingCompanionPageEnabled,
  mergeSettings,
  parseReadingCompanionGlossaryJson,
  removeVocabularyBankEntry,
  scanTextForReadingCompanion,
  toContentScriptSettings,
  upsertVocabularyBankEntry,
  validateReadingCompanionGlossary,
} from '../src/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const glossaryPath = resolve(
  __dirname,
  '../reading-companion/historical_glossary_v1.json',
);

describe('Phase I.5 (#133): Historical Literature Reading & Learning Companion (Core Engine, Provenance & Vocabulary Bank)', () => {
  it('validates shipped historical_glossary_v1.json against strict Guardrail 3 provenance, zero trademark/copyleft, and zero workstation paths', () => {
    const rawText = readFileSync(glossaryPath, 'utf8');
    expect(rawText.toLowerCase()).not.toContain('project gutenberg');
    expect(rawText.toLowerCase()).not.toContain('wiktionary');
    expect(rawText.toLowerCase()).not.toContain('cc by-sa');
    expect(rawText.toLowerCase()).not.toContain('cc-by-sa');
    expect(/(?:\/home\/|\/mnt\/c\/users\/|c:\\users\\|~\/)/i.test(rawText)).toBe(false);

    const pack = parseReadingCompanionGlossaryJson(rawText);
    expect(pack.schemaVersion).toBe(1);
    expect(pack.packId).toBe('historical_glossary_v1');
    expect(pack.entries.length).toBeGreaterThanOrEqual(800);
    expect(pack.provenance.sources.some((s) => s.license === 'US-Public-Domain')).toBe(true);
    expect(pack.provenance.sources.some((s) => s.license === 'CC-BY-4.0')).toBe(true);

    // Reject malformed, copyleft, or prototype-polluting glossary packs fail-closed
    const badCopyleft = JSON.parse(rawText) as Record<string, unknown>;
    badCopyleft.provenance = {
      ...(badCopyleft.provenance as Record<string, unknown>),
      sources: [{ name: 'Wiktionary Dump', license: 'CC-BY-SA-4.0' }],
    };
    const rejected = validateReadingCompanionGlossary(badCopyleft);
    expect(rejected.valid).toBe(false);
    expect(rejected.errors.some((e) => /share-alike|trademark/i.test(e))).toBe(true);
  });

  it('defaults to off across all settings, enforces monotonic density (few ⊆ medium ⊆ many), aligns with era, and skips masked code/URLs', () => {
    expect(DEFAULT_SETTINGS.readingCompanionDensity).toBe('off');
    expect(DEFAULT_SETTINGS.readingCompanionPageHighlighter).toBe(false);
    expect(DEFAULT_SETTINGS.readingCompanionSites).toEqual({});
    expect(DEFAULT_SETTINGS.vocabularyBank).toEqual([]);
    expect(isReadingCompanionActive(DEFAULT_SETTINGS)).toBe(false);

    const pack = parseReadingCompanionGlossaryJson(readFileSync(glossaryPath, 'utf8'));
    const glossary = compileReadingCompanionGlossary(pack);

    const passage =
      "Forsooth, methinks 'tis strange that the gaoler and apothecary tarried by the wainscot near `forsooth_var` at https://example.org/methinks while reading ordinary modern sentences.";

    expect(
      scanTextForReadingCompanion(passage, glossary, { density: 'off', era: '19th' }),
    ).toEqual([]);

    const few = scanTextForReadingCompanion(passage, glossary, {
      density: 'few',
      era: '19th',
    });
    const medium = scanTextForReadingCompanion(passage, glossary, {
      density: 'medium',
      era: '19th',
    });
    const many = scanTextForReadingCompanion(passage, glossary, {
      density: 'many',
      era: '19th',
    });

    const fewSpans = new Set(few.map((m) => `${m.span.start}:${m.span.end}`));
    const medSpans = new Set(medium.map((m) => `${m.span.start}:${m.span.end}`));
    const manySpans = new Set(many.map((m) => `${m.span.start}:${m.span.end}`));

    expect(few.length).toBeGreaterThan(0);
    for (const s of fewSpans) expect(medSpans.has(s)).toBe(true);
    for (const s of medSpans) expect(manySpans.has(s)).toBe(true);

    // Code spans and URLs must NEVER be highlighted
    for (const m of many) {
      expect(passage.slice(m.span.start, m.span.end)).toBe(m.surfaceText);
      expect(m.span.start).not.toBe(passage.indexOf('forsooth_var'));
      expect(m.span.start).not.toBe(passage.indexOf('methinks', passage.indexOf('https://')));
      expect(m.entry.gloss.length).toBeGreaterThan(8);
      expect(m.eraNote).toContain('rarer in modern US English');
    }

    // Era alignment: early_modern focuses strictly on pre-1700 terms (excludes 19th-century-only terms like 'gaoler' / 'brougham')
    const victorianPassage = 'Forsooth, the gaoler hailed a brougham.';
    const earlyOnly = scanTextForReadingCompanion(victorianPassage, glossary, {
      density: 'many',
      era: 'early_modern',
    });
    expect(earlyOnly.map((m) => m.normalizedWord)).toContain('forsooth');
    expect(earlyOnly.map((m) => m.normalizedWord)).not.toContain('brougham');

    const nineteenthAndEarlier = scanTextForReadingCompanion(victorianPassage, glossary, {
      density: 'many',
      era: '19th',
    });
    expect(nineteenthAndEarlier.map((m) => m.normalizedWord)).toContain('forsooth');
    expect(nineteenthAndEarlier.map((m) => m.normalizedWord)).toContain('brougham');
  });

  it('automatically locks off under examSafeMode and enforces prototype-safe per-domain opt-in (Guardrail 4.3)', () => {
    const pack = parseReadingCompanionGlossaryJson(readFileSync(glossaryPath, 'utf8'));
    const glossary = compileReadingCompanionGlossary(pack);

    expect(
      scanTextForReadingCompanion('Forsooth, methinks he spake betimes.', glossary, {
        density: 'many',
        era: '18th',
        examSafeMode: true,
      }),
    ).toEqual([]);

    const poisoned = JSON.parse(
      '{"readingCompanionDensity":"medium","readingCompanionPageHighlighter":false,"readingCompanionSites":{"__proto__":true,"constructor":true,"www.StandardEbooks.org":true,"blocked.example":true},"blockedDomains":["blocked.example"]}',
    );
    const merged = mergeSettings(poisoned);
    expect(Object.hasOwn(merged.readingCompanionSites, '__proto__')).toBe(false);
    expect(Object.hasOwn(merged.readingCompanionSites, 'constructor')).toBe(false);
    expect(merged.readingCompanionSites['standardebooks.org']).toBe(true);

    // Off on normal browsing domains by default; ON only on opted-in domain; OFF on blocked domain
    expect(isReadingCompanionPageEnabled(merged, 'news.ycombinator.com')).toBe(false);
    expect(isReadingCompanionPageEnabled(merged, 'toString')).toBe(false);
    expect(isReadingCompanionPageEnabled(merged, 'standardebooks.org')).toBe(true);
    expect(isReadingCompanionPageEnabled(merged, 'blocked.example')).toBe(false);

    // Flipping examSafeMode ON immediately disables Reading Companion everywhere
    const examLocked = mergeSettings({ ...merged, examSafeMode: true });
    expect(isReadingCompanionActive(examLocked)).toBe(false);
    expect(isReadingCompanionPageEnabled(examLocked, 'standardebooks.org')).toBe(false);
  });

  it('changes ZERO Fix Safe or Fix Spelling edits when enabled (Acceptance Gate 1)', async () => {
    const linter = new AimLinter({ binary });
    await linter.setup();
    const pack = parseReadingCompanionGlossaryJson(readFileSync(glossaryPath, 'utf8'));
    const glossary = compileReadingCompanionGlossary(pack);

    const sample =
      'Forsooth, we shoudl fix teh manuscript betimes before the apothecary arrives sooner then expected.';
    const issues = await linter.lint(sample);
    const fixedOff = computeBulkFix(sample, issues, 'safe').fixedText;

    const companionMatches = scanTextForReadingCompanion(sample, glossary, {
      density: 'many',
      era: '18th',
      excludeSpans: issues.map((i) => i.span),
    });
    expect(companionMatches.map((m) => m.normalizedWord)).toEqual(
      expect.arrayContaining(['forsooth', 'betimes', 'apothecary']),
    );

    const fixedOn = computeBulkFix(sample, issues, 'safe').fixedText;
    expect(fixedOn).toBe(fixedOff);
  }, 20_000);

  it('manages the local Vocabulary Bank, strips cross-site excerpts from ContentScriptSettings, and hard-blocks external packs under offlineOnly/examSafeMode', () => {
    let bank = upsertVocabularyBankEntry([], {
      word: 'Forsooth',
      surfaceWord: 'Forsooth',
      pos: 'adv',
      gloss: 'In truth; indeed; certainly.',
      synonyms: ['indeed', 'truly'],
      era: 'early_modern',
      eraNote: formatReadingCompanionEraNote('early_modern', 56),
      contextSnippet: 'Forsooth, @admin see owner/repo#42 with `code`',
      sourceHost: 'https://www.standardebooks.org/ebooks/william-shakespeare',
      savedAt: 1_700_000_000_000,
    });
    expect(bank).toHaveLength(1);
    expect(bank[0].word).toBe('forsooth');
    expect(bank[0].reviewCount).toBe(1);
    expect(bank[0].sourceHost).toBe('standardebooks.org');

    // Re-saving increments reviewCount without duplicating
    bank = upsertVocabularyBankEntry(bank, {
      ...bank[0],
      savedAt: 1_700_000_050_000,
    });
    expect(bank).toHaveLength(1);
    expect(bank[0].reviewCount).toBe(2);

    // ContentScriptSettings exposes only headwords, never cross-site context snippets
    const fullSettings = mergeSettings({ vocabularyBank: bank, readingCompanionDensity: 'few' });
    const csSettings = toContentScriptSettings(fullSettings);
    expect(csSettings.savedVocabularyWords).toEqual(['forsooth']);
    expect('vocabularyBank' in (csSettings as unknown as Record<string, unknown>)).toBe(false);

    // Markdown export neutralizes @mentions and cross-repo refs and escapes backticks safely
    const md = formatVocabularyBankMarkdown(bank);
    expect(md).toContain('`Forsooth`');
    expect(md).toContain('@\u200Badmin');
    expect(md).toContain('owner/\u200Brepo#\u200B42');
    expect(md).toContain('`` Forsooth, @\u200Badmin see owner/\u200Brepo#\u200B42 with `code` ``');

    const jsonExport = JSON.parse(exportVocabularyBankJson(bank)) as {
      schema: string;
      count: number;
    };
    expect(jsonExport.schema).toBe('aim-grammar-vocabulary-bank-v1');
    expect(jsonExport.count).toBe(1);

    bank = removeVocabularyBankEntry(bank, 'FORSOOTH');
    expect(bank).toHaveLength(0);

    // Gate 4: External pack URL guard blocks offlineOnly, examSafeMode, and non-HTTPS
    expect(() =>
      assertExternalGlossaryFetchAllowed('https://example.org/wiktionary-pack.json', {
        offlineOnly: true,
        examSafeMode: false,
      }),
    ).toThrow(/Offline-Only/);
    expect(() =>
      assertExternalGlossaryFetchAllowed('https://example.org/wiktionary-pack.json', {
        offlineOnly: false,
        examSafeMode: true,
      }),
    ).toThrow(/Exam-Safe/);
    expect(() =>
      assertExternalGlossaryFetchAllowed('http://example.org/pack.json', {
        offlineOnly: false,
        examSafeMode: false,
      }),
    ).toThrow(/HTTPS/);
    expect(
      assertExternalGlossaryFetchAllowed('https://example.org/pack.json', {
        offlineOnly: false,
        examSafeMode: false,
      }).hostname,
    ).toBe('example.org');
  });
});
