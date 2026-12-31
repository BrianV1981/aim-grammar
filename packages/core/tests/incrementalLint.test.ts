import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { binary } from 'harper.js/binary';
import { AimLinter, splitIntoSafeParagraphs } from '../src/linter.js';
import { maskTechnicalSyntax } from '../src/masking.js';
import type { AimStyleCartridge } from '../src/types.js';

function makeMultiParagraphDoc(paragraphs: number): string[] {
  const parts: string[] = [];
  for (let i = 0; i < paragraphs; i++) {
    if (i % 5 === 1) {
      parts.push(
        `Paragraph ${i + 1} explains how engineering teams ship local WASM pipelines. ` +
          `We shoudl verify every update cleanly becuase small mispellings slow down code reviews in the;morning. ` +
          `All diagnostic artifacts stay strictly on the workstation without cloud telemetry or rate limits.`,
      );
    } else if (i % 7 === 3) {
      parts.push(
        `Paragraph ${i + 1} covers release hygiene and syntax masking across technical drafts. ` +
          'Run `npm run teh_build` and inspect `user_profle_id` before merging PR #42.\n\n' +
          '```ts\n' +
          'const teh_flag = true;\n\n' +
          'function recieveData(user_profle_id: string) {\n' +
          '  return user_profle_id;\n' +
          '}\n' +
          '```',
      );
    } else {
      parts.push(
        `Paragraph ${i + 1} describes deterministic offline grammar verification across modern browser editors, ` +
          `desktop hotkeys, and local developer tools. Keeping drafts private on the user's machine eliminates ` +
          `network latency while preserving full writing speed across long technical documents and release notes.`,
      );
    }
  }
  return parts;
}

