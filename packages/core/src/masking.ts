import type { TextSpan } from './types.js';

export interface MaskResult {
  maskedText: string;
  maskedRanges: TextSpan[];
}

const MASK_PATTERNS: RegExp[] = [
  // Fenced code blocks: ```...``` or ~~~...~~~
  /```[\s\S]*?```/g,
  /~~~[\s\S]*?~~~/g,
  // Inline code: `...`
  /`[^`\n]+`/g,
  // Markdown link URLs: [label](https://...) -> mask only the (url) part so label prose still gets checked
  /(?<=\])\(https?:\/\/[^)\s]+\)/g,
  // Bare URLs
  /\bhttps?:\/\/[^\s<>()]+/g,
  // Email addresses
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  // @handles and #hashtags (common on X, Slack, GitHub, Discord)
  /(?<=^|[\s([{"'])[@#][A-Za-z0-9_.-]{2,}/g,
  // Absolute Unix paths (/usr/local/bin) and relative paths with extension (src/utils/file.ts)
  /(?<=^|[\s([{"'])(?:\/[A-Za-z0-9._-]+){2,}/g,
  /(?<=^|[\s([{"'])[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)+\.[A-Za-z0-9]{1,8}\b/g,
  // snake_case, camelCase, or PascalCase code identifiers (e.g., getElementById, user_profile_id, ShadowRoot)
  /\b[a-z]+[A-Z][A-Za-z0-9]*\b/g,
  /\b[A-Z][a-z0-9]+[A-Z][A-Za-z0-9]*\b/g,
  /\b[A-Za-z0-9]+_[A-Za-z0-9_]+\b/g,
  // Semantic version strings (e.g., v1.3, v1.4.0, v2.0.1-beta)
  /\bv\d+(?:\.\d+)+(?:-[A-Za-z0-9.]+)?\b/gi,
  // Keyboard hotkey chords (e.g., Ctrl+Z, Alt+Shift+H, Cmd+K)
  /\b(?:Ctrl|Cmd|Command|Alt|Opt|Option|Shift|Meta|Super)(?:\+[A-Za-z0-9]+)+\b/g,
];

const COMMON_UPPERCASE_ENGLISH_WORDS = new Set([
  'AM', 'AN', 'AS', 'AT', 'BE', 'BY', 'DO', 'GO', 'HE', 'IF', 'IN', 'IS', 'IT',
  'ME', 'MY', 'NO', 'OF', 'ON', 'OR', 'SO', 'TO', 'UP', 'US', 'WE',
  'ALL', 'AND', 'ARE', 'BUT', 'CAN', 'DID', 'FOR', 'GET', 'GOT', 'HAD', 'HAS',
  'HER', 'HIM', 'HIS', 'HOW', 'ITS', 'LET', 'MAY', 'NEW', 'NOT', 'NOW', 'OFF',
  'OLD', 'ONE', 'OUR', 'OUT', 'OWN', 'PUT', 'RUN', 'SAY', 'SEE', 'SHE', 'THE',
  'TOO', 'TRY', 'TWO', 'USE', 'WAS', 'WAY', 'WHO', 'WHY', 'YES', 'YET', 'YOU',
  'ALSO', 'BACK', 'BEEN', 'BOTH', 'CALL', 'COME', 'DONE', 'DOWN', 'EACH', 'EVEN',
  'FIND', 'FROM', 'GIVE', 'GOOD', 'HAVE', 'HERE', 'INTO', 'JUST', 'KEEP', 'KNOW',
  'LAST', 'LIKE', 'LONG', 'LOOK', 'MAKE', 'MANY', 'MORE', 'MOST', 'MUCH', 'MUST',
  'NEED', 'NEXT', 'ONLY', 'OVER', 'PART', 'SAME', 'SOME', 'STOP', 'SUCH', 'TAKE',
  'TELL', 'THAN', 'THAT', 'THEM', 'THEN', 'THEY', 'THIS', 'TIME', 'VERY', 'WAIT',
  'WANT', 'WELL', 'WERE', 'WHAT', 'WHEN', 'WILL', 'WITH', 'WORK', 'YOUR',
]);

function collectProtectedAcronymRanges(text: string): TextSpan[] {
  const ranges: TextSpan[] = [];
  // Detect isolated 2-6 character ALL-CAPS technical/work acronyms (e.g. SSO, LGTM, BYOK, SOW, SLA)
  // while skipping shouted ALL-CAPS prose runs (3+ consecutive uppercase words) and common English words.
  const re = /\b[A-Z]{2,6}\b/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const token = match[0];
    if (COMMON_UPPERCASE_ENGLISH_WORDS.has(token)) continue;
    const before = text.slice(Math.max(0, match.index - 24), match.index);
    const after = text.slice(match.index + token.length, match.index + token.length + 24);
    const prevCaps = /\b[A-Z]{2,}\s+[A-Z]{2,}\s+$/.test(before);
    const nextCaps = /^\s+[A-Z]{2,}\s+[A-Z]{2,}\b/.test(after);
    const flankedCaps = /\b[A-Z]{2,}\s+$/.test(before) && /^\s+[A-Z]{2,}\b/.test(after);
    if (prevCaps || nextCaps || flankedCaps) continue;
    ranges.push({ start: match.index, end: match.index + token.length });
  }
  return ranges;
}

function mergeRanges(ranges: TextSpan[]): TextSpan[] {
  if (ranges.length <= 1) return ranges;
  const sorted = [...ranges].sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: TextSpan[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = sorted[i];
    if (curr.start <= prev.end) {
      prev.end = Math.max(prev.end, curr.end);
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

/**
 * Replaces code blocks, inline code, URLs, emails, handles, file paths, and code identifiers
 * with exact-length spaces (preserving newlines and UTF-16 indices 1:1)
 * so linters and AI passes never mangle technical syntax.
 */
export function maskTechnicalSyntax(text: string): MaskResult {
  const rawRanges: TextSpan[] = [];

  for (const pattern of MASK_PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      if (match[0].length === 0) {
        pattern.lastIndex++;
        continue;
      }
      rawRanges.push({
        start: match.index,
        end: match.index + match[0].length,
      });
    }
  }
  rawRanges.push(...collectProtectedAcronymRanges(text));

  const maskedRanges = mergeRanges(rawRanges);
  if (maskedRanges.length === 0) {
    return { maskedText: text, maskedRanges: [] };
  }

  let out = '';
  let cursor = 0;
  for (const range of maskedRanges) {
    out += text.slice(cursor, range.start);
    const segment = text.slice(range.start, range.end);
    out += segment.replace(/[^\n]/g, ' ');
    cursor = range.end;
  }
  out += text.slice(cursor);

  return { maskedText: out, maskedRanges };
}

export function overlapsMaskedRange(span: TextSpan, maskedRanges: TextSpan[]): boolean {
  for (const range of maskedRanges) {
    if (span.start < range.end && span.end > range.start) {
      return true;
    }
  }
  return false;
}
