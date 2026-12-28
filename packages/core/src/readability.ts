export interface ReadabilityStats {
  words: number;
  characters: number;
  sentences: number;
  readingTimeLabel: string;
  gradeLevel: number;
  clarityLabel: 'Crisp' | 'Clear' | 'Dense' | 'Complex';
  passiveVoiceCount: number;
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

  return {
    words,
    characters,
    sentences,
    readingTimeLabel,
    gradeLevel,
    clarityLabel,
    passiveVoiceCount: passiveMatches.length,
  };
}
