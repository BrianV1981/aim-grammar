import { maskTechnicalSyntax, overlapsMaskedRange } from './masking.js';
import type { SnippetEntry, TextSpan } from './types.js';

export interface SnippetExpansionMatch {
  snippet: SnippetEntry;
  span: TextSpan;
  expandedText: string;
}

export const DEFAULT_SNIPPETS: readonly SnippetEntry[] = [
  {
    id: 'sig',
    trigger: '/sig',
    body: 'Best,\nSent cleanly with AIM Grammar',
    description: 'Quick email sign-off',
    enabled: false,
  },
  {
    id: 'date',
    trigger: '/today',
    body: '{{iso_date}}',
    description: "Insert today's ISO date (YYYY-MM-DD)",
    enabled: true,
  },
];

export function renderSnippetTemplate(
  body: string,
  context: { now?: Date; domain?: string } = {},
): string {
  const now = context.now ?? new Date();
  const isoDate = now.toISOString().slice(0, 10);
  const dateStr = now.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const timeStr = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return body
    .replaceAll('{{iso_date}}', isoDate)
    .replaceAll('{{date}}', dateStr)
    .replaceAll('{{time}}', timeStr)
    .replaceAll('{{domain}}', context.domain ?? '');
}

/**
 * Detects whether `prefix` (text before the cursor) is inside an unclosed fenced code block
 * (CommonMark ``` or ~~~) or an unclosed inline backtick span on the current line (#94 BUG-14).
 */
function isInsideUnclosedCodeContext(prefix: string): boolean {
  let openFenceChar: '`' | '~' | null = null;
  let openFenceLen = 0;
  const lines = prefix.split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^[ \t]{0,3}(`{3,}|~{3,})(.*)$/);
    if (!m) continue;
    const ch = m[1][0] as '`' | '~';
    const len = m[1].length;
    const rest = m[2];
    if (openFenceChar === null) {
      if (ch === '`' && rest.includes('`')) continue;
      openFenceChar = ch;
      openFenceLen = len;
    } else if (ch === openFenceChar && len >= openFenceLen && rest.trim() === '') {
      openFenceChar = null;
      openFenceLen = 0;
    }
  }
  if (openFenceChar !== null) return true;

  // Also guard an actively typed unclosed single-backtick inline code span on the current line
  const currentLine = lines[lines.length - 1] ?? '';
  const backticks = currentLine.match(/`/g);
  return Boolean(backticks && backticks.length % 2 === 1);
}

/**
 * Checks if the text immediately preceding `cursorPos` ends with an enabled slash/semicolon
 * snippet trigger (on a clean word boundary and outside masked technical code blocks).
 */
export function findSnippetExpansion(
  text: string,
  cursorPos: number,
  snippets: readonly SnippetEntry[],
  options: { syntaxMasking?: boolean; now?: Date; domain?: string } = {},
): SnippetExpansionMatch | null {
  if (cursorPos <= 1 || cursorPos > text.length) return null;
  const active = snippets.filter((s) => s.enabled && s.trigger.trim().length >= 2);
  if (active.length === 0) return null;

  const prefix = text.slice(0, cursorPos);
  const useMasking = options.syntaxMasking ?? true;
  if (useMasking && isInsideUnclosedCodeContext(prefix)) {
    return null;
  }
  const maskedRanges = useMasking ? maskTechnicalSyntax(text).maskedRanges : [];

  // Longest trigger wins
  const sorted = [...active].sort((a, b) => b.trigger.length - a.trigger.length);
  for (const snippet of sorted) {
    const trig = snippet.trigger.trim();
    if (!prefix.endsWith(trig)) continue;
    const start = cursorPos - trig.length;
    // Must be at start of text or preceded by whitespace / opening bracket
    if (start > 0 && !/[\s(\[{]/.test(text[start - 1])) {
      continue;
    }
    const span: TextSpan = { start, end: cursorPos };
    if (overlapsMaskedRange(span, maskedRanges)) {
      continue;
    }
    return {
      snippet,
      span,
      expandedText: renderSnippetTemplate(snippet.body, {
        now: options.now,
        domain: options.domain,
      }),
    };
  }
  return null;
}
