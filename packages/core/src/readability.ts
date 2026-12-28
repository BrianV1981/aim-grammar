export type ToneLabel =
  | 'Direct'
  | 'Friendly'
  | 'Formal'
  | 'Urgent'
  | 'Blunt'
  | 'Hedging'
  | 'Neutral';

export type CadenceLabel = 'Natural Human' | 'Balanced' | 'Uniform / AI-Like' | 'Short Draft';

export interface WordEcho {
  word: string;
  count: number;
}

export interface BurstinessMetrics {
  burstinessScore: number;
  sentenceLengthStdDev: number;
  cadenceLabel: CadenceLabel;
}

export interface ReadabilityStats {
  words: number;
  characters: number;
  sentences: number;
  readingTimeLabel: string;
  gradeLevel: number;
  clarityLabel: 'Crisp' | 'Clear' | 'Dense' | 'Complex';
  passiveVoiceCount: number;
  tone: ToneLabel;
  glueIndexPct: number;
  wordEchoes: WordEcho[];
  burstinessScore: number;
  sentenceLengthStdDev: number;
  cadenceLabel: CadenceLabel;
}

function countSyllablesInWord(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

const PASSIVE_VOICE_RE =
  /\b(am|is|are|was|were|be|been|being)\s+(?:[a-z]+ly\s+)?([a-z]{3,}(?:ed|en)|built|done|made|run|sent|seen|shown|taken|written|given|found|kept|left|put|set|told|known)\b/gi;

const GLUE_WORDS = new Set([
  'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i', 'it', 'for', 'not', 'on',
  'with', 'he', 'as', 'you', 'do', 'at', 'this', 'but', 'his', 'by', 'from', 'they', 'we',
  'say', 'her', 'she', 'or', 'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their',
  'what', 'so', 'up', 'out', 'if', 'about', 'who', 'get', 'which', 'go', 'me', 'when',
  'just', 'into', 'your', 'some', 'could', 'them', 'than', 'then', 'now', 'only', 'also',
  'very', 'was', 'were', 'is', 'are', 'been', 'being', 'has', 'had',
]);

const ECHO_STOPWORDS = new Set([
  ...GLUE_WORDS,
  'can', 'may', 'might', 'should', 'must', 'like', 'more', 'most', 'very', 'really',
  'here', 'where', 'how', 'why', 'our', 'their', 'these', 'those', 'such', 'each',
]);

const URGENT_RE =
  /\b(asap|urgent|immediately|right away|deadline|critical|blocker|emergency|by end of day|eod|overdue)\b/gi;
const FRIENDLY_RE =
  /\b(thanks|thank you|appreciate|awesome|great|glad|happy|excited|hope you|cheers|warmly|welcome|love)\b/gi;
const HEDGING_RE =
  /\b(just wanted to|maybe|perhaps|might be wrong|sorry to bother|sort of|kind of|hopefully|i guess|probably|possibly|if that makes sense)\b/gi;
const FORMAL_RE =
  /\b(regarding|furthermore|therefore|consequently|pursuant|please find|sincerely|regards|respectfully|hereby|accordingly)\b/gi;
const BLUNT_RE =
  /\b(wrong|broken|unacceptable|terrible|ridiculous|stop|never|fail|failed|useless|completely wrong|no excuse)\b/gi;

export function detectTone(text: string): ToneLabel {
  const trimmed = text.trim();
  if (trimmed.length < 10) return 'Neutral';

  const urgentHits = (trimmed.match(URGENT_RE) ?? []).length;
  const friendlyHits = (trimmed.match(FRIENDLY_RE) ?? []).length + (trimmed.match(/!/g) ?? []).length * 0.5;
  const hedgingHits = (trimmed.match(HEDGING_RE) ?? []).length;
  const formalHits = (trimmed.match(FORMAL_RE) ?? []).length;
  const bluntHits = (trimmed.match(BLUNT_RE) ?? []).length;

  const scores: Array<[ToneLabel, number]> = [
    ['Urgent', urgentHits * 1.4],
    ['Blunt', bluntHits * 1.3],
    ['Hedging', hedgingHits * 1.25],
    ['Formal', formalHits * 1.2],
    ['Friendly', friendlyHits * 1.0],
  ];
  scores.sort((a, b) => b[1] - a[1]);

  if (scores[0][1] >= 1) {
    return scores[0][0];
  }

  const words = trimmed.match(/[A-Za-z']+/g) ?? [];
  const sentences = trimmed.split(/[.!?\n]+/).filter((s) => s.trim().length > 0);
  const avgLen = words.length / Math.max(1, sentences.length);
  if (avgLen <= 14 && words.length >= 6) {
    return 'Direct';
  }
  return 'Neutral';
}

export function detectWordEchoes(text: string, windowWords = 25): WordEcho[] {
  const tokens = (text.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter(
    (w) => !ECHO_STOPWORDS.has(w),
  );
  const lastSeen = new Map<string, number>();
  const echoCounts = new Map<string, number>();

  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i];
    const prev = lastSeen.get(w);
    if (prev !== undefined && i - prev <= windowWords) {
      echoCounts.set(w, (echoCounts.get(w) ?? 1) + 1);
    }
    lastSeen.set(w, i);
  }

  return Array.from(echoCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word, count]) => ({ word, count }));
}

