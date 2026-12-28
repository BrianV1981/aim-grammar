import { describe, expect, it } from 'vitest';
import { computeBurstiness, computeReadabilityStats } from '../src/readability.js';
import { createDefaultVoiceDna, formatVoiceDnaConstraint, updateVoiceDna } from '../src/voiceDna.js';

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

  it('#59: flags overly uniform AI-like cadence and rewards natural human burstiness in readability & Voice DNA', () => {
    const uniformAi =
      'The system processes local requests quickly every single time for users. ' +
      'The engine validates written content accurately every single day for teams. ' +
      'The platform protects private drafts reliably every single hour for writers. ' +
      'The software delivers consistent formatting cleanly every single week for groups.';
    const uniformStats = computeReadabilityStats(uniformAi);
    expect(uniformStats.cadenceLabel).toBe('Uniform / AI-Like');
    expect(uniformStats.burstinessScore).toBeLessThan(36);
    expect(uniformStats.sentenceLengthStdDev).toBeLessThan(1.5);

    const naturalHuman =
      'Zero paywalls. ' +
      'When you paste a rough draft from Slack or a late-night pull request, the local engine catches typos in milliseconds without ever touching a cloud server. ' +
      'Why rent a seat? ' +
      'Own your writing stack and keep every weird quirk of your real voice intact.';
    const humanStats = computeReadabilityStats(naturalHuman);
    expect(humanStats.cadenceLabel).toBe('Natural Human');
    expect(humanStats.burstinessScore).toBeGreaterThanOrEqual(62);
    expect(humanStats.sentenceLengthStdDev).toBeGreaterThan(6);

    const direct = computeBurstiness(naturalHuman);
    expect(direct.burstinessScore).toBe(humanStats.burstinessScore);

    let dna = createDefaultVoiceDna();
    dna = updateVoiceDna(dna, naturalHuman);
    expect(dna.samplesAnalyzed).toBe(1);
    expect(dna.burstinessScore).toBeGreaterThanOrEqual(60);
    expect(formatVoiceDnaConstraint(dna)).toContain('rhythm');
  });
});
