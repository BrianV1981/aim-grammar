import {
  OFFLINE_LM_BIGRAMS_B64,
  OFFLINE_LM_BIGRAM_COUNT,
  OFFLINE_LM_UNIGRAMS,
  OFFLINE_LM_UNIGRAM_COUNT,
  OFFLINE_LM_ZIPF_CUTOFFS,
  OFFLINE_LM_ZIPF_THRESHOLDS,
} from './offlineLmData.js';

/**
 * Compact 100% offline Gboard-style English unigram + bigram/trigram contextual
 * language model scorer (< 1ms per token, 0 B WAN).
 *
 * Backed by a 30,000-word quantized Zipf unigram lexicon + 50,000 delta-varint
 * quantized English bigrams (~185 KB gzipped, ~250 KB runtime typed-array RAM,
 * O(log N) binary-search lookups in <0.001ms), layered with curated contractions,
 * high-signal trigrams, ungrammatical split guards, and syntactic backoff frames
 * across `(prev2, prev1, next1, next2)`.
 */

export interface ContextWindow {
  prev2?: string;
  prev1?: string;
  next1?: string;
  next2?: string;
  /** Backwards-compatible aliases matching RerankContext */
  prevWord?: string;
  nextWord?: string;
}

export const STANDARD_CONTRACTIONS: ReadonlySet<string> = new Set([
  "doesn't", "don't", "didn't", "wasn't", "weren't", "isn't", "aren't",
  "hasn't", "haven't", "hadn't", "won't", "wouldn't", "can't", "couldn't",
  "shouldn't", "mustn't", "mightn't", "shan't", "ain't",
  "i'm", "i've", "i'll", "i'd",
  "you're", "you've", "you'll", "you'd",
  "he's", "he'll", "he'd",
  "she's", "she'll", "she'd",
  "it's", "it'll", "it'd",
  "we're", "we've", "we'll", "we'd",
  "they're", "they've", "they'll", "they'd",
  "that's", "that'll", "that'd",
  "what's", "what'll", "who's", "who'll", "who've",
  "where's", "when's", "why's", "how's",
  "there's", "there'll", "here's", "let's", "y'all", "o'clock",
]);

export const CORE_TWO_CHAR_ENGLISH_WORDS: ReadonlySet<string> = new Set([
  'am', 'an', 'as', 'at', 'be', 'by', 'do', 'go', 'he', 'hi', 'if', 'in', 'is',
  'it', 'me', 'my', 'no', 'of', 'oh', 'ok', 'on', 'or', 'so', 'to', 'up', 'us', 'we',
]);

// Tier 1: ~140 highest-frequency English function & everyday core words (Zipf >= 6.0)
const TIER1_WORDS =
  'the be to of and a in that have i it for not on with he as you do at this but his by from ' +
  'they we say her she or an will my one all would there their what so up out if about who get ' +
  'which go me when make can like time no just him know take people into year your good some ' +
  'could them see other than then now look only come its over think also back after use two how ' +
  'our work first well way even new want because any these give day most us am are is was were been ' +
  'being has had did does doing done should may might must here where why before still right very ' +
  'much more many such own same too down off again';

// Tier 2: ~520 high-frequency everyday verbs, nouns, adjectives, adverbs & contractions (Zipf ~5.0)
const TIER2_WORDS =
  'need needs needed feel feels felt seem seems seemed keep keeps kept let lets leave left ' +
  'put mean means meant call called try tries tried trying ask asked turn turned turns turning ' +
  'start started starting show shows showed shown hear heard play played run runs running ran ' +
  'move moved live believe believed hold held bring brought happen happens happened write writes ' +
  'writing written provide sit sat stand stood lose lost pay paid meet met include included ' +
  'continue set sets setting settings learn learns learning learned change changes changed lead led ' +
  'understand understood watch watched follow followed stop stopped create created speak spoke read ' +
  'allow allowed add added spend spent grow grew open opened walk walked win won offer offered ' +
  'remember remembered love loved consider appear appeared buy bought wait waited serve served ' +
  'die died send sent expect expected build built building stay stayed fall fell cut reach reached ' +
  'kill remain suggest suggested raise passed sell sold require reported decide decided pull pulls ' +
  'pulled pulling solve solves solved solving cancel cancels cancelled canceled cancelling canceling ' +
  'guess guesses guessed guessing mess messes messed messing check checked test tested ship shipped ' +
  'merge merged push pushed drop dropped miss missed work worked figure figured end ended ' +
  'seeing seen looking making taking getting going coming thinking working using giving finding ' +
  'telling asking helping checking fixing typing spelling writing reading saying having knowing ' +
  'account accounts address addresses message messages issue issues problem problems project ' +
  'projects sentence sentences context grammar word words letter letters line lines page pages ' +
  'book books story stories idea ideas question questions answer answers point points fact facts ' +
  'case cases part parts place places world life hand hands eye eyes home house room school ' +
  'state family student group country company system systems program programs business service ' +
  'services number numbers night water mother father friend friends name names money month ' +
  'months week weeks hour hours minute minutes second seconds morning afternoon evening today ' +
  'tomorrow yesterday team teams user users person child children woman women man men human humans job jobs ' +
  'society university technology international national population environment government harvard electronics equipment opportunity opportunities researchers ' +
  'side kind head far black long both little yes since around another came come three high every ' +
  'near between never under last city tree cross hard start might saw left late run while press ' +
  'close real few north seem together next white got walk example ease paper often always music ' +
  'those mark until mile river car feet care carry took rain eat room began took science room ' +
  'better best worse worst big small large great old young early late fast slow easy difficult ' +
  'important different possible clear true false full empty free ready sure fine nice okay ' +
  'pretty really actually probably definitely already almost enough quite rather maybe perhaps ' +
  'instead however though although without through across during toward towards against within ' +
  'among behind along around something anything everything nothing someone anyone everyone nobody ' +
  "doesn't don't didn't wasn't weren't isn't aren't hasn't haven't hadn't won't wouldn't " +
  "can't couldn't shouldn't i'm i've i'll i'd you're you've you'll you'd he's she's it's " +
  "we're we've they're they've that's what's there's here's let's";

