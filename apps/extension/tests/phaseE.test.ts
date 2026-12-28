import { describe, expect, it } from 'vitest';
import { filterObsidianIssues, findObsidianMaskedRanges } from '../../obsidian/src/maskObsidian.js';
import { analyzeDesktopDraft, applyDesktopBulkFix } from '../../desktop/src/hud.js';

describe('Phase E (#27/#28): Obsidian Masking & Desktop Hotkey HUD Core Integration', () => {
  it('#27: masks YAML frontmatter, [[wikilinks]], ![[embeds]], and #tags in Obsidian notes', () => {
    const note = [
      '---',
      'title: my_unspellchecked_slug',
      'tags: [aim-grammar]',
      '---',
      '',
      'Review [[ProjectRoadmap]] and ![[diagram.png]] under #project/aim-grammar today.',
    ].join('\n');

    const ranges = findObsidianMaskedRanges(note);
    expect(ranges.length).toBe(4);

    const wikiStart = note.indexOf('[[ProjectRoadmap]]');
    const tagStart = note.indexOf('#project/aim-grammar');
    const bodyStart = note.indexOf('today');

    const filtered = filterObsidianIssues(note, [
      { id: 'frontmatter', span: { start: 10, end: 22 } },
      { id: 'wiki', span: { start: wikiStart + 2, end: wikiStart + 10 } },
      { id: 'tag', span: { start: tagStart, end: tagStart + 8 } },
      { id: 'body', span: { start: bodyStart, end: bodyStart + 5 } },
    ]);

    expect(filtered.map((x) => x.id)).toEqual(['body']);
  });

  it('#28: Desktop Hotkey HUD analyzes drafts and applies safe bulk fixes 100% offline', () => {
    const draft = 'We should of shipped this faster then yesterday and utilize a robust solution.';
    const analysis = analyzeDesktopDraft(draft);
    expect(analysis.issues.length).toBeGreaterThanOrEqual(3);
    expect(analysis.stats.words).toBe(13);

    const fixed = applyDesktopBulkFix(draft, 'safe');
    expect(fixed.fixedText).toContain('should have');
    expect(fixed.fixedText).toContain('faster than');
  });
});
