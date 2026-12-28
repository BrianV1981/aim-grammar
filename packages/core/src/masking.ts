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
  // snake_case or camelCase code identifiers (e.g., getElementById, user_profile_id)
  /\b[a-z]+[A-Z][A-Za-z0-9]*\b/g,
  /\b[A-Za-z0-9]+_[A-Za-z0-9_]+\b/g,
];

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
