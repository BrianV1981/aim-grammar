import type {
  AppliedFix,
  BulkFixResult,
  BulkFixScope,
  GrammarIssue,
  IssueSuggestion,
} from './types.js';

/**
 * Verifies that an issue's recorded problemText still matches the exact slice in `text`
 * so stale spans from a debounced lint can never splice into the wrong word.
 */
export function issueMatchesText(text: string, issue: GrammarIssue): boolean {
  const { start, end } = issue.span;
  if (start < 0 || end > text.length || start > end) return false;
  return text.slice(start, end) === issue.problemText;
}

/**
 * Applies a single suggestion to a string, respecting Replace, Remove, and InsertAfter,
 * and refusing to mutate if the span no longer matches `issue.problemText`.
 */
export function applySingleSuggestion(
  text: string,
  issue: GrammarIssue,
  suggestion: IssueSuggestion,
): string {
  if (!issueMatchesText(text, issue)) {
    return text;
  }
  const { start, end } = issue.span;

  switch (suggestion.kind) {
    case 'replace':
      return text.slice(0, start) + suggestion.replacementText + text.slice(end);
    case 'remove':
      return text.slice(0, start) + text.slice(end);
    case 'insert_after':
      return text.slice(0, end) + suggestion.replacementText + text.slice(end);
  }
}

/**
 * Computes an atomic bulk fix for either:
 * - 'spelling': fixes all unambiguous spelling/typo errors in one click
 * - 'safe': fixes all high-confidence spelling + deterministic grammar/punctuation errors
 *   while leaving subjective style/clarity rewrites untouched.
 *
 * Verifies every span still matches `issue.problemText` and applies back-to-front so
 * string indices never drift.
 */
export function computeBulkFix(
  text: string,
  issues: GrammarIssue[],
  scope: BulkFixScope,
): BulkFixResult {
  const eligible: GrammarIssue[] = [];
  const skipped: GrammarIssue[] = [];

  for (const issue of issues) {
    const allowed = scope === 'spelling' ? issue.safeForSpellingFix : issue.safeForBulkFix;
    if (allowed && issue.suggestions.length > 0 && issueMatchesText(text, issue)) {
      eligible.push(issue);
    } else {
      skipped.push(issue);
    }
  }

  // Sort ascending first to filter out overlapping spans deterministically (keep earlier span)
  const ascending = [...eligible].sort((a, b) => a.span.start - b.span.start || a.span.end - b.span.end);
  const nonOverlapping: GrammarIssue[] = [];
  let lastEnd = -1;
  for (const issue of ascending) {
    if (issue.span.start >= lastEnd) {
      nonOverlapping.push(issue);
      lastEnd = issue.span.end;
    } else {
      skipped.push(issue);
    }
  }

  // Apply back-to-front so earlier spans stay 100% valid
  const descending = [...nonOverlapping].sort((a, b) => b.span.start - a.span.start);
  let fixedText = text;
  const applied: AppliedFix[] = [];

  for (const issue of descending) {
    const topSuggestion = issue.suggestions[0];
    if (!topSuggestion) continue;
    const nextText = applySingleSuggestion(fixedText, issue, topSuggestion);
    if (nextText !== fixedText) {
      fixedText = nextText;
      applied.push({
        issueId: issue.id,
        ruleId: issue.ruleId,
        category: issue.category,
        problemText: issue.problemText,
        replacementText:
          topSuggestion.kind === 'remove'
            ? ''
            : topSuggestion.kind === 'insert_after'
              ? issue.problemText + topSuggestion.replacementText
              : topSuggestion.replacementText,
        originalSpan: issue.span,
        message: issue.message,
        lesson: issue.lesson,
      });
    }
  }

  // Reverse applied list back into reading order for UI receipts & ledger logging
  applied.reverse();

  const count = applied.length;
  const noun = scope === 'spelling' ? (count === 1 ? 'typo' : 'typos') : count === 1 ? 'issue' : 'issues';
  const summary = count === 0 ? 'Nothing to bulk fix.' : `Fixed ${count} ${noun}`;

  return {
    originalText: text,
    fixedText,
    applied,
    skipped,
    summary,
  };
}
