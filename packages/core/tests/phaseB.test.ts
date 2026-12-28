import { describe, expect, it } from 'vitest';
import {
  computeBulkFix,
  computeGlueIndex,
  computeReadabilityStats,
  createDefaultVoiceDna,
  detectTone,
  detectWordEchoes,
  formatVoiceDnaConstraint,
  lookupOfflineDictionary,
  runAiSlopRules,
  updateVoiceDna,
} from '../src/index.js';

describe('Phase B: Offline Thesaurus, Anti-AI-Slop, Voice DNA & Tone/Craft Radar', () => {
  it('#17: looks up exact words and reverse synonyms offline with register tags', () => {
    const big = lookupOfflineDictionary('Big');
    expect(big).not.toBeNull();
    expect(big?.pos).toBe('adj');
    expect(big?.synonyms.some((s) => s.word === 'substantial' && s.register === 'formal')).toBe(
      true,
    );
    expect(big?.antonyms).toContain('small');

    // Reverse synonym lookup
    const sub = lookupOfflineDictionary('substantial');
    expect(sub).not.toBeNull();
    expect(sub?.synonyms.some((s) => s.word === 'big')).toBe(true);
  });

  it('#18: detects AI-slop clichés offline without auto-mutating in bulk fix, and learns local Voice DNA', () => {
    const draft =
      "In today's fast-paced world, let's delve into a rich tapestry and utilize a robust solution.";
    const issues = runAiSlopRules(draft, draft, new Set());
    expect(issues.length).toBeGreaterThanOrEqual(4);
    expect(issues.every((i) => i.category === 'style' && !i.safeForSpellingFix)).toBe(true);
    expect(computeBulkFix(draft, issues, 'spelling').applied).toHaveLength(0);

    // Capitalization preserved on sentence-start cliché
    const intro = issues.find((i) => i.ruleId === 'AiSlopFastPaced');
    expect(intro?.suggestions[0]?.replacementText).toBe('Today');

    // Local Voice DNA learns punchy contraction cadence
    let dna = createDefaultVoiceDna();
    dna = updateVoiceDna(
      dna,
      "We don't rent seats. It's fast, local, and clean. You'll ship faster every day.",
    );
    expect(dna.samplesAnalyzed).toBe(1);
    expect(dna.contractionRatio).toBeGreaterThan(0.6);
    const promptHint = formatVoiceDnaConstraint(dna);
    expect(promptHint).toContain('Voice DNA');
    expect(promptHint).toContain('contractions');
  });

  it('#19: detects local tone, word echoes, and glue/sticky-sentence index', () => {
    expect(detectTone('Urgent: the production deploy is a critical blocker before the deadline.')).toBe(
      'Urgent',
    );
    expect(detectTone('Thanks so much, appreciate the awesome update!')).toBe('Friendly');
    expect(detectTone('Just wanted to maybe check if that makes sense, sorry to bother.')).toBe(
      'Hedging',
    );
    expect(detectTone('Regarding the proposal, please find the attached report. Sincerely.')).toBe(
      'Formal',
    );

    const echoes = detectWordEchoes(
      'The architecture improves performance while the architecture also simplifies deployment for the architecture team.',
    );
    expect(echoes[0]?.word).toBe('architecture');
    expect(echoes[0]?.count).toBe(3);

    const glue = computeGlueIndex('This is the kind of thing that is going to be in the way of it.');
    expect(glue).toBeGreaterThan(50);

    const stats = computeReadabilityStats('Thanks so much for shipping this crisp update today!');
    expect(stats.tone).toBe('Friendly');
    expect(typeof stats.glueIndexPct).toBe('number');
  });
});
