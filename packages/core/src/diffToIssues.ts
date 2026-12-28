import { computeBulkFix } from './bulkFix.js';
import { buildGrammarLesson } from './tutor.js';
import type { GrammarIssue, IssueCategory, TextSpan } from './types.js';

export interface TextToken {
  value: string;
  start: number;
  end: number;
}

export interface SentenceChunk {
  text: string;
  start: number;
  end: number;
}

const ABBREVIATIONS = new Set([
  'dr', 'mr', 'mrs', 'ms', 'prof', 'sr', 'jr', 'st', 'vs', 'etc', 'eg', 'ie', 'inc', 'ltd', 'fig',
]);

const MAX_CHUNK_CHARS = 360;
const MAX_LCS_CELLS = 250_000;

/**
 * Detects degenerate / repetitive neural decoder outputs (e.g., WebGPU INT8 T5 KV-cache
 * loops like "this this this...") so corrupted text is never surfaced to the user.
 */
export function isDegenerateNeuralOutput(original: string, candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return true;

  if (trimmed.length > Math.max(original.length * 2.2 + 30, 80)) {
    return true;
  }

  const repeatMatch = trimmed.match(/\b([\p{L}\p{N}']+)\b(?:\s+\1\b){2,}/iu);
  if (repeatMatch && !original.toLowerCase().includes(repeatMatch[0].toLowerCase())) {
    return true;
  }

  const words = trimmed.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
  if (words.length >= 6) {
    const counts = new Map<string, number>();
    let maxCount = 0;
    for (const w of words) {
      const next = (counts.get(w) ?? 0) + 1;
      counts.set(w, next);
      if (next > maxCount) maxCount = next;
    }
    if (maxCount / words.length >= 0.45) {
      return true;
    }
  }

  return false;
}

function splitOversizedChunk(text: string, baseStart: number): SentenceChunk[] {
  if (text.length <= MAX_CHUNK_CHARS) {
    return [{ text, start: baseStart, end: baseStart + text.length }];
  }
  const out: SentenceChunk[] = [];
  let pos = 0;
  while (pos < text.length) {
    const remaining = text.length - pos;
    if (remaining <= MAX_CHUNK_CHARS) {
      const slice = text.slice(pos);
      const trimmed = slice.trim();
      if (trimmed) {
        const lead = slice.length - slice.trimStart().length;
        out.push({ text: trimmed, start: baseStart + pos + lead, end: baseStart + pos + lead + trimmed.length });
      }
      break;
    }
    const windowStr = text.slice(pos, pos + MAX_CHUNK_CHARS);
    // Prefer splitting at last comma/semicolon/whitespace
    let cut = Math.max(windowStr.lastIndexOf(', '), windowStr.lastIndexOf('; '));
    if (cut > 80) cut += 1;
    else cut = windowStr.lastIndexOf(' ');
    if (cut < 40) cut = MAX_CHUNK_CHARS;

    const slice = text.slice(pos, pos + cut);
    const trimmed = slice.trim();
    if (trimmed) {
      const lead = slice.length - slice.trimStart().length;
      out.push({ text: trimmed, start: baseStart + pos + lead, end: baseStart + pos + lead + trimmed.length });
    }
    pos += cut;
  }
  return out;
}

/**
 * Splits text into sentence chunks while preserving abbreviations (Dr., e.g., etc.),
 * decimals (3.14), versions (v0.3.0), and URLs, and capping oversized unpunctuated runs.
 */
export function splitIntoSentences(text: string): SentenceChunk[] {
  const chunks: SentenceChunk[] = [];
  let start = 0;
  const len = text.length;

  const pushSlice = (endIdx: number) => {
    const raw = text.slice(start, endIdx);
    const trimmed = raw.trim();
    if (trimmed) {
      const lead = raw.length - raw.trimStart().length;
      const chunkStart = start + lead;
      chunks.push(...splitOversizedChunk(trimmed, chunkStart));
    }
    start = endIdx;
  };

  for (let i = 0; i < len; i++) {
    const ch = text[i];
    if (ch === '\n') {
      pushSlice(i);
      start = i + 1;
      continue;
    }

    if (ch === '.' || ch === '!' || ch === '?') {
      // Consume repeated punctuation like "..." or "?!"
      let endPunct = i;
      while (endPunct + 1 < len && (text[endPunct + 1] === '.' || text[endPunct + 1] === '!' || text[endPunct + 1] === '?')) {
        endPunct++;
      }

      const nextChar = endPunct + 1 < len ? text[endPunct + 1] : '';
      // Do not split mid-token (decimals 3.14, versions v0.3.0, domains example.com)
      if (nextChar && !/[\s"'\])}]/.test(nextChar)) {
        i = endPunct;
        continue;
      }

      // Check abbreviation right before a single period (e.g., "Dr.", "e.g.", "etc.")
      if (ch === '.' && endPunct === i) {
        const before = text.slice(Math.max(start, i - 12), i);
        const wordMatch = before.match(/([A-Za-z.]+)$/);
        const cleaned = wordMatch ? wordMatch[1].replace(/\./g, '').toLowerCase() : '';
        if (cleaned && ABBREVIATIONS.has(cleaned)) {
          continue;
        }
      }

      pushSlice(endPunct + 1);
      i = endPunct;
    }
  }

  if (start < len) {
    pushSlice(len);
  }

  return chunks;
}

function tokenizeWithOffsets(text: string): TextToken[] {
  const tokens: TextToken[] = [];
  // Unicode-aware: preserves accented words (café, naïve) and straight or curly apostrophes (I'm, don’t)
  const regex = /[\p{L}\p{N}]+(?:['’]\p{L}+)*|[^\s\p{L}\p{N}]/gu;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    tokens.push({
      value: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
  }
  return tokens;
}

function isPunctOnly(str: string): boolean {
  return /^[^\p{L}\p{N}\s]+$/u.test(str.trim());
}

function isOpeningPunct(str: string): boolean {
  return /^[(\[{"'“‘]$/.test(str.trim());
}

function classifyDiffCategory(orig: string, rep: string): IssueCategory {
  if (isPunctOnly(orig) || isPunctOnly(rep)) return 'punctuation';
  const origWords = orig.trim().split(/\s+/);
  const repWords = rep.trim().split(/\s+/);
  if (origWords.length === 1 && repWords.length === 1) {
    if (orig.toLowerCase().replace(/['’]/g, '') === rep.toLowerCase().replace(/['’]/g, '')) {
      return 'punctuation';
    }
    return 'spelling';
  }
  if (origWords.length === 1 && repWords.length === 2) {
    return 'spelling';
  }
  if (Math.abs(origWords.length - repWords.length) >= 3) {
    return 'clarity';
  }
  return 'grammar';
}

function joinTokensNaturally(tokens: TextToken[]): string {
  let out = '';
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i].value;
    if (i === 0) {
      out += t;
      continue;
    }
    const prev = tokens[i - 1].value;
    const noSpaceBefore = /^[,.;:!?)\]}"”’]$/.test(t);
    const noSpaceAfter = isOpeningPunct(prev);
    if (noSpaceBefore || noSpaceAfter) {
      out += t;
    } else {
      out += ' ' + t;
    }
  }
  return out;
}

/**
 * Converts a neural GEC model's corrected text into pinpoint, offset-aligned GrammarIssue[]
 * edits using bounded Unicode token-level LCS diffing.
 */
export function diffCorrectedTextToIssues(
  originalText: string,
  correctedText: string,
  options: {
    baseOffset?: number;
    ruleId?: string;
    engineLabel?: string;
  } = {},
): GrammarIssue[] {
  const baseOffset = options.baseOffset ?? 0;
  const ruleId = options.ruleId ?? 'NeuralGEC';
  const engineLabel = options.engineLabel ?? 'Local Neural Grammar';

  if (!originalText.trim() || !correctedText.trim() || originalText.trim() === correctedText.trim()) {
    return [];
  }

  const a = tokenizeWithOffsets(originalText);
  const b = tokenizeWithOffsets(correctedText);
  if (a.length === 0 || b.length === 0) return [];

  // Guard against wild neural hallucinations or oversized LCS matrix allocations
  if (
    b.length > a.length * 2.2 + 8 ||
    b.length < a.length * 0.35 - 4 ||
    (a.length + 1) * (b.length + 1) > MAX_LCS_CELLS
  ) {
    return [];
  }

  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i].value === b[j].value) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const matches: Array<[number, number]> = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i].value === b[j].value) {
      matches.push([i, j]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  matches.push([m, n]);

  const issues: GrammarIssue[] = [];
  const usedSpans = new Set<string>();
  let prevA = 0;
  let prevB = 0;

  for (const [matchA, matchB] of matches) {
    const delSlice = a.slice(prevA, matchA);
    const insSlice = b.slice(prevB, matchB);

    if (delSlice.length > 0 || insSlice.length > 0) {
      let span: TextSpan;
      let problemText: string;
      let replacementText: string;
      let kind: 'replace' | 'remove' | 'insert_after' = 'replace';

      if (delSlice.length > 0) {
        let localStart = delSlice[0].start;
        let localEnd = delSlice[delSlice.length - 1].end;
        replacementText = joinTokensNaturally(insSlice);
        if (insSlice.length === 0) {
          kind = 'remove';
          // Absorb one adjacent space on pure removal so we don't leave double spaces ("really  like")
          if (localEnd < originalText.length && originalText[localEnd] === ' ') {
            localEnd += 1;
          } else if (localStart > 0 && originalText[localStart - 1] === ' ') {
            localStart -= 1;
          }
        }
        span = { start: baseOffset + localStart, end: baseOffset + localEnd };
        problemText = originalText.slice(localStart, localEnd);
      } else {
        const insText = joinTokensNaturally(insSlice);
        if (prevA > 0) {
          const anchor = a[prevA - 1];
          span = { start: baseOffset + anchor.start, end: baseOffset + anchor.end };
          problemText = anchor.value;
          const needsSpace = !isPunctOnly(insText);
          replacementText = needsSpace ? `${anchor.value} ${insText}` : `${anchor.value}${insText}`;
        } else if (matchA < m) {
          const anchor = a[matchA];
          span = { start: baseOffset + anchor.start, end: baseOffset + anchor.end };
          problemText = anchor.value;
          const noSpace = isOpeningPunct(insText);
          replacementText = noSpace ? `${insText}${anchor.value}` : `${insText} ${anchor.value}`;
        } else {
          prevA = matchA + 1;
          prevB = matchB + 1;
          continue;
        }
      }

      const spanKey = `${span.start}:${span.end}`;
      if (problemText !== replacementText && !usedSpans.has(spanKey)) {
        usedSpans.add(spanKey);
        const category = classifyDiffCategory(problemText, replacementText);
        const displayProblem = problemText.trim() || problemText;
        const label = kind === 'remove' ? `Remove "${displayProblem}"` : replacementText;
        const message =
          kind === 'remove'
            ? `${engineLabel}: remove unnecessary "${displayProblem}".`
            : `${engineLabel}: replace "${displayProblem}" with "${replacementText}" in sentence context.`;

        issues.push({
          id: `${ruleId}:${span.start}:${span.end}`,
          ruleId,
          lintKind: engineLabel,
          category,
          severity: category === 'spelling' ? 'error' : 'warning',
          span,
          problemText,
          message,
          suggestions: [{ kind, replacementText, label }],
          safeForSpellingFix: category === 'spelling',
          safeForBulkFix: true,
          lesson: buildGrammarLesson(
            ruleId,
            category === 'spelling' ? 'Spelling' : category === 'punctuation' ? 'Punctuation' : 'Grammar',
            message,
            `Detected by ${engineLabel} using full sentence context: "${displayProblem}" → "${replacementText || '(remove)'}".`,
          ),
        });
      }
    }

    prevA = matchA + 1;
    prevB = matchB + 1;
  }

  return issues;
}

export interface MinimalEditGuardOptions {
  /** Optional dictionary validator (e.g. Harper word check) to detect valid content words. */
  isValidWord?: (word: string) => boolean;
  /** Maximum word-token span allowed in a single replacement chunk (default: 4). */
  maxParaphraseWords?: number;
}

export interface MinimalEditGuardResult {
  guardedText: string;
  acceptedIssues: GrammarIssue[];
  rejectedIssues: Array<{ issue: GrammarIssue; reason: string }>;
}

const CONTRACTION_PAIRS: ReadonlyArray<[string, string]> = [
  ['will not', "won't"],
  ['do not', "don't"],
  ['does not', "doesn't"],
  ['did not', "didn't"],
  ['can not', "can't"],
  ['cannot', "can't"],
  ['are not', "aren't"],
  ['is not', "isn't"],
  ['was not', "wasn't"],
  ['were not', "weren't"],
  ['have not', "haven't"],
  ['has not', "hasn't"],
  ['had not', "hadn't"],
  ['would not', "wouldn't"],
  ['should not', "shouldn't"],
  ['could not', "couldn't"],
  ['must not', "mustn't"],
  ['it will', "it'll"],
  ['you will', "you'll"],
  ['they will', "they'll"],
  ['we will', "we'll"],
  ['i will', "i'll"],
  ['he will', "he'll"],
  ['she will', "she'll"],
  ['that will', "that'll"],
  ['it is', "it's"],
  ['that is', "that's"],
  ['there is', "there's"],
  ['here is', "here's"],
  ['what is', "what's"],
  ['who is', "who's"],
  ['he is', "he's"],
  ['she is', "she's"],
  ['they are', "they're"],
  ['we are', "we're"],
  ['you are', "you're"],
  ['i am', "i'm"],
  ['i have', "i've"],
  ['you have', "you've"],
  ['we have', "we've"],
  ['they have', "they've"],
  ['i would', "i'd"],
  ['you would', "you'd"],
  ['he would', "he'd"],
  ['she would', "she'd"],
  ['we would', "we'd"],
  ['they would', "they'd"],
  ['let us', "let's"],
];

const CONTRACTION_LOOKUP = new Map<string, Set<string>>();
for (const [expanded, contracted] of CONTRACTION_PAIRS) {
  if (!CONTRACTION_LOOKUP.has(expanded)) CONTRACTION_LOOKUP.set(expanded, new Set());
  if (!CONTRACTION_LOOKUP.has(contracted)) CONTRACTION_LOOKUP.set(contracted, new Set());
  CONTRACTION_LOOKUP.get(expanded)!.add(contracted);
  CONTRACTION_LOOKUP.get(contracted)!.add(expanded);
}

const STYLISTIC_PHRASE_SWAPS = new Set([
  'for example->for instance',
  'for instance->for example',
  'such as->like',
  'in addition->furthermore',
  'in addition->moreover',
  'as a result->consequently',
  'because of->due to',
]);

const STYLISTIC_FILLER_INSERTIONS = new Set([
  'either',
  'actually',
  'really',
  'very',
  'just',
  'simply',
  'basically',
  'clearly',
  'certainly',
  'however',
  'therefore',
  'furthermore',
  'moreover',
  'additionally',
  'indeed',
  'perhaps',
]);

const CLOSED_CLASS_GRAMMAR_WORDS = new Set([
  // Articles & determiners
  'a', 'an', 'the', 'this', 'that', 'these', 'those', 'some', 'any', 'no', 'not', 'none',
  'every', 'each', 'either', 'neither', 'both', 'all', 'other', 'another', 'such',
  'much', 'many', 'more', 'most', 'few', 'fewer', 'little', 'less', 'least', 'several',
  // Pronouns
  'i', 'me', 'my', 'mine', 'myself', 'you', 'your', 'yours', 'yourself', 'yourselves',
  'he', 'him', 'his', 'himself', 'she', 'her', 'hers', 'herself', 'it', 'its', 'itself',
  'we', 'us', 'our', 'ours', 'ourselves', 'they', 'them', 'their', 'theirs', 'themselves',
  'who', 'whom', 'whose', 'which', 'what', 'where', 'when', 'why', 'how',
  // Auxiliaries & modals
  'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'do', 'does', 'did', 'done', 'have', 'has', 'had',
  'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  // Prepositions & conjunctions
  'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'about', 'into', 'onto',
  'upon', 'within', 'without', 'through', 'throughout', 'across', 'around', 'above',
  'below', 'under', 'over', 'against', 'toward', 'towards', 'behind', 'beside', 'besides',
  'beyond', 'between', 'among', 'near', 'off', 'out', 'up', 'down', 'during', 'since',
  'until', 'till', 'before', 'after', 'while', 'as', 'than', 'then', 'and', 'or', 'but',
  'nor', 'so', 'yet', 'if', 'unless', 'although', 'though', 'because', 'whether',
  // Common real-word grammar/homophone confusables
  'there', 'here', 'too', 'two', 'affect', 'effect', 'loose', 'lose', 'advice', 'advise',
  'good', 'well', 'bad', 'badly', 'quiet', 'quite', 'accept', 'except', 'weather',
  'aloud', 'allowed', 'principal', 'principle', 'its', "it's", 'your', "you're", 'their', "they're",
]);

const IRREGULAR_FAMILY_GROUPS: ReadonlyArray<ReadonlyArray<string>> = [
  ['be', 'am', 'is', 'are', 'was', 'were', 'been', 'being'],
  ['go', 'goes', 'went', 'gone', 'going'],
  ['do', 'does', 'did', 'done', 'doing'],
  ['have', 'has', 'had', 'having'],
  ['say', 'says', 'said', 'saying'],
  ['make', 'makes', 'made', 'making'],
  ['take', 'takes', 'took', 'taken', 'taking'],
  ['see', 'sees', 'saw', 'seen', 'seeing'],
  ['come', 'comes', 'came', 'coming'],
  ['give', 'gives', 'gave', 'given', 'giving'],
  ['find', 'finds', 'found', 'finding'],
  ['think', 'thinks', 'thought', 'thinking'],
  ['tell', 'tells', 'told', 'telling'],
  ['become', 'becomes', 'became', 'becoming'],
  ['leave', 'leaves', 'left', 'leaving'],
  ['feel', 'feels', 'felt', 'feeling'],
  ['bring', 'brings', 'brought', 'bringing'],
  ['begin', 'begins', 'began', 'begun', 'beginning'],
  ['keep', 'keeps', 'kept', 'keeping'],
  ['hold', 'holds', 'held', 'holding'],
  ['write', 'writes', 'wrote', 'written', 'writing'],
  ['stand', 'stands', 'stood', 'standing'],
  ['hear', 'hears', 'heard', 'hearing'],
  ['mean', 'means', 'meant', 'meaning'],
  ['meet', 'meets', 'met', 'meeting'],
  ['run', 'runs', 'ran', 'running'],
  ['pay', 'pays', 'paid', 'paying'],
  ['sit', 'sits', 'sat', 'sitting'],
  ['speak', 'speaks', 'spoke', 'spoken', 'speaking'],
  ['lie', 'lies', 'lay', 'lain', 'lying'],
  ['lead', 'leads', 'led', 'leading'],
  ['grow', 'grows', 'grew', 'grown', 'growing'],
  ['lose', 'loses', 'lost', 'losing'],
  ['fall', 'falls', 'fell', 'fallen', 'falling'],
  ['send', 'sends', 'sent', 'sending'],
  ['build', 'builds', 'built', 'building'],
  ['understand', 'understands', 'understood', 'understanding'],
  ['draw', 'draws', 'drew', 'drawn', 'drawing'],
  ['break', 'breaks', 'broke', 'broken', 'breaking'],
  ['spend', 'spends', 'spent', 'spending'],
  ['rise', 'rises', 'rose', 'risen', 'rising'],
  ['drive', 'drives', 'drove', 'driven', 'driving'],
  ['buy', 'buys', 'bought', 'buying'],
  ['wear', 'wears', 'wore', 'worn', 'wearing'],
  ['choose', 'chooses', 'chose', 'chosen', 'choosing'],
  ['eat', 'eats', 'ate', 'eaten', 'eating'],
  ['teach', 'teaches', 'taught', 'teaching'],
  ['catch', 'catches', 'caught', 'catching'],
  ['fight', 'fights', 'fought', 'fighting'],
  ['throw', 'throws', 'threw', 'thrown', 'throwing'],
  ['fly', 'flies', 'flew', 'flown', 'flying'],
  ['know', 'knows', 'knew', 'known', 'knowing'],
  ['sell', 'sells', 'sold', 'selling'],
  ['win', 'wins', 'won', 'winning'],
  ['forget', 'forgets', 'forgot', 'forgotten', 'forgetting'],
  ['freeze', 'freezes', 'froze', 'frozen', 'freezing'],
  ['hide', 'hides', 'hid', 'hidden', 'hiding'],
  ['ride', 'rides', 'rode', 'ridden', 'riding'],
  ['shake', 'shakes', 'shook', 'shaken', 'shaking'],
  ['steal', 'steals', 'stole', 'stolen', 'stealing'],
  ['swear', 'swears', 'swore', 'sworn', 'swearing'],
  ['tear', 'tears', 'tore', 'torn', 'tearing'],
  ['wake', 'wakes', 'woke', 'woken', 'waking'],
  ['child', 'children'],
  ['person', 'people', 'persons'],
  ['man', 'men'],
  ['woman', 'women'],
  ['foot', 'feet'],
  ['tooth', 'teeth'],
  ['mouse', 'mice'],
  ['good', 'better', 'best', 'well'],
  ['bad', 'worse', 'worst', 'badly'],
];

const IRREGULAR_FAMILY_ID = new Map<string, number>();
IRREGULAR_FAMILY_GROUPS.forEach((group, idx) => {
  for (const w of group) IRREGULAR_FAMILY_ID.set(w, idx);
});

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

function roughStem(word: string): string {
  let w = word.toLowerCase();
  const suffixes = [
    'ations', 'ation', 'ments', 'ment', 'nesses', 'ness', 'ities', 'ity',
    'ings', 'ing', 'ied', 'ies', 'ed', 'es', 'ly', 'er', 'est', 'al', 'ic',
    'ful', 'less', 'able', 'ible', 'ive', 'ous', 'ize', 'ise', 's',
  ];
  for (const suf of suffixes) {
    if (w.length - suf.length >= 3 && w.endsWith(suf)) {
      w = w.slice(0, w.length - suf.length);
      break;
    }
  }
  return w;
}

function areMorphologicalVariants(aRaw: string, bRaw: string): boolean {
  const a = aRaw.toLowerCase();
  const b = bRaw.toLowerCase();
  if (a === b) return true;
  const famA = IRREGULAR_FAMILY_ID.get(a);
  if (famA !== undefined && famA === IRREGULAR_FAMILY_ID.get(b)) return true;

  const stemA = roughStem(a);
  const stemB = roughStem(b);
  if (stemA === stemB && stemA.length >= 3) return true;
  // Handle doubled final consonant or silent-e drop ("plan"/"planning", "create"/"creating")
  if (
    Math.min(stemA.length, stemB.length) >= 3 &&
    (stemA.startsWith(stemB) || stemB.startsWith(stemA)) &&
    Math.abs(stemA.length - stemB.length) <= 2
  ) {
    return true;
  }
  return false;
}

function normalizePhrase(s: string): string {
  return s.toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ').trim();
}

function isPureContractionChurn(origRaw: string, repRaw: string): boolean {
  const orig = normalizePhrase(origRaw);
  const rep = normalizePhrase(repRaw);
  if (orig === rep) return false;
  if (CONTRACTION_LOOKUP.get(orig)?.has(rep)) return true;
  // Also catch contraction embedded inside a small pronoun/verb chunk (e.g. "he does not" -> "he doesn't")
  for (const [expanded, contracted] of CONTRACTION_PAIRS) {
    if (orig.replace(expanded, contracted) === rep || orig.replace(contracted, expanded) === rep) {
      return true;
    }
  }
  return false;
}

/**
 * Deterministic minimal-edit post-diff guard for `minimal_voice_lock` Tier 2/3 neural outputs.
 * Rejects contraction/expansion churn, valid-word synonym swaps, stylistic filler insertions,
 * and multi-word paraphrases while preserving spelling, agreement, article, tense, and
 * structural grammar corrections.
 */
export function applyMinimalEditGuard(
  originalText: string,
  candidateText: string,
  options: MinimalEditGuardOptions = {},
): MinimalEditGuardResult {
  if (!originalText.trim() || !candidateText.trim()) {
    return { guardedText: originalText, acceptedIssues: [], rejectedIssues: [] };
  }
  if (isDegenerateNeuralOutput(originalText, candidateText)) {
    return { guardedText: originalText, acceptedIssues: [], rejectedIssues: [] };
  }

  const maxParaphraseWords = options.maxParaphraseWords ?? 4;
  const rawIssues = diffCorrectedTextToIssues(originalText, candidateText, {
    ruleId: 'MinimalEditGuard',
    engineLabel: 'Voice-Lock Guard',
  });

  const acceptedIssues: GrammarIssue[] = [];
  const rejectedIssues: Array<{ issue: GrammarIssue; reason: string }> = [];

  for (const issue of rawIssues) {
    const sug = issue.suggestions[0];
    if (!sug) continue;
    const origNorm = normalizePhrase(issue.problemText);
    const repNorm = normalizePhrase(sug.replacementText);

    // 1. Reject contraction / expansion churn ("will not" <-> "won't", "it will" <-> "it'll")
    if (isPureContractionChurn(origNorm, repNorm)) {
      rejectedIssues.push({ issue, reason: 'contraction_churn' });
      continue;
    }

    // 2. Reject known stylistic phrase swaps ("for example" <-> "for instance")
    if (STYLISTIC_PHRASE_SWAPS.has(`${origNorm}->${repNorm}`)) {
      rejectedIssues.push({ issue, reason: 'stylistic_phrase_swap' });
      continue;
    }

    const origWords = origNorm.match(/[a-z']+/g) ?? [];
    const repWords = repNorm.match(/[a-z']+/g) ?? [];

    // 3. Reject stylistic filler adverb insertions when anchor word is preserved (e.g. "will" -> "will either")
    if (origWords.length === 1 && repWords.length === 2) {
      const inserted =
        repWords[0] === origWords[0]
          ? repWords[1]
          : repWords[1] === origWords[0]
            ? repWords[0]
            : null;
      if (inserted && STYLISTIC_FILLER_INSERTIONS.has(inserted)) {
        rejectedIssues.push({ issue, reason: 'stylistic_filler_insertion' });
        continue;
      }
    }

    // 4. Reject single-word content synonym substitutions ("understand" -> "grasp", "recieve" -> "get")
    if (
      sug.kind === 'replace' &&
      origWords.length === 1 &&
      repWords.length === 1 &&
      /^[a-z]+$/.test(origWords[0]) &&
      /^[a-z]+$/.test(repWords[0])
    ) {
      const ow = origWords[0];
      const rw = repWords[0];
      if (
        !CLOSED_CLASS_GRAMMAR_WORDS.has(ow) &&
        !CLOSED_CLASS_GRAMMAR_WORDS.has(rw) &&
        !areMorphologicalVariants(ow, rw)
      ) {
        const dist = levenshtein(ow, rw);
        const normDist = dist / Math.max(ow.length, rw.length);
        const origIsValid = options.isValidWord ? options.isValidWord(ow) : undefined;

        if (origIsValid === true && normDist > 0.35) {
          rejectedIssues.push({ issue, reason: 'valid_word_synonym_swap' });
          continue;
        }
        if (origIsValid !== true && ow.length >= 4 && normDist >= 0.55) {
          rejectedIssues.push({ issue, reason: 'distant_synonym_swap' });
          continue;
        }
      }
    }

    // 5. Reject broad multi-word paraphrases AND 2-3 word zero-overlap content swaps under minimal_voice_lock
    if (origWords.length >= 2 && repWords.length >= 2) {
      const origSet = new Set(origWords);
      let shared = 0;
      for (const w of repWords) {
        if (origSet.has(w)) shared++;
      }
      const hasContentOrig = origWords.some((w) => !CLOSED_CLASS_GRAMMAR_WORDS.has(w));
      const hasContentRep = repWords.some((w) => !CLOSED_CLASS_GRAMMAR_WORDS.has(w));
      const anyMorphMatch = origWords.some((ow) =>
        repWords.some((rw) => areMorphologicalVariants(ow, rw) || levenshtein(ow, rw) <= 2),
      );
      if (shared === 0 && hasContentOrig && hasContentRep && !anyMorphMatch) {
        rejectedIssues.push({ issue, reason: 'content_phrase_paraphrase' });
        continue;
      }
      if (
        origWords.length >= maxParaphraseWords &&
        repWords.length >= maxParaphraseWords &&
        shared / Math.max(origWords.length, repWords.length) < 0.45
      ) {
        rejectedIssues.push({ issue, reason: 'broad_paraphrase' });
        continue;
      }
    }

    acceptedIssues.push(issue);
  }

  const bulk = computeBulkFix(originalText, acceptedIssues, 'safe');
  return {
    guardedText: bulk.fixedText,
    acceptedIssues,
    rejectedIssues,
  };
}
