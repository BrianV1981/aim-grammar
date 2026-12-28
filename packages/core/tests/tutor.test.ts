import { describe, expect, it } from 'vitest';
import {
  buildGrammarLesson,
  createEmptyLedger,
  generatePracticeDrills,
  recordFixInLedger,
} from '../src/tutor.js';

describe('Grammar Tutor & Mistake Ledger', () => {
  it('records recurring mistakes and generates personalized practice drills first', () => {
    let ledger = createEmptyLedger();
    const lesson = buildGrammarLesson('SpellCheck', 'Spelling', 'Did you mean proper?');

    ledger = recordFixInLedger(
      ledger,
      {
        ruleId: 'SpellCheck',
        category: 'spelling',
        problemText: 'poroper',
        replacementText: 'proper',
        originalSpan: { start: 18, end: 25 },
        lesson,
      },
      'I want to learn poroper grammar without paywalls.',
      1000,
    );
    ledger = recordFixInLedger(
      ledger,
      {
        ruleId: 'SpellCheck',
        category: 'spelling',
        problemText: 'poroper',
        replacementText: 'proper',
        originalSpan: { start: 0, end: 7 },
        lesson,
      },
      'poroper habits stick fast.',
      2000,
    );

    expect(ledger.totalFixes).toBe(2);
    expect(ledger.totalSpellingFixes).toBe(2);
    expect(ledger.entries.SpellCheck.count).toBe(2);

    const drills = generatePracticeDrills(ledger, 4);
    expect(drills).toHaveLength(4);
    expect(drills[0].ruleId).toBe('SpellCheck');
    expect(drills[0].options[drills[0].correctIndex]).toBe('proper');
    expect(drills[0].prompt).toContain('2x');
  });
});
