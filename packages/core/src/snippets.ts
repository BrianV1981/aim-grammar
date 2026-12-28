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
  const maskedRanges =
    (options.syntaxMasking ?? true) ? maskTechnicalSyntax(text).maskedRanges : [];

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