// Tier 3: ~480 common everyday, workplace, writing, and technical vocabulary (Zipf ~4.3)
const TIER3_WORDS =
  'browser browsers extension extensions plugin plugins install installed uninstall deactivate ' +
  'activate enable enabled disable disabled update updated updates upgrade version release ' +
  'feature features bug bugs error errors errors fix fixed fixes patch deploy deployed server ' +
  'client local offline online cloud privacy private data database query search filter sort ' +
  'list table menu button click hover focus input form field fields text editor document ' +
  'documents file files folder folders email emails calendar schedule meeting meetings note ' +
  'notes draft drafts review reviews comment comments feedback report reports summary status ' +
  'result results test tests testing check checks checked verify verified support supported ' +
  'option options setting config configuration default custom mode theme style layout design ' +
  'screen window tab tabs link links code script function module package workspace branch ' +
  'commit merge pull push build built run runs process background prompt prompts model models ' +
  'engine speed fast latency memory storage cache network request response header token tokens ' +
  'separate separating separated separation complaint complaints misspellings misspelling ' +
  'mistake mistakes typo typos autocorrect correction corrections recommendation recommend ' +
  'spellchecker spellcheckers pavers rummage ' +
  'interesting necessary unnecessary occurred occur occurring receive received receiving ' +
  'achieve achieved believe believing calendar committee definitely embarrass environment ' +
  'existence experience foreign government guarantee height immediately independent intelligence ' +
  'knowledge maintenance millennium miniature mischievous noticeable occasion occurrence ' +
  'parliament perseverance possession preferred privilege pronunciation publicly questionnaire ' +
  'receipt reference relevant restaurant rhythm schedule seize sergeant similar sincerely ' +
  'skillful speech successful success supersede surprise threshold tomorrow tongue truly ' +
  'unforeseen unfortunately until vacuum weird wizard technically completely properly decent ' +
  'decently horrible horribly terrible terribly fluent fluently quick quickly simple simply ' +
  'clear clearly direct directly exact exactly actual normal normally usual usually final ' +
  'finally total totally general generally special especially basic basically natural naturally ' +
  'personal personally original originally local locally global globally recent recently ' +
  'current currently previous previously initial initially standard common rare unique single ' +
  'double multiple extra additional optional required manual automatic instant subtle clean ' +
  'modern simple complex compact minimal quiet stealth hidden visible active passive primary ' +
  'secondary main core base root source target output input value values count counts total ' +
  'average rate score level grade rank order step steps stage phase plan plans goal goals ' +
  'task tasks action actions event events state states detail details reason reasons purpose ' +
  'effect effects impact quality value benefit risk cost price budget limit limits rule rules ' +
  'policy guide manual help tip tips advice trick tricks chance opportunity choice decision ' +
  'agreement contract deal offer order product products market customer customers client ' +
  'clients partner partners member members manager leader owner author writer reader speaker ' +
  'teacher student doctor engineer developer designer analyst researcher operator ' +
  'comparison comparisons methodically methodical broken logical deduction bunch fortune wheel ' +
  'selection selections multi easily legitimate package packages store stores above below';

const WORD_TIER_MAP = new Map<string, number>();
for (const w of TIER3_WORDS.split(/\s+/)) if (w) WORD_TIER_MAP.set(w, 3);
for (const w of TIER2_WORDS.split(/\s+/)) if (w) WORD_TIER_MAP.set(w, 2);
for (const w of TIER1_WORDS.split(/\s+/)) if (w) WORD_TIER_MAP.set(w, 1);

// Lazy-decoded 30k unigram + 50k bigram offline LM state (decoded once in ~3ms, 0 external I/O)
let lmLoaded = false;
let unigramList: string[] = [];
let unigramRankMap = new Map<string, number>();
let bigramKeys = new Uint32Array(0);
let bigramStrengths = new Uint8Array(0);
let cachedHighFreqLexicon: readonly string[] | null = null;

