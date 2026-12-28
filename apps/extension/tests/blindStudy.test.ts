// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createBlindPack,
  renderScorecardMarkdown,
  scoreBlindRatings,
  wilsonInterval95,
} from '../../../benchmarks/blind-study/run-blind-study.mjs';

const REPO_ROOT = resolve(process.cwd(), '../..');

describe('#52: Blind Human A/B Preference Study Harness & Wilson 95% CI', () => {
  it('ships 40 balanced real-world drafts across all 5 categories with zero empty entries', () => {
    const raw = JSON.parse(
      readFileSync(join(REPO_ROOT, 'benchmarks/blind-study/drafts.json'), 'utf8'),
    ) as { drafts: Array<{ id: string; category: string; text: string }> };

    expect(raw.drafts).toHaveLength(40);
    const counts = new Map<string, number>();
    for (const d of raw.drafts) {
      expect(d.text.trim().length).toBeGreaterThan(40);
      counts.set(d.category, (counts.get(d.category) ?? 0) + 1);
    }
    expect(counts.get('work_email')).toBe(8);
    expect(counts.get('github_pr')).toBe(8);
    expect(counts.get('x_reddit')).toBe(8);
    expect(counts.get('tech_doc')).toBe(8);
    expect(counts.get('casual_note')).toBe(8);
  });

  it('deterministically blinds candidate labels, unblinds ratings accurately, and computes valid Wilson 95% CIs', () => {
    const sampleCaptures = [
      {
        id: 'd1',
        category: 'work_email',
        original: 'orig 1',
        outputs: { aim: 'aim-1', comp_a: 'comp-a-1', comp_b: 'comp-b-1' },
      },
      {
        id: 'd2',
        category: 'github_pr',
        original: 'orig 2',
        outputs: { aim: 'aim-2', comp_a: 'comp-a-2', comp_b: 'comp-b-2' },
      },
    ];

    const pack1 = createBlindPack(sampleCaptures, 42);
    const pack2 = createBlindPack(sampleCaptures, 42);
    expect(pack1.blindingKey).toEqual(pack2.blindingKey);

    // Rate whichever anonymized label maps to `aim` without relying on fixed order
    for (const row of pack1.blindSheet) {
      const map = pack1.blindingKey[row.id];
      const aimLabel = Object.entries(map).find(([, v]) => v === 'aim')![0];
      row.ratings.grammarAccuracyWinner = aimLabel;
      row.ratings.preservedVoiceWinner = aimLabel;
      row.ratings.sendAsIsLabels = [aimLabel];
    }

    const scorecard = scoreBlindRatings(pack1.blindSheet, pack1.blindingKey);
    expect(scorecard.evaluatedDrafts).toBe(2);
    const aimRow = scorecard.vendors.find((v) => v.vendor === 'aim');
    expect(aimRow).toBeDefined();
    expect(aimRow!.grammarAccuracy.wins).toBe(2);
    expect(aimRow!.grammarAccuracy.rate).toBe(100);
    expect(aimRow!.preservedVoice.wins).toBe(2);
    expect(aimRow!.sendAsIs.count).toBe(2);

    const ci = wilsonInterval95(30, 40);
    expect(ci.rate).toBe(75);
    expect(ci.low).toBeGreaterThan(58);
    expect(ci.high).toBeLessThan(88);

    const md = renderScorecardMarkdown(scorecard);
    expect(md).toContain('Blind Human A/B Scorecard');
    expect(md).toContain('aim');
  });
});
