import type { IssueSuggestion } from './types.js';

// QWERTY keyboard coordinates (row, col) for fat-finger distance calculation
const QWERTY_COORDS: Record<string, [number, number]> = {
  '1': [0, 0], '2': [0, 1], '3': [0, 2], '4': [0, 3], '5': [0, 4],
  '6': [0, 5], '7': [0, 6], '8': [0, 7], '9': [0, 8], '0': [0, 9],
  q: [1, 0.2], w: [1, 1.2], e: [1, 2.2], r: [1, 3.2], t: [1, 4.2],
  y: [1, 5.2], u: [1, 6.2], i: [1, 7.2], o: [1, 8.2], p: [1, 9.2],
  a: [2, 0.5], s: [2, 1.5], d: [2, 2.5], f: [2, 3.5], g: [2, 4.5],
  h: [2, 5.5], j: [2, 6.5], k: [2, 7.5], l: [2, 8.5], ';': [2, 9.5], "'": [2, 10.5],
  z: [3, 1.0], x: [3, 2.0], c: [3, 3.0], v: [3, 4.0], b: [3, 5.0],
  n: [3, 6.0], m: [3, 7.0], ',': [3, 8.0], '.': [3, 9.0], '/': [3, 10.0],
};

// High-frequency everyday English words to break ties over obscure dictionary entries (e.g. "ideas" over "ode's")
const COMMON_WORDS = new Set([
  'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i', 'it', 'for', 'not', 'on', 'with',
  'he', 'as', 'you', 'do', 'at', 'this', 'but', 'his', 'by', 'from', 'they', 'we', 'say', 'her',
  'she', 'or', 'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their', 'what', 'so', 'up',
  'out', 'if', 'about', 'who', 'get', 'which', 'go', 'me', 'when', 'make', 'can', 'like', 'time',
  'no', 'just', 'him', 'know', 'take', 'people', 'into', 'year', 'your', 'good', 'some', 'could',
  'them', 'see', 'other', 'than', 'then', 'now', 'look', 'only', 'come', 'its', 'over', 'think',
  'also', 'back', 'after', 'use', 'two', 'how', 'our', 'work', 'first', 'well', 'way', 'even',
  'new', 'want', 'because', 'any', 'these', 'give', 'day', 'most', 'us', 'should', 'need', 'needs',
  'proper', 'learning', 'learn', 'words', 'word', 'correct', 'misspellings', 'grammar', 'sentence',
  'context', 'ideas', 'idea', 'recommendation', 'interesting', 'separating', 'separate', 'complaints',
  'deactivate', 'install', 'plugin', 'extension', 'browser', 'writing', 'written', 'mistakes', 'mistake',
  'works', 'working', 'really', 'actually', 'probably', 'definitely', 'different', 'important', 'better',
  'through', 'thought', 'though', 'something', 'anything', 'everything', 'nothing', 'someone', 'everyone',
  'already', 'always', 'never', 'still', 'again', 'before', 'between', 'without', 'around', 'another',
  'because', 'while', 'where', 'might', 'must', 'does', 'doing', 'done', 'being', 'been', 'having',
  'making', 'using', 'getting', 'going', 'trying', 'building', 'starting', 'helping', 'checking',
]);

export function qwertyDistance(a: string, b: string): number {
  const ca = QWERTY_COORDS[a.toLowerCase()];
  const cb = QWERTY_COORDS[b.toLowerCase()];
  if (!ca || !cb) return 2.5;
  return Math.hypot(ca[0] - cb[0], ca[1] - cb[1]);
}

/**
 * Weighted Damerau-Levenshtein distance that treats adjacent letter swaps (e.g., "ar"<->"ra"
 * in "leraning"->"learning", "dl"<->"ld" in "shoudl"->"should") as low-cost single slips,
 * and weights QWERTY-adjacent substitutions cheaper than distant keys.
 */