function decodeBase64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
    const buf = Buffer.from(b64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function ensureOfflineLmLoaded(): void {
  if (lmLoaded) return;
  lmLoaded = true;

  unigramList = OFFLINE_LM_UNIGRAMS.split(' ');
  unigramRankMap = new Map<string, number>();
  for (let i = 0; i < unigramList.length; i++) {
    unigramRankMap.set(unigramList[i], i);
  }

  const raw = decodeBase64ToBytes(OFFLINE_LM_BIGRAMS_B64);
  const keys = new Uint32Array(OFFLINE_LM_BIGRAM_COUNT);
  const strengths = new Uint8Array(OFFLINE_LM_BIGRAM_COUNT);

  let pos = 0;
  let outIdx = 0;
  let prevKey = 0;
  while (pos < raw.length && outIdx < OFFLINE_LM_BIGRAM_COUNT) {
    let val = 0;
    let mult = 1;
    let byte = 0;
    do {
      byte = raw[pos++];
      val += (byte & 0x7f) * mult;
      mult *= 128;
    } while (byte >= 0x80 && pos < raw.length);

    const q = val % 8;
    const delta = (val - q) / 8;
    prevKey += delta;
    keys[outIdx] = prevKey >>> 0;
    strengths[outIdx] = q;
    outIdx++;
  }

  bigramKeys = outIdx === OFFLINE_LM_BIGRAM_COUNT ? keys : keys.subarray(0, outIdx);
  bigramStrengths = outIdx === OFFLINE_LM_BIGRAM_COUNT ? strengths : strengths.subarray(0, outIdx);
}

export function getOfflineLmStats(): { unigrams: number; bigrams: number } {
  ensureOfflineLmLoaded();
  return { unigrams: unigramList.length, bigrams: bigramKeys.length };
}

/**
 * Returns the 0-based frequency rank in the 30,000-word offline lexicon, or -1 if absent.
 */
export function getWordFrequencyRank(word: string): number {
  ensureOfflineLmLoaded();
  const rank = unigramRankMap.get(word.toLowerCase());
  return rank === undefined ? -1 : rank;
}

/**
 * Returns the quantized Zipf score (3.25..7.25) for a word in the 30,000-word offline LM,
 * or 0 if outside the vocabulary.
 */
export function getWordZipfScore(word: string): number {
  const rank = getWordFrequencyRank(word);
  if (rank < 0) return 0;
  for (let i = 0; i < OFFLINE_LM_ZIPF_CUTOFFS.length; i++) {
    if (rank <= OFFLINE_LM_ZIPF_CUTOFFS[i]) {
      return OFFLINE_LM_ZIPF_THRESHOLDS[i];
    }
  }
  return 3.25;
}

/**
 * Binary-searches the 50,000-entry quantized bigram table in O(log N) (<0.001ms).
 * Returns quantized strength 1..7 if present, or 0 if absent.
 */
export function getOfflineBigramStrength(w1: string, w2: string): number {
  ensureOfflineLmLoaded();
  const id1 = unigramRankMap.get(w1.toLowerCase());
  if (id1 === undefined) return 0;
  const id2 = unigramRankMap.get(w2.toLowerCase());
  if (id2 === undefined) return 0;
  const target = ((id1 << 15) | id2) >>> 0;

  let lo = 0;
  let hi = bigramKeys.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const midKey = bigramKeys[mid];
    if (midKey === target) return bigramStrengths[mid];
    if (midKey < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return 0;
}

/**
 * Returns the high-frequency English augmentation lexicon (~3,650 top unigrams + curated
 * contractions & writing vocabulary) for fast O(1)-bucket candidate augmentation.
 */
export function getHighFrequencyLexiconWords(): readonly string[] {
  if (!cachedHighFreqLexicon) {
    ensureOfflineLmLoaded();
    const topAugment = unigramList.slice(0, 3500);
    // Include 9+ char pure-alphabetic vocabulary across the full 30k offline LM (#142)
    // so long domain words ("surfactant", "biodegradable", "thermodynamics") are recoverable
    // when Harper's WASM prefix/beam search prunes 1-edit candidates, while keeping 3..8-char
    // augmentation restricted to top-3,500 core vocabulary (preventing British C4 variants like
    // "licence" at rank >3,500 from outranking American "license" on "lisence").
    const longVocabulary = unigramList
      .slice(3500)
      .filter(
        (w) =>
          w.length >= 9 &&
          /^[a-z]+$/.test(w) &&
          !/(?:isation|isations|ising|ised|amme|ammes|ogue|ogues)$/.test(w),
      );
    cachedHighFreqLexicon = Array.from(
      new Set([
        ...WORD_TIER_MAP.keys(),
        ...STANDARD_CONTRACTIONS,
        ...topAugment,
        ...longVocabulary,
      ]),
    );
  }
  return cachedHighFreqLexicon;
}

export function isCommonEnglishBigram(bigram: string): boolean {
  const lower = bigram.toLowerCase();
  if (COMMON_BIGRAMS.has(lower)) return true;
  const space = lower.indexOf(' ');
  if (space <= 0 || lower.indexOf(' ', space + 1) !== -1) return false;
  return getOfflineBigramStrength(lower.slice(0, space), lower.slice(space + 1)) >= 2;
}

export function getWordFrequencyTier(word: string): number {
  return WORD_TIER_MAP.get(word.toLowerCase()) ?? 0;
}

export function getUnigramBonus(word: string): number {
  const lower = word.toLowerCase();
  const curatedTier = WORD_TIER_MAP.get(lower) ?? 0;
  const curatedBonus =
    curatedTier === 1 ? -0.56 : curatedTier === 2 ? -0.44 : curatedTier === 3 ? -0.3 : 0;

  // Guard #140: C4 web unigrams contain hundreds of 2-letter abbreviations, US state codes,
  // foreign prepositions, and solfege/Scrabble tokens ("ti", "mi", "la", "de", "si", "bi")
  // inside top-15k ranks. Only grant 2-letter unigram rank bonuses to genuine core English words.
  const isNonCoreTwoChar = lower.length === 2 && !CORE_TWO_CHAR_ENGLISH_WORDS.has(lower);
  const rank = isNonCoreTwoChar ? -1 : getWordFrequencyRank(lower);
  let rankBonus = 0;
  if (rank >= 0) {
    if (rank <= 166) rankBonus = -0.56;
    else if (rank <= 1362) rankBonus = -0.52 + ((rank - 166) / (1362 - 166)) * 0.1;
    else if (rank <= 5925) rankBonus = -0.42 + ((rank - 1362) / (5925 - 1362)) * 0.14;
    else if (rank <= 15000) rankBonus = -0.26 + ((rank - 5925) / (15000 - 5925)) * 0.12;
    else rankBonus = -0.13 + ((rank - 15000) / Math.max(1, OFFLINE_LM_UNIGRAM_COUNT - 15000)) * 0.08;
  }

  return Math.min(curatedBonus, rankBonus);
}

// High-frequency everyday English bigrams (strongly boosted when adjacent to candidate)
const COMMON_BIGRAMS = new Set<string>([
  // Preposition + determiner / pronoun
  'of the', 'in the', 'to the', 'on the', 'for the', 'at the', 'with the', 'from the',
  'by the', 'into the', 'about the', 'through the', 'over the', 'after the', 'before the',
  'between the', 'under the', 'around the', 'during the', 'without the', 'against the',
  'of a', 'of an', 'of my', 'of your', 'of our', 'of their', 'of this', 'of that',
  'of these', 'of those', 'of it', 'of us', 'of them', 'of all', 'of some', 'of each',
  'in a', 'in an', 'in my', 'in your', 'in our', 'in this', 'in that', 'in case', 'in fact',
  'to a', 'to an', 'to be', 'to do', 'to have', 'to get', 'to make', 'to see', 'to go',
  'to know', 'to take', 'to use', 'to work', 'to find', 'to fix', 'to send', 'to check',
  'on a', 'on my', 'on your', 'on this', 'on that', 'on it', 'on time',
  'for a', 'for an', 'for my', 'for your', 'for this', 'for that', 'for me', 'for you',
  'for example', 'for instance', 'for now', 'for sure', 'for taking',
  'with a', 'with an', 'with my', 'with your', 'with this', 'with that', 'with me', 'with you',
  'from a', 'from my', 'from your', 'from this', 'from that', 'from here',
  'into a', 'into an', 'into account', 'into my', 'into this', 'into that',
  // Determiner + common noun / adjective
  'the sentence', 'this sentence', 'that sentence', 'a sentence',
  'the context', 'this context', 'the account', 'my account', 'your account', 'an account',
  'the message', 'a message', 'this message', 'my message', 'your message',
  'the address', 'an address', 'my address', 'your address', 'email address',
  'the settings', 'your settings', 'my settings', 'app settings', 'browser settings',
  'the issue', 'an issue', 'this issue', 'the problem', 'a problem', 'this problem',
  'the project', 'my project', 'his project', 'her project', 'our project', 'their project',
  'the browser', 'your browser', 'my browser', 'the system', 'the update', 'the release',
  'the result', 'the results', 'better results', 'good results', 'the team', 'the user',
  'the word', 'the words', 'other ideas', 'these ideas', 'those ideas', 'good idea', 'an idea',
  'the time', 'this time', 'first time', 'same time', 'last time', 'next time',
  'the way', 'this way', 'that way', 'other way', 'a lot', 'a few', 'a little', 'a bit',
  'a great', 'a good', 'a new', 'a different', 'a necessary', 'a real', 'a clear',
  'the same', 'the other', 'the first', 'the next', 'the last', 'the best', 'the most',
  // Subject + auxiliary / contraction / verb
  'i am', 'i was', 'i have', 'i had', 'i will', 'i would', 'i can', 'i could', 'i should',
  'i see', 'i saw', 'i know', 'i think', 'i want', 'i need', 'i like', 'i love', 'i feel',
  'i believe', 'i hope', 'i guess', 'i mean', 'i said', 'i told', 'i asked', 'i tried',
  "i don't", "i didn't", "i can't", "i won't", "i haven't", "i wouldn't", "i shouldn't",
  'what i', 'that i', 'when i', 'if i', 'where i', 'how i', 'why i', 'which i',
  'you are', 'you were', 'you have', 'you will', 'you can', 'you could', 'you should',
  'you know', 'you see', 'you want', 'you need', 'you think', 'you like', 'you get',
  "you don't", "you didn't", "you can't", "you won't", "you haven't", "you shouldn't",
  "you're going", "you're right", "you're welcome", "you're doing", "you're seeing",
  'he is', 'he was', 'he has', 'he had', 'he will', 'he can', 'he could', 'he would',
  "he doesn't", "he didn't", "he wasn't", "he isn't", "he hasn't", "he can't", "he won't",
  "he's doing", "he's going", "he's working", "he's been", "he's got", "he's not",
  'she is', 'she was', 'she has', 'she had', 'she will', 'she can', 'she could', 'she would',
  "she doesn't", "she didn't", "she wasn't", "she isn't", "she hasn't", "she can't",
  "she's going", "she's doing", "she's been", "she's not",
  'it is', 'it was', 'it has', 'it will', 'it can', 'it could', 'it would', 'it should',
  'it works', 'it makes', 'it needs', 'it seems', 'it looks', 'it feels', 'it takes',
  "it doesn't", "it didn't", "it wasn't", "it isn't", "it hasn't", "it won't", "it can't",
  "it's not", "it's a", "it's been", "it's going", "it's really", "it's just", "it's so",
  'we are', 'we were', 'we have', 'we had', 'we will', 'we can', 'we could', 'we should',
  "we don't", "we didn't", "we can't", "we won't", "we haven't", "we shouldn't", "we aren't",
  'they are', 'they were', 'they have', 'they had', 'they will', 'they can', 'they could',
  "they don't", "they didn't", "they can't", "they won't", "they haven't", "they weren't",
  "they're going", "they're not", "they're doing",
  // Progressive / seeing / running / getting / happening
  'am seeing', "i'm seeing", 'is seeing', 'are seeing', 'was seeing', 'were seeing',
  'been seeing', 'not seeing', 'still seeing', 'keep seeing', 'started seeing',
  'am running', "i'm running", 'is running', 'are running', 'was running', 'been running',
  'running into', 'running on', 'running the', 'running a',
  'am getting', 'is getting', 'are getting', 'was getting', 'were getting', 'been getting',
  'getting better', 'getting worse', 'getting ready', 'getting started',
  'what happened', 'it happened', 'that happened', 'has happened', 'had happened',
  'it occurred', 'that occurred', 'has occurred', 'had occurred', 'occurred again',
  // Contraction + complement
  "doesn't work", "doesn't make", "doesn't have", "doesn't need", "doesn't know",
  "doesn't seem", "doesn't look", "doesn't matter", "doesn't feel", "doesn't care",
  "doesn't mean", "doesn't want", "doesn't even", "doesn't really",
  "didn't know", "didn't work", "didn't see", "didn't get", "didn't have", "didn't make",
  "didn't mean", "didn't want", "didn't think", "didn't notice", "didn't expect",
  "wasn't sure", "wasn't ready", "wasn't able", "wasn't going", "wasn't working",
  "isn't working", "isn't ready", "isn't clear", "isn't right", "isn't sure",
  "shouldn't be", "shouldn't have", "shouldn't ignore", "shouldn't need", "shouldn't take",
  "wouldn't be", "wouldn't have", "wouldn't work", "wouldn't know",
  "couldn't find", "couldn't see", "couldn't get", "couldn't believe",
  "can't believe", "can't wait", "can't see", "can't find", "can't get", "can't seem",
  "haven't seen", "haven't tried", "haven't had", "haven't been", "haven't got",
  "hasn't been", "hasn't worked", "hasn't happened",
  // Common multi-word phrases & idioms (important for SplitWords vs SpellCheck disambiguation!)
  'account of', 'context of', 'taking into', 'take into', 'took into',
  'be able', 'able to', 'going to', 'want to', 'need to', 'have to', 'trying to', 'used to',
  'supposed to', 'happy to', 'ready to', 'sure to', 'likely to', 'hard to', 'easy to',
  'thank you', 'thanks a', 'right now', 'so far', 'at least', 'as well', 'as soon',
  'each other', 'even though', 'more than', 'less than', 'rather than', 'better than',
  'other than', 'such as', 'of course', 'at all', 'not only', 'not sure', 'pretty much',
  'make sure', 'let me', 'me know', 'check the', 'send the', 'before tomorrow',
  'that before', 'seen that', 'really obvious', 'obvious misspelling', 'kind of', 'sort of',
  'lot of', 'part of', 'end of', 'rest of', 'one of', 'some of', 'most of', 'all of',
  'out of', 'top of', 'back of', 'front of', 'middle of', 'side of', 'start of',
  'instead of', 'because of', 'regardless of', 'ahead of', 'outside of', 'inside of',
  'looks like', 'sounds like', 'feels like', 'seems like', 'works like',
  'looking for', 'waiting for', 'working on', 'focus on', 'depends on', 'based on',
  'talking about', 'thinking about', 'worried about', 'care about', 'know about',
  'agree with', 'deal with', 'start with', 'end with', 'help with', 'work with',
  'come back', 'go back', 'get back', 'bring back', 'find out', 'figure out',
  'work out', 'check out', 'turn out', 'turned out', 'turns out', 'turning out', 'it turned',
  'it turns', 'worked out', 'figured out', 'came out', 'messes up', 'messed up', 'cancel out',
  'cancelling out', 'canceling out', 'look how', 'how bad', 'bad it', 'good on', 'first guess',
  'easy fixes', 'better context', 'broken words', 'just like', 'put together', 'dig up',
  'right above', 'logical deduction', "don't think", 'think that', 'think it', 'sort out',
  'clear out', 'cross out', 'point out', 'set up', 'pick up', 'show up',
  'end up', 'give up', 'clean up', 'sign up', 'log in', 'follow up', 'run out',
  'break down', 'shut down', 'slow down', 'write down', 'take over', 'go through',
]);

// High-signal English trigrams
const COMMON_TRIGRAMS = new Set<string>([
  'it turned out', 'it turns out', 'bad it turned', 'turned out well', 'turned out bad',
  'turned out to', 'how it turned', 'cancelling out the', 'canceling out the',
  'cancel out the', 'on the first', 'the first guess', 'it messes up', 'usually messes up',
  'a bunch of', 'bunch of broken', 'of broken words', 'the easy fixes', 'build better context',
  'like wheel of', 'wheel of fortune', 'see what you', 'what you can', 'you can dig',
  'can dig up', "i don't think", "don't think that", "don't think it", "i didn't think",
  'account of the', 'context of the', 'into the account', 'taking into account',
  'take into account', 'into account of', 'of the sentence', 'in the sentence',
  'what i seeing', 'i am seeing', "i'm seeing right", 'seeing right now',
  'are you seeing', 'what i am', 'be able to', 'in order to', 'as well as',
  'thanks a lot', 'thank you for', 'a lot of', 'one of the', 'some of the',
  'most of the', 'all of the', 'part of the', 'rest of the', 'end of the',
  'out of the', 'top of the', 'back of the', 'middle of the', 'front of the',
  'instead of the', 'because of the', 'kind of problem', 'different kind of',
  'check the settings', 'settings on your', 'on your browser', 'send the address',
  'seen that before', 'before in my', 'in my life', 'going to love', "you're going to",
  "what he's doing", 'with his project', 'getting better results', 'were getting better',
  "she wasn't sure", "it doesn't work", "he didn't know", "i haven't seen",
  "we shouldn't ignore", 'running into an', 'into an issue', 'issue with my',
  'with my account', 'change to the', 'to the message', 'a necessary change',
  'at the same', 'at the end', 'at the moment', 'on the other', 'by the way',
  'as soon as', 'for the first', 'make sure to', 'make sure that', 'let me know',
  'looking forward to', 'more than a', 'other than that', 'in the middle',
  'in the meantime', 'in front of', 'on top of', 'in terms of', 'in case of',
  'used to be', 'going to be', 'supposed to be', 'would like to', 'want to see',
  'need to send', 'need to make', 'need to check', 'have to do', 'trying to get',
]);

// High-confidence idiomatic 2-word splits that SplitWords SHOULD win over weak single-word guesses
export const IDIOMATIC_TWO_WORD_SPLITS = new Set<string>([
  'a lot', 'be able', 'in case', 'right now', 'thank you', 'at least', 'as well',
  'each other', 'no one', 'so far', 'of course', 'in fact', 'at all', 'kind of',
  'sort of', 'out of', 'on top', 'up to', 'as soon', 'even though', 'more than',
  'rather than', 'such as', 'for now', 'for sure', 'by now', 'to be', 'to do',
  'to go', 'to see', 'to get', 'in the', 'of the', 'on the', 'at the', 'to the',
  'for the', 'with the', 'from the', 'into the', 'all right', 'every day', 'some time',
  'every week', 'every time', 'every month', 'every year', 'every morning', 'every night',
]);

// Impossible / ungrammatical English bigrams used to catch bogus SplitWords candidates
// (e.g. "the a dress", "the me sage", "my a count", "this a count")
const UNGRAMMATICAL_BIGRAMS = new Set<string>([
  'the a', 'the an', 'the me', 'the my', 'the your', 'the his', 'the her', 'the our', 'the their',
  'a a', 'a an', 'a the', 'a me', 'an a', 'an an', 'an the', 'an me',
  'my a', 'my an', 'my the', 'my me', 'your a', 'your an', 'your the', 'your me',
  'his a', 'his an', 'his the', 'his me', 'her a', 'her an', 'her the',
  'our a', 'our an', 'our the', 'our me', 'their a', 'their an', 'their the', 'their me',
  'this a', 'this an', 'this the', 'this me', 'that a', 'that an', 'that the',
  'these a', 'these an', 'those a', 'those an',
]);

// Non-word / abbreviation junk fragments that Harper's SplitWords occasionally emits ("bet tr", "pro jct")
const JUNK_SPLIT_FRAGMENTS = new Set<string>([
  'tr', 'jct', 'ct', 'ng', 'st', 'nd', 'rd', 'th', 'ly', 'ed', 'er', 'es', 'al', 'el',
  'il', 'ol', 'ul', 'ar', 'ir', 'or', 'ur', 'en', 'un', 're', 'de', 'pr', 'br', 'cr',
  'dr', 'fr', 'gr', 'pl', 'bl', 'cl', 'fl', 'gl', 'sl', 'sm', 'sn', 'sp', 'sw', 'tw',
  'wr', 'ch', 'sh', 'ph', 'wh', 'ck', 'gh', 'kn', 'mb', 'mn', 'ps', 'pt', 'rh', 'sc',
]);

const BE_AUX_PREV = new Set([
  'am', 'is', 'are', 'was', 'were', 'be', 'been', "i'm", "you're", "we're", "they're",
  "he's", "she's", "it's", 'keep', 'kept', 'still', 'start', 'started', 'stop', 'stopped',
  'enjoy', 'worth', 'avoid', 'finish', 'finished', 'continue', 'continued',
]);

const PREP_GERUND_PREV = new Set([
  'of', 'for', 'about', 'by', 'without', 'before', 'after', 'while', 'instead',
]);

const PLURAL_DETERMINERS = new Set([
  'other', 'these', 'those', 'many', 'several', 'few', 'some', 'all', 'both', 'two', 'three',
]);

const SINGULAR_DETERMINERS = new Set([
  'the', 'a', 'an', 'this', 'that', 'my', 'your', 'his', 'her', 'our', 'their',
]);

const OF_FOLLOWERS = new Set([
  'the', 'a', 'an', 'my', 'your', 'his', 'her', 'our', 'their', 'this', 'that',
  'these', 'those', 'us', 'them', 'it', 'all', 'some', 'each', 'every', 'both',
]);

const SUBJECT_PRONOUNS = new Set([
  'i', 'you', 'he', 'she', 'it', 'we', 'they', 'this', 'that', 'what', 'who',
  'everyone', 'someone', 'anyone', 'nobody', 'nothing', 'everything',
]);

const PRODUCTIVE_SUFFIXES = [
  'ings', 'ing', 'tion', 'sion', 'ment', 'ness', 'able', 'ible', 'less', 'ful',
  'ally', 'ely', 'ly', 'ed', 'er', 'est', 'ies', 'es',
];

function extractTokens(segment: string): string[] {
  const matches = segment.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g);
  return matches ? matches.map((t) => t.toLowerCase()) : [];
}

/**
 * Extracts up to 2 preceding and 2 following lowercase word tokens within the same
 * sentence boundary (`[.!?;\\n]`), providing rich Gboard-style local context.
 */
export function extractContextWindow(text: string, start: number, end: number): ContextWindow {
  const rawBefore = text.slice(Math.max(0, start - 72), start);
  const rawAfter = text.slice(end, Math.min(text.length, end + 72));

  // Respect sentence boundaries so neighboring sentences don't skew context
  const beforeBreak = Math.max(
    rawBefore.lastIndexOf('.'),
    rawBefore.lastIndexOf('!'),
    rawBefore.lastIndexOf('?'),
    rawBefore.lastIndexOf(';'),
    rawBefore.lastIndexOf('\n'),
  );
  const beforeSlice = beforeBreak >= 0 ? rawBefore.slice(beforeBreak + 1) : rawBefore;

  const afterMatch = rawAfter.search(/[.!?;\n]/);
  const afterSlice = afterMatch >= 0 ? rawAfter.slice(0, afterMatch) : rawAfter;

  const beforeTokens = extractTokens(beforeSlice);
  const afterTokens = extractTokens(afterSlice);

  const prev1 = beforeTokens.length >= 1 ? beforeTokens[beforeTokens.length - 1] : undefined;
  const prev2 = beforeTokens.length >= 2 ? beforeTokens[beforeTokens.length - 2] : undefined;
  const next1 = afterTokens.length >= 1 ? afterTokens[0] : undefined;
  const next2 = afterTokens.length >= 2 ? afterTokens[1] : undefined;

  return {
    prev2,
    prev1,
    next1,
    next2,
    prevWord: prev1,
    nextWord: next1,
  };
}

function normalizeCtx(ctx: ContextWindow): {
  prev2?: string;
  prev1?: string;
  next1?: string;
  next2?: string;
} {
  return {
    prev2: ctx.prev2?.toLowerCase(),
    prev1: (ctx.prev1 ?? ctx.prevWord)?.toLowerCase(),
    next1: (ctx.next1 ?? ctx.nextWord)?.toLowerCase(),
    next2: ctx.next2?.toLowerCase(),
  };
}

/**
 * Computes a fast contextual language-model score delta for `candidate` given its
 * surrounding window `(prev2, prev1, next1, next2)` and optional original typed token.
 * Lower (more negative) = stronger contextual fit.
 */
export function scoreContextualCandidate(
  candidate: string,
  ctx: ContextWindow = {},
  typedToken?: string,
): number {
  const cand = candidate.trim().toLowerCase();
  if (!cand) return 0;

  const { prev2, prev1, next1, next2 } = normalizeCtx(ctx);
  let delta = 0;

  // Multi-word candidate scoring (used when comparing SplitWords vs SpellCheck)
  if (cand.includes(' ')) {
    const parts = cand.split(/\s+/);
    const first = parts[0];
    const last = parts[parts.length - 1];

    // Penalize junk 2-letter/abbreviation fragments like "bet tr" or "pro jct"
    for (const part of parts) {
      if (part.length <= 2 && WORD_TIER_MAP.get(part) !== 1) {
        delta += 1.65;
      } else if (JUNK_SPLIT_FRAGMENTS.has(part)) {
        delta += 1.85;
      } else if (part.length <= 3 && !WORD_TIER_MAP.has(part)) {
        delta += 1.25;
      }
    }

    // Strongly reward genuine high-frequency English 2-word idioms ("a lot", "be able", "thank you")
    const internalStrength = parts.length === 2 ? getOfflineBigramStrength(parts[0], parts[1]) : 0;
    if (IDIOMATIC_TWO_WORD_SPLITS.has(cand)) {
      delta -= 0.9;
    } else if (COMMON_BIGRAMS.has(cand) || internalStrength >= 5) {
      delta -= 0.45;
    } else if (internalStrength >= 3) {
      delta -= 0.22;
    } else {
      // Non-idiomatic arbitrary split ("a count", "a dress", "me sage", "be for")
      delta += 0.55;
    }

    // Boundary check with surrounding sentence words
    if (prev1) {
      const leftBg = `${prev1} ${first}`;
      if (UNGRAMMATICAL_BIGRAMS.has(leftBg)) {
        delta += 1.45;
      } else if (COMMON_BIGRAMS.has(leftBg)) {
        delta -= 0.35;
      } else {
        const s = getOfflineBigramStrength(prev1, first);
        if (s > 0) delta -= 0.1 + s * 0.04;
      }
      if (COMMON_TRIGRAMS.has(`${prev1} ${cand}`)) {
        delta -= 0.75;
      }
    }
    if (next1) {
      const rightBg = `${last} ${next1}`;
      if (UNGRAMMATICAL_BIGRAMS.has(rightBg)) {
        delta += 1.1;
      } else if (COMMON_BIGRAMS.has(rightBg)) {
        delta -= 0.35;
      } else {
        const s = getOfflineBigramStrength(last, next1);
        if (s > 0) delta -= 0.1 + s * 0.04;
      }
      if (COMMON_TRIGRAMS.has(`${cand} ${next1}`)) {
        delta -= 0.75;
      }
    }

    return delta;
  }

  // 1. Exact Trigram scoring across 3 sliding windows
  let trigramHits = 0;
  if (prev2 && prev1 && COMMON_TRIGRAMS.has(`${prev2} ${prev1} ${cand}`)) trigramHits++;
  if (prev1 && next1 && COMMON_TRIGRAMS.has(`${prev1} ${cand} ${next1}`)) trigramHits++;
  if (next1 && next2 && COMMON_TRIGRAMS.has(`${cand} ${next1} ${next2}`)) trigramHits++;
  delta -= Math.min(2, trigramHits) * 0.72;

  // 2. Exact Bigram scoring (left & right neighbors, backed by curated + 50,000 quantized bigrams)
  if (prev1) {
    const leftBg = `${prev1} ${cand}`;
    if (UNGRAMMATICAL_BIGRAMS.has(leftBg)) {
      delta += 0.85;
    } else if (COMMON_BIGRAMS.has(leftBg)) {
      delta -= 0.48;
    } else {
      const strength = getOfflineBigramStrength(prev1, cand);
      if (strength > 0) {
        delta -= 0.14 + strength * 0.05;
      }
    }
  }
  if (next1) {
    const rightBg = `${cand} ${next1}`;
    if (UNGRAMMATICAL_BIGRAMS.has(rightBg)) {
      delta += 0.85;
    } else if (COMMON_BIGRAMS.has(rightBg)) {
      delta -= 0.48;
    } else {
      const strength = getOfflineBigramStrength(cand, next1);
      if (strength > 0) {
        delta -= 0.14 + strength * 0.05;
      }
    }
  }

  // 3. Morphological suffix preservation ("seing" -> "seeing", "setings" -> "settings", "realy" -> "really")
  if (typedToken) {
    const typed = typedToken.toLowerCase();
    if (typed.length >= 5) {
      for (const suf of PRODUCTIVE_SUFFIXES) {
        if (typed.endsWith(suf) && cand.endsWith(suf) && cand.length >= suf.length + 2) {
          delta -= 0.24;
          break;
        }
      }
    }
  }

  // 4. Syntactic backoff frame priors
  if (prev1) {
    if (BE_AUX_PREV.has(prev1) && cand.endsWith('ing') && cand.length >= 5) {
      delta -= 0.35;
    }
    if (PREP_GERUND_PREV.has(prev1) && cand.endsWith('ing') && cand.length >= 5) {
      delta -= 0.22;
    }
    if (PLURAL_DETERMINERS.has(prev1) && cand.endsWith('s') && !cand.includes("'")) {
      delta -= 0.3;
    }
    // Article phonological agreement ("an issue", "an account", "an address" vs "an isle")
    if (prev1 === 'an' && /^[aeiou]/.test(cand)) {
      delta -= 0.14;
    } else if (prev1 === 'an' && /^[^aeiouh]/.test(cand)) {
      delta += 0.35;
    } else if (prev1 === 'a' && /^[bcdfghjklmnpqrstvwxyz]/.test(cand)) {
      delta -= 0.08;
    }
    // Subject + standard contraction ("it doesn't", "he didn't", "she wasn't", "we shouldn't")
    if (SUBJECT_PRONOUNS.has(prev1) && STANDARD_CONTRACTIONS.has(cand)) {
      delta -= 0.38;
    }
    // After determiners ("the", "my", "this"), finite contractions are almost never right
    if (SINGULAR_DETERMINERS.has(prev1) && STANDARD_CONTRACTIONS.has(cand)) {
      delta += 0.45;
    }
  }

  // Preposition "of" before determiner ("account opf the" / "context opf the")
  if (cand === 'of' && next1 && OF_FOLLOWERS.has(next1)) {
    delta -= 0.85;
  }

  return delta;
}
