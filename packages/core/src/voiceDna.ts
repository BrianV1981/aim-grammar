import { computeBurstiness } from './readability.js';
import type { VoiceDnaProfile } from './types.js';

export function createDefaultVoiceDna(): VoiceDnaProfile {
  return {
    samplesAnalyzed: 0,
    avgSentenceWords: 14,
    contractionRatio: 0.65,
    exclamationRate: 0.08,
    formalityScore: 0.45,
    burstinessScore: 72,
    styleTag: 'Balanced & Human',
  };
}

const CONTRACTION_RE =
  /\b(?:don't|doesn't|didn't|can't|won't|wouldn't|shouldn't|couldn't|isn't|aren't|wasn't|weren't|i'm|you're|we're|they're|it's|that's|there's|let's|i've|we've|they've|i'll|we'll)\b/gi;
const EXPANDED_RE =
  /\b(?:do not|does not|did not|cannot|will not|would not|should not|could not|is not|are not|was not|were not|i am|you are|we are|they are|it is|that is|there is)\b/gi;

function deriveStyleTag(dna: Omit<VoiceDnaProfile, 'styleTag'>): string {
  if (dna.avgSentenceWords <= 11 && dna.contractionRatio >= 0.55) {
    return 'Punchy & Conversational';
  }
  if (dna.avgSentenceWords <= 12) {
    return 'Crisp & Direct';
  }
  if (dna.formalityScore >= 0.7 && dna.contractionRatio < 0.35) {
    return 'Formal & Structured';
  }
  if (dna.contractionRatio >= 0.65) {
    return 'Warm & Natural';
  }
  return 'Balanced & Human';
}

/**
 * Incrementally updates the user's 100% local Voice DNA stylometric fingerprint using
 * an exponential moving average (never stores raw draft text).
 */
export function updateVoiceDna(current: VoiceDnaProfile, sampleText: string): VoiceDnaProfile {
  const trimmed = sampleText.trim();
  const words = trimmed.match(/[A-Za-z0-9']+/g) ?? [];
  if (words.length < 8) return current;

  const sentences = trimmed
    .split(/[.!?\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const sentCount = Math.max(1, sentences.length);
  const sampleAvgLen = Math.max(4, Math.min(40, words.length / sentCount));

  const contractions = (trimmed.match(CONTRACTION_RE) ?? []).length;
  const expanded = (trimmed.match(EXPANDED_RE) ?? []).length;
  const sampleContraction =
    contractions + expanded > 0 ? contractions / (contractions + expanded) : current.contractionRatio;

  const exclamations = (trimmed.match(/!/g) ?? []).length;
  const sampleExcl = Math.min(1, exclamations / sentCount);

  const sampleFormality = Math.max(
    0,
    Math.min(1, 0.5 + (sampleAvgLen - 14) * 0.025 - (sampleContraction - 0.5) * 0.45 - sampleExcl * 0.25),
  );

  const alpha = current.samplesAnalyzed < 5 ? 0.35 : 0.12;
  const blend = (prev: number, next: number) =>
    Math.round((prev * (1 - alpha) + next * alpha) * 100) / 100;

  const burstiness = computeBurstiness(trimmed);
  const prevBurstiness = typeof current.burstinessScore === 'number' ? current.burstinessScore : 72;
  const nextBurstiness =
    sentCount >= 3
      ? Math.round(prevBurstiness * (1 - alpha) + burstiness.burstinessScore * alpha)
      : prevBurstiness;

  const nextBase = {
    samplesAnalyzed: current.samplesAnalyzed + 1,
    avgSentenceWords: Math.round((current.avgSentenceWords * (1 - alpha) + sampleAvgLen * alpha) * 10) / 10,
    contractionRatio: blend(current.contractionRatio, sampleContraction),
    exclamationRate: blend(current.exclamationRate, sampleExcl),
    formalityScore: blend(current.formalityScore, sampleFormality),
    burstinessScore: nextBurstiness,
  };

  return {
    ...nextBase,
    styleTag: deriveStyleTag(nextBase),
  };
}

/**
 * Formats a compact, zero-PII 2-line Voice DNA prompt constraint for AI rewrites so
 * rewrites preserve the writer's natural cadence instead of sounding like generic AI.
 */
export function formatVoiceDnaConstraint(dna?: VoiceDnaProfile | null): string {
  if (!dna || dna.samplesAnalyzed < 1) {
    return 'Avoid generic AI clichés ("delve", "tapestry", "seamlessly", "testament to", "landscape"). Keep natural human phrasing.';
  }
  const contractionHint =
    dna.contractionRatio >= 0.55
      ? 'Keep natural contractions (e.g. "don\'t", "it\'s").'
      : dna.contractionRatio <= 0.25
        ? 'Prefer uncontracted forms (e.g. "do not", "it is").'
        : 'Match the writer\'s existing contraction style.';
  const lengthHint =
    dna.avgSentenceWords <= 12
      ? 'Keep sentences punchy and concise (~10–13 words).'
      : dna.avgSentenceWords >= 20
        ? 'Preserve the writer\'s fuller sentence rhythm where clear.'
        : `Target natural ~${Math.round(dna.avgSentenceWords)}-word sentence cadence.`;

  const cadenceHint =
    (dna.burstinessScore ?? 72) >= 55
      ? 'Preserve varied human sentence rhythm (mix short and longer sentences).'
      : 'Keep phrasing natural without flattening rhythm.';

  return `Voice DNA (${dna.styleTag}): ${contractionHint} ${lengthHint} ${cadenceHint} Strictly avoid AI clichés ("delve", "tapestry", "seamlessly", "testament to").`;
}
