import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { binary } from 'harper.js/binary';
import { computeBulkFix } from '../src/bulkFix.js';
import { parseStyleCartridgeJson, validateStyleCartridgeObject } from '../src/cartridges.js';
import { AimLinter } from '../src/linter.js';
import { DEFAULT_SNIPPETS, findSnippetExpansion } from '../src/snippets.js';
import { mergeSettings } from '../src/storage.js';

describe('QA Phase 2 Core Edge-Case Fixes (#94: BUG-12, BUG-13, BUG-14)', () => {
  let linter: AimLinter;

  beforeAll(async () => {
    linter = new AimLinter({ binary, dialect: 'American' });
    await linter.setup();
  }, 20_000);

  afterAll(async () => {
    await linter.dispose();
  });

  it('#94 (BUG-12): enforces schema array size caps (500/200/200/200) in parseStyleCartridgeJson and mergeSettings', () => {
    const huge = {
      version: 1,
      id: 'oversized-pack',
      name: 'Oversized Pack',
      author: 'QA',
      description: 'Oversized test cartridge.',
      enabled: true,
      dictionaryWords: Array.from({ length: 1200 }, (_, i) => `word${i}`),
      exactCasingTerms: Array.from({ length: 500 }, (_, i) => `Term${i}`),
      termReplacements: Array.from({ length: 500 }, (_, i) => ({
        from: `oldterm${i}`,
        to: `newterm${i}`,
      })),
      macros: Array.from({ length: 400 }, (_, i) => ({
        trigger: `/m${i}`,
        body: `Body ${i}`,
      })),
    };

    // Raw oversized object fails schema validator
    expect(validateStyleCartridgeObject(huge).valid).toBe(false);

    // Parser clamps cleanly to schema limits
    const parsed = parseStyleCartridgeJson(JSON.stringify(huge));
    expect(parsed.dictionaryWords.length).toBe(500);
    expect(parsed.exactCasingTerms.length).toBe(200);
    expect(parsed.termReplacements.length).toBe(200);
    expect(parsed.macros?.length).toBe(200);
    expect(validateStyleCartridgeObject(parsed).valid).toBe(true);

    // Storage mergeSettings enforces the same bounds
    const merged = mergeSettings({ styleCartridges: [huge] });
    expect(merged.styleCartridges[0].dictionaryWords.length).toBe(500);
    expect(merged.styleCartridges[0].exactCasingTerms.length).toBe(200);
    expect(merged.styleCartridges[0].termReplacements.length).toBe(200);
    expect(merged.styleCartridges[0].macros?.length).toBe(200);
  });

  it('#94 (BUG-13): heals valid-word space-shift pairs ("tot he", "int he", "oft he") without Harper PronounVerbAgreement corruption', async () => {
    const s1 = 'I am going tot he store now.';
    const i1 = await linter.lint(s1);
    const f1 = computeBulkFix(s1, i1, 'safe');
    expect(f1.fixedText).toBe('I am going to the store now.');

    const s2 = 'Put the report int he folder before lunch.';
    const i2 = await linter.lint(s2);
    const f2 = computeBulkFix(s2, i2, 'safe');
    expect(f2.fixedText).toBe('Put the report in the folder before lunch.');

    const s3 = 'Part oft he plan is already live.';
    const i3 = await linter.lint(s3);
    const f3 = computeBulkFix(s3, i3, 'safe');
    expect(f3.fixedText).toBe('Part of the plan is already live.');

    // #96 (BUG-19): broader noun-phrase "oft he" healing without harming poetic "Oft he ..."
    const s4 = 'The color oft he sky is blue.';
    const i4 = await linter.lint(s4);
    const f4 = computeBulkFix(s4, i4, 'safe');
    expect(f4.fixedText).toBe('The color of the sky is blue.');

    const poetic = 'Oft he spoke of home.';
    const iPoetic = await linter.lint(poetic);
    expect(iPoetic.some((i) => i.ruleId === 'SpaceShiftBoundary')).toBe(false);

    const poeticClause = 'Long ago, oft he walked these halls.';
    const iPoeticClause = await linter.lint(poeticClause);
    expect(iPoeticClause.some((i) => i.ruleId === 'SpaceShiftBoundary')).toBe(false);

    // Preserve valid prose / code declarations
    const safeProse = 'The little tot he carried smiled brightly.';
    const iSafe = await linter.lint(safeProse);
    expect(iSafe.some((i) => i.ruleId === 'SpaceShiftBoundary')).toBe(false);

    const codeDecl = 'int he = 0;';
    const iCode = await linter.lint(codeDecl);
    expect(iCode.some((i) => i.ruleId === 'SpaceShiftBoundary' || i.ruleId === 'InThe')).toBe(false);
    expect(computeBulkFix(codeDecl, iCode, 'safe').fixedText).toBe('int he = 0;');

    const codeParam = 'void fn(int he, int she);';
    const iCodeParam = await linter.lint(codeParam);
    expect(iCodeParam.some((i) => i.ruleId === 'SpaceShiftBoundary' || i.ruleId === 'InThe')).toBe(false);
  });

  it('#94 (BUG-14): blocks /slash snippet expansion inside unclosed fenced code blocks and unclosed inline backticks', () => {
    const now = new Date('2026-12-31T12:00:00Z');

    const unclosedBacktickFence = '```\n/today';
    expect(
      findSnippetExpansion(unclosedBacktickFence, unclosedBacktickFence.length, DEFAULT_SNIPPETS, {
        syntaxMasking: true,
        now,
      }),
    ).toBeNull();

    const unclosedLangFence = '```ts\nconst x = 1;\n/today';
    expect(
      findSnippetExpansion(unclosedLangFence, unclosedLangFence.length, DEFAULT_SNIPPETS, {
        syntaxMasking: true,
        now,
      }),
    ).toBeNull();

    const unclosedTildeFence = '~~~\n/today';
    expect(
      findSnippetExpansion(unclosedTildeFence, unclosedTildeFence.length, DEFAULT_SNIPPETS, {
        syntaxMasking: true,
        now,
      }),
    ).toBeNull();

    const unclosedInlineBacktick = 'Run `/today';
    expect(
      findSnippetExpansion(unclosedInlineBacktick, unclosedInlineBacktick.length, DEFAULT_SNIPPETS, {
        syntaxMasking: true,
        now,
      }),
    ).toBeNull();

    // After closing a code fence or inline code span, /today expands normally
    const afterClosedFence = '```ts\nconst x = 1;\n```\n/today';
    const m1 = findSnippetExpansion(afterClosedFence, afterClosedFence.length, DEFAULT_SNIPPETS, {
      syntaxMasking: true,
      now,
    });
    expect(m1?.expandedText).toBe('2026-12-31');

    const afterClosedInline = 'Use `code` on /today';
    const m2 = findSnippetExpansion(afterClosedInline, afterClosedInline.length, DEFAULT_SNIPPETS, {
      syntaxMasking: true,
      now,
    });
    expect(m2?.expandedText).toBe('2026-12-31');
  });
});
