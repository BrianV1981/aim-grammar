import {
  CORE_TWO_CHAR_ENGLISH_WORDS,
  STANDARD_CONTRACTIONS,
  extractContextWindow,
  getHighFrequencyLexiconWords,
  getUnigramBonus,
  getWordFrequencyRank,
  getWordFrequencyTier,
  scoreContextualCandidate,
  type ContextWindow,
} from './contextualLm.js';
import type { GrammarIssue, IssueSuggestion, TextSpan } from './types.js';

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
// Reusable scratch rows for zero-allocation Damerau-Levenshtein DP on words up to 63 chars
const DP_MAX_FAST = 64;
const dpRow0 = new Float64Array(DP_MAX_FAST);
const dpRow1 = new Float64Array(DP_MAX_FAST);
const dpRow2 = new Float64Array(DP_MAX_FAST);

export function keyboardWeightedDistance(source: string, target: string): number {
  const a = source.toLowerCase();
  const b = target.toLowerCase();
  const m = a.length;
  const n = b.length;

  const isExactDroppedApostrophe = !a.includes("'") && b.includes("'") && b.replace(/'/g, '') === a;
  const isStandardContraction = !a.includes("'") && STANDARD_CONTRACTIONS.has(b);

  if (n < DP_MAX_FAST) {
    let prev2 = dpRow0;
    let prev1 = dpRow1;
    let curr = dpRow2;
    for (let j = 0; j <= n; j++) prev1[j] = j;

    for (let i = 1; i <= m; i++) {
      curr[0] = i;
      const charA = a[i - 1];
      const prevA = i > 1 ? a[i - 2] : '';
      const nextA = i < m ? a[i] : '';

      let delCost = 1.0;
      if ((prevA && prevA === charA) || (nextA && nextA === charA)) {
        delCost = 0.45;
      } else {
        const dPrev = prevA ? qwertyDistance(charA, prevA) : 9;
        const dNext = nextA ? qwertyDistance(charA, nextA) : 9;
        const minNeighborDist = dPrev < dNext ? dPrev : dNext;
        if (minNeighborDist <= 1.15) delCost = 0.5;
        else if (minNeighborDist <= 1.45) delCost = 0.68;
      }

      for (let j = 1; j <= n; j++) {
        const charB = b[j - 1];
        let subCost = 0;
        if (charA !== charB) {
          const keyDist = qwertyDistance(charA, charB);
          subCost = keyDist <= 1.15 ? 0.52 : keyDist <= 1.45 ? 0.62 : 1.0;
        }

        let insCost = 0.95;
        const prevB = j > 1 ? b[j - 2] : '';
        const nextB = j < n ? b[j] : '';
        if (charB === "'" && (isExactDroppedApostrophe || isStandardContraction)) {
          insCost = 0.25;
        } else if ((prevB && prevB === charB) || (nextB && nextB === charB)) {
          insCost = 0.42;
        }

        const delVal = prev1[j] + delCost;
        const insVal = curr[j - 1] + insCost;
        const subVal = prev1[j - 1] + subCost;
        let best = delVal < insVal ? delVal : insVal;
        if (subVal < best) best = subVal;

        if (i > 1 && j > 1 && charA === b[j - 2] && prevA === charB) {
          const transVal = prev2[j - 2] + 0.48;
          if (transVal < best) best = transVal;
        }
        curr[j] = best;
      }
      const tmp = prev2;
      prev2 = prev1;
      prev1 = curr;
      curr = tmp;
    }
    return prev1[n];
  }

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
        subCost = keyDist <= 1.15 ? 0.52 : keyDist <= 1.45 ? 0.62 : 1.0;
      }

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

      let insCost = 0.95;
      const prevB = j > 1 ? b[j - 2] : '';
      const nextB = j < n ? b[j] : '';
      if (charB === "'" && (isExactDroppedApostrophe || isStandardContraction)) {
        insCost = 0.25;
      } else if ((prevB && prevB === charB) || (nextB && nextB === charB)) {
        insCost = 0.42;
      }

      dp[i][j] = Math.min(
        dp[i - 1][j] + delCost,
        dp[i][j - 1] + insCost,
        dp[i - 1][j - 1] + subCost,
      );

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
  if (
    source.length > 1 &&
    source === source.toUpperCase() &&
    source !== source.toLowerCase() &&
    !/^I'(?:m|ve|ll|d)$/i.test(replacement)
  ) {
    return replacement.toUpperCase();
  }
  const first = source[0];
  if (first >= 'A' && first <= 'Z') {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

// Lazy length-indexed high-frequency English lexicon (~3,650 top unigrams + contractions)
// for O(1)-bucket candidate augmentation (recovers dropped-vowel / 1-edit words like "trned" -> "turned").
const TWO_CHAR_TIER1_LEXICON = [
  'am', 'it', 'in', 'is', 'to', 'of', 'on', 'or', 'at', 'as', 'an',
  'be', 'by', 'do', 'go', 'he', 'if', 'me', 'my', 'no', 'so', 'up', 'us', 'we',
];

let lexiconByLength: Map<number, string[]> | null = null;
function getLexiconByLength(): Map<number, string[]> {
  if (!lexiconByLength) {
    lexiconByLength = new Map<number, string[]>();
    lexiconByLength.set(2, [...TWO_CHAR_TIER1_LEXICON]);
    for (const word of getHighFrequencyLexiconWords()) {
      if (word.length < 3 || word.includes(' ')) continue;
      const bucket = lexiconByLength.get(word.length);
      if (bucket) bucket.push(word);
      else lexiconByLength.set(word.length, [word]);
    }
  }
  return lexiconByLength;
}

function sharesStartingCharacterOrTransposition(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a[0] === b[0]) return true;
  // Adjacent first-two transposition (e.g. "htat" -> "that", "ot" -> "to")
  if (a.length >= 2 && b.length >= 2 && a[0] === b[1] && a[1] === b[0]) return true;
  // Dropped initial vowel / extra fat-finger prefix key (including 3-char -> 2-char like "oit" -> "it")
  if (a.length >= 2 && b.length >= 2 && (a.slice(1) === b || b.slice(1) === a)) return true;
  return false;
}

// Curated 2-character dropped-letter / adjacent-key recovery map (Wave 1): recovers top-frequency
// English targets that Harper otherwise ranks behind acronyms or unrelated words (e.g. "nd" -> "and",
// "th"/"te" -> "the", "ot" -> "to"/"it", "fr" -> "for", "yu" -> "you", "cn" -> "can").
export const TWO_CHAR_DROP_TARGETS: Readonly<Record<string, readonly string[]>> = {
  nd: ['and'],
  th: ['the'],
  te: ['the'],
  ot: ['to', 'it'],
  fr: ['for'],
  yu: ['you'],
  cn: ['can'],
  bt: ['but'],
  ws: ['was'],
  hs: ['has'],
  hd: ['had'],
  nt: ['not'],
  wi: ['with'],
  wh: ['who', 'why'],
  sh: ['she'],
  si: ['is'],
  fo: ['of'],
};

// High-frequency mobile thumb-typing & transposition slips that Harper omits or ranks behind
// unrelated dictionary words (e.g. "tej" -> "the" instead of "tea", "iot" -> "it", "maked" -> "made").
export const CURATED_THUMB_TYPO_TARGETS: Readonly<Record<string, readonly string[]>> = {
  iot: ['it'],
  tej: ['the'],
  miniscule: ['minuscule'],
  ingeneous: ['ingenious'],
  tje: ['the'],
  tge: ['the'],
  teh: ['the'],
  hte: ['the'],
  yhe: ['the'],
  taht: ['that'],
  htat: ['that'],
  thsi: ['this'],
  tihs: ['this'],
  adn: ['and'],
  nad: ['and'],
  yuo: ['you'],
  oyu: ['you'],
  wiht: ['with'],
  wtih: ['with'],
  woudl: ['would'],
  shoudl: ['should'],
  coudl: ['could'],
  gonan: ['gonna'],
  becuase: ['because'],
  beacuse: ['because'],
  recieve: ['receive'],
  seperate: ['separate'],
  maked: ['made'],
  // #114 high-frequency real English typos mis-ranked or missed by default Harper
  collegue: ['colleague'],
  collegues: ['colleagues'],
  fourty: ['forty'],
  potatos: ['potatoes'],
  tomatos: ['tomatoes'],
  tounge: ['tongue'],
  wich: ['which'],
  mattt: ['mat'],
  accidently: ['accidentally'],
  foward: ['forward'],
  flickerd: ['flickered'],
  cryed: ['cried'],
  tryed: ['tried'],
  moniter: ['monitor'],
  moniters: ['monitors'],
  chaised: ['chased'],
  strawberrys: ['strawberries'],
  blueberrys: ['blueberries'],
  rember: ['remember'],
  remembr: ['remember'],
  greatfull: ['grateful'],
  definately: ['definitely'],
  happend: ['happened'],
  tommorow: ['tomorrow'],
  tomorow: ['tomorrow'],
  adress: ['address'],
  wierd: ['weird'],
  untill: ['until'],
  occured: ['occurred'],
  neccessary: ['necessary'],
  accomodate: ['accommodate'],
  goverment: ['government'],
  enviroment: ['environment'],
  independant: ['independent'],
  maintenence: ['maintenance'],
  maintainance: ['maintenance'],
  priviledge: ['privilege'],
  sucessful: ['successful'],
  thier: ['their'],
  probly: ['probably'],
  definetly: ['definitely'],
  extreamly: ['extremely'],
  embaressed: ['embarrassed'],
};

/**
 * Augments Harper's spelling suggestions with close high-frequency English words
 * (e.g. dropped-vowel words like "trned" -> "turned", "thnk" -> "think", "shld" -> "should"),
 * curated mobile thumb-typos ("tej" -> "the", "gonan" -> "gonna"),
 * and top 2-char dropped-letter targets ("nd" -> "and", "th" -> "the", "fr" -> "for")
 * that Harper's bounded candidate generator occasionally omits.
 */
export function augmentSpellingCandidates(
  problemText: string,
  existingSuggestions: IssueSuggestion[],
  maxAdded = 4,
  extraWords?: readonly string[],
): IssueSuggestion[] {
  const clean = problemText.trim();
  if (!/^[A-Za-z']{2,18}$/.test(clean)) return existingSuggestions;

  const lower = clean.toLowerCase();
  const seen = new Set(existingSuggestions.map((s) => s.replacementText.toLowerCase()));

  if (lower.length === 2) {
    const curated = Object.hasOwn(TWO_CHAR_DROP_TARGETS, lower)
      ? TWO_CHAR_DROP_TARGETS[lower]
      : undefined;
    if (!curated) return existingSuggestions;
    const curatedSet = new Set(curated);
    // Normalize casing of any existing matching suggestion (e.g. Harper's "The" for lowercase "th" -> "the")
    const augmented = existingSuggestions.map((s) => {
      if (s.kind === 'replace' && curatedSet.has(s.replacementText.toLowerCase())) {
        const cased = matchLeadingCapitalization(clean, s.replacementText.toLowerCase());
        return { ...s, replacementText: cased, label: cased };
      }
      return s;
    });
    for (const target of curated) {
      if (seen.has(target)) continue;
      const cased = matchLeadingCapitalization(clean, target);
      augmented.unshift({ kind: 'replace', replacementText: cased, label: cased });
      seen.add(target);
    }
    return augmented;
  }

  const augmented = [...existingSuggestions];

  // Inject curated thumb-typing targets (e.g. "tej" -> "the", "maked" -> "made")
  const curatedThumb = Object.hasOwn(CURATED_THUMB_TYPO_TARGETS, lower)
    ? CURATED_THUMB_TYPO_TARGETS[lower]
    : undefined;
  if (curatedThumb) {
    for (const target of curatedThumb) {
      if (seen.has(target)) continue;
      const cased = matchLeadingCapitalization(clean, target);
      augmented.unshift({ kind: 'replace', replacementText: cased, label: cased });
      seen.add(target);
    }
  }

  const extras: Array<{ word: string; canonical?: string; dist: number }> = [];
  const addedLower = new Set<string>();
  const byLen = getLexiconByLength();

  for (let len = Math.max(2, lower.length - 1); len <= lower.length + 2; len++) {
    if (len === 2 && lower.length !== 3) continue;
    const bucket = byLen.get(len);
    if (!bucket) continue;
    for (const candidate of bucket) {
      if (candidate === lower || seen.has(candidate) || addedLower.has(candidate)) continue;
      if (!sharesStartingCharacterOrTransposition(lower, candidate)) continue;
      const compareTarget = STANDARD_CONTRACTIONS.has(candidate)
        ? candidate.replace(/'/g, '')
        : candidate;
      const dist = keyboardWeightedDistance(lower, compareTarget);
      if (dist <= 1.12) {
        extras.push({ word: candidate, dist });
        addedLower.add(candidate);
      }
    }
  }

  if (extraWords && extraWords.length > 0) {
    const minExtraLen = Math.max(5, lower.length - 1);
    const maxExtraLen = lower.length + 2;
    for (const rawWord of extraWords) {
      const trimmed = rawWord.trim();
      const candLower = trimmed.toLowerCase();
      if (
        candLower.length < minExtraLen ||
        candLower.length > maxExtraLen ||
        candLower === lower ||
        seen.has(candLower) ||
        addedLower.has(candLower) ||
        !/^[a-z]+$/.test(candLower)
      ) {
        continue;
      }
      if (!sharesStartingCharacterOrTransposition(lower, candLower)) continue;
      const dist = keyboardWeightedDistance(lower, candLower);
      if (dist <= 1.12) {
        const canonical = /[A-Z]/.test(trimmed) ? trimmed : undefined;
        extras.push({ word: candLower, canonical, dist });
        addedLower.add(candLower);
      }
    }
  }

  if (extras.length === 0) return augmented;
  extras.sort((a, b) => a.dist - b.dist || getUnigramBonus(a.word) - getUnigramBonus(b.word));

  for (const item of extras.slice(0, maxAdded)) {
    const cased = item.canonical ?? matchLeadingCapitalization(clean, item.word);
    augmented.push({ kind: 'replace', replacementText: cased, label: cased });
  }
  return augmented;
}

export interface IterativeSpellingItem {
  span: TextSpan;
  problemText: string;
  suggestions: IssueSuggestion[];
}

export interface IterativeSpellingSolution {
  suggestions: IssueSuggestion[];
  topScore: number;
  scoreGap: number;
  contextDelta: number;
  highConfidence: boolean;
  safeForBulk: boolean;
}

interface AnchorEdit {
  start: number;
  end: number;
  replacement: string;
}

function buildWorkingTextWithProjection(
  originalText: string,
  anchors: AnchorEdit[],
): { workingText: string; projectSpan: (span: TextSpan) => TextSpan } {
  if (anchors.length === 0) {
    return { workingText: originalText, projectSpan: (s) => s };
  }
  const sorted = [...anchors].sort((a, b) => a.start - b.start);
  const nonOverlapping: AnchorEdit[] = [];
  for (const a of sorted) {
    const prev = nonOverlapping[nonOverlapping.length - 1];
    if (prev && a.start < prev.end) continue;
    nonOverlapping.push(a);
  }

  let workingText = '';
  let cursor = 0;
  for (const a of nonOverlapping) {
    workingText += originalText.slice(cursor, a.start) + a.replacement;
    cursor = a.end;
  }
  workingText += originalText.slice(cursor);

  const projectPos = (pos: number): number => {
    let shift = 0;
    for (const a of nonOverlapping) {
      if (pos >= a.end) {
        shift += a.replacement.length - (a.end - a.start);
      } else if (pos > a.start) {
        return a.start + shift;
      } else {
        break;
      }
    }
    return pos + shift;
  };

  return {
    workingText,
    projectSpan: (span: TextSpan) => ({
      start: projectPos(span.start),
      end: projectPos(span.end),
    }),
  };
}

/**
 * Wheel-of-Fortune Multi-Pass Iterative Constraint-Propagation Solver (#73):
 * Instead of extracting neighbor context from raw broken words in one pass, this solver:
 *   1. Projects Wave 0 structural heals (stray commas/semicolons, accidental mid-word spaces).
 *   2. Augments each spelling issue with missing 1-edit high-frequency candidates (e.g. "trned" -> "turned").
 *   3. Iteratively locks slam-dunk high-confidence words into a virtual `workingText` and re-scores
 *      remaining ambiguous words against the CLEAN solved anchors until convergence (max 3 waves).
 *   4. Gates 1-click bulk autocorrect on real confidence so weak coin-flip guesses stay underlined
 *      for hover multi-select instead of blindly corrupting the user's sentence.
 */
export function solveSpellingIssuesIteratively(
  text: string,
  items: IterativeSpellingItem[],
  structuralAnchors: readonly GrammarIssue[] = [],
  maxWaves = 3,
  personalBoosts?: Readonly<Record<string, Readonly<Record<string, number>>>>,
  extraWords?: readonly string[],
): IterativeSpellingSolution[] {
  if (items.length === 0) return [];

  const baseAnchors: AnchorEdit[] = [];
  for (const issue of structuralAnchors) {
    const rep = issue.suggestions[0]?.replacementText;
    if (rep && issue.safeForBulkFix) {
      baseAnchors.push({ start: issue.span.start, end: issue.span.end, replacement: rep });
    }
  }

  const extraLowerSet =
    extraWords && extraWords.length > 0
      ? new Set(extraWords.map((w) => w.trim().toLowerCase()).filter((w) => w.length >= 5))
      : null;
  const augmentedPools = items.map((item) =>
    augmentSpellingCandidates(item.problemText, item.suggestions, 4, extraWords),
  );
  const locked = new Map<number, AnchorEdit>();
  const solutions: IterativeSpellingSolution[] = items.map((_, i) => ({
    suggestions: augmentedPools[i],
    topScore: 99,
    scoreGap: 0,
    contextDelta: 0,
    highConfidence: false,
    safeForBulk: augmentedPools[i].length > 0,
  }));

  for (let wave = 0; wave < maxWaves; wave++) {
    const { workingText, projectSpan } = buildWorkingTextWithProjection(text, [
      ...baseAnchors,
      ...locked.values(),
    ]);

    let newlyLocked = 0;

    for (let i = 0; i < items.length; i++) {
      if (locked.has(i)) continue;
      const item = items[i];
      const pool = augmentedPools[i];
      if (pool.length === 0) continue;

      const proj = projectSpan(item.span);
      const ctx = extractContextWindow(workingText, proj.start, proj.end);

      const scored = pool.map((sug, origIdx) => {
        const rep =
          sug.kind === 'replace' && !/[A-Z]/.test(sug.replacementText.slice(1))
            ? matchLeadingCapitalization(item.problemText, sug.replacementText)
            : sug.replacementText;
        const normalizedSug: IssueSuggestion =
          sug.kind === 'replace' ? { ...sug, replacementText: rep, label: rep } : sug;
        let score = scoreSpellingCandidate(item.problemText, rep, ctx, origIdx);
        // Apply user's local adaptive suggestion boost when they previously chose suggestion #2/#3
        // GRAM-026: strictly check Object.hasOwn to prevent Object.prototype property collisions
        const probKey = item.problemText.toLowerCase();
        const repKey = rep.toLowerCase();
        const probBoostMap =
          personalBoosts && Object.hasOwn(personalBoosts, probKey)
            ? personalBoosts[probKey]
            : undefined;
        const boostCount =
          probBoostMap && Object.hasOwn(probBoostMap, repKey) && typeof probBoostMap[repKey] === 'number'
            ? probBoostMap[repKey]
            : 0;
        if (boostCount > 0) {
          score -= Math.min(1.35, 0.55 + (boostCount - 1) * 0.25);
        }
        // Favor top-frequency 3-char targets for curated 2-char drops ("nd"->"and", "th"->"the", "fr"->"for")
        const twoCharTargets = Object.hasOwn(TWO_CHAR_DROP_TARGETS, probKey)
          ? TWO_CHAR_DROP_TARGETS[probKey]
          : undefined;
        if (twoCharTargets && twoCharTargets.includes(repKey)) {
          score -= 0.72;
        }
        // Favor curated mobile thumb-typing fixes ("tej"->"the", "gonan"->"gonna", "maked"->"made")
        const thumbTargets = Object.hasOwn(CURATED_THUMB_TYPO_TARGETS, probKey)
          ? CURATED_THUMB_TYPO_TARGETS[probKey]
          : undefined;
        if (thumbTargets && thumbTargets.includes(repKey)) {
          score -= 1.35;
        }
        // Grant Tier-3-equivalent prior (-0.28) to 1-edit matches in safelisted domain vocabulary
        // or the user's personalDictionary (#142: "statusba"->"statusbar" over 2-deletion "status",
        // "cloudledgr"->"CloudLedger") when absent from the 30k C4 frequency table.
        if (
          extraLowerSet?.has(repKey) &&
          getUnigramBonus(repKey) === 0 &&
          keyboardWeightedDistance(probKey, repKey) <= 1.05
        ) {
          score -= 0.28;
        }
        const contextDelta = scoreContextualCandidate(
          rep.toLowerCase(),
          ctx,
          item.problemText.toLowerCase(),
        );
        return { sug: normalizedSug, score, contextDelta };
      });

      scored.sort((a, b) => a.score - b.score);

      const best = scored[0];
      const second = scored[1];
      const scoreGap = second ? second.score - best.score : 2.0;

      // Architectural Fix Safe Do-No-Harm confidence gate (#111):
      // Keep uncertain or distant guesses underlined for manual hover review instead of
      // blindly auto-rewriting unknown words (medical/legal terms, names, foreign words, slang).
      const probLower = item.problemText.toLowerCase();
      const repLower = best.sug.replacementText.toLowerCase();
      const curatedThumbTargets = Object.hasOwn(CURATED_THUMB_TYPO_TARGETS, probLower)
        ? CURATED_THUMB_TYPO_TARGETS[probLower]
        : undefined;
      const curatedTwoCharTargets = Object.hasOwn(TWO_CHAR_DROP_TARGETS, probLower)
        ? TWO_CHAR_DROP_TARGETS[probLower]
        : undefined;
      const isCurated =
        Boolean(curatedThumbTargets && curatedThumbTargets.includes(repLower)) ||
        Boolean(curatedTwoCharTargets && curatedTwoCharTargets.includes(repLower)) ||
        Boolean(
          personalBoosts &&
            Object.hasOwn(personalBoosts, probLower) &&
            Object.hasOwn(personalBoosts[probLower], repLower),
        );
      // Guard #140: Never lock or bulk-autofix onto non-core 2-letter dictionary tokens ("ti", "mi", "fi", "xi")
      const isNonCoreTwoCharTarget =
        !isCurated &&
        !repLower.includes(' ') &&
        repLower.length === 2 &&
        !CORE_TWO_CHAR_ENGLISH_WORDS.has(repLower);
      const isAnchor =
        !isNonCoreTwoCharTarget &&
        best.score <= 0.95 &&
        (scored.length === 1 || scoreGap >= 0.3 || best.contextDelta <= -0.45);
      const isPureTransposition =
        probLower.length === repLower.length &&
        !repLower.includes(' ') &&
        probLower.split('').sort().join('') === repLower.split('').sort().join('');
      const rawDist = keyboardWeightedDistance(probLower, repLower);
      const addsUnexpectedApostrophe =
        repLower.includes("'") &&
        !probLower.includes("'") &&
        !STANDARD_CONTRACTIONS.has(repLower);
      const isWeakCoinFlip =
        best.score > 1.25 && scored.length > 1 && scoreGap < 0.2 && best.contextDelta >= 0;
      const targetRank = getWordFrequencyRank(repLower);
      const isAnchoredLongWordKeyStutter =
        probLower.length >= 8 &&
        repLower.length >= 6 &&
        probLower.length > repLower.length &&
        probLower.length - repLower.length <= 3 &&
        probLower.slice(0, 3) === repLower.slice(0, 3) &&
        probLower.slice(-2) === repLower.slice(-2) &&
        !/(?:olone|oid|ae|ate|ite|ose|ase|mab|nib|pril|sartan|statin|olol|prazole|mycin|cillin|cycline)$/i.test(
          probLower,
        ) &&
        (getWordFrequencyTier(repLower) > 0 || (targetRank >= 0 && targetRank <= 10_000)) &&
        (scored.length === 1 || scoreGap >= 0.85) &&
        rawDist <= 1.85;
      const isDistantGuess =
        !isCurated &&
        !isPureTransposition &&
        !isAnchoredLongWordKeyStutter &&
        (rawDist > 1.38 ||
          best.score > 1.45 ||
          (rawDist > 1.05 && best.contextDelta >= 0 && getWordFrequencyTier(repLower) === 0));
      const isRiskyShortUnknown =
        !isCurated &&
        !isPureTransposition &&
        probLower.length <= 3 &&
        rawDist > 0.65 &&
        best.contextDelta >= 0;

      const safeForBulk =
        !isNonCoreTwoCharTarget &&
        !isWeakCoinFlip &&
        !isDistantGuess &&
        !isRiskyShortUnknown &&
        !addsUnexpectedApostrophe;

      solutions[i] = {
        suggestions: scored.map((s) => s.sug),
        topScore: best.score,
        scoreGap,
        contextDelta: best.contextDelta,
        highConfidence: isAnchor,
        safeForBulk,
      };

      if (isAnchor && best.sug.kind === 'replace' && best.sug.replacementText) {
        locked.set(i, {
          start: item.span.start,
          end: item.span.end,
          replacement: best.sug.replacementText,
        });
        newlyLocked++;
      }
    }

    if (newlyLocked === 0 || locked.size === items.length) {
      break;
    }
  }

  return solutions;
}
