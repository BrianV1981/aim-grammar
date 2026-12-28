import { describe, expect, it } from 'vitest';
import { applySingleSuggestion, computeBulkFix } from '../src/bulkFix.js';
import { buildGrammarLesson } from '../src/tutor.js';
import type { GrammarIssue } from '../src/types.js';

function makeIssue(
  partial: Partial<GrammarIssue> & Pick<GrammarIssue, 'id' | 'span' | 'problemText'>,
): GrammarIssue {
  return {
    ruleId: 'SpellCheck',
    lintKind: 'Spelling',
    category: 'spelling',
    severity: 'error',
    message: 'Possible typo',
    suggestions: [{ kind: 'replace', replacementText: 'fixed', label: 'fixed' }],
    safeForSpellingFix: true,
    safeForBulkFix: true,
    lesson: buildGrammarLesson('SpellCheck', 'Spelling', 'Possible typo'),
    ...partial,
  };
}

describe('bulkFix', () => {
  it('fixes all spelling errors in one atomic pass without offset drift', () => {
    const text = 'I shoudl corect all misspells in one click.';
    const issues: GrammarIssue[] = [
      makeIssue({
        id: '1',
        span: { start: 2, end: 8 },
        problemText: 'shoudl',
        suggestions: [{ kind: 'replace', replacementText: 'should', label: 'should' }],
      }),
      makeIssue({
        id: '2',
        span: { start: 9, end: 15 },
        problemText: 'corect',
        suggestions: [{ kind: 'replace', replacementText: 'correct', label: 'correct' }],
      }),
      makeIssue({
        id: '3',
        span: { start: 20, end: 29 },
        problemText: 'misspells',
        suggestions: [{ kind: 'replace', replacementText: 'misspellings', label: 'misspellings' }],
      }),
    ];

    const result = computeBulkFix(text, issues, 'spelling');
    expect(result.fixedText).toBe('I should correct all misspellings in one click.');
    expect(result.applied).toHaveLength(3);
    expect(result.applied.map((a) => a.problemText)).toEqual(['shoudl', 'corect', 'misspells']);
    expect(result.summary).toBe('Fixed 3 typos');
  });

  it('respects spelling vs safe scope and leaves style suggestions untouched', () => {
    const text = 'She wrote a email with teh teh word.';
    const issues: GrammarIssue[] = [
      makeIssue({
        id: 'an-a',
        ruleId: 'AnA',
        lintKind: 'Grammar',
        category: 'grammar',
        span: { start: 10, end: 11 },
        problemText: 'a',
        suggestions: [{ kind: 'replace', replacementText: 'an', label: 'an' }],
        safeForSpellingFix: false,
        safeForBulkFix: true,
      }),
      makeIssue({
        id: 'typo',
        ruleId: 'SpellCheck',
        lintKind: 'Spelling',
        category: 'spelling',
        span: { start: 23, end: 26 },
        problemText: 'teh',
        suggestions: [{ kind: 'replace', replacementText: 'the', label: 'the' }],
        safeForSpellingFix: true,
        safeForBulkFix: true,
      }),
      makeIssue({
        id: 'style',
        ruleId: 'WordyStyle',
        lintKind: 'Style',
        category: 'style',
        span: { start: 31, end: 35 },
        problemText: 'word',
        suggestions: [{ kind: 'replace', replacementText: 'term', label: 'term' }],
        safeForSpellingFix: false,
        safeForBulkFix: false,
      }),
    ];

    const spellingOnly = computeBulkFix(text, issues, 'spelling');
    expect(spellingOnly.fixedText).toBe('She wrote a email with the teh word.');
    expect(spellingOnly.applied).toHaveLength(1);
    expect(spellingOnly.skipped).toHaveLength(2);

    const safeAll = computeBulkFix(text, issues, 'safe');
    expect(safeAll.fixedText).toBe('She wrote an email with the teh word.');
    expect(safeAll.applied).toHaveLength(2);
    expect(safeAll.skipped.map((s) => s.id)).toEqual(['style']);
  });

  it('supports remove and insert_after suggestion kinds accurately', () => {
    const text = 'Check the the draft';
    const removeIssue = makeIssue({
      id: 'dup',
      ruleId: 'RepeatedWords',
      span: { start: 6, end: 10 },
      problemText: 'the ',
      suggestions: [{ kind: 'remove', replacementText: '', label: 'Remove "the "' }],
    });
    expect(applySingleSuggestion(text, removeIssue, removeIssue.suggestions[0])).toBe(
      'Check the draft',
    );

    const insertIssue = makeIssue({
      id: 'ins',
      ruleId: 'Punctuation',
      span: { start: 0, end: 5 },
      problemText: 'Hello',
      suggestions: [{ kind: 'insert_after', replacementText: ',', label: 'Hello,' }],
    });
    expect(applySingleSuggestion('Hello world', insertIssue, insertIssue.suggestions[0])).toBe(
      'Hello, world',
    );
  });
});
