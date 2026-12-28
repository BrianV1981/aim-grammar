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

const ABBREVIATIONS = new Set([
  'dr', 'mr', 'mrs', 'ms', 'prof', 'sr', 'jr', 'st', 'vs', 'etc', 'eg', 'ie', 'inc', 'ltd', 'fig',
]);

const MAX_CHUNK_CHARS = 360;
const MAX_LCS_CELLS = 250_000;

/**
 * Detects degenerate / repetitive neural decoder outputs (e.g., WebGPU INT8 T5 KV-cache
 * loops like "this this this...") so corrupted text is never surfaced to the user.
 */
export function isDegenerateNeuralOutput(original: string, candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return true;

  if (trimmed.length > Math.max(original.length * 2.2 + 30, 80)) {
    return true;
  }

  const repeatMatch = trimmed.match(/\b([\p{L}\p{N}']+)\b(?:\s+\1\b){2,}/iu);
  if (repeatMatch && !original.toLowerCase().includes(repeatMatch[0].toLowerCase())) {
    return true;
  }

  const words = trimmed.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
  if (words.length >= 6) {
    const counts = new Map<string, number>();
    let maxCount = 0;
    for (const w of words) {
      const next = (counts.get(w) ?? 0) + 1;
      counts.set(w, next);
      if (next > maxCount) maxCount = next;
    }
    if (maxCount / words.length >= 0.45) {
      return true;
    }
  }

  return false;
}

function splitOversizedChunk(text: string, baseStart: number): SentenceChunk[] {
  if (text.length <= MAX_CHUNK_CHARS) {
    return [{ text, start: baseStart, end: baseStart + text.length }];
  }
  const out: SentenceChunk[] = [];
  let pos = 0;
  while (pos < text.length) {
    const remaining = text.length - pos;
    if (remaining <= MAX_CHUNK_CHARS) {
      const slice = text.slice(pos);
      const trimmed = slice.trim();
      if (trimmed) {
        const lead = slice.length - slice.trimStart().length;
        out.push({ text: trimmed, start: baseStart + pos + lead, end: baseStart + pos + lead + trimmed.length });
      }
      break;
    }
    const windowStr = text.slice(pos, pos + MAX_CHUNK_CHARS);
    // Prefer splitting at last comma/semicolon/whitespace
    let cut = Math.max(windowStr.lastIndexOf(', '), windowStr.lastIndexOf('; '));
    if (cut > 80) cut += 1;
    else cut = windowStr.lastIndexOf(' ');
    if (cut < 40) cut = MAX_CHUNK_CHARS;

    const slice = text.slice(pos, pos + cut);
    const trimmed = slice.trim();
    if (trimmed) {
      const lead = slice.length - slice.trimStart().length;
      out.push({ text: trimmed, start: baseStart + pos + lead, end: baseStart + pos + lead + trimmed.length });
    }
    pos += cut;
  }
  return out;
}

/**
 * Splits text into sentence chunks while preserving abbreviations (Dr., e.g., etc.),
 * decimals (3.14), versions (v0.3.0), and URLs, and capping oversized unpunctuated runs.
 */
export function splitIntoSentences(text: string): SentenceChunk[] {
  const chunks: SentenceChunk[] = [];
  let start = 0;
  const len = text.length;

  const pushSlice = (endIdx: number) => {
    const raw = text.slice(start, endIdx);
    const trimmed = raw.trim();
    if (trimmed) {
      const lead = raw.length - raw.trimStart().length;
      const chunkStart = start + lead;
      chunks.push(...splitOversizedChunk(trimmed, chunkStart));
    }
    start = endIdx;
  };

  for (let i = 0; i < len; i++) {
    const ch = text[i];
    if (ch === '\n') {
      pushSlice(i);
      start = i + 1;
      continue;
    }

    if (ch === '.' || ch === '!' || ch === '?') {
      // Consume repeated punctuation like "..." or "?!"
      let endPunct = i;
      while (endPunct + 1 < len && (text[endPunct + 1] === '.' || text[endPunct + 1] === '!' || text[endPunct + 1] === '?')) {
        endPunct++;
      }

      const nextChar = endPunct + 1 < len ? text[endPunct + 1] : '';
      // Do not split mid-token (decimals 3.14, versions v0.3.0, domains example.com)
      if (nextChar && !/[\s"'\])}]/.test(nextChar)) {
        i = endPunct;
        continue;
      }

      // Check abbreviation right before a single period (e.g., "Dr.", "e.g.", "etc.")
      if (ch === '.' && endPunct === i) {
        const before = text.slice(Math.max(start, i - 12), i);
        const wordMatch = before.match(/([A-Za-z.]+)$/);
        const cleaned = wordMatch ? wordMatch[1].replace(/\./g, '').toLowerCase() : '';
        if (cleaned && ABBREVIATIONS.has(cleaned)) {
          continue;
        }
      }

      pushSlice(endPunct + 1);
      i = endPunct;
    }
  }

  if (start < len) {
    pushSlice(len);
  }

  return chunks;
}

function tokenizeWithOffsets(text: string): TextToken[] {
  const tokens: TextToken[] = [];
  // Unicode-aware: preserves accented words (café, naïve) and straight or curly apostrophes (I'm, don’t)
  const regex = /[\p{L}\p{N}]+(?:['’]\p{L}+)*|[^\s\p{L}\p{N}]/gu;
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
  return /^[^\p{L}\p{N}\s]+$/u.test(str.trim());
}

function isOpeningPunct(str: string): boolean {
  return /^[(\[{"'“‘]$/.test(str.trim());
}

function classifyDiffCategory(orig: string, rep: string): IssueCategory {
  if (isPunctOnly(orig) || isPunctOnly(rep)) return 'punctuation';
  const origWords = orig.trim().split(/\s+/);
  const repWords = rep.trim().split(/\s+/);
  if (origWords.length === 1 && repWords.length === 1) {
    if (orig.toLowerCase().replace(/['’]/g, '') === rep.toLowerCase().replace(/['’]/g, '')) {
      return 'punctuation';
    }
    return 'spelling';
  }
  if (origWords.length === 1 && repWords.length === 2) {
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
    const noSpaceBefore = /^[,.;:!?)\]}"”’]$/.test(t);
    const noSpaceAfter = isOpeningPunct(prev);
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
 * edits using bounded Unicode token-level LCS diffing.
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

  // Guard against wild neural hallucinations or oversized LCS matrix allocations
  if (
    b.length > a.length * 2.2 + 8 ||
    b.length < a.length * 0.35 - 4 ||
    (a.length + 1) * (b.length + 1) > MAX_LCS_CELLS
  ) {
    return [];
  }

  const m = a.length;
  const n = b.length;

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
  matches.push([m, n]);

  const issues: GrammarIssue[] = [];
  const usedSpans = new Set<string>();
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
        let localStart = delSlice[0].start;
        let localEnd = delSlice[delSlice.length - 1].end;
        replacementText = joinTokensNaturally(insSlice);
        if (insSlice.length === 0) {
          kind = 'remove';
          // Absorb one adjacent space on pure removal so we don't leave double spaces ("really  like")
          if (localEnd < originalText.length && originalText[localEnd] === ' ') {
            localEnd += 1;
          } else if (localStart > 0 && originalText[localStart - 1] === ' ') {
            localStart -= 1;
          }
        }
        span = { start: baseOffset + localStart, end: baseOffset + localEnd };
        problemText = originalText.slice(localStart, localEnd);
      } else {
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
          const noSpace = isOpeningPunct(insText);
          replacementText = noSpace ? `${insText}${anchor.value}` : `${insText} ${anchor.value}`;
        } else {
          prevA = matchA + 1;
          prevB = matchB + 1;
          continue;
        }
      }

      const spanKey = `${span.start}:${span.end}`;
      if (problemText !== replacementText && !usedSpans.has(spanKey)) {
        usedSpans.add(spanKey);
        const category = classifyDiffCategory(problemText, replacementText);
        const displayProblem = problemText.trim() || problemText;
        const label = kind === 'remove' ? `Remove "${displayProblem}"` : replacementText;
        const message =
          kind === 'remove'
            ? `${engineLabel}: remove unnecessary "${displayProblem}".`
            : `${engineLabel}: replace "${displayProblem}" with "${replacementText}" in sentence context.`;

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
            `Detected by ${engineLabel} using full sentence context: "${displayProblem}" → "${replacementText || '(remove)'}".`,
          ),
        });
      }
    }

    prevA = matchA + 1;
    prevB = matchB + 1;
  }

  return issues;
}
