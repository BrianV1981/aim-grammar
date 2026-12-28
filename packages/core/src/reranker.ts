import {
  STANDARD_CONTRACTIONS,
  extractContextWindow,
  getUnigramBonus,
  scoreContextualCandidate,
  type ContextWindow,
} from './contextualLm.js';
import type { IssueSuggestion } from './types.js';

export { extractContextWindow };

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

export function qwertyDistance(a: string, b: string): number {
  const ca = QWERTY_COORDS[a.toLowerCase()];
  const cb = QWERTY_COORDS[b.toLowerCase()];
  if (!ca || !cb) return 2.5;
  return Math.hypot(ca[0] - cb[0], ca[1] - cb[1]);
}

/**
 * Weighted Damerau-Levenshtein distance calibrated to real QWERTY typing physics:
 * - Restoring a dropped double letter ("seing"->"seeing", "setings"->"settings",
 *   "acount"->"account", "isue"->"issue") is discounted (0.42).
 * - Restoring a dropped apostrophe in an exact contraction ("doesnt"->"doesn't") is 0.25.
 * - Deleting an accidental repeated key ("wizaard"->"wizard") is 0.45.
 * - Deleting an immediately adjacent same-row fat-finger key ("opf"->"of", "oideas"->"ideas")
 *   is 0.50; diagonal deletion ("seing"->"sing") costs 0.68 so it never beats dropped doubles.
 * - Adjacent letter transpositions ("accuont"->"account", "leraning"->"learning") cost 0.48.
 */
export function keyboardWeightedDistance(source: string, target: string): number {
  const a = source.toLowerCase();
  const b = target.toLowerCase();
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  const isExactDroppedApostrophe = !a.includes("'") && b.includes("'") && b.replace(/'/g, '') === a;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const charA = a[i - 1];
      const charB = b[j - 1];

      let subCost = 0;
      if (charA !== charB) {
        const keyDist = qwertyDistance(charA, charB);
        subCost = keyDist <= 1.15 ? 0.52 : keyDist <= 1.45 ? 0.62 : 1.0;
      }

      // Deleting an extra fat-fingered key in source
      let delCost = 1.0;
      const prevA = i > 1 ? a[i - 2] : '';
      const nextA = i < m ? a[i] : '';
      if ((prevA && prevA === charA) || (nextA && nextA === charA)) {
        delCost = 0.45;
      } else {
        const dPrev = prevA ? qwertyDistance(charA, prevA) : 9;
        const dNext = nextA ? qwertyDistance(charA, nextA) : 9;
        const minNeighborDist = Math.min(dPrev, dNext);
        if (minNeighborDist <= 1.15) {
          delCost = 0.5;
        } else if (minNeighborDist <= 1.45) {
          delCost = 0.68;
        }
      }

      // Inserting a missing letter into source
      let insCost = 0.95;
      const prevB = j > 1 ? b[j - 2] : '';
      const nextB = j < n ? b[j] : '';
      if (charB === "'" && isExactDroppedApostrophe) {
        insCost = 0.25;
      } else if ((prevB && prevB === charB) || (nextB && nextB === charB)) {
        // Dropped double letter (e->ee, t->tt, s->ss, c->cc, l->ll, p->pp, r->rr, o->oo)
        insCost = 0.42;
      }

      dp[i][j] = Math.min(
        dp[i - 1][j] + delCost,
        dp[i][j - 1] + insCost,
        dp[i - 1][j - 1] + subCost,
      );

      // Adjacent transposition (Damerau): "accuont" -> "account", "leraning" -> "learning", "shoudl" -> "should"
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 0.48);
      }
    }
  }

  return dp[m][n];
}

export type RerankContext = ContextWindow;

export function extractNeighborWords(text: string, start: number, end: number): ContextWindow {
  return extractContextWindow(text, start, end);
}

/**
 * Computes the combined Gboard-style candidate score (lower = better) combining QWERTY
 * physics, contraction sanity, Zipf unigram frequency, and 4-token contextual n-gram LM.
 */
