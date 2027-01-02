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
  // HTML <code>...</code>, <pre>...</pre> blocks (including unclosed/partial multiline <pre>/<code> fragments) & HTML comments (#112)
  /<(?:code|pre)\b[^>]*>[\s\S]*?(?:<\/(?:code|pre)>|$)/gi,
  /^[\s\S]*?<\/(?:code|pre)>/gi,
  /<!--[\s\S]*?-->/g,
  // HTML entities (&nbsp;, &amp;, &#123;, &#x1F600;) (#112)
  /&(?:[A-Za-z][A-Za-z0-9]{1,12}|#\d{1,6}|#x[0-9A-Fa-f]{1,6});/g,
  // Template & printf placeholders (${user}, {{var}}, %s, %d, %.2f) (#112)
  /\$\{[A-Za-z0-9_.$[\]-]+\}/g,
  /\{\{[A-Za-z0-9_.-]+\}\}/g,
  /(?<=^|[\s([{"'])%(?:\d+\$)?[-+#0 ]*(?:\d+)?(?:\.\d+)?[diuoxXfFeEgGaAcspn%]\b/g,
  // Inline JSON object literals (e.g. {"name": "teh", "count": 3}) (#112)
  /\{\s*"[^"\n]{1,64}"\s*:\s*[^}\n]{1,400}\}/g,
  // Markdown link URLs: [label](https://...) -> mask only the (url) part so label prose still gets checked
  /(?<=\])\(https?:\/\/[^)\s]+\)/g,
  // Bare URLs & mailto: URIs (#112)
  /\b(?:https?:\/\/|mailto:)[^\s<>()]+/gi,
  // Bare domains & short links with optional path (www.example.org/teh-page, bit.ly/abc123, api.openai.com) (#112)
  /(?<=^|[\s([{"'])(?:www\.[a-z0-9-]+(?:\.[a-z0-9-]+)+|[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+\.(?:com|org|net|io|ai|dev|app|gov|edu|co|uk|us|me|gg|xyz|cloud|ly|sh|to|tv|cc|gl|de|fr|es|ca|au))(?:\/[^\s<>()"']*)?/gi,
  // Email addresses
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  // @handles and #hashtags (common on X, Slack, GitHub, Discord)
  /(?<=^|[\s([{"'])[@#][A-Za-z0-9_.-]{2,}/g,
  // Shell env assignments (e.g. PATH=$PATH:/usr/local/bin, NODE_ENV=production) (#112)
  /\b[A-Z_][A-Z0-9_]{1,}=\S+/g,
  // Home-relative Unix paths (~/Documents/notes.txt, ~/.bashrc), absolute Unix paths, UNC paths, Windows drive/relative paths, and relative paths with extension or brace glob (#112)
  /(?<=^|[\s([{"'])~\/[^\s"'<>|]+/g,
  /(?<=^|[\s([{"':=])(?:\/[A-Za-z0-9._-]+){2,}/g,
  /(?<=^|[\s([{"'])\\\\[A-Za-z0-9._-]+(?:\\[^\s"'<>|]+)+/g,
  /(?<=^|[\s([{"'])[A-Za-z]:\\[^\s"'<>|]+/g,
  /(?<=^|[\s([{"'])\.\.?\\[^\s"'<>|]+/g,
  /(?<=^|[\s([{"'])[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)+\.(?:[A-Za-z0-9]{1,8}|\{[A-Za-z0-9.,_-]+\})/g,
  // Colon-joined npm/CLI/namespace script identifiers (build:firefox, docker:compose, test:e2e) & splat pointers (*args, **kwargs) (#112)
  /(?<=^|[\s([{"'])[a-z][a-z0-9_-]*:[a-z][a-z0-9_:-]*\b/g,
  /(?<=^|[\s([{"'])\*{1,2}[a-z_][a-z0-9_]*\b/g,
  // Standalone dotfiles (.gitignore, .bashrc, .profile, .env) (#112)
  /(?<=^|[\s([{"'])\.[a-z][a-z0-9._-]{1,32}\b/g,
  // HTML / XML tags (<p class="foo">, <a href="...">, </p>, <br />) — strict syntax avoids math inequalities (a < b and c > d)
  /<\/[A-Za-z][A-Za-z0-9-]*\s*>|<[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z_:][A-Za-z0-9_.:-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?>/g,
  // Dotted code identifiers (3+ segments like os.path.join, process.env.PATH, or dotted method calls foo.bar()) (#112)
  /(?<=^|[\s([{"'])[a-z_][a-z0-9_]*(?:\.[a-zA-Z_][a-zA-Z0-9_]*){2,}\b/g,
  /(?<=^|[\s([{"'])[a-zA-Z_][a-zA-Z0-9_]*(?:\.[a-zA-Z_][a-zA-Z0-9_]*)+\([^)\n]*\)/g,
  // UUIDs and hex commit hashes (7-64 hex chars with >=1 digit and >=1 a-f letter, e.g. 21f49ea) (#112)
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
  /\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,64}\b/gi,
  // Mixed alphanumeric identifiers (flights DL123, fiscal years FY2026, dosing q6h/q12h, SHA256, EC2, A1C, 401k) (#112)
  /\b(?:[A-Z]{1,6}\d+[A-Za-z0-9-]*|q\d{1,2}[hd]|k8s|i18n|l10n|a11y|b2b|b2c|p2p|p2w|f2p|e2ee|mv3|wsl2|401k|1099[a-z]?|[A-Za-z]{1,4}\d{2,}[A-Za-z0-9]*)\b/g,
  // Dotted abbreviations & initials (U.S.C., A.D., B.C., P.O., M.D., Ph.D., A.I.M.'s, J. R. R.) (#112)
  /\bPh\.D\.(?:'s)?/g,
  /(?<=^|[\s([{"'])(?:[A-Z]\.\s+){1,4}[A-Z]\.(?=\s+[A-Z])/g,
  /\b(?:[A-Za-z]\.){2,}(?:'s|s)?(?=$|[\s,;:!?)}\]"])/g,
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
  // Scientific, clinical & throughput per-unit ratios (e.g., 290.22 g/mol, 5 mg/kg, 4.2 mmol/L, 100 IU/mL, 60 km/h, 8450 w/s, 112 tok/s) (#141)
  /\b(?:\d+(?:[.,]\d+)?\s*)?(?:[µμu]?g|mg|kg|ng|pg|mmol|[µμu]mol|nmol|pmol|mol|mEq|IU|kcal|cal|mL|ml|dL|dl|L|cm|mm|km|m|ft|lb|oz|Hz|kHz|MHz|GHz|GB|MB|KB|GiB|MiB|KiB|B|tok|req|w)\/(?:mol|mmol|[µμu]mol|L|mL|ml|dL|dl|kg|g|mg|m2|m\^2|min|hr|h|s|sec|day|wk|yr)\b/g,
  // Numeric values with compact technical units (e.g., 0.4s, 44px, 500gb, 120ms, 5mL, 10mg)
  /\b\d+(?:\.\d+)?(?:ms|us|ns|s|kb|mb|gb|tb|px|rem|em|vh|vw|hz|khz|mhz|ghz|fps|ml|mg|mcg|kg|km|cm|mm|oz|lb|lbs|psi|gpm|mph|kph)\b/gi,
  // Standalone filenames with common code/archive/doc/media extensions (e.g., server.py, archive.tar.gz, report.docx) (#112)
  /(?<=^|[\s([{"'])[A-Za-z0-9_*?-]+(?:\.[A-Za-z0-9_*?-]+)*\.(?:tar\.gz|tgz|gz|bz2|xz|docx|xlsx|pptx|rtf|js|ts|tsx|jsx|mjs|cjs|py|md|json|jsonc|yaml|yml|toml|html|css|scss|sh|ps1|cmd|bat|rs|go|sql|db|sqlite|txt|csv|log|xml|svg|png|jpg|jpeg|webp|gif|pdf|zip|xpi|vsix|deb|exe|msi|dmg|wasm|onnx|php|env|lock|ini|cfg|conf)\b/gi,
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
