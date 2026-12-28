import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { binary } from 'harper.js/binary';
import { AimLinter } from '../src/linter.js';
import { computeBulkFix } from '../src/bulkFix.js';
import { DEFAULT_SETTINGS, exportUserData, isDomainEnabled } from '../src/storage.js';
import { createEmptyLedger } from '../src/tutor.js';

describe('AimLinter (live Harper WASM) + Storage', () => {
  let linter: AimLinter;

  beforeAll(async () => {
    linter = new AimLinter({ binary, dialect: 'American' });
    await linter.setup();
  }, 20000);

  afterAll(async () => {
    await linter.dispose();
  });

  it('catches real misspellings and fixes all typos in one bulk click', async () => {
    const text = 'I shoudl corect all poroper grammar mispellings fast.';
    const issues = await linter.lint(text);

    const spellingIssues = issues.filter((i) => i.safeForSpellingFix);
    expect(spellingIssues.length).toBeGreaterThanOrEqual(3);
    expect(spellingIssues[0].lesson.whyItMatters.length).toBeGreaterThan(10);

    const bulk = computeBulkFix(text, issues, 'spelling');
    expect(bulk.applied.length).toBeGreaterThanOrEqual(3);
    expect(bulk.fixedText).not.toContain('shoudl');
    expect(bulk.fixedText).not.toContain('corect');
    expect(bulk.fixedText).not.toContain('mispellings');
  });

  it('skips technical syntax (code blocks, inline code, URLs, snake_case) when masking is enabled', async () => {
    const text = 'Run `npm run teh_cmd` from https://example.com/mispelled and fix user_profle_id.';
    const issues = await linter.lint(text, { syntaxMasking: true });
    const flagged = issues.map((i) => i.problemText);
    expect(flagged).not.toContain('teh_cmd');
    expect(flagged).not.toContain('mispelled');
    expect(flagged).not.toContain('user_profle_id');
  });

  it('honors personal dictionary words', async () => {
    const text = 'We built Aimgrammar for daily writing.';
    const before = await linter.lint(text, { personalDictionary: [] });
    expect(before.some((i) => i.problemText === 'Aimgrammar')).toBe(true);

    const after = await linter.lint(text, { personalDictionary: ['Aimgrammar'] });
    expect(after.some((i) => i.problemText === 'Aimgrammar')).toBe(false);
  });

  it('GRAM-004: filterIssuesByContext honors Style Cartridge dictionary words', async () => {
    const { filterIssuesByContext } = await import('../src/linter.js');
    const text = 'Ship DataJack cartridges cleanly.';
    const issues = await linter.lint(text);
    const filtered = filterIssuesByContext(issues, text, {
      styleCartridges: [
        {
          id: 'test-cartridge',
          name: 'Test Cartridge',
          version: '1.0.0',
          enabled: true,
          dictionaryWords: ['DataJack'],
          exactCasingTerms: [],
          rules: [],
        },
      ],
    });
    expect(filtered.some((i) => i.problemText === 'DataJack')).toBe(false);
  });

  it('enforces blocklist/allowlist site controls and redacts API keys on export', () => {
    const blocklistSettings = {
      ...DEFAULT_SETTINGS,
      siteFilterMode: 'blocklist' as const,
      blockedDomains: ['bank.example.com'],
    };
    expect(isDomainEnabled('mail.google.com', blocklistSettings)).toBe(true);
    expect(isDomainEnabled('secure.bank.example.com', blocklistSettings)).toBe(false);

    const allowlistSettings = {
      ...DEFAULT_SETTINGS,
      siteFilterMode: 'allowlist' as const,
      allowedDomains: ['github.com'],
    };
    expect(isDomainEnabled('github.com', allowlistSettings)).toBe(true);
    expect(isDomainEnabled('reddit.com', allowlistSettings)).toBe(false);

    const exported = exportUserData(
      { ...DEFAULT_SETTINGS, ai: { ...DEFAULT_SETTINGS.ai, apiKey: 'secret-123' } },
      createEmptyLedger(),
    );
    expect('apiKey' in exported.settings.ai).toBe(false);
  });
});