export function scoreSpellingCandidate(
  problemText: string,
  candidate: string,
  context: ContextWindow = {},
  originalIndex = 0,
): number {
  const typedHasApostrophe = problemText.includes("'");
  const typedLower = problemText.toLowerCase();
  const candLower = candidate.toLowerCase();

  let score = keyboardWeightedDistance(problemText, candidate);

  // Preserve a gentle bias toward Harper's original order when scores tie
  score += originalIndex * 0.06;

  // Contraction vs. unsolicited possessive handling
  if (!typedHasApostrophe && candidate.includes("'")) {
    const stripped = candLower.replace(/'/g, '');
    if (STANDARD_CONTRACTIONS.has(candLower) && stripped === typedLower) {
      // Exact dropped-apostrophe contraction ("doesnt" -> "doesn't", "wasnt" -> "wasn't", "youre" -> "you're")
      score -= 0.78;
    } else if (
      STANDARD_CONTRACTIONS.has(candLower) &&
      keyboardWeightedDistance(typedLower, stripped) <= 0.65
    ) {
      // Minor slip in a standard contraction
      score -= 0.2;
    } else {
      // Heavily penalize unsolicited possessive apostrophes ("oideas" -> "ode's", "mesage" -> "mesa's")
      score += 2.2;
    }
  }

  // Tiered Zipf English word-frequency prior
  score += getUnigramBonus(candLower);

  // Exact same length + same letter multiset (pure transposition like "leraning" -> "learning", "probelm" -> "problem")
  if (
    candLower.length === typedLower.length &&
    !candLower.includes(' ') &&
    candLower.split('').sort().join('') === typedLower.split('').sort().join('')
  ) {
    score -= 0.65;
  }

  // 4-token contextual bigram/trigram + morphological frame scorer
  score += scoreContextualCandidate(candLower, context, typedLower);

  return score;
}

/**
 * Reranks spelling suggestions using QWERTY keyboard physics, dropped-double weighting,
 * contraction awareness, tiered word frequency, and 4-token contextual n-gram LM.
 */
export function rerankSpellingSuggestions(
  problemText: string,
  suggestions: IssueSuggestion[],
  context: ContextWindow = {},
): IssueSuggestion[] {
  if (suggestions.length <= 1) return suggestions;

  const scored = suggestions.map((sug, originalIndex) => ({
    sug,
    score: scoreSpellingCandidate(problemText, sug.replacementText, context, originalIndex),
  }));

  scored.sort((a, b) => a.score - b.score);
  return scored.map((s) => s.sug);
}

/**
 * Resolves collisions when Harper emits BOTH `SplitWords` (e.g. "adress" -> "a dress",
 * "mesage" -> "me sage", "bettr" -> "bet tr") and `SpellCheck` (e.g. "address", "message",
 * "better") on the exact same token span. Uses the contextual LM + keyboard distance so
 * real idioms ("alot" -> "a lot", "beable" -> "be able") still split while single-word
 * typos never get mangled into nonsense two-word fragments.
 */
export function shouldPreferSpellCheckOverSplit(
  problemText: string,
  spellCandidate: string,
  splitCandidate: string,
  context: ContextWindow = {},
): boolean {
  const spellScore = scoreSpellingCandidate(problemText, spellCandidate, context, 0);
  // Base cost for inserting a missing space is 0.55 + contextual LM score of the split phrase
  const splitEditDist =
    splitCandidate.replace(/\s+/g, '').toLowerCase() === problemText.toLowerCase()
      ? 0.55
      : keyboardWeightedDistance(problemText, splitCandidate);
  const splitScore = splitEditDist + scoreContextualCandidate(splitCandidate, context, problemText);
  return spellScore < splitScore;
}

export function matchLeadingCapitalization(source: string, replacement: string): string {
  if (!source || !replacement) return replacement;
  const first = source[0];
  if (first >= 'A' && first <= 'Z') {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}
