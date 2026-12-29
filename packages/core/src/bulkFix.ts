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

/**
 * Composes two sequential `computeBulkFix` passes (`originalText -> stage1Text -> stage2Text`)
 * into a single valid `BulkFixResult` whose `applied` entries are strictly non-overlapping
 * in `originalText` coordinates, with complete `summary` and `skipped` fields.
 *
 * - Non-overlapping Stage-2 edits are rebased back to `originalText` by subtracting the
 *   cumulative length delta of preceding Stage-1 edits.
 * - Any Stage-2 edit that overlaps one or more Stage-1 edits is coalesced into a single
 *   `AppliedFix` covering the union span in `originalText` with the final replacement text.
 * - Guarantees that applying `applied` descending to `originalText` produces `fixedText`
 *   byte-for-byte and `buildInversePatches(applied)` restores `originalText` cleanly.
 */
export function composeStagedBulkFix(
  stage1: BulkFixResult,
  stage2: BulkFixResult,
): BulkFixResult {
  const originalText = stage1.originalText;
  const stage1Text = stage1.fixedText;
  const skipped = [...stage1.skipped, ...stage2.skipped];

  if (stage2.applied.length === 0) {
    return {
      originalText,
      fixedText: stage1Text,
      applied: stage1.applied,
      skipped,
      summary: stage1.summary,
    };
  }

  if (stage1.applied.length === 0) {
    return {
      originalText,
      fixedText: stage2.fixedText,
      applied: stage2.applied,
      skipped,
      summary: stage2.summary,
    };
  }

  interface MappedS1 {
    origStart: number;
    origEnd: number;
    postStart: number;
    postEnd: number;
    fix: AppliedFix;
  }

  const s1Sorted = [...stage1.applied].sort(
    (a, b) => a.originalSpan.start - b.originalSpan.start || a.originalSpan.end - b.originalSpan.end,
  );
  const s1Mapped: MappedS1[] = [];
  let delta = 0;
  for (const fix of s1Sorted) {
    const origStart = fix.originalSpan.start;
    const origEnd = fix.originalSpan.end;
    const postStart = origStart + delta;
    const postEnd = postStart + fix.replacementText.length;
    s1Mapped.push({ origStart, origEnd, postStart, postEnd, fix });
    delta += fix.replacementText.length - (origEnd - origStart);
  }

  const mapPostBoundaryToOrig = (postPos: number): number => {
    let shift = 0;
    for (const s1 of s1Mapped) {
      if (postPos >= s1.postEnd) {
        shift += (s1.postEnd - s1.postStart) - (s1.origEnd - s1.origStart);
      } else if (postPos > s1.postStart) {
        // Callers expand intervals over overlapping S1 edits before calling this helper
        return s1.origStart;
      } else {
        break;
      }
    }
    return postPos - shift;
  };

  interface TaggedInterval {
    kind: 's1' | 's2';
    postStart: number;
    postEnd: number;
    s1?: MappedS1;
    s2?: AppliedFix;
  }

  const tagged: TaggedInterval[] = [
    ...s1Mapped.map((s1) => ({
      kind: 's1' as const,
      postStart: s1.postStart,
      postEnd: s1.postEnd,
      s1,
    })),
    ...stage2.applied.map((s2) => ({
      kind: 's2' as const,
      postStart: s2.originalSpan.start,
      postEnd: s2.originalSpan.end,
      s2,
    })),
  ].sort((a, b) => a.postStart - b.postStart || a.postEnd - b.postEnd);

  // Merge overlapping/touching-zero-length intervals in stage1Text space into connected components
  interface Component {
    postStart: number;
    postEnd: number;
    s1Items: MappedS1[];
    s2Items: AppliedFix[];
  }
  const components: Component[] = [];
  for (const item of tagged) {
    const prev = components[components.length - 1];
    const overlapsPrev =
      prev !== undefined &&
      (item.postStart < prev.postEnd ||
        (item.postStart === prev.postEnd &&
          (item.postStart === item.postEnd || prev.postStart === prev.postEnd)));
    if (overlapsPrev) {
      prev.postEnd = Math.max(prev.postEnd, item.postEnd);
      if (item.s1) prev.s1Items.push(item.s1);
      if (item.s2) prev.s2Items.push(item.s2);
    } else {
      components.push({
        postStart: item.postStart,
        postEnd: item.postEnd,
        s1Items: item.s1 ? [item.s1] : [],
        s2Items: item.s2 ? [item.s2] : [],
      });
    }
  }

  const applied: AppliedFix[] = [];
  for (const comp of components) {
    if (comp.s2Items.length === 0 && comp.s1Items.length === 1) {
      applied.push(comp.s1Items[0].fix);
      continue;
    }

    // Component boundaries never cut inside an S1 edit because all overlapping S1 edits were merged in
    const origStart =
      comp.s1Items.length > 0 && comp.s1Items[0].postStart === comp.postStart
        ? comp.s1Items[0].origStart
        : mapPostBoundaryToOrig(comp.postStart);
    const lastS1 = comp.s1Items[comp.s1Items.length - 1];
    const origEnd =
      lastS1 && lastS1.postEnd === comp.postEnd
        ? lastS1.origEnd
        : mapPostBoundaryToOrig(comp.postEnd);

    if (comp.s1Items.length === 0 && comp.s2Items.length === 1) {
      const s2 = comp.s2Items[0];
      applied.push({
        ...s2,
        originalSpan: { start: origStart, end: origEnd },
        problemText: originalText.slice(origStart, origEnd),
      });
      continue;
    }

    // Coalesce overlapping Stage-1 + Stage-2 edits into one clean span in originalText coordinates
    let finalSlice = stage1Text.slice(comp.postStart, comp.postEnd);
    const s2Desc = [...comp.s2Items].sort((a, b) => b.originalSpan.start - a.originalSpan.start);
    for (const s2 of s2Desc) {
      const relStart = s2.originalSpan.start - comp.postStart;
      const relEnd = s2.originalSpan.end - comp.postStart;
      finalSlice = finalSlice.slice(0, relStart) + s2.replacementText + finalSlice.slice(relEnd);
    }

    const origSlice = originalText.slice(origStart, origEnd);
    if (finalSlice === origSlice) {
      continue;
    }

    const primary = comp.s2Items[0] ?? comp.s1Items[0].fix;
    applied.push({
      ...primary,
      issueId: `${primary.ruleId}:${origStart}:${origEnd}`,
      originalSpan: { start: origStart, end: origEnd },
      problemText: origSlice,
      replacementText: finalSlice,
    });
  }

  applied.sort((a, b) => a.originalSpan.start - b.originalSpan.start || a.originalSpan.end - b.originalSpan.end);

  const count = applied.length;
  const summary = count === 0 ? 'Nothing to bulk fix.' : `Fixed ${count} ${count === 1 ? 'issue' : 'issues'}`;

  return {
    originalText,
    fixedText: stage2.fixedText,
    applied,
    skipped,
    summary,
  };
}