export function computeGlueIndex(text: string): number {
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  if (words.length === 0) return 0;
  let glue = 0;
  for (const w of words) {
    if (GLUE_WORDS.has(w)) glue++;
  }
  return Math.round((glue / words.length) * 100);
}

export function computeBurstiness(text: string): BurstinessMetrics {
  const sentences = text
    .trim()
    .split(/[.!?\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length < 3) {
    return {
      burstinessScore: 72,
      sentenceLengthStdDev: 0,
      cadenceLabel: 'Short Draft',
    };
  }

  const lengths = sentences.map((s) => (s.match(/[A-Za-z0-9']+/g) ?? []).length).filter((n) => n > 0);
  if (lengths.length < 3) {
    return {
      burstinessScore: 72,
      sentenceLengthStdDev: 0,
      cadenceLabel: 'Short Draft',
    };
  }

  const mean = lengths.reduce((sum, n) => sum + n, 0) / lengths.length;
  const variance = lengths.reduce((sum, n) => sum + (n - mean) ** 2, 0) / lengths.length;
  const stdDev = Math.sqrt(variance);
  const cv = stdDev / Math.max(1, mean);

  // Measure opening-word diversity (AI drafts often repeat "This...", "The...", "Furthermore...")
  const openers = sentences
    .map((s) => (s.match(/[A-Za-z]+/)?.[0] ?? '').toLowerCase())
    .filter(Boolean);
  const openerDiversity = openers.length > 0 ? new Set(openers).size / openers.length : 1;

  // Coefficient of variation ~0.05-0.15 => robotic uniformity; ~0.45-0.75 => natural human burstiness
  const rawScore = cv * 125 + (openerDiversity - 0.6) * 28;
  const burstinessScore = Math.max(0, Math.min(100, Math.round(rawScore)));
  const sentenceLengthStdDev = Math.round(stdDev * 10) / 10;

  const cadenceLabel: CadenceLabel =
    burstinessScore >= 62
      ? 'Natural Human'
      : burstinessScore >= 36
        ? 'Balanced'
        : 'Uniform / AI-Like';

  return {
    burstinessScore,
    sentenceLengthStdDev,
    cadenceLabel,
  };
}

export function computeReadabilityStats(text: string): ReadabilityStats {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      words: 0,
      characters: 0,
      sentences: 0,
      readingTimeLabel: '0s',
      gradeLevel: 0,
      clarityLabel: 'Crisp',
      passiveVoiceCount: 0,
      tone: 'Neutral',
      glueIndexPct: 0,
      wordEchoes: [],
      burstinessScore: 72,
      sentenceLengthStdDev: 0,
      cadenceLabel: 'Short Draft',
    };
  }

  const wordMatches = trimmed.match(/[A-Za-z0-9]+(?:'[A-Za-z]+)*/g) ?? [];
  const words = wordMatches.length;
  const characters = trimmed.length;
  const sentenceParts = trimmed
    .split(/[.!?\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const sentences = Math.max(1, sentenceParts.length);

  let syllables = 0;
  for (const w of wordMatches) {
    syllables += countSyllablesInWord(w);
  }

  // Flesch-Kincaid Grade Level
  const rawGrade =
    words > 0 ? 0.39 * (words / sentences) + 11.8 * (syllables / words) - 15.59 : 0;
  const gradeLevel = Math.max(1, Math.min(16, Math.round(rawGrade * 10) / 10));

  const clarityLabel: ReadabilityStats['clarityLabel'] =
    gradeLevel <= 8 ? 'Crisp' : gradeLevel <= 11 ? 'Clear' : gradeLevel <= 14 ? 'Dense' : 'Complex';

  const seconds = Math.max(1, Math.round((words / 238) * 60));
  const readingTimeLabel =
    seconds < 60 ? `${seconds}s read` : `${Math.round(seconds / 60)}m read`;

  const passiveMatches = trimmed.match(PASSIVE_VOICE_RE) ?? [];
  const burstiness = computeBurstiness(trimmed);

  return {
    words,
    characters,
    sentences,
    readingTimeLabel,
    gradeLevel,
    clarityLabel,
    passiveVoiceCount: passiveMatches.length,
    tone: detectTone(trimmed),
    glueIndexPct: computeGlueIndex(trimmed),
    wordEchoes: detectWordEchoes(trimmed),
    ...burstiness,
  };
}
