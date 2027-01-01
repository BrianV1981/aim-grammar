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
  // Bare domain / host names (e.g. api.openai.com, docs.github.com, example.org)
  /(?<=^|[\s([{"'])[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+\.(?:com|org|net|io|ai|dev|app|gov|edu|co|uk|us|me|gg|xyz|cloud)\b/gi,
  // Email addresses
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  // @handles and #hashtags (common on X, Slack, GitHub, Discord)
  /(?<=^|[\s([{"'])[@#][A-Za-z0-9_.-]{2,}/g,
  // Absolute Unix paths (/usr/local/bin), Windows drive paths (C:\Users\name\file.txt), and relative paths with extension or brace glob (src/utils/file.ts, src/index.{ts,test.ts})
  /(?<=^|[\s([{"'])(?:\/[A-Za-z0-9._-]+){2,}/g,
  /(?<=^|[\s([{"'])[A-Za-z]:\\[^\s"'<>|]+/g,
  /(?<=^|[\s([{"'])[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)+\.(?:[A-Za-z0-9]{1,8}|\{[A-Za-z0-9.,_-]+\})/g,
  // HTML / XML tags (<p class="foo">, <a href="...">, </p>, <br />) — strict syntax avoids math inequalities (a < b and c > d)
  /<\/[A-Za-z][A-Za-z0-9-]*\s*>|<[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z_:][A-Za-z0-9_.:-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?>/g,
  // snake_case, camelCase, PascalCase, or AcronymPascalCase code identifiers
  // (e.g., getElementById, user_profile_id, ShadowRoot, CSVEditor, JSONParser, URLSearchParams;
  // requires >=3 leading capitals before lowercase so 2-cap Shift-hold typos like WEe/TRhe/SDo/DSo still heal)
  /\b[a-z]+[A-Z][A-Za-z0-9]*\b/g,
  /\b[A-Z][a-z0-9]+[A-Z][A-Za-z0-9]*\b/g,
  /\b[A-Z]{2,}[A-Z][a-z][A-Za-z0-9]*\b/g,
  /\b[A-Za-z0-9]+_[A-Za-z0-9_]+\b/g,
  // CLI double-dash flags (e.g., --save-baseline, --core-dist, --limit)
  /(?<=^|[\s([{"'])--[a-zA-Z][a-zA-Z0-9-]*/g,
  // Semantic & single-number version strings (e.g., v1, v2, v1.3, v1.4.0, v2.0.1-beta)
  /\bv\d+(?:\.\d+)*(?:-[A-Za-z0-9.]+)?\b/gi,
  // Decade plurals (e.g., '80s, '90s, 80's, 1990's) so apostrophe-number spans never leave a naked "s"
  /(?<=^|[\s([{"'])(?:'\d{2}s|\d{2,4}'s)\b/g,
  // Oversized unbroken tokens (base64 blobs, long hashes, JWTs, 512+ non-space chars) — prevents WASM capacity overflow (#100)
  /[^\s]{512,}/g,
  // Numeric values with compact technical units (e.g., 0.4s, 44px, 500gb, 120ms)
  /\b\d+(?:\.\d+)?(?:ms|us|ns|s|kb|mb|gb|tb|px|rem|em|vh|vw|hz|khz|mhz|ghz|fps)\b/gi,
  // Standalone filenames with common code/media extensions (e.g., server.py, app.config.json, photo.png)
  /(?<=^|[\s([{"'])[A-Za-z0-9_*?-]+(?:\.[A-Za-z0-9_*?-]+)*\.(?:js|ts|tsx|jsx|mjs|cjs|py|md|json|yaml|yml|toml|html|css|scss|sh|ps1|cmd|bat|rs|go|sql|db|sqlite|txt|csv|log|xml|svg|png|jpg|jpeg|webp|gif|pdf|zip|xpi|vsix|deb|exe|msi|dmg|wasm|onnx|php)\b/g,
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

// 2-letter uppercase fat-finger typos that should NOT be shielded as acronyms (e.g. "IU would" -> "I would")
const EXCLUDED_TYPO_CAPS = new Set(['IU']);

function collectProtectedAcronymRanges(text: string): TextSpan[] {
  const ranges: TextSpan[] = [];
  // Detect isolated 2-6 character ALL-CAPS technical/work acronyms (including possessives/plurals
  // like CRM's, APIs, FM's so masking never strands a bare "s" that Harper corrects to "so")
  // while skipping shouted ALL-CAPS prose runs (3+ consecutive uppercase words) and common English words.
  const re = /\b([A-Z]{2,6})(?:'s|s)?\b/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const baseToken = match[1];
    const fullToken = match[0];
    if (COMMON_UPPERCASE_ENGLISH_WORDS.has(baseToken) || EXCLUDED_TYPO_CAPS.has(baseToken)) continue;
    const before = text.slice(Math.max(0, match.index - 24), match.index);
    const after = text.slice(match.index + fullToken.length, match.index + fullToken.length + 24);
    const prevCaps = /\b[A-Z]{2,}\s+[A-Z]{2,}\s+$/.test(before);
    const nextCaps = /^\s+[A-Z]{2,}\s+[A-Z]{2,}\b/.test(after);
    const flankedCaps = /\b[A-Z]{2,}\s+$/.test(before) && /^\s+[A-Z]{2,}\b/.test(after);
    if (prevCaps || nextCaps || flankedCaps) continue;
    ranges.push({ start: match.index, end: match.index + fullToken.length });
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
