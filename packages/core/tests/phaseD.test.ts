import { describe, expect, it } from 'vitest';
import {
  buildGrammarLesson,
  computeWeeklyWritingWrapped,
  createEmptyLedger,
  exportStyleCartridgeJson,
  findSnippetExpansion,
  generatePracticeDrills,
  isRuleGraduated,
  parseStyleCartridgeJson,
  recordDrillOutcome,
  recordFixInLedger,
  runStyleCartridges,
  type SnippetEntry,
} from '../src/index.js';

describe('Phase D: Slash Snippets, Style Cartridges & Spaced-Repetition Graduation', () => {
  it('#22: expands slash snippets with dynamic tokens while skipping masked code blocks', () => {
    const snippets: SnippetEntry[] = [
      { id: '1', trigger: '/sig', body: 'Cheers on {{domain}} ({{iso_date}})', enabled: true },
    ];
    const now = new Date('2026-12-28T12:00:00Z');
    const text = 'Thanks! /sig';
    const match = findSnippetExpansion(text, text.length, snippets, {
      now,
      domain: 'mail.google.com',
    });
    expect(match).not.toBeNull();
    expect(match?.span).toEqual({ start: 8, end: 12 });
    expect(match?.expandedText).toBe('Cheers on mail.google.com (2026-12-28)');

    // Must NOT expand inside backtick code block
    const inCode = 'Run `/sig` in terminal';
    expect(findSnippetExpansion(inCode, 9, snippets, { syntaxMasking: true })).toBeNull();
  });

  it('#23: parses, enforces exact casing & preferred terms, and exports .aim-pack.json cartridges safely', () => {
    const pack = parseStyleCartridgeJson(
      JSON.stringify({
        version: 1,
        name: 'AIM House Style',
        author: 'Brian',
        description: 'Sovereign terminology',
        enabled: true,
        dictionaryWords: ['aimconnect'],
        exactCasingTerms: ['PostgreSQL', 'AIM Grammar'],
        termReplacements: [
          { from: 'end user', to: 'Operator', reason: 'Use Sovereign terminology.' },
        ],
      }),
    );

    const draft = 'The end user installed postgresql with aim grammar.';
    const issues = runStyleCartridges(draft, draft, [pack], new Set());
    expect(issues.length).toBe(3);
    expect(issues.some((i) => i.suggestions[0]?.replacementText === 'Operator')).toBe(true);
    expect(issues.some((i) => i.suggestions[0]?.replacementText === 'PostgreSQL')).toBe(true);
    expect(issues.some((i) => i.suggestions[0]?.replacementText === 'AIM Grammar')).toBe(true);

    const exported = exportStyleCartridgeJson(pack);
    expect(parseStyleCartridgeJson(exported).name).toBe('AIM House Style');
    expect(() => parseStyleCartridgeJson('{"version": 99}')).toThrow(/Unsupported/);
  });

  it('#25: graduates mastered rules after 5-drill streak and deprioritizes them in drills + computes Weekly Wrapped', () => {
    const now = Date.now();
    let ledger = createEmptyLedger();
    ledger = recordFixInLedger(
      ledger,
      {
        ruleId: 'ContextItsContraction',
        category: 'grammar',
        problemText: 'its',
        replacementText: "it's",
        originalSpan: { start: 0, end: 3 },
        lesson: buildGrammarLesson('ContextItsContraction', 'Grammar', "it's vs its"),
      },
      'its working fine.',
      now,
    );
    ledger = recordFixInLedger(
      ledger,
      {
        ruleId: 'AiSlopUtilize',
        category: 'style',
        problemText: 'utilize',
        replacementText: 'use',
        originalSpan: { start: 0, end: 7 },
        lesson: buildGrammarLesson('AiSlopUtilize', 'Style', 'use'),
      },
      'utilize this tool.',
      now,
    );

    for (let i = 0; i < 5; i++) {
      ledger = recordDrillOutcome(ledger, 'ContextItsContraction', true, now);
    }

    expect(isRuleGraduated(ledger.entries.ContextItsContraction, now)).toBe(true);
    const wrapped = computeWeeklyWritingWrapped(ledger, now);
    expect(wrapped.fixesLast7Days).toBeGreaterThanOrEqual(2);
    expect(wrapped.aiSlopAvoided).toBe(1);
    expect(wrapped.graduatedRules.some((r) => r.ruleId === 'ContextItsContraction')).toBe(true);
    expect(wrapped.topFocusRule?.ruleId).toBe('AiSlopUtilize');

    const drills = generatePracticeDrills(ledger, 2, now);
    expect(drills[0].ruleId).toBe('AiSlopUtilize');
  });
});
