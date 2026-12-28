import { describe, expect, it } from 'vitest';
import { computeReadabilityStats } from '../src/readability.js';

describe('computeReadabilityStats', () => {
  it('computes word count, grade level, clarity label, reading time, and passive voice offline', () => {
    const simple = computeReadabilityStats('We built a free tool. It runs fast and teaches grammar.');
    expect(simple.words).toBe(11);
    expect(simple.sentences).toBe(2);
    expect(simple.clarityLabel).toBe('Crisp');
    expect(simple.passiveVoiceCount).toBe(0);

    const dense = computeReadabilityStats(
      'The comprehensive architectural implementation was meticulously constructed to facilitate deterministic linguistic verification across heterogeneous computational environments.',
    );
    expect(dense.gradeLevel).toBeGreaterThan(12);
    expect(dense.passiveVoiceCount).toBe(1);
    expect(['Dense', 'Complex']).toContain(dense.clarityLabel);
  });

  it('handles empty text gracefully', () => {
    const empty = computeReadabilityStats('   ');
    expect(empty.words).toBe(0);
    expect(empty.gradeLevel).toBe(0);
  });
});