export function keyboardWeightedDistance(source: string, target: string): number {
  const a = source.toLowerCase();
  const b = target.toLowerCase();
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const charA = a[i - 1];
      const charB = b[j - 1];

      let subCost = 0;
      if (charA !== charB) {
        const keyDist = qwertyDistance(charA, charB);
        subCost = keyDist <= 1.45 ? 0.55 : 1.0;
      }

      // Deleting an accidental fat-fingered extra key adjacent to a neighbor in the word is cheap
      let delCost = 1.0;
      const prevNeighbor = i > 1 ? a[i - 2] : '';
      const nextNeighbor = i < m ? a[i] : '';
      if (
        (prevNeighbor && (prevNeighbor === charA || qwertyDistance(charA, prevNeighbor) <= 1.45)) ||
        (nextNeighbor && (nextNeighbor === charA || qwertyDistance(charA, nextNeighbor) <= 1.45))
      ) {
        delCost = 0.55;
      }

      dp[i][j] = Math.min(
        dp[i - 1][j] + delCost,
        dp[i][j - 1] + 0.95,
        dp[i - 1][j - 1] + subCost,
      );

      // Adjacent transposition (Damerau): "leraning" -> "learning", "shoudl" -> "should"
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 0.5);
      }
    }
  }

  return dp[m][n];
}

export interface RerankContext {
  prevWord?: string;
  nextWord?: string;
}

export function extractNeighborWords(text: string, start: number, end: number): RerankContext {
  const before = text.slice(Math.max(0, start - 32), start);
  const after = text.slice(end, Math.min(text.length, end + 32));
  const prevMatch = before.match(/([A-Za-z']+)[^A-Za-z']*$/);
  const nextMatch = after.match(/^[^A-Za-z']*([A-Za-z']+)/);
  return {
    prevWord: prevMatch?.[1]?.toLowerCase(),
    nextWord: nextMatch?.[1]?.toLowerCase(),
  };
}

/**
 * Reranks spelling suggestions using QWERTY keyboard physics, adjacent-transposition awareness,
 * apostrophe sanity, word frequency, and immediate neighbor context.
 */
export function rerankSpellingSuggestions(
  problemText: string,
  suggestions: IssueSuggestion[],
  context: RerankContext = {},
): IssueSuggestion[] {
  if (suggestions.length <= 1) return suggestions;

  const typedHasApostrophe = problemText.includes("'");
  const typedLower = problemText.toLowerCase();

  const scored = suggestions.map((sug, originalIndex) => {
    const candidate = sug.replacementText;
    const candLower = candidate.toLowerCase();

    let score = keyboardWeightedDistance(problemText, candidate);

    // Preserve a gentle bias toward Harper's original order when distances tie
    score += originalIndex * 0.08;

    // Heavily penalize unsolicited possessive/contraction apostrophes ("oideas" -> "ode's")
    if (!typedHasApostrophe && candidate.includes("'")) {
      score += 2.2;
    }

    // Common English vocabulary boost
    if (COMMON_WORDS.has(candLower)) {
      score -= 0.45;
    }

    // Exact same length + same letter multiset (pure anagram/transposition like "leraning" -> "learning")
    if (
      candLower.length === typedLower.length &&
      candLower.split('').sort().join('') === typedLower.split('').sort().join('')
    ) {
      score -= 0.65;
    }

    // Immediate context clues
    if (context.prevWord) {
      // After plural determiners ("these", "other", "many", "some", "all", "several") prefer plural nouns over "'s"
      if (
        ['other', 'these', 'those', 'many', 'several', 'few', 'some', 'all'].includes(
          context.prevWord,
        ) &&
        candLower.endsWith('s') &&
        !candidate.includes("'")
      ) {
        score -= 0.3;
      }

      // After "of" / "for" / "about" / "by", gerund "-ing" words are very common
      if (['of', 'for', 'about', 'by', 'without'].includes(context.prevWord) && candLower.endsWith('ing')) {
        score -= 0.15;
      }
    }

    // Preposition "of" between noun and determiner ("context opf the")
    if (candLower === 'of' && context.nextWord && ['the', 'a', 'an', 'my', 'your', 'our', 'their', 'this', 'that'].includes(context.nextWord)) {
      score -= 0.9;
    }

    return { sug, score };
  });

  scored.sort((a, b) => a.score - b.score);
  return scored.map((s) => s.sug);
}

export function matchLeadingCapitalization(source: string, replacement: string): string {
  if (!source || !replacement) return replacement;
  const first = source[0];
  if (first >= 'A' && first <= 'Z') {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}
