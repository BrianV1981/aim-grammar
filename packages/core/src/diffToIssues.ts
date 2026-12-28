import { buildGrammarLesson } from './tutor.js';
import type { GrammarIssue, IssueCategory, TextSpan } from './types.js';

export interface TextToken {
  value: string;
  start: number;
  end: number;
}

export interface SentenceChunk {
  text: string;
  start: number;
  end: number;
}

/**
 * Splits text into sentence chunks while tracking exact character offsets in the source text,
 * keeping neural GEC inputs well under seq2seq token limits.
 */
export function splitIntoSentences(text: string): SentenceChunk[] {
  const chunks: SentenceChunk[] = [];
  const regex = /[^.!?\n]+(?:[.!?]+|$)/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const raw = match[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const leadingWs = raw.length - raw.trimStart().length;
    const start = match.index + leadingWs;
    const end = start + trimmed.length;
    chunks.push({ text: trimmed, start, end });
  }

  return chunks;
}

function tokenizeWithOffsets(text: string): TextToken[] {
  const tokens: TextToken[] = [];
  // Matches words (including contractions like I'm / don't), numbers, or individual punctuation marks
  const regex = /[A-Za-z0-9]+(?:'[A-Za-z]+)*|[^\sA-Za-z0-9]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    tokens.push({
      value: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
  }
  return tokens;
}

function isPunctOnly(str: string): boolean {
  return /^[^\w\s]+$/.test(str.trim());
}

function classifyDiffCategory(orig: string, rep: string): IssueCategory {
  if (isPunctOnly(orig) || isPunctOnly(rep)) return 'punctuation';
  const origWords = orig.trim().split(/\s+/);
  const repWords = rep.trim().split(/\s+/);
  if (origWords.length === 1 && repWords.length === 1) {
    // Similar letters or single-word typo/contraction
    if (orig.toLowerCase().replace(/'/g, '') === rep.toLowerCase().replace(/'/g, '')) {
      return 'punctuation';
    }
    return 'spelling';
  }
  if (origWords.length === 1 && repWords.length === 2) {
    // Merged word split like "completlyin" -> "completely in"
    return 'spelling';
  }
  if (Math.abs(origWords.length - repWords.length) >= 3) {
    return 'clarity';
  }
  return 'grammar';
}

function joinTokensNaturally(tokens: TextToken[]): string {
  let out = '';
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i].value;
    if (i === 0) {
      out += t;
      continue;
    }
    const prev = tokens[i - 1].value;
    const noSpaceBefore = /^[,.;:!?)\]}]$/.test(t);
    const noSpaceAfter = /^[(\[{]$/.test(prev);
    if (noSpaceBefore || noSpaceAfter) {
      out += t;
    } else {
      out += ' ' + t;
    }
  }
  return out;
}

/**
 * Converts a neural GEC model's corrected text into pinpoint, offset-aligned GrammarIssue[]
 * edits using word-level LCS diffing, so neural corrections appear as clickable inline underlines
 * and participate cleanly in 1-click Bulk Fix + Undo + Mistake Ledger.
 */
export function diffCorrectedTextToIssues(
  originalText: string,
  correctedText: string,
  options: {
    baseOffset?: number;
    ruleId?: string;
    engineLabel?: string;
  } = {},
): GrammarIssue[] {
  const baseOffset = options.baseOffset ?? 0;
  const ruleId = options.ruleId ?? 'NeuralGEC';
  const engineLabel = options.engineLabel ?? 'Local Neural Grammar';

  if (!originalText.trim() || !correctedText.trim() || originalText.trim() === correctedText.trim()) {
    return [];
  }

  const a = tokenizeWithOffsets(originalText);
  const b = tokenizeWithOffsets(correctedText);
  if (a.length === 0 || b.length === 0) return [];

  // Guard against wild neural hallucinations that completely change text length
  if (b.length > a.length * 2.2 + 8 || b.length < a.length * 0.35 - 4) {
    return [];
  }

  const m = a.length;
  const n = b.length;

  // Standard LCS DP table
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i].value === b[j].value) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  // Extract matched anchor indices
  const matches: Array<[number, number]> = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i].value === b[j].value) {
      matches.push([i, j]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  matches.push([m, n]); // sentinel

  const issues: GrammarIssue[] = [];
  let prevA = 0;
  let prevB = 0;

  for (const [matchA, matchB] of matches) {
    const delSlice = a.slice(prevA, matchA);
    const insSlice = b.slice(prevB, matchB);

    if (delSlice.length > 0 || insSlice.length > 0) {
      let span: TextSpan;
      let problemText: string;
      let replacementText: string;
      let kind: 'replace' | 'remove' | 'insert_after' = 'replace';

      if (delSlice.length > 0) {
        const localStart = delSlice[0].start;
        const localEnd = delSlice[delSlice.length - 1].end;
        span = { start: baseOffset + localStart, end: baseOffset + localEnd };
        problemText = originalText.slice(localStart, localEnd);
        replacementText = joinTokensNaturally(insSlice);
        if (insSlice.length === 0) {
          kind = 'remove';
        }
      } else {
        // Pure insertion: attach cleanly to preceding token (or following token if at start)
        const insText = joinTokensNaturally(insSlice);
        if (prevA > 0) {
          const anchor = a[prevA - 1];
          span = { start: baseOffset + anchor.start, end: baseOffset + anchor.end };
          problemText = anchor.value;
          const needsSpace = !isPunctOnly(insText);
          replacementText = needsSpace ? `${anchor.value} ${insText}` : `${anchor.value}${insText}`;
        } else if (matchA < m) {
          const anchor = a[matchA];
          span = { start: baseOffset + anchor.start, end: baseOffset + anchor.end };
          problemText = anchor.value;
          replacementText = `${insText} ${anchor.value}`;
        } else {
          prevA = matchA + 1;
          prevB = matchB + 1;
          continue;
        }
      }

      if (problemText !== replacementText) {
        const category = classifyDiffCategory(problemText, replacementText);
        const label = kind === 'remove' ? `Remove "${problemText}"` : replacementText;
        const message =
          kind === 'remove'
            ? `${engineLabel}: remove unnecessary "${problemText}".`
            : `${engineLabel}: replace "${problemText}" with "${replacementText}" in sentence context.`;

        issues.push({
          id: `${ruleId}:${span.start}:${span.end}`,
          ruleId,
          lintKind: engineLabel,
          category,
          severity: category === 'spelling' ? 'error' : 'warning',
          span,
          problemText,
          message,
          suggestions: [{ kind, replacementText, label }],
          safeForSpellingFix: category === 'spelling',
          safeForBulkFix: true,
          lesson: buildGrammarLesson(
            ruleId,
            category === 'spelling' ? 'Spelling' : category === 'punctuation' ? 'Punctuation' : 'Grammar',
            message,
            `Detected by ${engineLabel} using full sentence context: "${problemText}" → "${replacementText || '(remove)'}".`,
          ),
        });
      }
    }

    prevA = matchA + 1;
    prevB = matchB + 1;
  }

  return issues;
}