describe('Incremental Paragraph-Level Linting (#70)', () => {
  let linter: AimLinter;

  beforeAll(async () => {
    linter = new AimLinter({ binary, dialect: 'American' });
    await linter.setup();
  }, 20_000);

  afterAll(async () => {
    await linter.dispose();
  });

  it('splits multi-paragraph documents safely without breaking multi-paragraph fenced code blocks', () => {
    const doc = [
      'First paragraph with a typo: teh.',
      '```ts\nconst a = 1;\n\nconst b = 2;\n```',
      'Third paragraph after the fenced code block.',
    ].join('\n\n');

    const { maskedText, maskedRanges } = maskTechnicalSyntax(doc);
    const slices = splitIntoSafeParagraphs(doc, maskedText, maskedRanges);

    expect(slices).toHaveLength(3);
    expect(slices[0].text).toBe('First paragraph with a typo: teh.');
    expect(slices[1].text).toContain('const a = 1;\n\nconst b = 2;');
    expect(slices[2].text).toBe('Third paragraph after the fenced code block.');
    for (const s of slices) {
      expect(doc.slice(s.start, s.end)).toBe(s.text);
      expect(maskedText.slice(s.start, s.end)).toBe(s.maskedText);
    }
  });

  it('produces 100% identical issues (spans, IDs, rules, suggestions) vs. full-document lint', async () => {
    const cartridge: AimStyleCartridge = {
      id: 'perf-test-pack',
      name: 'Perf Test Pack',
      author: 'AIM Grammar Test',
      description: 'Test cartridge for incremental linting parity.',
      version: 1,
      enabled: true,
      dictionaryWords: ['DataJack'],
      exactCasingTerms: [],
      termReplacements: [
        {
          from: 'utilize',
          to: 'use',
          reason: 'Prefer "use" over "utilize".',
        },
      ],
    };

    const doc = [
      'We should of shipped teh release faster then yesterday with DataJack.',
      '```ts\n// delve into teh robust tapestry\nconst reciever = "mispelled";\n\nconst other = "shoudl";\n```',
      'Teams should utilize local tools and never delve into a robust tapestry when writing notes.',
      'That release was lowkey cooked until we patched the worker queue.',
    ].join('\n\n');

    const options = {
      syntaxMasking: true,
      antiAiSlop: true,
      codeSwitchingShield: true,
      siteRegister: 'professional' as const,
      enabledLexiconPacks: ['internet_slang' as const, 'dev_ai' as const],
      styleCartridges: [cartridge],
    };

    linter.clearCache();
    const fullIssues = await linter.lint(doc, { ...options, useParagraphCache: false });
    const cachedCold = await linter.lint(doc, { ...options, useParagraphCache: true });
    const cachedWarm = await linter.lint(doc, { ...options, useParagraphCache: true });

    expect(cachedCold).toEqual(fullIssues);
    expect(cachedWarm).toEqual(fullIssues);

    const stats = linter.getCacheStats();
    expect(stats.misses).toBe(4);
    expect(stats.hits).toBe(4);
  });

  it('reuses 49/50 cached paragraphs on a single-paragraph edit in a ~2,000+ word doc with exact offset rebasing', async () => {
    const paragraphs = makeMultiParagraphDoc(50);
    const docV1 = paragraphs.join('\n\n');

    linter.clearCache();
    const issuesV1 = await linter.lint(docV1);
    const statsAfterV1 = linter.getCacheStats();
    // 50 paragraphs + 6 repeated fenced-code blocks => unique paragraphs miss, identical code blocks deduplicate
    expect(statsAfterV1.misses).toBeGreaterThanOrEqual(45);
    expect(statsAfterV1.misses + statsAfterV1.hits).toBeGreaterThanOrEqual(50);
    expect(issuesV1.length).toBeGreaterThan(10);

    // Edit only paragraph #25 (insert a longer sentence with a typo so all downstream offsets shift!)
    const editedParagraphs = [...paragraphs];
    editedParagraphs[24] =
      editedParagraphs[24] +
      ' Extra inserted sentence that shifts every subsequent paragraph offset and has a teh typo.';
    const docV2 = editedParagraphs.join('\n\n');

    const t0 = performance.now();
    const issuesV2Cached = await linter.lint(docV2, { useParagraphCache: true });
    const incrementalMs = performance.now() - t0;

    const statsAfterV2 = linter.getCacheStats();
    const newMisses = statsAfterV2.misses - statsAfterV1.misses;
    const newHits = statsAfterV2.hits - statsAfterV1.hits;

    // Only the 1 edited paragraph should miss; all other paragraphs hit the cache!
    expect(newMisses).toBe(1);
    expect(newHits).toBeGreaterThanOrEqual(48);

    // Exact issue parity against uncached full-document lint on docV2
    const issuesV2Full = await linter.lint(docV2, { useParagraphCache: false });
    expect(issuesV2Cached).toEqual(issuesV2Full);

    // Warm single-paragraph edit should complete far below 100ms
    expect(incrementalMs).toBeLessThan(100);
  }, 30_000);

  it('invalidates cached results cleanly when dialect, dictionary, or options change', async () => {
    const doc = 'We built Aimgrammar for daily writing.\n\nWe also delve into a robust tapestry.';

    linter.clearCache();
    const base = await linter.lint(doc, { personalDictionary: [], antiAiSlop: false });
    expect(base.some((i) => i.problemText === 'Aimgrammar')).toBe(true);
    expect(base.some((i) => i.ruleId.startsWith('AiSlop'))).toBe(false);

    // Changing personalDictionary & antiAiSlop must not return stale entries
    const updated = await linter.lint(doc, {
      personalDictionary: ['Aimgrammar'],
      antiAiSlop: true,
    });
    expect(updated.some((i) => i.problemText === 'Aimgrammar')).toBe(false);
    expect(updated.some((i) => i.ruleId.startsWith('AiSlop'))).toBe(true);

    // Direct syncDictionary() also invalidates cache
    await linter.syncDictionary([]);
    const afterSync = await linter.lint(doc, { antiAiSlop: false });
    expect(afterSync.some((i) => i.problemText === 'Aimgrammar')).toBe(true);

    // Dialect change invalidates cache
    await linter.setDialect('British');
    expect(linter.getCacheStats().entries).toBe(0);
    await linter.setDialect('American');
  });

  it('enforces LRU maxEntries bound and isolates returned objects from cache mutation', async () => {
    const smallLinter = new AimLinter({
      binary,
      dialect: 'American',
      maxParagraphCacheEntries: 3,
    });
    try {
      const doc = [
        'First teh typo.',
        'Second shoudl typo.',
        'Third becuase typo.',
        'Fourth recieve typo.',
      ].join('\n\n');

      const firstRun = await smallLinter.lint(doc);
      expect(smallLinter.getCacheStats().entries).toBeLessThanOrEqual(3);

      // Mutate returned issue span & suggestions aggressively
      firstRun[firstRun.length - 1].span.start = 99999;
      firstRun[firstRun.length - 1].suggestions[0].replacementText = 'CORRUPTED';

      const secondRun = await smallLinter.lint(doc);
      const last = secondRun[secondRun.length - 1];
      expect(last.span.start).not.toBe(99999);
      expect(last.suggestions[0].replacementText).not.toBe('CORRUPTED');
    } finally {
      await smallLinter.dispose();
    }
  }, 20_000);

  it('#92 (BUG-10): preserves exact cached vs. uncached parity on leading, middle, and trailing multi-space blocks', async () => {
    const docs = [
      '\n\n   \nFirst shoudl fix.\n\n\n\nSecond teh bug.\n\n  ',
      '   \n\nFirst shoudl fix.\n\n   \n\nSecond teh bug.',
      'First shoudl fix.  \n\n   ',
      'First shoudl fix.\n\n    \nSecond teh bug.',
    ];

    for (const doc of docs) {
      linter.clearCache();
      const fullIssues = await linter.lint(doc, { useParagraphCache: false });
      const cachedCold = await linter.lint(doc, { useParagraphCache: true });
      const cachedWarm = await linter.lint(doc, { useParagraphCache: true });

      expect(cachedCold).toEqual(fullIssues);
      expect(cachedWarm).toEqual(fullIssues);
    }
  });
});
