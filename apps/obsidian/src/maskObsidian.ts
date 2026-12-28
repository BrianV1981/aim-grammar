import type { TextSpan } from '@aim-grammar/core';

/**
 * Computes masked ranges unique to Obsidian Markdown notes (YAML frontmatter,
 * `[[wikilinks]]`, `![[embeds]]`, and `#nested/tags`) so grammar checks never corrupt vault syntax.
 */
export function findObsidianMaskedRanges(markdown: string): TextSpan[] {
  const ranges: TextSpan[] = [];

  // 1. Leading YAML frontmatter block
  if (markdown.startsWith('---\n') || markdown.startsWith('---\r\n')) {
    const closeIdx = markdown.indexOf('\n---', 3);
    if (closeIdx !== -1) {
      const end = closeIdx + 4;
      ranges.push({ start: 0, end });
    }
  }

  // 2. [[Wikilinks]] and ![[Embeds]]
  const wikiRe = /!?\[\[[^\]]+\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = wikiRe.exec(markdown)) !== null) {
    ranges.push({ start: m.index, end: m.index + m[0].length });
  }

  // 3. Obsidian #tags (e.g. #project/aim-grammar)
  const tagRe = /(?:^|[\s(])(#[A-Za-z][A-Za-z0-9_/-]*)/g;
  while ((m = tagRe.exec(markdown)) !== null) {
    const start = m.index + m[0].lastIndexOf('#');
    ranges.push({ start, end: start + m[1].length });
  }

  return ranges;
}

export function filterObsidianIssues<T extends { span: TextSpan }>(
  markdown: string,
  issues: T[],
): T[] {
  const ranges = findObsidianMaskedRanges(markdown);
  if (ranges.length === 0) return issues;
  return issues.filter(
    (issue) => !ranges.some((r) => issue.span.start < r.end && issue.span.end > r.start),
  );
}
