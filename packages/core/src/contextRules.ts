import {
  getOfflineBigramStrength,
  getWordFrequencyRank,
  getWordFrequencyTier,
  isCommonEnglishBigram,
} from './contextualLm.js';
import {
  CURATED_THUMB_TYPO_TARGETS,
  TWO_CHAR_DROP_TARGETS,
  augmentSpellingCandidates,
  extractContextWindow,
  keyboardWeightedDistance,
  rerankSpellingSuggestions,
} from './reranker.js';
import { buildGrammarLesson } from './tutor.js';
import type { GrammarIssue, GrammarLesson, IssueCategory, IssueSuggestion, TextSpan } from './types.js';

interface PatternRule {
  ruleId: string;
  lintKind: string;
  category: IssueCategory;
  regex: RegExp;
  getReplacement: (match: RegExpExecArray) => string | null;
  getTargetSpan?: (match: RegExpExecArray) => TextSpan;
  message: (match: RegExpExecArray, replacement: string) => string;
  lesson: Omit<GrammarLesson, 'ruleId'>;
  safeForSpellingFix?: boolean;
  safeForBulkFix?: boolean;
  guard?: (match: RegExpExecArray, fullText: string) => boolean;
}

function preserveCase(source: string, replacement: string): string {
  if (!source || !replacement) return replacement;
  if (source === source.toUpperCase() && source.length > 1) {
    return replacement.toUpperCase();
  }
  if (source[0] === source[0].toUpperCase() && source[0] !== source[0].toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

/**
 * Computes the exact span of the trailing captured word `m[2]` inside a multi-whitespace match
 * so multiple spaces or `\r\n` between `m[1]` and `m[2]` never corrupt offsets.
 */
function secondWordSpan(m: RegExpExecArray): TextSpan {
  const start = m.index + m[0].length - m[2].length;
  return { start, end: start + m[2].length };
}

/**
 * Computes the exact span of the middle captured word `m[2]` in a 3-group match (`m[1] \s+ m[2] \s+ m[3]`).
 */
function middleWordSpan(m: RegExpExecArray): TextSpan {
  const afterFirst = m[0].slice(m[1].length);
  const wsLen = afterFirst.length - afterFirst.trimStart().length;
  const start = m.index + m[1].length + wsLen;
  return { start, end: start + m[2].length };
}

const WRITING_CONTEXT_RE =
  /\b(type|typed|typing|word|words|spell|spelled|spelling|misspell\w*|typo\w*|grammar|sentence\w*|write|wrote|written|writing|text|draft|fix|fixed|autocorrect|correct\w*|mistake\w*)\b/i;

const CONTEXT_PATTERN_RULES: PatternRule[] = [
  {
    ruleId: 'ContextFroToFor',
    lintKind: 'Typo',
    category: 'spelling',
    regex:
      /\b(fro)\s+(example|instance|the|this|that|these|those|a|an|me|us|him|her|them|most|many|all|some|people|students|children|work|now|sure|years|months|days|hours)\b/gi,
    guard: (match, fullText) => {
      const before = fullText.slice(Math.max(0, match.index - 12), match.index);
      return !/\bto\s+and\s+$/i.test(before);
    },
    getTargetSpan: (m) => ({ start: m.index, end: m.index + m[1].length }),
    getReplacement: (m) => preserveCase(m[1], 'for'),
    message: () => 'Transposed letters: did you mean "for" instead of "fro"?',
    lesson: {
      title: 'Transposed Real-Word Typo ("fro" → "for")',
      summary: '"Fro" is only used in the idiom "to and fro"; everywhere else it is a transposition typo for "for".',
      whyItMatters: 'Standard spellcheckers skip "fro" because it is in the dictionary.',
      tip: 'Unless you wrote "to and fro", replace "fro" with "for".',
      examples: [{ wrong: 'Fro example, local models run offline.', right: 'For example, local models run offline.' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextDontThingToThink',
    lintKind: 'WordChoice',
    category: 'grammar',
    regex:
      /\b(don't|doesn't|didn't|do\s+not|does\s+not|did\s+not|i|we|they|you|people)\s+(thing)\s+(it|that|this|they|he|she|we|i|you|so|about|there|most|many)\b/gi,
    getTargetSpan: middleWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'think'),
    message: () => 'Use the verb "think" here instead of the noun "thing".',
    lesson: {
      title: 'Verb "think" vs. Noun "thing"',
      summary: 'After a subject or auxiliary ("I don\'t", "we"), use the verb "think", not the noun "thing".',
      whyItMatters: '"Thing" and "think" differ by one letter, so spellcheckers never flag this slip.',
      tip: 'If the word describes a mental opinion or belief, end it with a "k": "think".',
      examples: [{ wrong: "I don't thing it will happen.", right: "I don't think it will happen." }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextEverydayAdverb',
    lintKind: 'Grammar',
    category: 'grammar',
    regex: /\b(everyday)(?=\s*(?:[.,;!?]|$|\b(?:instead|and|but|or|so|because|when|while|to|for|at|in|with|without|after|before)\b))/gi,
    guard: (match, fullText) => {
      const before = fullText.slice(Math.max(0, match.index - 16), match.index);
      // Do not rewrite "an everyday", "the everyday", "their everyday"
      if (/\b(a|an|the|my|your|our|their|his|her|its|this|that)\s+$/i.test(before)) {
        return false;
      }
      return true;
    },
    getTargetSpan: (m) => ({ start: m.index, end: m.index + m[1].length }),
    getReplacement: (m) => preserveCase(m[1], 'every day'),
    message: () => 'Use two words ("every day") when meaning "each day" rather than the adjective "everyday".',
    lesson: {
      title: '"Every day" (Each Day) vs. "Everyday" (Ordinary)',
      summary: '"Everyday" (one word) is an adjective placed before a noun ("everyday life"). "Every day" (two words) means "each day".',
      whyItMatters: 'Writers frequently merge "every day" at the end of a clause.',
      tip: 'If you can substitute "each day", write it as two words: "every day".',
      examples: [{ wrong: 'They do not have to go to work everyday.', right: 'They do not have to go to work every day.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextModalEffectToAffect',
    lintKind: 'WordChoice',
    category: 'grammar',
    regex:
      /\b(can|could|will|would|may|might|should|must|directly|negatively|positively|adversely|seriously|greatly)\s+(effect)\b/gi,
    guard: (match, fullText) => {
      const after = fullText.slice(match.index + match[0].length, match.index + match[0].length + 40);
      // Preserve idiomatic transitive verb "effect change / effect a cure / effect disappearance / effect delivery" (#141)
      if (
        /^\s+(?:a\s+|an\s+|the\s+|any\s+|real\s+|lasting\s+|positive\s+|meaningful\s+|immediate\s+|complete\s+|prompt\s+|rapid\s+|substantial\s+|significant\s+)?(?:change|changes|reform|reforms|policy|policies|cure|cures|settlement|settlements|disappearance|remission|recovery|healing|closure|delivery|payment|payments|transfer|transfers|service|entry|exit|escape|release|removal|reduction|resolution|reconciliation|restitution|compliance|improvements|savings|repairs|transitions)\b/i.test(
          after,
        )
      ) {
        return false;
      }
      return true;
    },
    getTargetSpan: secondWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'affect'),
    message: () => 'Use the verb "affect" ("influence") here instead of the noun "effect".',
    lesson: {
      title: 'Verb "affect" vs. Noun "effect"',
      summary: 'After modal verbs ("can", "will", "might") or adverbs ("directly", "negatively"), the verb is almost always "affect".',
      whyItMatters: 'Mixing up "affect" and "effect" is a classic real-word error.',
      tip: 'Remember RAVEN: Remember, Affect = Verb, Effect = Noun.',
      examples: [{ wrong: 'It can effect humans directly.', right: 'It can affect humans directly.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextWontContraction',
    lintKind: 'Punctuation',
    category: 'punctuation',
    regex: /\b(wont)\b/gi,
    guard: (match, fullText) => {
      const before = fullText.slice(Math.max(0, match.index - 24), match.index);
      const after = fullText.slice(match.index + match[0].length, match.index + match[0].length + 24);
      // Preserve archaic literary idioms: "as was his wont", "is wont to complain"
      if (/\b(?:my|your|his|her|its|our|their)\s+$/i.test(before)) return false;
      if (/^\s+to\b/i.test(after)) return false;
      if (/\b(?:as\s+(?:is|was|were)|is|was|were)\s+$/i.test(before)) return false;
      // Fire when preceded by a subject pronoun/noun or followed by a verb/punctuation/clause end
      if (
        /\b(?:i|you|he|she|it|we|they|who|that|this|there|people|everyone|someone|nobody|nothing|everything)\s+$/i.test(
          before,
        )
      ) {
        return true;
      }
      return /^\s+(?:be|have|do|get|go|make|work|ship|need|let|take|see|know|run|stop|fail|break|crash|change|matter|last|happen|help|fit|allow|cause|return|send|show|start|support|listen|try|come|give|tell|say|ask|find|keep|leave|move|stay|wait|pay|play|read|write|eat|sleep|agree|accept|budge|quit)\b/i.test(
        after,
      );
    },
    getTargetSpan: (m) => ({ start: m.index, end: m.index + m[1].length }),
    getReplacement: (m) => preserveCase(m[1], "won't"),
    message: () => 'Use contraction "won\'t" ("will not") here instead of "wont".',
    lesson: {
      title: 'Contraction "won\'t" vs. "wont"',
      summary: '"Won\'t" means "will not"; "wont" is a rare noun/adjective meaning habit.',
      whyItMatters: 'Missing the apostrophe in "wont" often triggers wrong autocorrects like "want".',
      tip: 'If "will not" fits the sentence, add the apostrophe: "won\'t".',
      examples: [{ wrong: 'We wont be able to ship.', right: "We won't be able to ship." }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextAlotSpacing',
    lintKind: 'Spelling',
    category: 'spelling',
    regex: /\b(alot)\b/gi,
    getTargetSpan: (m) => ({ start: m.index, end: m.index + m[1].length }),
    getReplacement: (m) => preserveCase(m[1], 'a lot'),
    message: () => '"a lot" is always written as two words.',
    lesson: {
      title: '"a lot" Is Two Words',
      summary: 'Always put a space between "a" and "lot" ("allot" is a different verb meaning to allocate).',
      whyItMatters: 'Spellcheckers sometimes wrongly suggest "allot" instead of "a lot".',
      tip: 'Think of "a lot" like "a bunch" — always two words.',
      examples: [{ wrong: 'First impressions matter alot.', right: 'First impressions matter a lot.' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextMergedHighFreq',
    lintKind: 'Spelling',
    category: 'spelling',
    regex: /\b(overthere|verymuch)\b/gi,
    getTargetSpan: (m) => ({ start: m.index, end: m.index + m[1].length }),
    getReplacement: (m) =>
      preserveCase(m[1], m[1].toLowerCase() === 'overthere' ? 'over there' : 'very much'),
    message: (_m, rep) => `"${rep}" is written as two separate words.`,
    lesson: {
      title: 'Split Merged Phrase',
      summary: '"Over there" and "very much" are always two separate words.',
      whyItMatters: 'Fast typing merges common two-word adverbs.',
      tip: 'Add the space between the two words.',
      examples: [{ wrong: 'Put it overthere.', right: 'Put it over there.' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextDuplicateArticleA',
    lintKind: 'Repetition',
    category: 'grammar',
    regex: /\b(a)\s+a\b/gi,
    getReplacement: (m) => m[1],
    message: () => 'Duplicate article "a a" — remove the extra "a".',
    lesson: {
      title: 'Remove Duplicate Article ("a a")',
      summary: 'Delete the repeated indefinite article instead of turning it into "an a".',
      whyItMatters: 'Repeated "a a" triggers broken article swaps when left unguarded.',
      tip: 'Keep a single "a".',
      examples: [{ wrong: 'There is a a problem.', right: 'There is a problem.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextUseToPastHabit',
    lintKind: 'Grammar',
    category: 'grammar',
    regex:
      /\b(i|you|he|she|we|they|it|people)\s+(use)\s+to\s+(be|have|do|go|live|work|play|make|get|take|know|think|see|say|like|love|hate|eat|drink|read|write|run|walk|drive|sleep|stay|watch|listen|talk|come|feel|seem|want|need)\b/gi,
    getTargetSpan: middleWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'used'),
    message: () => 'Use "used to" (past tense) for past habits or states.',
    lesson: {
      title: '"used to" for Past Habits',
      summary: 'Write "used to" (with a "d") when describing something that happened regularly in the past.',
      whyItMatters: 'Because the "d" blends into "to" when spoken, writers often drop it.',
      tip: 'In affirmative statements ("She used to live here"), always include the "d".',
      examples: [{ wrong: 'She use to live here.', right: 'She used to live here.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextToTooConfusion',
    lintKind: 'WordChoice',
    category: 'grammar',
    regex:
      /\b(had|have|has|is|are|was|were|need|needs|needed|way|far|so|got|get|ate|eat|drank|drink|spent|spend|bought|buy|took|take|made|make|feels|felt|seems|seemed|looks|looked|getting)\s+(to)\s+(much|many|heavy|light|big|small|large|short|tall|long|fast|slow|hot|cold|warm|loud|quiet|hard|soft|high|low|late|early|expensive|cheap|tired|busy|full|empty|weak|strong|tight|loose|wide|narrow|deep|wet|dry|sweet|salty|spicy|noisy|crowded|risky|dangerous|complicated|difficult|easy)\b/gi,
    getTargetSpan: middleWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'too'),
    message: (m) => `Use "too" (excessively) before "${m[3]}", not "to".`,
    lesson: {
      title: '"too" (Excessive) vs. "to" (Preposition)',
      summary: 'Use "too" (two o\'s) before quantity words ("too much", "too many") and adjectives ("too heavy").',
      whyItMatters: 'Spellcheckers skip "to" because it is a valid word.',
      tip: '"Too" has an extra "o" — think "extra / excessive".',
      examples: [{ wrong: 'We had to much food.', right: 'We had too much food.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextTooToDirection',
    lintKind: 'WordChoice',
    category: 'grammar',
    regex:
      /\b(went|go|going|goes|gone|walked|walk|drove|drive|ran|run|came|come|returned|return|moved|move|sent|send|headed|head|traveled|travel|flew|fly|rode|ride)\s+(too)\s+(the|a|an|my|your|his|her|our|their|work|school|bed|home|town|sleep)\b/gi,
    getTargetSpan: middleWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'to'),
    message: () => 'Use preposition "to" for direction/destination, not "too".',
    lesson: {
      title: '"to" (Direction) vs. "too" (Also/Excessive)',
      summary: 'After motion verbs ("went", "drove", "came"), use "to" for direction.',
      whyItMatters: '"Too" means "also" or "excessively", not direction.',
      tip: 'Use "to" whenever pointing toward a place.',
      examples: [{ wrong: 'I went too the store yesterday.', right: 'I went to the store yesterday.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextCuratedGreatfull',
    lintKind: 'Spelling',
    category: 'spelling',
    regex: /\b(greatfull|greatful)\b/gi,
    getTargetSpan: (m) => ({ start: m.index, end: m.index + m[1].length }),
    getReplacement: (m) => preserveCase(m[1], 'grateful'),
    message: () => '"grateful" is spelled with "grate-" and one "l".',
    lesson: {
      title: 'Spelling: "grateful"',
      summary: 'Spell "grateful" as g-r-a-t-e-f-u-l (not "greatfull").',
      whyItMatters: 'Avoids false split suggestions like "great full".',
      tip: 'Think "gratitude" -> "grateful".',
      examples: [{ wrong: 'We are greatfull for your help.', right: 'We are grateful for your help.' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextThirdPersonDont',
    lintKind: 'Agreement',
    category: 'grammar',
    regex: /\b(she|he|it)\s+(dont)\b/gi,
    getTargetSpan: secondWordSpan,
    getReplacement: (m) => preserveCase(m[2], "doesn't"),
    message: (m) => `Use "doesn't" with "${m[1]}", not "dont".`,
    lesson: {
      title: 'Third-Person Singular: "doesn\'t"',
      summary: 'Use "doesn\'t" with singular third-person subjects ("he", "she", "it").',
      whyItMatters: 'Fixes both the missing apostrophe and subject-verb agreement in one step.',
      tip: 'He/she/it -> "doesn\'t"; I/you/we/they -> "don\'t".',
      examples: [{ wrong: 'She dont like spicy food.', right: "She doesn't like spicy food." }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextLoosingLosing',
    lintKind: 'WordChoice',
    category: 'grammar',
    regex:
      /\b(is|are|was|were|am|'m|'re|'s|been|be|keep|keeps|kept|started|stop|stopped)\s+(loosing)\s+(the|a|an|my|your|his|her|our|their|its|this|that|track|control|sleep|weight|money|time|steam|ground|hope|interest|patience|focus|touch|sight|mind|customers|users|games|matches)\b/gi,
    getTargetSpan: middleWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'losing'),
    message: () => 'Use "losing" (failing to win / misplacing), not "loosing".',
    lesson: {
      title: '"losing" vs. "loosing"',
      summary: '"Losing" (one "o") means failing to win or misplacing something.',
      whyItMatters: '"Loosing" is a valid rare verb meaning releasing, so basic spellcheckers miss it.',
      tip: '"Lose" lost an "o" -> "losing".',
      examples: [{ wrong: 'He is loosing the game.', right: 'He is losing the game.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextNoKnowHomophone',
    lintKind: 'WordChoice',
    category: 'grammar',
    regex:
      /\b(?:(don't|do\s+not|didn't|did\s+not|doesn't|does\s+not|won't|will\s+not|can't|cannot)\s+(no)\b|(I|we|they|you)\s+(no)\s+(?:that|this|the|what|who|where|when|why|how|him|her|them|you|it|he|she|they)\b)/gi,
    getTargetSpan: (m) => {
      const target = m[2] ?? m[4];
      const prefix = m[1] ? m[1] : m[3];
      const rel = m[0].indexOf(target, prefix.length);
      return { start: m.index + rel, end: m.index + rel + target.length };
    },
    getReplacement: (m) => preserveCase(m[2] ?? m[4], 'know'),
    message: () => 'Use the verb "know" here, not "no".',
    lesson: {
      title: '"know" vs. "no"',
      summary: 'Use "know" for awareness or familiarity ("I know that guy", "I don\'t know").',
      whyItMatters: 'Both words are valid English, so basic spellcheckers skip them.',
      tip: '"Know" starts with "k" like "knowledge".',
      examples: [{ wrong: "I don't no the answer.", right: "I don't know the answer." }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextHereHearHomophone',
    lintKind: 'WordChoice',
    category: 'grammar',
    regex:
      /\b(can|could|did|didn't|do|don't|will|won't|couldn't|can't)\s+(?:you|we|they|he|she|i)\s+(here)\s+(?:me|us|him|her|them|you|it|that|this|the|anything|nothing|what)\b/gi,
    getTargetSpan: (m) => {
      const rel = m[0].toLowerCase().lastIndexOf(m[2].toLowerCase());
      return { start: m.index + rel, end: m.index + rel + m[2].length };
    },
    getReplacement: (m) => preserveCase(m[2], 'hear'),
    message: () => 'Use the verb "hear" (listen/perceive sound), not "here".',
    lesson: {
      title: '"hear" vs. "here"',
      summary: 'Use "hear" (contains "ear") for sound, and "here" for location.',
      whyItMatters: 'Homophone slips bypass basic spellcheckers.',
      tip: 'You "hear" with your "ear".',
      examples: [{ wrong: 'Can you here me now?', right: 'Can you hear me now?' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextComeHereHomophone',
    lintKind: 'WordChoice',
    category: 'grammar',
    regex: /\b(come|get|stay|wait|sit|stand)\s+(hear)(?=\s+(?:right\s+now|now|please|immediately|for\s+a\s+(?:sec|second|minute|moment))|\s*[.,!?]|$)/gi,
    getTargetSpan: secondWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'here'),
    message: () => 'Use "here" (location), not "hear".',
    lesson: {
      title: '"here" (Location) vs. "hear" (Sound)',
      summary: 'Use "here" to refer to this place ("Come here right now").',
      whyItMatters: 'Homophone slips bypass basic spellcheckers.',
      tip: '"Here", "there", and "where" all share "-ere" for place.',
      examples: [{ wrong: 'Come hear right now.', right: 'Come here right now.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextThereTheyreParticiple',
    lintKind: 'WordChoice',
    category: 'grammar',
    regex:
      /\b(there)\s+(coming|going|running|leaving|working|waiting|trying|looking|getting|making|taking|playing|staying|moving|calling|talking|asking|eating|drinking|sleeping|driving|walking|sitting|standing|arriving|planning|starting|building|buying|selling|bringing|sending)\b/gi,
    getTargetSpan: (m) => ({ start: m.index, end: m.index + m[1].length }),
    getReplacement: (m) => preserveCase(m[1], "they're"),
    message: () => 'Use "they\'re" ("they are") before a present participle, not "there".',
    lesson: {
      title: '"They\'re" vs. "There"',
      summary: 'Use "they\'re" (they are) before "-ing" action verbs ("They\'re coming to dinner").',
      whyItMatters: '"There" is a valid word, so basic spellcheckers miss it.',
      tip: 'Test by expanding to "they are": "They are coming to dinner" works -> "They\'re".',
      examples: [{ wrong: 'There coming to dinner tonight.', right: "They're coming to dinner tonight." }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextComparativeThan',
    lintKind: 'Grammar',
    category: 'grammar',
    regex:
      /\b(better|worse|faster|slower|clearer|simpler|easier|harder|cleaner|stronger|weaker|higher|lower|more|less|bigger|smaller|longer|shorter|taller|older|younger|wider|deeper|hotter|colder|richer|poorer|louder|quieter|heavier|lighter|brighter|darker|sharper|duller|tighter|looser|sweeter|sourer|braver|kinder|nicer|meaner|busier|happier|sadder|angrier|calmer|newer|sooner|earlier|later|safer|cheaper|smarter|quicker|closer|further|farther|rather|other)\s+(then)\b/gi,
    getTargetSpan: secondWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'than'),
    message: (m) => `Use "than" for comparisons after "${m[1]}", not "then".`,
    lesson: {
      title: 'Comparison "than" vs. Time "then"',
      summary: 'Use "than" after comparative words (better, clearer, faster, more, rather); use "then" for time sequence.',
      whyItMatters: 'Mixing "then" and "than" is one of the most common real-word slips missed by basic spellcheckers.',
      tip: '"Than" has an "a" like "compare"; "then" has an "e" like "when".',
      examples: [{ wrong: 'Way clearer then the old PDF.', right: 'Way clearer than the old PDF.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextLetsContraction',
    lintKind: 'Punctuation',
    category: 'punctuation',
    regex:
      /\b(lets)\s+(keep|go|ship|run|try|make|get|see|check|test|build|fix|add|use|take|start|move|look|talk|work|do|give|put|set|find|review|open|close|merge|write|read|compare)\b/gi,
    guard: (match, fullText) => {
      const before = fullText.slice(Math.max(0, match.index - 24), match.index);
      // Do not rewrite 3rd-person singular "he/she/it/this/that/which/tool lets ..."
      if (/\b(he|she|it|this|that|which|who|what|one|tool|app|mode|flag|guard|plugin|script|system)\s+$/i.test(before)) {
        return false;
      }
      return true;
    },
    getTargetSpan: (m) => ({ start: m.index, end: m.index + m[1].length }),
    getReplacement: (m) => preserveCase(m[1], "let's"),
    message: () => 'Use contraction "let\'s" ("let us") here instead of "lets".',
    lesson: {
      title: 'Contraction "let\'s" vs. Verb "lets"',
      summary: '"Let\'s" is short for "let us"; "lets" means "allows" (she lets us ship).',
      whyItMatters: 'Dropping the apostrophe turns a suggestion ("let us") into a verb mismatch.',
      tip: 'Expand to "let us": if "let us keep" makes sense, use "let\'s".',
      examples: [{ wrong: 'One small ask: lets keep it relative.', right: "One small ask: let's keep it relative." }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextItsVerb',
    lintKind: 'Grammar',
    category: 'grammar',
    regex:
      /\b(its)\s+(works|makes|needs|does|seems|looks|feels|takes|helps|gives|comes|goes|runs|uses|shows|keeps|gets|has|is|was|can|will|should|would|could|might)\b/gi,
    guard: (match, fullText) => {
      const afterEnd = match.index + match[0].length;
      const tail = fullText.slice(afterEnd, afterEnd + 24);
      if (match[2].toLowerCase() === 'works' && /^\s+(of|are|were|include|remain)\b/i.test(tail)) {
        return false;
      }
      return true;
    },
    getTargetSpan: (m) => ({ start: m.index, end: m.index + m[1].length }),
    getReplacement: (m) => preserveCase(m[1], 'it'),
    message: (m) => `Use subject pronoun "it" before the verb "${m[2]}", not possessive "its".`,
    lesson: {
      title: 'Pronoun "it" vs. Possessive "its"',
      summary: '"Its" shows ownership (its color, its speed). Before a verb, use the subject pronoun "it".',
      whyItMatters: 'Mixing "its" and "it" breaks subject-verb structure and makes sentences stumble.',
      tip: 'Test by replacing with "the tool": if "the tool works" fits, use "it works".',
      examples: [
        { wrong: 'I think its works well.', right: 'I think it works well.' },
        { wrong: 'Its needs a quick update.', right: 'It needs a quick update.' },
      ],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextItsContraction',
    lintKind: 'Grammar',
    category: 'grammar',
    regex: /\b(its)\s+(going|not|been|really|pretty|ready|possible)\b/gi,
    getTargetSpan: (m) => ({ start: m.index, end: m.index + m[1].length }),
    getReplacement: (m) => preserveCase(m[1], "it's"),
    message: (m) => `Did you mean the contraction "it's" ("it is" / "it has") before "${m[2]}"?`,
    lesson: {
      title: 'Contraction "it\'s" vs. Possessive "its"',
      summary: 'Use "it\'s" when you mean "it is" or "it has". Use "its" only for ownership.',
      whyItMatters: "It's/its is one of the most noticed punctuation errors in English.",
      tip: 'Expand it to "it is" or "it has": if the sentence still makes sense, add the apostrophe.',
      examples: [{ wrong: 'Its going to work.', right: "It's going to work." }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextPossessiveIts',
    lintKind: 'Punctuation',
    category: 'punctuation',
    regex: /\b(in|at|on|by|for|with|from)\s+(it's)\s+(own|way|best|worst|place|core|base|name|title)\b/gi,
    getTargetSpan: middleWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'its'),
    message: () => 'Use possessive "its" (no apostrophe) here instead of "it\'s" ("it is").',
    lesson: {
      title: 'Possessive "its" Has No Apostrophe',
      summary: 'Unlike possessive nouns, possessive pronouns (its, hers, yours, theirs) never take an apostrophe.',
      whyItMatters: '"It\'s own" reads as "it is own".',
      tip: 'Try substituting "it is": "on it is own" fails, so drop the apostrophe.',
      examples: [{ wrong: "It runs on it's own.", right: 'It runs on its own.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextAdverbForm',
    lintKind: 'Grammar',
    category: 'grammar',
    regex: /\b(works|worked|runs|ran|acts|performs|speaks|writes)\s+(decent|quick|proper|horrible|terrible|fluent)\b/gi,
    getTargetSpan: secondWordSpan,
    getReplacement: (m) => {
      const map: Record<string, string> = {
        decent: 'decently',
        quick: 'quickly',
        proper: 'properly',
        horrible: 'horribly',
        terrible: 'terribly',
        fluent: 'fluently',
      };
      const fixed = map[m[2].toLowerCase()];
      return fixed ? preserveCase(m[2], fixed) : null;
    },
    message: (m, rep) => `Use the adverb "${rep}" to modify the verb "${m[1]}".`,
    lesson: {
      title: 'Adverb vs. Adjective After Action Verbs',
      summary: 'Adjectives describe nouns ("decent work"); adverbs describe how a verb happens ("works decently").',
      whyItMatters: 'Using an adverb after an action verb makes your sentence sound natural and grammatically crisp.',
      tip: 'Ask "how does it work?" — answers to "how?" almost always take the -ly adverb form.',
      examples: [
        { wrong: 'It works decent on long posts.', right: 'It works decently on long posts.' },
        { wrong: 'Make sure it runs proper.', right: 'Make sure it runs properly.' },
      ],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextWortToWords',
    lintKind: 'WordChoice',
    category: 'spelling',
    regex: /\b(wort's|worts)\b/gi,
    guard: (_match, fullText) => WRITING_CONTEXT_RE.test(fullText),
    getReplacement: (m) => preserveCase(m[1], 'words'),
    message: () => 'Context typo: "wort" is a brewing/plant term; in a typing/writing sentence, did you mean "words"?',
    lesson: {
      title: 'Context-Sensitive Real-Word Typo',
      summary: 'Spellcheckers miss typos that accidentally spell a real (but unrelated) dictionary word.',
      whyItMatters: 'Standard dictionary checks pass "wort\'s" silently because "wort" is an obscure real noun.',
      tip: 'Check plural nouns vs. possessives: plural "words" takes no apostrophe.',
      examples: [{ wrong: "It misses horribly typed wort's.", right: 'It misses horribly typed words.' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextYoToYou',
    lintKind: 'Typo',
    category: 'spelling',
    regex: /\b(can|could|will|would|should|do|did|are|were|have|had|if|when|thank|let|help|show|tell|give|ask)\s+(yo)\b/gi,
    getTargetSpan: secondWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'you'),
    message: () => 'Missing letter "u": did you mean "you"?',
    lesson: {
      title: 'Dropped Letter in Real Word ("yo" → "you")',
      summary: '"Yo" is a valid slang greeting, so basic spellcheckers ignore it even when you meant "you".',
      whyItMatters: 'Following helper verbs like "can", "do", or "will", the pronoun is almost certainly "you".',
      tip: 'Watch for missing trailing letters on short high-frequency words.',
      examples: [{ wrong: 'Can yo install it?', right: 'Can you install it?' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextOpfToOf',
    lintKind: 'Typo',
    category: 'spelling',
    regex: /\b(opf)\b/gi,
    getReplacement: (m) => preserveCase(m[1], 'of'),
    message: () => 'Possible adjacent-key typo ("p" is next to "o"): did you mean "of"?',
    lesson: {
      title: 'Adjacent-Key Typo',
      summary: 'Pressing an adjacent key on QWERTY ("o"+"p") turns "of" into "opf".',
      whyItMatters: 'Short function-word typos interrupt reading flow disproportionately.',
      tip: 'Watch for extra neighbor keys like "opf", "teh", and "y9ou".',
      examples: [{ wrong: 'The context opf the sentence.', right: 'The context of the sentence.' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextModalOfToHave',
    lintKind: 'Grammar',
    category: 'grammar',
    regex:
      /\b(should|could|would|must|might)\s+(of)\b(?!\s+(?:course|necessity|late|old|right|all|itself|himself|herself|themselves|myself|yourself|yourselves|ourselves|one['’]s|which|whom|what|whose|this|that|these|those|his|her|its|our|their|my|your|a|an|the)\b)/gi,
    getTargetSpan: secondWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'have'),
    message: (m) => `Use "${m[1]} have" instead of "${m[1]} of".`,
    lesson: {
      title: '"Should have", Never "Should of"',
      summary: 'In speech, "should\'ve" sounds like "should of", but the verb is always "have".',
      whyItMatters: '"Of" is a preposition and cannot pair with modal verbs like should, could, or would.',
      tip: 'Either write the full form ("should have") or the contraction ("should\'ve").',
      examples: [{ wrong: 'We should of tested that first.', right: 'We should have tested that first.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextYourToYoure',
    lintKind: 'WordChoice',
    category: 'grammar',
    regex: /\b(your)\s+(welcome|going|right|wrong|not|doing|trying|ready|sure|building|working|saying|looking)\b/gi,
    getTargetSpan: (m) => ({ start: m.index, end: m.index + m[1].length }),
    getReplacement: (m) => preserveCase(m[1], "you're"),
    message: (m) => `Use contraction "you're" ("you are") before "${m[2]}", not possessive "your".`,
    lesson: {
      title: '"You\'re" vs. "Your"',
      summary: '"You\'re" means "you are"; "your" shows ownership.',
      whyItMatters: 'Confusing "your" and "you\'re" is one of the most common homophone slips.',
      tip: 'Replace with "you are": if "you are welcome" or "you are going" works, use "you\'re".',
      examples: [{ wrong: 'Your going to love this.', right: "You're going to love this." }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextComparativeThan',
    lintKind: 'WordChoice',
    category: 'grammar',
    regex: /\b(more|less|better|worse|faster|slower|bigger|smaller|higher|lower|easier|harder|rather|other)\s+(then)\b/gi,
    getTargetSpan: secondWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'than'),
    message: (m) => `Use "than" for comparisons after "${m[1]}" ("then" refers to time/order).`,
    lesson: {
      title: '"Than" (Comparison) vs. "Then" (Time)',
      summary: 'Use "than" with an "a" for comparisons; use "then" with an "e" for time or sequence.',
      whyItMatters: 'Mixing "then" and "than" blurs whether you are comparing two things or describing order.',
      tip: 'Memory trick: compArison = thAn; timE = thEn.',
      examples: [{ wrong: 'Harper is faster then cloud tools.', right: 'Harper is faster than cloud tools.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextTheirVerb',
    lintKind: 'WordChoice',
    category: 'grammar',
    regex: /\b(their)\s+(going|not|building|making|trying|working|getting|using)\b/gi,
    getTargetSpan: (m) => ({ start: m.index, end: m.index + m[1].length }),
    getReplacement: (m) => preserveCase(m[1], "they're"),
    message: (m) => `Use "they're" ("they are") before "${m[2]}", not possessive "their".`,
    lesson: {
      title: '"They\'re", "Their", and "There"',
      summary: '"They\'re" = they are, "their" = belonging to them, "there" = a place or existence.',
      whyItMatters: 'Each spelling carries a completely different grammatical role.',
      tip: 'If "they are" fits in the sentence, use "they\'re".',
      examples: [{ wrong: 'Their going to ship it.', right: "They're going to ship it." }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextImContraction',
    lintKind: 'Punctuation',
    category: 'spelling',
    regex:
      /\b(im)\s+(wondering|seeing|thinking|going|trying|looking|building|working|using|making|getting|doing|saying|having|feeling|running|not|a|an|just|so|really|very|pretty|sure|ready|happy|glad|sorry|sick|done|here|back|fine|good|okay|ok)\b/gi,
    getTargetSpan: (m) => ({ start: m.index, end: m.index + m[1].length }),
    getReplacement: () => "I'm",
    message: (m) => `Use the contraction "I'm" ("I am") before "${m[2]}".`,
    lesson: {
      title: 'Contraction "I\'m" (I am)',
      summary: 'Always capitalize "I" and include the apostrophe in "I\'m".',
      whyItMatters: 'Missing the apostrophe in "Im" causes spellcheckers to misread it as "I" or "Id".',
      tip: 'Use "I\'m" whenever you can expand it to "I am".',
      examples: [{ wrong: 'Im wondering if we should add this.', right: "I'm wondering if we should add this." }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextBeRoundToRun',
    lintKind: 'WordChoice',
    category: 'grammar',
    regex: /\b(can|could|will|would|should|may|might|to)\s+be\s+(round)\b/gi,
    guard: (_match, fullText) =>
      /\b(system|app|script|service|background|server|code|tool|command|job|task|process|model|locally|offline)\b/i.test(
        fullText,
      ),
    getTargetSpan: secondWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'run'),
    message: () => 'Context typo: in a software/system sentence, did you mean "be run" instead of "be round"?',
    lesson: {
      title: 'Context-Sensitive Verb ("be run" vs. "be round")',
      summary: '"Round" is an adjective for shape; the passive past participle of "run" is "run".',
      whyItMatters: 'Because "round" is a valid dictionary word, spellcheckers pass it silently.',
      tip: 'Use "can be run" when describing a system, program, or task executing.',
      examples: [{ wrong: 'The system can be round in the background.', right: 'The system can be run in the background.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextDoesntVerbBase',
    lintKind: 'Agreement',
    category: 'grammar',
    regex: /\b(doesn't|does not|didn't|did not|don't|do not)\s+(works|makes|needs|has|goes|runs|uses|takes|gives|looks|seems)\b/gi,
    getTargetSpan: secondWordSpan,
    getReplacement: (m) => {
      const baseMap: Record<string, string> = {
        works: 'work',
        makes: 'make',
        needs: 'need',
        has: 'have',
        goes: 'go',
        runs: 'run',
        uses: 'use',
        takes: 'take',
        gives: 'give',
        looks: 'look',
        seems: 'seem',
      };
      const base = baseMap[m[2].toLowerCase()];
      return base ? preserveCase(m[2], base) : null;
    },
    message: (m, rep) => `After "${m[1]}", use the base verb form "${rep}".`,
    lesson: {
      title: 'Base Verb After Do / Does / Did',
      summary: 'Auxiliary verbs (do, does, did) already carry tense and agreement, so the main verb stays in base form.',
      whyItMatters: 'Double-marking agreement ("doesn\'t works") is a common slip when editing mid-sentence.',
      tip: 'Drop the trailing -s on the main verb whenever "does/doesn\'t" or "did/didn\'t" is in front.',
      examples: [{ wrong: "It doesn't works offline.", right: "It doesn't work offline." }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextSubjectDont',
    lintKind: 'Agreement',
    category: 'grammar',
    regex: /\b(he|she|it)\s+(don't|do not)\b/gi,
    guard: (match, fullText) => {
      const before = fullText.slice(Math.max(0, match.index - 24), match.index);
      // Avoid bare infinitive / subjunctive clauses ("let it not", "suggest he not")
      return !/\b(suggest|insist|recommend|demand|request|ask|if|whether|let|make|help)\s+(?:that\s+)?$/i.test(
        before,
      );
    },
    getTargetSpan: secondWordSpan,
    getReplacement: (m) =>
      preserveCase(m[2], m[2].toLowerCase() === "don't" ? "doesn't" : 'does not'),
    message: (m, rep) => `Singular subject "${m[1]}" takes "${rep}", not "${m[2]}".`,
    lesson: {
      title: 'Subject-Verb Agreement ("doesn\'t" vs. "don\'t")',
      summary: 'Third-person singular subjects (he, she, it) take "doesn\'t" / "does not".',
      whyItMatters: 'Matching auxiliary verb agreement keeps sentences grammatically consistent.',
      tip: 'He/she/it → doesn\'t; I/you/we/they → don\'t.',
      examples: [{ wrong: "She don't like delays.", right: "She doesn't like delays." }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextPluralDoesnt',
    lintKind: 'Agreement',
    category: 'grammar',
    regex: /\b(they|we|you|I)\s+(doesn't|does not)\b/gi,
    getTargetSpan: secondWordSpan,
    getReplacement: (m) =>
      preserveCase(m[2], m[2].toLowerCase() === "doesn't" ? "don't" : 'do not'),
    message: (m, rep) => `Subject "${m[1]}" takes "${rep}", not "${m[2]}".`,
    lesson: {
      title: 'Subject-Verb Agreement ("don\'t" vs. "doesn\'t")',
      summary: 'Use "don\'t" / "do not" with I, you, we, and they.',
      whyItMatters: '"Does" is reserved exclusively for third-person singular subjects.',
      tip: 'I/you/we/they → don\'t; he/she/it → doesn\'t.',
      examples: [{ wrong: "They doesn't need cloud sync.", right: "They don't need cloud sync." }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextModalBaseVerb',
    lintKind: 'Grammar',
    category: 'grammar',
    regex:
      /\b(can|could|will|would|should|must|might|may)\s+(goes|makes|needs|has|runs|uses|takes|gives|works|comes|gets|does|went|did|saw|came|ran|wrote|spoke|took|gave)\b/gi,
    getTargetSpan: secondWordSpan,
    getReplacement: (m) => {
      const baseMap: Record<string, string> = {
        goes: 'go',
        makes: 'make',
        needs: 'need',
        has: 'have',
        runs: 'run',
        uses: 'use',
        takes: 'take',
        gives: 'give',
        works: 'work',
        comes: 'come',
        gets: 'get',
        does: 'do',
        went: 'go',
        did: 'do',
        saw: 'see',
        came: 'come',
        ran: 'run',
        wrote: 'write',
        spoke: 'speak',
        took: 'take',
        gave: 'give',
      };
      const base = baseMap[m[2].toLowerCase()];
      return base ? preserveCase(m[2], base) : null;
    },
    message: (m, rep) => `After modal verb "${m[1]}", use the base form "${rep}".`,
    lesson: {
      title: 'Base Verb After Modal Verbs',
      summary: 'Modal verbs (can, could, will, would, should, must, may, might) are always followed by the bare infinitive.',
      whyItMatters: 'Inflecting the verb after a modal ("can goes", "will went") breaks tense structure.',
      tip: 'Always strip -s or past-tense endings right after a modal verb.',
      examples: [{ wrong: 'The script can runs offline.', right: 'The script can run offline.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextHavePastParticiple',
    lintKind: 'Grammar',
    category: 'grammar',
    regex:
      /\b(have|has|had|haven't|hasn't|hadn't)\s+(went|did|saw|ate|wrote|spoke|took|gave|began|knew|grew|flew|drew|threw|broke|chose|drove|fell|forgot|froze|hid|rode|rose|shook|stole|swore|tore|woke|wore)\b/gi,
    getTargetSpan: secondWordSpan,
    getReplacement: (m) => {
      const partMap: Record<string, string> = {
        went: 'gone',
        did: 'done',
        saw: 'seen',
        ate: 'eaten',
        wrote: 'written',
        spoke: 'spoken',
        took: 'taken',
        gave: 'given',
        began: 'begun',
        knew: 'known',
        grew: 'grown',
        flew: 'flown',
        drew: 'drawn',
        threw: 'thrown',
        broke: 'broken',
        chose: 'chosen',
        drove: 'driven',
        fell: 'fallen',
        forgot: 'forgotten',
        froze: 'frozen',
        hid: 'hidden',
        rode: 'ridden',
        rose: 'risen',
        shook: 'shaken',
        stole: 'stolen',
        swore: 'sworn',
        tore: 'torn',
        woke: 'woken',
        wore: 'worn',
      };
      const part = partMap[m[2].toLowerCase()];
      return part ? preserveCase(m[2], part) : null;
    },
    message: (m, rep) => `Use the past participle "${rep}" after "${m[1]}", not simple past "${m[2]}".`,
    lesson: {
      title: 'Past Participle After Have / Has / Had',
      summary: 'Perfect tenses ("have/has/had") require the past participle ("have gone", "has written"), not simple past ("have went").',
      whyItMatters: 'Mixing simple past and past participle is one of the highest-signal irregular-verb errors.',
      tip: 'Test with "already": "I have already gone / written / taken".',
      examples: [{ wrong: 'We have went through the logs.', right: 'We have gone through the logs.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextPluralNounIsAre',
    lintKind: 'Agreement',
    category: 'grammar',
    regex: /\b(people|children|students|consumers|users|developers|engineers|workers|employees)\s+(is|was)\b/gi,
    guard: (match, fullText) => {
      const before = fullText.slice(Math.max(0, match.index - 32), match.index);
      // Allow singular collective head nouns ("the number of people is", "a group of students was")
      return !/\b(number|group|team|list|set|percent|percentage|majority|minority|crowd|bunch|class|family|pair|couple|cohort|total|ratio|share|proportion|type|kind|sort)\s+of\s+(?:the\s+)?$/i.test(
        before,
      );
    },
    getTargetSpan: secondWordSpan,
    getReplacement: (m) => preserveCase(m[2], m[2].toLowerCase() === 'is' ? 'are' : 'were'),
    message: (m, rep) => `Plural subject "${m[1]}" takes "${rep}", not "${m[2]}".`,
    lesson: {
      title: 'Plural Subject-Verb Agreement',
      summary: 'Plural nouns (people, children, students, users) pair with plural verbs ("are" / "were").',
      whyItMatters: 'Subject-verb mismatch immediately distracts readers.',
      tip: 'Replace the noun with "they": "they are" / "they were".',
      examples: [{ wrong: 'Many people is using local AI.', right: 'Many people are using local AI.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextRedundantPreposition',
    lintKind: 'Grammar',
    category: 'grammar',
    regex: /\b(discuss\s+about|emphasize\s+on|comprise\s+of|encounter\s+with)\b/gi,
    guard: (match, fullText) => {
      // "encounter with" is valid as a noun ("a brief encounter with"); only flag verb usage
      if (/^encounter\b/i.test(match[1])) {
        const before = fullText.slice(Math.max(0, match.index - 24), match.index);
        return /\b(can|could|will|would|should|may|might|must|to|we|they|you|i|people|users)\s+$/i.test(
          before,
        );
      }
      return true;
    },
    getReplacement: (m) => m[1].split(/\s+/)[0],
    message: (_m, rep) => `"${rep}" is transitive here—drop the redundant preposition.`,
    lesson: {
      title: 'Redundant Preposition After Transitive Verb',
      summary: 'Transitive verbs like "discuss", "emphasize", "comprise", and "encounter" take a direct object without an extra preposition.',
      whyItMatters: '"Discuss about" and "emphasize on" are classic calque/ESL redundancies.',
      tip: 'Use "discuss the issue", "emphasize clarity", and "encounter people" directly.',
      examples: [{ wrong: 'We should discuss about the rollout.', right: 'We should discuss the rollout.' }],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextArticleSound',
    lintKind: 'Grammar',
    category: 'grammar',
    regex:
      /\b(?:(an)\s+(university|user|users|useful|unique|uniform|unit|union|european|one|once)|(a)\s+(hour|hours|honest|honor|honour|heir|apple|orange|idea|issue|error|update|asteroid|opportunity|example|experience))\b/gi,
    getTargetSpan: (m) => {
      const article = m[1] || m[3];
      return { start: m.index, end: m.index + article.length };
    },
    getReplacement: (m) =>
      m[1] ? preserveCase(m[1], 'a') : preserveCase(m[3], 'an'),
    message: (m, rep) => {
      const nextWord = m[2] || m[4];
      return `Use "${rep}" before "${nextWord}" based on its opening pronunciation.`;
    },
    lesson: {
      title: 'Articles "a" vs. "an" by Sound',
      summary: 'Choose "a" before consonant sounds ("a university", "a user") and "an" before vowel sounds ("an hour", "an asteroid").',
      whyItMatters: 'English articles follow spoken sound, not just the first written letter.',
      tip: 'Say it aloud: "yoo-niversity" starts with a "y" sound ("a"); "our" starts with a vowel sound ("an").',
      examples: [
        { wrong: 'She attended an university.', right: 'She attended a university.' },
        { wrong: 'It took a hour to finish.', right: 'It took an hour to finish.' },
      ],
    },
    safeForBulkFix: true,
  },
  // --- v1.7.0 (#76) Keyboard-Physics & Corpus-Proven Deterministic Rules ---
  {
    ruleId: 'ContextShiftHoldFatFinger',
    lintKind: 'Typo',
    category: 'spelling',
    regex: /\b(WEe|TRhe|TRhis|SDo|DSo)\b/g,
    getReplacement: (m) => {
      switch (m[1]) {
        case 'WEe':
          return 'We';
        case 'TRhe':
          return 'The';
        case 'TRhis':
          return 'This';
        case 'SDo':
          return 'So';
        case 'DSo':
          return 'Do';
        default:
          return null;
      }
    },
    message: (m, rep) => `Shift-hold double-key typo: did you mean "${rep}" instead of "${m[1]}"?`,
    lesson: {
      title: 'Shift-Hold Double-Key Typo',
      summary: 'Holding Shift while brushing an adjacent key produces tokens like "WEe", "TRhe", "SDo", or "DSo".',
      whyItMatters: 'Standard spellcheckers mis-correct "WEe" to "Wee" or leave "TRhe" mangled.',
      tip: 'Release Shift after the first letter.',
      examples: [{ wrong: 'DSo you think this works?', right: 'Do you think this works?' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextShiftHoldIU',
    lintKind: 'Typo',
    category: 'spelling',
    regex:
      /\b(IU)\s+(can|could|will|would|have|had|need|want|think|thought|am|was|did|do|don't|dont|didn't|didnt|should|might|may|must|just|also|already|really|only|still|never|always|got|know|see|feel|like|love|hope|plan|tried|try|made|make|built|build|used|use|ran|run|sent|send|found|find|kept|keep|told|tell|asked|ask|put|gave|give|took|take|went|go|came|come)\b/g,
    getTargetSpan: (m) => ({ start: m.index, end: m.index + m[1].length }),
    getReplacement: () => 'I',
    message: () => 'Adjacent-key typo: did you mean "I" instead of "IU"?',
    lesson: {
      title: 'Adjacent-Key "IU" → "I"',
      summary: 'Pressing "I" and "U" together while holding Shift produces "IU" before a verb.',
      whyItMatters: 'Standard spellcheckers skip "IU" as an acronym.',
      tip: 'Replace "IU" with "I" when followed by a verb.',
      examples: [{ wrong: 'IU would refund them.', right: 'I would refund them.' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextSingleCharOToTo',
    lintKind: 'Typo',
    category: 'spelling',
    regex:
      /\b(trying|want|wants|wanted|wanting|need|needs|needed|needing|going|have|has|had|able|used|ready|supposed|started|hoping|planning|meant|expected|likely|easy|hard|how|way|time|order)\s+(o)\s+([a-z]{2,})\b/gi,
    getTargetSpan: middleWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'to'),
    message: () => 'Dropped "t": did you mean "to" instead of "o"?',
    lesson: {
      title: 'Dropped "t" in Infinitive "to"',
      summary: 'Fast typing can drop the "t" in "to", leaving a lone "o" that spellcheckers wrongly turn into "Of".',
      whyItMatters: 'Restoring "to" keeps the infinitive intact.',
      tip: 'After verbs like "trying", "want", or "need", use "to".',
      examples: [{ wrong: 'I am trying o balance the list.', right: 'I am trying to balance the list.' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextSingleCharFToOf',
    lintKind: 'Typo',
    category: 'spelling',
    regex:
      /\b(all|one|out|most|part|kind|sort|lot|lots|none|some|half|rest|both|each|type|piece|bit|end|top|front|back|side|middle)\s+(f)\s+(the|this|that|these|those|them|us|it|my|our|your|his|her|their|a|an)\b/gi,
    getTargetSpan: middleWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'of'),
    message: () => 'Dropped "o": did you mean "of" instead of "f"?',
    lesson: {
      title: 'Dropped "o" in Preposition "of"',
      summary: 'Dropping the "o" in "of" leaves a stray "f" that spellcheckers mis-correct to "I".',
      whyItMatters: 'Phrases like "all of this" and "one of the" require "of".',
      tip: 'Replace lone "f" with "of" between quantifiers and determiners.',
      examples: [{ wrong: 'Lock all f this in.', right: 'Lock all of this in.' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextAeToAre',
    lintKind: 'Typo',
    category: 'spelling',
    regex:
      /\b(?:(you|we|they|there|these|those|who|what|where|why|how|people|things|agents|models|tests|files|issues)\s+(ae)|(ae)\s+(we|you|they|there|these|those|going|trying|using|tracking|working|running|seeing|getting|doing|making|building|still|not|all|both|ready|sure|able|here))\b/gi,
    getTargetSpan: (m) => {
      if (m[2]) {
        const start = m.index + m[0].length - m[2].length;
        return { start, end: start + m[2].length };
      }
      return { start: m.index, end: m.index + m[3].length };
    },
    getReplacement: (m) => preserveCase(m[2] || m[3], 'are'),
    message: () => 'Dropped "r": did you mean "are" instead of "ae"?',
    lesson: {
      title: 'Dropped "r" in "are" ("ae" → "are")',
      summary: 'Typing "ae" next to a subject or verb is a dropped-"r" typo for "are".',
      whyItMatters: 'Basic spellcheckers turn "ae" into "a".',
      tip: 'Use "are" after plural subjects or before "we/you/they".',
      examples: [{ wrong: 'Make sure you ae using the latest version.', right: 'Make sure you are using the latest version.' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextOuToOut',
    lintKind: 'Typo',
    category: 'spelling',
    regex:
      /\b(check|work|figure|find|roll|knock|pull|reach|stand|turn|run|get|go|come|put|take|give|let|build|flesh|map|lay|test|swap|print|clear|clean|sort|iron|hash|play|hang|miss|opt|call|try|point|break|leave|lock|cut|pick|carry|pass|bring|send|fill|hand|pay|sell|set|start|stay|keep|hold|look|watch|speak|read|write|talk|think|hear|know|see|help|move|drop|ship|push|split|back|step|zoom|fade|time|log|sign|everything|anything|something|it|them|this|that)\s+(ou)(?=\s*(?:[.,;!?]|$|\b(?:and|or|but|so|to|for|of|in|on|with|from|the|a|an|if|when|before|after|now|here|there|yet|soon|first|next|as|by)\b))/gi,
    getTargetSpan: secondWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'out'),
    message: () => 'Dropped "t": did you mean "out" instead of "ou"?',
    lesson: {
      title: 'Dropped "t" in "out" ("ou" → "out")',
      summary: 'After phrasal verbs or pronouns ("check everything ou"), "ou" is a dropped-"t" typo for "out".',
      whyItMatters: 'Spellcheckers otherwise guess "of" instead of "out".',
      tip: 'Add the trailing "t": "out".',
      examples: [{ wrong: 'Can you check everything ou?', right: 'Can you check everything out?' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextNtToNot',
    lintKind: 'Typo',
    category: 'spelling',
    regex:
      /\b(do|does|did|is|are|was|were|can|could|will|would|should|might|must|have|has|had)\s+(nt)\b/gi,
    getTargetSpan: secondWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'not'),
    message: () => 'Dropped "o": did you mean "not" instead of "nt"?',
    lesson: {
      title: 'Dropped "o" in "not" ("nt" → "not")',
      summary: 'After an auxiliary verb ("does nt", "can nt"), "nt" is a typo for "not".',
      whyItMatters: 'Basic spellcheckers wrongly suggest "NT".',
      tip: 'Write "not" (or attach the contraction "doesn\'t").',
      examples: [{ wrong: 'It does nt exist yet.', right: 'It does not exist yet.' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextOtToOut',
    lintKind: 'Typo',
    category: 'spelling',
    regex: /\b(ot)\s+(there|of|here|now|yet|loud|side|front|back|west|east)\b/gi,
    getTargetSpan: (m) => ({ start: m.index, end: m.index + m[1].length }),
    getReplacement: (m) => preserveCase(m[1], 'out'),
    message: () => 'Dropped "u": did you mean "out" instead of "ot"?',
    lesson: {
      title: 'Dropped "u" in "out" ("ot there" → "out there")',
      summary: 'Before directional words like "there", "here", or "of", "ot" is a dropped-"u" typo for "out".',
      whyItMatters: 'Spellcheckers otherwise turn "ot" into "OT" or "Of".',
      tip: 'Use "out" before "there" or "of".',
      examples: [{ wrong: 'Get our brand ot there.', right: 'Get our brand out there.' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextEtToEtc',
    lintKind: 'Typo',
    category: 'spelling',
    regex: /,\s+(et)\.(?=\s|$)/g,
    getTargetSpan: (m) => {
      const start = m.index + m[0].indexOf(m[1]);
      return { start, end: start + m[1].length + 1 };
    },
    getReplacement: () => 'etc.',
    message: () => 'Missing "c": did you mean "etc." instead of "et."?',
    lesson: {
      title: 'Abbreviation "etc." ("et." → "etc.")',
      summary: 'At the end of a comma-separated list, "et." is a typo for "etc.".',
      whyItMatters: 'Standard spellcheckers turn "et" into "ET".',
      tip: 'Include the "c": "etc.".',
      examples: [{ wrong: 'Clear out games, apps, et.', right: 'Clear out games, apps, etc.' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextWthToWith',
    lintKind: 'Typo',
    category: 'spelling',
    regex:
      /\b(work|working|worked|deal|dealing|phone|talk|talking|chat|start|starting|go|going|come|coming|help|sync|synced|run|running|build|building|built|use|using|used|play|playing|stick|agree|done|paired|compared|compatible|integrated|ship|shipped|bundled|loaded|filled|packed|happy|fine|okay|ok|good|wrong|problem|issue|trouble)\s+(wth)\b/gi,
    getTargetSpan: secondWordSpan,
    getReplacement: (m) => preserveCase(m[2], 'with'),
    message: () => 'Dropped "i": did you mean "with" instead of "wth"?',
    lesson: {
      title: 'Preposition "with" ("wth" → "with")',
      summary: 'After verbs or nouns that take a preposition ("phone wth", "work wth"), "wth" is a dropped-"i" typo for "with".',
      whyItMatters: 'Preserves casual slang when standalone while fixing clear preposition typos.',
      tip: 'Add the "i": "with".',
      examples: [{ wrong: 'A business phone wth that app installed.', right: 'A business phone with that app installed.' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextMisrankedCommonTypos',
    lintKind: 'Typo',
    category: 'spelling',
    regex: /\b(calander|leage|wheras|gameplan|tweek|tweeks|tweeking|tweeked|ingame)\b/gi,
    getReplacement: (m) => {
      const map: Record<string, string> = {
        calander: 'calendar',
        leage: 'league',
        wheras: 'whereas',
        gameplan: 'game plan',
        tweek: 'tweak',
        tweeks: 'tweaks',
        tweeking: 'tweaking',
        tweeked: 'tweaked',
        ingame: 'in-game',
      };
      const target = map[m[1].toLowerCase()];
      return target ? preserveCase(m[1], target) : null;
    },
    message: (m, rep) => `Did you mean "${rep}" instead of "${m[1]}"?`,
    lesson: {
      title: 'Commonly Mis-Ranked Spelling Slip',
      summary: 'Resolves high-frequency vowel-drop and compound typos that generic dictionaries mis-rank (e.g. "calander" → "calendar", not "colander").',
      whyItMatters: 'Generic edit distance picks rarer dictionary lookalikes like "colander" or "leave".',
      tip: 'Double-check dropped vowels in everyday nouns and conjunctions.',
      examples: [{ wrong: 'Check the team calander and gameplan.', right: 'Check the team calendar and game plan.' }],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextDoubledWord',
    lintKind: 'Repetition',
    category: 'grammar',
    regex: /\b([a-z]{2,})[ \t]+(\1)\b/gi,
    guard: (match) => {
      const w1 = match[1];
      const w2 = match[2];
      const lower = w1.toLowerCase();
      // Allow grammatical doubles ("had had", "that that") and intentional exclamations/names
      if (
        lower === 'had' ||
        lower === 'that' ||
        lower === 'blah' ||
        lower === 'ha' ||
        lower === 'bye' ||
        lower === 'no' ||
        lower === 'yes' ||
        lower === 'too' ||
        lower === 'very' ||
        lower === 'really' ||
        lower === 'so' ||
        lower === 'etc'
      ) {
        return false;
      }
      // Skip Title Case repeated proper nouns/headings ("Adam Adam", "Channel Channel", "Mike Mike")
      const cap1 = w1[0] >= 'A' && w1[0] <= 'Z';
      const cap2 = w2[0] >= 'A' && w2[0] <= 'Z';
      if (cap1 && cap2) return false;
      // Skip ALL-CAPS
      if (w1 === w1.toUpperCase() || w2 === w2.toUpperCase()) return false;
      return true;
    },
    getReplacement: (m) => m[1],
    message: (m) => `Accidental repeated word: "${m[1]} ${m[2]}" → "${m[1]}".`,
    lesson: {
      title: 'Accidental Repeated Word',
      summary: 'Remove the accidentally duplicated word.',
      whyItMatters: 'Fast typing often duplicates short modals, verbs, or pronouns like "can can" or "it it".',
      tip: 'Delete the extra copy.',
      examples: [{ wrong: 'Maybe we can can flag those.', right: 'Maybe we can flag those.' }],
    },
    safeForBulkFix: true,
  },
];

/**
 * Runs offline sentence-context grammar & real-word typo rules on masked text.
 */
export function runContextGrammarRules(
  originalText: string,
  maskedText: string,
  disabledRules: Set<string>,
): GrammarIssue[] {
  const issues: GrammarIssue[] = [];

  for (const rule of CONTEXT_PATTERN_RULES) {
    if (disabledRules.has(rule.ruleId)) continue;
    rule.regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = rule.regex.exec(maskedText)) !== null) {
      if (match[0].length === 0) {
        rule.regex.lastIndex++;
        continue;
      }
      if (rule.guard && !rule.guard(match, maskedText)) {
        continue;
      }

      const span = rule.getTargetSpan
        ? rule.getTargetSpan(match)
        : { start: match.index, end: match.index + match[0].length };
      const problemText = originalText.slice(span.start, span.end);
      const replacementText = rule.getReplacement(match);
      if (!replacementText || replacementText === problemText) continue;

      issues.push({
        id: `${rule.ruleId}:${span.start}:${span.end}`,
        ruleId: rule.ruleId,
        lintKind: rule.lintKind,
        category: rule.category,
        severity: rule.category === 'spelling' ? 'error' : 'warning',
        span,
        problemText,
        message: rule.message(match, replacementText),
        suggestions: [{ kind: 'replace', replacementText, label: replacementText }],
        safeForSpellingFix: Boolean(rule.safeForSpellingFix),
        safeForBulkFix: rule.safeForBulkFix ?? true,
        lesson: {
          ruleId: rule.ruleId,
          ...rule.lesson,
        },
      });
    }
  }

  return issues;
}

const KNOWN_FILE_EXTS_OR_TLDS = new Set([
  'js', 'ts', 'tsx', 'jsx', 'mjs', 'cjs', 'py', 'md', 'json', 'yaml', 'yml', 'toml',
  'html', 'css', 'scss', 'sh', 'ps1', 'cmd', 'bat', 'rs', 'go', 'sql', 'db', 'sqlite',
  'txt', 'csv', 'tsv', 'log', 'xml', 'svg', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'pdf',
  'zip', 'xpi', 'vsix', 'deb', 'exe', 'msi', 'dmg', 'wasm', 'onnx', 'php', 'lock', 'env',
  'com', 'org', 'net', 'io', 'ai', 'dev', 'app', 'gov', 'edu', 'co', 'uk', 'us', 'me',
]);

// Genuine English sentence-opening words allowed after a missing-space period ("out.Depending",
// "know.That", "done.However") while strictly excluding Go/C#/JS member calls ("time.Now",
// "errors.New", "strings.Join", "os.Open", "Task.Run", "File.Open", "Console.Write").
const SENTENCE_STARTER_AFTER_DOT = new Set([
  'The', 'This', 'That', 'These', 'Those', 'There', 'They', 'Their', 'Then',
  'When', 'Where', 'While', 'What', 'Why', 'Who', 'Which',
  'However', 'Depending', 'Otherwise', 'Meanwhile', 'Instead', 'Therefore',
  'Finally', 'First', 'Second', 'Next', 'After', 'Before', 'Once', 'Since',
  'Because', 'Although', 'Unless', 'Until', 'Also', 'Still', 'Even', 'Just',
  'Only', 'Most', 'Many', 'Some', 'Each', 'Every', 'Both', 'Neither', 'Either',
  'Please', 'Here', 'Today', 'Tomorrow', 'Yesterday', 'Never', 'Always',
  'Maybe', 'Perhaps', 'Actually', 'Basically', 'Overall', 'Generally', 'Usually',
  'Normally', 'Currently', 'Recently', 'Unfortunately', 'Thankfully', 'Hopefully',
  'Obviously', 'Clearly', 'Honestly', 'Personally', 'Ideally', 'Yes', 'Not',
  'But', 'And', 'For', 'Our', 'Your', 'His', 'Her', 'Its', 'She', 'You',
]);

/**
 * Detects stray semicolons/commas embedded inside words, QWERTY `;`->`p`/`l`/`o` substitutions,
 * right-hand trailing `,m` rolls, and missing spaces after commas or sentence-ending periods:
 * 1. Merged single word ("comp;laints" -> "complaints", "l;ike" -> "like", "possibl;e" -> "possible",
 *    "com,parisons" -> "comparisons", "m,y" -> "my", "m,ove" -> "move")
 * 2. QWERTY semicolon-for-letter substitution ("com;letely" -> "completely")
 * 3. Adjacent-key semicolon contraction slip ("don;t" -> "don't", "it;s" -> "it's")
 * 4. Right-hand trailing `,m` key roll ("now,m " -> "now, ", "but,m " -> "but, ")
 * 5. Missing space around stray semicolon between two valid words ("the;morning" -> "the morning")
 * 6. Missing space after comma ("rules,proceduers" -> "rules, proceduers") or period ("out.Depending" -> "out. Depending")
 */
function isOrderedSubsequence(shorter: string, longer: string): boolean {
  if (shorter.length >= longer.length) return false;
  let si = 0;
  for (let li = 0; li < longer.length && si < shorter.length; li++) {
    if (shorter[si] === longer[li]) si++;
  }
  return si === shorter.length;
}

export async function detectStrayPunctuationWords(
  originalText: string,
  maskedText: string,
  isValidWord: (candidate: string) => Promise<boolean>,
  disabledRules: Set<string>,
  getWordSuggestions?: (candidate: string) => Promise<IssueSuggestion[]>,
): Promise<GrammarIssue[]> {
  if (disabledRules.has('StrayInWordPunctuation')) return [];
  const issues: GrammarIssue[] = [];
  const claimedSpans: Array<{ start: number; end: number }> = [];

  // 0. Contraction apostrophe+semicolon or double-apostrophe QWERTY double-hits:
  //    "it';s" -> "it's", "it;'s" -> "it's", "it''s" -> "it's", "don';t" -> "don't",
  //    "can;'t" -> "can't", "i';m" -> "I'm", "they';re" -> "they're", "user';s" -> "user's"
  const contractionGlitchRe =
    /\b([A-Za-z]{1,16})(?:['\u2019];|;['\u2019]|['\u2019]{2}|['\u2019];['\u2019]|;['\u2019];)([A-Za-z]{1,2})\b/g;
  let match: RegExpExecArray | null;
  while ((match = contractionGlitchRe.exec(maskedText)) !== null) {
    const start = match.index;
    const end = match.index + match[0].length;
    const prevChar = start > 0 ? maskedText[start - 1] : '';
    const nextChar = end < maskedText.length ? maskedText[end] : '';
    // Skip single-quoted code literals ("'foo';s") or HTML/brace/call syntax
    if (
      prevChar === "'" ||
      prevChar === '\u2019' ||
      prevChar === '&' ||
      prevChar === '{' ||
      nextChar === '}' ||
      prevChar === '(' ||
      nextChar === ')'
    ) {
      continue;
    }

    const left = match[1];
    const right = match[2];
    const leftLower = left.toLowerCase();
    const rightLower = right.toLowerCase();

    if (left.length === 1 && leftLower !== 'i') continue;
    const candLower = `${leftLower}'${rightLower}`;
    const validContraction =
      (await isValidWord(candLower)) ||
      (left.length >= 2 && rightLower === 's' && (await isValidWord(leftLower)));
    if (!validContraction) continue;

    const fixedLeft = leftLower === 'i' ? 'I' : left;
    const fixedRight =
      left.length > 1 && left === left.toUpperCase() ? right.toUpperCase() : rightLower;
    const replacement = `${fixedLeft}'${fixedRight}`;
    const problemText = originalText.slice(start, end);

    claimedSpans.push({ start, end });
    issues.push({
      id: `StrayInWordPunctuation:${start}:${end}`,
      ruleId: 'StrayInWordPunctuation',
      lintKind: 'Typo',
      category: 'spelling',
      severity: 'error',
      span: { start, end },
      problemText,
      message: `Stray semicolon/apostrophe in "${problemText}": did you mean "${replacement}"?`,
      suggestions: [{ kind: 'replace', replacementText: replacement, label: replacement }],
      safeForSpellingFix: true,
      safeForBulkFix: true,
      lesson: buildGrammarLesson(
        'StrayInWordPunctuation',
        'Typo',
        `Fix the contraction punctuation slip: "${problemText}" → "${replacement}".`,
        'Semicolons sit directly next to the apostrophe key on QWERTY keyboards and often sneak into contractions like "it\'s" or "don\'t".',
      ),
    });
  }

  const regex = /\b([A-Za-z]{1,})([;,])([A-Za-z]{1,})\b/g;

  while ((match = regex.exec(maskedText)) !== null) {
    const start = match.index;
    const end = match.index + match[0].length;
    if (claimedSpans.some((s) => start < s.end && end > s.start)) {
      continue;
    }
    // Skip HTML entities ("&nbsp;word"), brace globs ("{ts,test}"), or parenthesized arg lists ("(h,c)")
    const prevChar = start > 0 ? maskedText[start - 1] : '';
    const nextChar = end < maskedText.length ? maskedText[end] : '';
    if (prevChar === '&' || prevChar === '{' || nextChar === '}' || prevChar === '(' || nextChar === ')') {
      continue;
    }

    const left = match[1];
    const punct = match[2];
    const right = match[3];
    const problemText = originalText.slice(start, end);
    const healed = left + right;
    const healedLower = healed.toLowerCase();

    let replacement: string | null = null;
    let extraSuggestions: IssueSuggestion[] | null = null;
    let allowSafeAutoFix = true;
    let message = '';
    let lessonTitle = '';

    if (punct === ',') {
      // 1. Trailing ",m" right-hand fat-finger roll ("now,m " -> "now, ", "but,m " -> "but, ")
      if (
        right === 'm' &&
        left.length >= 2 &&
        (nextChar === '' || /[\s.!?;:)]/.test(nextChar)) &&
        (await isValidWord(left.toLowerCase())) &&
        !(await isValidWord(healedLower))
      ) {
        replacement = `${left},`;
        message = `Accidental "m" after comma in "${problemText}": did you mean "${replacement}"?`;
        lessonTitle = `Remove the stray "m" after the comma: "${problemText}" → "${replacement}".`;
      } else if (left.length >= 2 && right.length >= 2 && (await isValidWord(healedLower))) {
        // 2. Mid-word stray comma ("com,parisons" -> "comparisons", "sam,e" -> "same")
        const leftValid = await isValidWord(left.toLowerCase());
        const rightValid = await isValidWord(right.toLowerCase());
        if (!leftValid || !rightValid) {
          replacement = healed;
          message = `Stray comma inside "${problemText}": did you mean "${healed}"?`;
          lessonTitle = `Remove the accidental comma inside "${healed}".`;
        }
      } else if (
        (left.length === 1 || right.length === 1) &&
        healed.length >= 2 &&
        getWordFrequencyTier(healedLower) > 0 &&
        (await isValidWord(healedLower))
      ) {
        // 3. 1-char tail/head stray comma ("m,y" -> "my", "m,e" -> "me", "m,ove" -> "move", "sam,e" -> "same")
        const leftValid = left.length >= 2 && (await isValidWord(left.toLowerCase()));
        const rightValid = right.length >= 2 && (await isValidWord(right.toLowerCase()));
        if (!leftValid || !rightValid) {
          replacement = healed;
          message = `Stray comma inside "${problemText}": did you mean "${healed}"?`;
          lessonTitle = `Remove the accidental comma inside "${healed}".`;
        }
      } else if (
        left.length >= 3 &&
        right.length >= 3 &&
        prevChar !== '/' &&
        nextChar !== '/' &&
        nextChar !== '.' &&
        !(await isValidWord(healedLower))
      ) {
        // 4. Missing space after comma ("rules,proceduers" -> "rules, proceduers", "emails,calendar" -> "emails, calendar")
        replacement = `${left}, ${right}`;
        message = `Missing space after comma in "${problemText}": did you mean "${replacement}"?`;
        lessonTitle = `Insert a space after the comma: "${problemText}" → "${replacement}".`;
      }
    } else {
      // Semicolon branch:
      // 1. Contraction slip first ("don;t" -> "don't", "it;s" -> "it's", "i;m" -> "I'm") so "don;t" never flattens to "dont"
      if (
        ((left.length >= 2 && right.length <= 2) ||
          (left.length === 1 && left.toLowerCase() === 'i' && /^(?:m|d|ve|ll)$/i.test(right))) &&
        (await isValidWord(`${left}'${right}`.toLowerCase()))
      ) {
        const fixedLeft = left.toLowerCase() === 'i' ? 'I' : left;
        replacement = `${fixedLeft}'${right.toLowerCase()}`;
        message = `Stray semicolon instead of apostrophe in "${problemText}": did you mean "${replacement}"?`;
        lessonTitle = `Replace the accidental semicolon with an apostrophe: "${replacement}".`;
      } else if (healed.length >= 3 && (await isValidWord(healedLower))) {
        // 2. Stray semicolon adjacent to "l" or inside word ("l;ike"->"like", "al;l"->"all",
        //    "possibl;e"->"possible", "whol;e"->"whole", "wil;l"->"will", "comp;laints"->"complaints")
        replacement = healed;
        message = `Stray semicolon inside "${problemText}": did you mean "${healed}"?`;
        lessonTitle = `Remove the accidental semicolon inside "${healed}".`;
      } else {
        // 3. QWERTY ";" substituted for adjacent key ("p", "l", "o") e.g. "com;letely" -> "completely", "o;en" -> "open"
        if (
          (left.length >= 2 && right.length >= 1) ||
          (left.length === 1 && right.length >= 2)
        ) {
          for (const sub of ['p', 'l', 'o']) {
            const cand = left + sub + right;
            const candLower = cand.toLowerCase();
            if (
              (await isValidWord(candLower)) &&
              (cand.length >= 5 || getWordFrequencyTier(candLower) > 0)
            ) {
              replacement = cand;
              message = `Semicolon typed instead of "${sub}" in "${problemText}": did you mean "${cand}"?`;
              lessonTitle = `Replace ";" with "${sub}": "${problemText}" → "${cand}".`;
              break;
            }
          }
        }
        // 4. Missing space around stray semicolon between two valid words ("the;morning" -> "the morning")
        const leftLower = left.toLowerCase();
        const rightLower = right.toLowerCase();
        const leftStandaloneValid =
          (left.length >= 2 && (await isValidWord(leftLower))) ||
          leftLower === 'a' ||
          leftLower === 'i';
        const rightStandaloneValid = right.length >= 2 && (await isValidWord(rightLower));
        if (!replacement && leftStandaloneValid && rightStandaloneValid) {
          const fixedLeft = leftLower === 'i' ? 'I' : left;
          replacement = `${fixedLeft} ${right}`;
          message = `Stray semicolon between "${fixedLeft}" and "${right}": did you mean "${replacement}"?`;
          lessonTitle = `Replace the stray semicolon with a space: "${problemText}" → "${replacement}".`;
        }
        // 5. In-word stray semicolon + residual 1-edit typo cascade (#139):
        //    e.g. "an l;age blank area" -> "large" (pinky brushed ";" after "l" and dropped "r"),
        //    or "rework;ied" -> "reworked". Never leaves broken semicolon words with 0 underlines.
        if (!replacement && healed.length >= 4 && healed.length <= 16) {
          const seeded = getWordSuggestions ? await getWordSuggestions(healed) : [];
          const pool = augmentSpellingCandidates(healed, seeded, 8).filter((s) => {
            const r = s.replacementText.trim().toLowerCase();
            return Boolean(r) && !r.includes(' ') && r[0] === healedLower[0];
          });
          if (pool.length > 0) {
            const rawCtx = extractContextWindow(originalText, start, end);
            const effectiveCtx =
              rawCtx.prev1 === 'an' && !/^[aeiouh]/i.test(healedLower)
                ? { ...rawCtx, prev1: 'a', prevWord: 'a' }
                : rawCtx;
            const reranked = rerankSpellingSuggestions(healed, pool, effectiveCtx);
            const validRanked: Array<{
              sug: IssueSuggestion;
              dist: number;
              composite: number;
              isSubseq: boolean;
            }> = [];
            for (let idx = 0; idx < reranked.length; idx++) {
              const sug = reranked[idx];
              const candLower = sug.replacementText.toLowerCase();
              if (!(await isValidWord(candLower))) continue;
              const dist = keyboardWeightedDistance(healedLower, candLower);
              if (dist > 1.38) continue;
              const isDroppedOne =
                candLower.length === healedLower.length + 1 &&
                isOrderedSubsequence(healedLower, candLower);
              const isInsertedOne =
                healedLower.length === candLower.length + 1 &&
                dist <= 0.65 &&
                isOrderedSubsequence(candLower, healedLower);
              const prevBigram = effectiveCtx.prevWord
                ? getOfflineBigramStrength(effectiveCtx.prevWord.toLowerCase(), candLower)
                : 0;
              const nextBigram = effectiveCtx.nextWord
                ? getOfflineBigramStrength(candLower, effectiveCtx.nextWord.toLowerCase())
                : 0;
              const rank = getWordFrequencyRank(candLower);
              const freqBonus =
                rank >= 0 && rank <= 500
                  ? 0.22
                  : rank >= 0 && rank <= 3000
                    ? 0.12
                    : getWordFrequencyTier(candLower) > 0
                      ? 0.08
                      : 0;
              const composite =
                dist +
                idx * 0.06 -
                (isDroppedOne ? 0.55 : 0) -
                (isInsertedOne ? 0.45 : 0) -
                (prevBigram + nextBigram) * 0.09 -
                freqBonus;
              validRanked.push({
                sug,
                dist,
                composite,
                isSubseq: isDroppedOne || isInsertedOne,
              });
            }
            if (validRanked.length > 0) {
              validRanked.sort((a, b) => a.composite - b.composite);
              const top = validRanked[0];
              const runnerUp = validRanked[1];
              const gap = runnerUp ? runnerUp.composite - top.composite : 1.0;
              const topLower = top.sug.replacementText.toLowerCase();
              const topRank = getWordFrequencyRank(topLower);
              const isKnownCommon =
                getWordFrequencyTier(topLower) > 0 || (topRank >= 0 && topRank <= 10_000);
              replacement = preserveCase(problemText, top.sug.replacementText);
              extraSuggestions = validRanked.slice(0, 3).map((entry) => {
                const cased = preserveCase(problemText, entry.sug.replacementText);
                return { kind: 'replace', replacementText: cased, label: cased };
              });
              allowSafeAutoFix =
                top.dist <= 1.08 &&
                isKnownCommon &&
                (validRanked.length === 1 || gap >= 0.22 || top.isSubseq);
              message = `Stray semicolon and typo in "${problemText}": did you mean "${replacement}"?`;
              lessonTitle = `Fix "${problemText}" → "${replacement}".`;
            }
          }
        }
      }
    }

    if (replacement) {
      issues.push({
        id: `StrayInWordPunctuation:${start}:${end}`,
        ruleId: 'StrayInWordPunctuation',
        lintKind: 'Typo',
        category: 'spelling',
        severity: allowSafeAutoFix ? 'error' : 'suggestion',
        span: { start, end },
        problemText,
        message,
        suggestions: extraSuggestions ?? [
          { kind: 'replace', replacementText: replacement, label: replacement },
        ],
        safeForSpellingFix: allowSafeAutoFix,
        safeForBulkFix: allowSafeAutoFix,
        lesson: buildGrammarLesson(
          'StrayInWordPunctuation',
          'Typo',
          lessonTitle,
          'Semicolons and commas sit directly adjacent to "l", "p", "k", "m", and "\'" on QWERTY keyboards and often sneak into words during fast typing.',
        ),
      });
    }
  }

  // Missing space after sentence-ending period before capitalized next sentence ("out.Depending", "know.That")
  const dotRegex = /\b([A-Za-z]{3,})\.([A-Z][a-z]{2,})\b/g;
  while ((match = dotRegex.exec(maskedText)) !== null) {
    const start = match.index;
    const end = match.index + match[0].length;
    const prevChar = start > 0 ? maskedText[start - 1] : '';
    const nextChar = end < maskedText.length ? maskedText[end] : '';
    if (
      prevChar === '.' ||
      prevChar === '/' ||
      nextChar === '.' ||
      nextChar === '/' ||
      nextChar === '('
    ) {
      continue;
    }
    const left = match[1];
    const right = match[2];
    // GRAM-027: only fire when `right` is a genuine English sentence opener (blocks time.Now, Task.Run, errors.New)
    if (!SENTENCE_STARTER_AFTER_DOT.has(right)) continue;
    const leftLower = left.toLowerCase();
    const rightLower = right.toLowerCase();
    if (KNOWN_FILE_EXTS_OR_TLDS.has(leftLower) || KNOWN_FILE_EXTS_OR_TLDS.has(rightLower)) continue;
    // Skip ALL-CAPS abbreviations or technical dotted identifiers
    if (left === left.toUpperCase()) continue;
    if ((await isValidWord(leftLower)) && (await isValidWord(rightLower))) {
      const problemText = originalText.slice(start, end);
      const replacement = `${left}. ${right}`;
      issues.push({
        id: `StrayInWordPunctuation:${start}:${end}`,
        ruleId: 'StrayInWordPunctuation',
        lintKind: 'Typo',
        category: 'punctuation',
        severity: 'warning',
        span: { start, end },
        problemText,
        message: `Missing space after period in "${problemText}": did you mean "${replacement}"?`,
        suggestions: [{ kind: 'replace', replacementText: replacement, label: replacement }],
        safeForSpellingFix: true,
        safeForBulkFix: true,
        lesson: buildGrammarLesson(
          'StrayInWordPunctuation',
          'Typo',
          `Add the missing space after the period: "${problemText}" → "${replacement}".`,
          'Missing the spacebar after a period joins two sentences together.',
        ),
      });
    }
  }

  return issues;
}

// True bound / non-word suffix fragments that frequently appear after an accidental mid-word space
// (e.g. "cancel ling" -> "canceling", "method ically" -> "methodically", "work ing" -> "working").
// Strictly excludes standalone English words ("less", "able", "ally", "ship", "ward", "wards",
// "hood", "wise") so clean prose like "use less", "worth less", "care less", "in ward", "port able"
// is NEVER corrupted into "useless", "worthless", "careless", "inward", or "portable".
const STRICT_BOUND_SUFFIX_FRAGMENTS = new Set([
  'ling', 'ing', 'ings', 'tion', 'tions', 'sion', 'ment', 'ments', 'ness', 'ible',
  'ical', 'ically', 'ful', 'ous', 'ive', 'ize', 'ise', 'ity', 'ary', 'ory',
  'ance', 'ence', 'ed', 'er', 'est', 'ly',
]);

// Common valid 2-word phrases that should NEVER be collapsed into a single word
const DO_NOT_JOIN_SPLIT_PAIRS = new Set([
  'a lot', 'at all', 'be able', 'no one', 'every day', 'some day', 'some time', 'any time',
  'may be', 'in to', 'on to', 'for ever', 'all ready', 'all right', 'any way', 'any one',
  'every one', 'some one', 'can not', 'well being', 'web store', 'work flow', 'back up',
  'set up', 'log in', 'sign up', 'break down', 'follow up', 'check out', 'turn out',
]);

// Short prepositions / particles that should not merge with short suffixes ("in er", "on est")
const SHORT_FUNCTION_LEFT_WORDS = new Set([
  'in', 'on', 'at', 'by', 'to', 'of', 'or', 'as', 'an', 'up', 'if', 'is', 'it', 'be', 'do', 'go', 'no', 'so', 'we', 'he', 'me', 'my',
]);

// Dropped-apostrophe contractions that must NEVER be glued to the following word
// (fixes v1.6.0 bug where capitalized "Im assuming" -> "Imassuming" passed Harper's proper-noun check)
const DROPPED_APOSTROPHE_LEFT_WORDS = new Set([
  'im', 'dont', 'cant', 'wont', 'didnt', 'doesnt', 'thats', 'its', 'lets',
  'youre', 'theyre', 'weve', 'ive', 'isnt', 'arent', 'wasnt', 'werent',
  'hasnt', 'havent', 'hadnt', 'wouldnt', 'couldnt', 'shouldnt',
]);

// High-frequency function & everyday words eligible as the right half of a fuzzy Space-Shift
// ("weaite dfor" -> "waited for", "hgand son" -> "hands on", "comin gback" -> "coming back")
const SPACE_SHIFT_FUNCTION_RIGHT = new Set([
  'to', 'for', 'the', 'and', 'of', 'in', 'on', 'at', 'with', 'you', 'that', 'this',
  'it', 'is', 'be', 'not', 'are', 'was', 'will', 'all', 'out', 'up', 'from', 'by',
  'down', 'back', 'over', 'here', 'there', 'now', 'so', 'just', 'me', 'us', 'my',
  'your', 'our', 'his', 'her', 'more', 'no', 'do', 'go', 'get', 'see', 'if', 'or',
  'as', 'an', 'one', 'off', 'about', 'into',
]);

// Top Tier-1 words eligible for 1-char + fragment accidental split healing ("a nd" -> "and", "t he" -> "the")
const SINGLE_CHAR_SPLIT_MERGE_TARGETS = new Set([
  'and', 'the', 'for', 'was', 'you', 'can', 'not', 'but', 'has', 'had', 'his', 'her',
  'she', 'out', 'one', 'all', 'are', 'our', 'who', 'how', 'now', 'new', 'way', 'day',
  'may', 'use', 'two', 'see', 'get', 'say', 'own', 'too', 'off', 'are', 'this', 'that',
  'with', 'from', 'have', 'they', 'will', 'what', 'when', 'make', 'like', 'time', 'just',
]);

// Common single-word typos & 1-transposition words that MUST be fixed in-place by SpellCheck
// rather than stealing/shifting letters across word boundaries (GRAM-027: "can nto", "Do nto", "It si")
const SPACE_SHIFT_SINGLE_WORD_SKIP = new Set([
  'teh', 'ahve', 'im', 'taht', 'thsi', 'wnat', 'amke', 'woudl', 'shoudl', 'craete',
  'nto', 'adn', 'hte', 'yuo', 'cna', 'si', 'fo', 'ot', 'waht', 'fro', 'jsut', 'tihs', 'wiht',
]);

/**
 * Wave 0 Space-Shift Healer (±1 char boundary slide, #76):
 * Recovers fast-typing spacebar timing drift where the thumb hits Space one character too early
 * or too late:
 *   - R→L slide: "nee dto" -> "need to", "suppose dto" -> "supposed to", "need sto" -> "needs to",
 *     "wa sto" -> "was to", "use dto" -> "used to", "ide aof" -> "idea of", "becaus eof" -> "because of",
 *     "nee dyou" -> "need you", "nee dthe" -> "need the", "weaite dfor" -> "waited for"
 *   - L→R slide: "upa nd" -> "up and", "wikia nd" -> "wiki and", "shorta nd" -> "short and",
 *     "theyw ill" -> "they will", "needt o" -> "need to", "witht he" -> "with the"
 *   - 1-char split merge: "a nd" -> "and", "t he" -> "the"
 *
 * Strict Do-No-Harm guardrails:
 * - Zero WASM calls on clean pairs via O(1) `isSpanValidInDoc`: skips immediately when both sides
 *   are already valid English words.
 * - Requires shifted words to be verified lowercase English words with strong frequency/bigram
 *   coherence so garbage splits ("oft eh", "int eh", "undersleeve sand") are never accepted.
 */
export async function detectSpaceShiftWords(
  originalText: string,
  maskedText: string,
  suggestWord: (word: string) => Promise<{ valid: boolean; topSuggestion?: string }>,
  disabledRules: Set<string>,
  isSpanValidInDoc?: (start: number, end: number) => boolean,
): Promise<GrammarIssue[]> {
  if (disabledRules.has('SpaceShiftBoundary')) return [];
  const issues: GrammarIssue[] = [];
  const regex = /\b([A-Za-z]{1,}) ([A-Za-z]{1,})\b/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(maskedText)) !== null) {
    const start = match.index;
    const end = match.index + match[0].length;
    const left = match[1];
    const right = match[2];
    regex.lastIndex = start + left.length + 1;

    // Unicode, apostrophe & hyphen boundary guard (#111, #141): never slice inside accented words,
    // contractions, or one half of a hyphenated compound ("re-released on" -> "re-release don")
    if (
      (start > 0 && /[\p{L}'’\-]/u.test(originalText[start - 1])) ||
      (end < originalText.length && /[\p{L}'’\-]/u.test(originalText[end]))
    ) {
      continue;
    }

    const leftLower = left.toLowerCase();
    const rightLower = right.toLowerCase();

    if (leftLower.length + rightLower.length < 3 || leftLower.length + rightLower.length > 22) {
      continue;
    }
    // Skip capitalized proper-noun second word
    if (right[0] >= 'A' && right[0] <= 'Z') continue;
    // Skip known single-word typos & dropped contractions so SpellCheck/ContextRules handle them cleanly
    if (
      SPACE_SHIFT_SINGLE_WORD_SKIP.has(leftLower) ||
      SPACE_SHIFT_SINGLE_WORD_SKIP.has(rightLower) ||
      Object.hasOwn(CURATED_THUMB_TYPO_TARGETS, leftLower) ||
      Object.hasOwn(CURATED_THUMB_TYPO_TARGETS, rightLower) ||
      DROPPED_APOSTROPHE_LEFT_WORDS.has(leftLower) ||
      DROPPED_APOSTROPHE_LEFT_WORDS.has(rightLower)
    ) {
      continue;
    }

    // Curated high-confidence valid-word space-shift collisions (#94 BUG-13):
    // pairs where both shifted tokens accidentally exist in the dictionary ("tot he" -> "to the",
    // "int he" -> "in the", "oft he" -> "of the") yet almost never occur in natural prose,
    // causing Harper PronounVerbAgreement to corrupt the following noun ("tot he stores").
    const pairKey = `${leftLower} ${rightLower}`;
    if (pairKey === 'tot he' || pairKey === 'int he' || pairKey === 'oft he') {
      const before = originalText.slice(Math.max(0, start - 24), start);
      const after = originalText.slice(end, Math.min(originalText.length, end + 24));
      const precededByDet = /\b(?:a|an|the|this|that|my|his|her|our|their|little|tiny|young)\s+$/i.test(before);
      const looksLikeCodeDecl = pairKey === 'int he' && /^\s*[=;(,]/.test(after);
      const poeticOftHe =
        pairKey === 'oft he' &&
        (before.trim().length === 0 ||
          /(?:[.!?\n,;:]|\b(?:and|but|for|yet|nor|so|then|as|while|when))\s*$/i.test(before) ||
          /^\s+(?:was|were|had|has|would|could|should|will|might|may|did|does|is|said|spoke|wept|came|went|saw|told|sang|sat|stood|looked|thought|felt|knew|made|took|gave|found|kept|held|ran|[a-z]{3,}ed)\b/i.test(
            after,
          ));
      if (!precededByDet && !looksLikeCodeDecl && !poeticOftHe) {
        const fixedFirst = pairKey === 'tot he' ? 'to' : pairKey === 'int he' ? 'in' : 'of';
        const fixed = `${preserveCase(left, fixedFirst)} the`;
        const problemText = originalText.slice(start, end);
        issues.push({
          id: `SpaceShiftBoundary:${start}:${end}`,
          ruleId: 'SpaceShiftBoundary',
          lintKind: 'Typo',
          category: 'spelling',
          severity: 'error',
          span: { start, end },
          problemText,
          message: `Shifted space between words: did you mean "${fixed}" instead of "${problemText}"?`,
          suggestions: [{ kind: 'replace', replacementText: fixed, label: fixed }],
          safeForSpellingFix: true,
          safeForBulkFix: true,
          lesson: buildGrammarLesson(
            'SpaceShiftBoundary',
            'Typo',
            `Shift the space by one letter: "${problemText}" → "${fixed}".`,
            'Hitting the spacebar one keystroke late turns common prepositions ("to the", "in the", "of the") into unintended dictionary words.',
          ),
        });
        regex.lastIndex = end;
        continue;
      }
    }

    // Fast O(1) in-doc validity check: at least one side MUST be misspelled in-doc
    let leftValid = true;
    let rightValid = true;
    if (isSpanValidInDoc) {
      leftValid = isSpanValidInDoc(start, start + left.length);
      rightValid = isSpanValidInDoc(end - right.length, end);
      if (leftValid && rightValid) continue;
    } else {
      leftValid = (await suggestWord(leftLower)).valid;
      rightValid = (await suggestWord(rightLower)).valid;
      if (leftValid && rightValid) continue;
    }

    // Never steal from a single-word typo that is already a close 1-edit valid word unless
    // the shifted pair forms a common English bigram or high-frequency pair.
    type ShiftCandidate = { fixed: string; score: number };
    const candidates: ShiftCandidate[] = [];

    const evaluatePair = async (aLower: string, bLower: string, allowFuzzyLeft: boolean) => {
      if (aLower.length === 0 || bLower.length === 0) return;
      if (aLower.length === 1 && aLower !== 'a' && aLower !== 'i') return;
      // GRAM-027: never accept a 1-char lowercase 'i' tail as pronoun "I" (stops "It si" -> "Its I")
      if (bLower.length === 1 && bLower !== 'a') return;

      const bRes = await suggestWord(bLower);
      let finalB = bLower;
      let fuzzyPenalty = 0;

      if (!bRes.valid) {
        // Optional fuzzy-right recovery on L→R slide when left is valid and the recovered pair
        // is a high-confidence offline bigram (e.g. "theyd ont" -> "they don't", "workin gon" handled via R→L)
        if (
          !allowFuzzyLeft &&
          bLower.length >= 3 &&
          bRes.topSuggestion &&
          !bRes.topSuggestion.includes(' ') &&
          bRes.topSuggestion.toLowerCase() !== rightLower &&
          keyboardWeightedDistance(bLower, bRes.topSuggestion.toLowerCase()) <= 0.65 &&
          isCommonEnglishBigram(`${aLower} ${bRes.topSuggestion.toLowerCase()}`)
        ) {
          finalB = bRes.topSuggestion.toLowerCase();
          fuzzyPenalty += 0.65;
        } else {
          return;
        }
      }

      let finalA = aLower;
      const aRes = await suggestWord(aLower);
      if (!aRes.valid) {
        if (
          allowFuzzyLeft &&
          aLower.length >= 4 &&
          aRes.topSuggestion &&
          !aRes.topSuggestion.includes(' ') &&
          !aRes.topSuggestion.includes("'") &&
          // GRAM-027: fuzzy-left must NEVER collapse back to original `leftLower` (silently dropping shifted char!)
          aRes.topSuggestion.toLowerCase() !== leftLower &&
          keyboardWeightedDistance(aLower, aRes.topSuggestion.toLowerCase()) <= 0.9 &&
          (SPACE_SHIFT_FUNCTION_RIGHT.has(finalB) ||
            getOfflineBigramStrength(aRes.topSuggestion.toLowerCase(), finalB) >= 3)
        ) {
          finalA = aRes.topSuggestion.toLowerCase();
          fuzzyPenalty += 0.6;
        } else {
          return;
        }
      }

      const tierA = getWordFrequencyTier(finalA);
      const tierB = getWordFrequencyTier(finalB);
      const bigramStrength = getOfflineBigramStrength(finalA, finalB);
      const bigram = isCommonEnglishBigram(`${finalA} ${finalB}`);
      const isFuncB = SPACE_SHIFT_FUNCTION_RIGHT.has(finalB);

      // Coherence gate: require strong frequency/bigram evidence (blocks "oft eh", "thee gm", "undersleeve sand")
      if (!bigram && tierA + tierB < 2 && !(isFuncB && finalA.length >= 3 && (tierA >= 1 || aRes.valid))) {
        return;
      }
      // Reject rare 2-char right words unless they are genuine Tier-1 function words (blocks "eh", "gm", "rm")
      if (finalB.length <= 2 && !isFuncB && finalB !== 'a' && finalB !== 'i' && finalB !== 'me' && finalB !== 'us' && finalB !== 'we' && finalB !== 'he' && finalB !== 'do' && finalB !== 'go' && finalB !== 'so' && finalB !== 'no' && finalB !== 'my' && finalB !== 'if' && finalB !== 'or' && finalB !== 'as' && finalB !== 'an') {
        return;
      }
      // Reject rare 2-char left words unless Tier-1 (blocks "cm", "ft", "an" false steals)
      if (finalA.length <= 2 && tierA !== 1) return;

      const score =
        tierA * 1.5 +
        tierB * 1.5 +
        (bigram ? 3.5 : 0) +
        bigramStrength * 0.25 +
        (isFuncB ? 1.0 : 0) -
        fuzzyPenalty;
      const casedA = finalA === 'i' ? 'I' : preserveCase(left, finalA);
      const casedB = finalB === 'i' ? 'I' : finalB;
      candidates.push({ fixed: `${casedA} ${casedB}`, score });
    };

    // 1. Right-to-left boundary slide: "nee dto" -> ("need", "to"), "weaite dfor" -> ("waited", "for")
    if (rightLower.length >= 2) {
      await evaluatePair(leftLower + rightLower[0], rightLower.slice(1), true);
    }

    // 2. Left-to-right boundary slide: "upa nd" -> ("up", "and"), "witht he" -> ("with", "the"), "needt o" -> ("need", "to")
    // Guard #81: never steal a trailing letter from an already-valid word onto a lone 1-char token ("barrels o" !-> "barrel so")
    if (leftLower.length >= 2 && (rightLower.length >= 2 || !leftValid)) {
      await evaluatePair(leftLower.slice(0, -1), leftLower.slice(-1) + rightLower, false);
    }

    // 3. Single-char left + broken fragment merge ("a nd" -> "and", "t he" -> "the")
    if (
      leftLower.length === 1 &&
      !rightValid &&
      SINGLE_CHAR_SPLIT_MERGE_TARGETS.has(leftLower + rightLower)
    ) {
      const merged = preserveCase(left, leftLower + rightLower);
      candidates.push({ fixed: merged, score: 5.5 });
    }

    if (candidates.length === 0) continue;
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    if (best.score < 2.5) continue;

    const problemText = originalText.slice(start, end);
    if (best.fixed === problemText) continue;

    issues.push({
      id: `SpaceShiftBoundary:${start}:${end}`,
      ruleId: 'SpaceShiftBoundary',
      lintKind: 'Typo',
      category: 'spelling',
      severity: 'error',
      span: { start, end },
      problemText,
      message: `Shifted space between words: did you mean "${best.fixed}" instead of "${problemText}"?`,
      suggestions: [{ kind: 'replace', replacementText: best.fixed, label: best.fixed }],
      safeForSpellingFix: true,
      safeForBulkFix: true,
      lesson: buildGrammarLesson(
        'SpaceShiftBoundary',
        'Typo',
        `Shift the space by one letter: "${problemText}" → "${best.fixed}".`,
        'Hitting the spacebar one keystroke early or late shifts a letter across the word boundary and fools single-word spellcheckers.',
      ),
    });

    regex.lastIndex = end;
  }

  return issues;
}

/**
 * Detects accidental mid-word spaces where a single English word was split into two fragments
 * (e.g. "cancel ling" -> "canceling", "method ically" -> "methodically", "hel lo" -> "hello").
 *
 * Strict Do-No-Harm guardrails (GRAM-024):
 * - When BOTH `left` and `right` are valid standalone dictionary words, NEVER merges them
 *   unless `right` is in `STRICT_BOUND_SUFFIX_FRAGMENTS` (non-standalone bound suffixes + "ling")
 *   and `left` is not a short function word.
 * - Never merges common English bigrams, known valid two-word phrases, or dropped contractions ("Im assuming").
 * - Always verifies the LOWERCASE joined candidate so capitalized prefixes never bypass dictionary checks.
 */
export async function detectAccidentalSplitWords(
  originalText: string,
  maskedText: string,
  isValidWord: (candidate: string) => Promise<boolean>,
  disabledRules: Set<string>,
  isSpanValidInDoc?: (start: number, end: number) => boolean,
): Promise<GrammarIssue[]> {
  if (disabledRules.has('AccidentalWordSplit')) return [];
  const issues: GrammarIssue[] = [];
  const regex = /\b([A-Za-z]{2,}) ([A-Za-z]{2,})\b/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(maskedText)) !== null) {
    const start = match.index;
    const end = match.index + match[0].length;
    const left = match[1];
    const right = match[2];
    // Advance to the start of `right` so EVERY adjacent word pair (w0,w1), (w1,w2), (w2,w3)... is inspected
    regex.lastIndex = start + left.length + 1;

    // Unicode, apostrophe & hyphen boundary guard (#111, #141): never join slices of accented or hyphenated words
    if (
      (start > 0 && /[\p{L}'’\-]/u.test(originalText[start - 1])) ||
      (end < originalText.length && /[\p{L}'’\-]/u.test(originalText[end]))
    ) {
      continue;
    }

    const leftLower = left.toLowerCase();
    const rightLower = right.toLowerCase();

    // Skip capitalized proper nouns / Title Case (e.g. "New York", "Mac Book")
    if (right[0] >= 'A' && right[0] <= 'Z') continue;
    // Never glue dropped-apostrophe contractions onto the next word ("Im assuming" -> "I'm assuming", NOT "Imassuming"),
    // never glue standalone 2-letter function words ("do te" -> "do the", NOT "dote"; "no te" -> "no the", NOT "note"),
    // never glue known 2-char dropped-letter typos ("te", "th", "nd", "ot"),
    // and never glue common 1-transposition words onto neighbors ("can nto" -> "can not", NOT "canto")
    if (
      DROPPED_APOSTROPHE_LEFT_WORDS.has(leftLower) ||
      SHORT_FUNCTION_LEFT_WORDS.has(leftLower) ||
      Object.hasOwn(TWO_CHAR_DROP_TARGETS, leftLower) ||
      Object.hasOwn(TWO_CHAR_DROP_TARGETS, rightLower) ||
      SPACE_SHIFT_SINGLE_WORD_SKIP.has(leftLower) ||
      SPACE_SHIFT_SINGLE_WORD_SKIP.has(rightLower)
    ) {
      continue;
    }

    const pair = `${leftLower} ${rightLower}`;
    if (DO_NOT_JOIN_SPLIT_PAIRS.has(pair) || isCommonEnglishBigram(pair)) continue;

    const leftTier = getWordFrequencyTier(leftLower);
    const rightTier = getWordFrequencyTier(rightLower);

    const isStrictBoundSuffix =
      STRICT_BOUND_SUFFIX_FRAGMENTS.has(rightLower) &&
      !SHORT_FUNCTION_LEFT_WORDS.has(leftLower) &&
      leftLower.length >= 3;

    // If BOTH tokens are everyday high-frequency English words, never collapse them
    // (unless right is a strict bound suffix like "ing" in "work ing")
    if (!isStrictBoundSuffix && leftTier > 0 && rightTier > 0) continue;

    // Fast O(1) zero-WASM path (GRAM-025): when the caller provides in-document spelling validity
    // from Harper's already-executed organizedLints pass, eliminate 99%+ of valid two-word pairs
    // with ZERO WASM calls before ever probing a synthetic joined candidate.
    if (isSpanValidInDoc) {
      const leftValid = isSpanValidInDoc(start, start + left.length);
      const rightValid = isSpanValidInDoc(end - right.length, end);
      if (leftValid && rightValid && !isStrictBoundSuffix) continue;
    }

    // Verify synthetic joined candidate in LOWERCASE so Harper's proper-noun heuristic never
    // blindly accepts capitalized non-words like "Imassuming" or "Imjust".
    let joined = left + right;
    if (!(await isValidWord(joined.toLowerCase()))) {
      // Handle American/British doubled boundary consonant (e.g. "cancel ling" -> "canceling" in US English)
      if (leftLower[leftLower.length - 1] === rightLower[0] && right.length >= 3) {
        const deduped = left + right.slice(1);
        if (await isValidWord(deduped.toLowerCase())) {
          joined = deduped;
        } else {
          continue;
        }
      } else {
        continue;
      }
    }

    // Standalone fallback guard when called without in-document validity predicate
    if (!isSpanValidInDoc) {
      const leftValid = await isValidWord(leftLower);
      const rightValid = await isValidWord(rightLower);
      if (leftValid && rightValid && !isStrictBoundSuffix) continue;
    }

    const problemText = originalText.slice(start, end);
    issues.push({
      id: `AccidentalWordSplit:${start}:${end}`,
      ruleId: 'AccidentalWordSplit',
      lintKind: 'Typo',
      category: 'spelling',
      severity: 'error',
      span: { start, end },
      problemText,
      message: `Accidental space inside "${problemText}": did you mean "${joined}"?`,
      suggestions: [{ kind: 'replace', replacementText: joined, label: joined }],
      safeForSpellingFix: true,
      safeForBulkFix: true,
      lesson: buildGrammarLesson(
        'AccidentalWordSplit',
        'Typo',
        `Remove the accidental space: "${problemText}" → "${joined}".`,
        'An accidental thumb tap on the spacebar can split one word into two fragments that confuse standard spellcheckers.',
      ),
    });

    // Advance regex past the matched pair so overlapping pairs don't chain weirdly
    regex.lastIndex = end;
  }

  return issues;
}

// Exact-prefix merged suffixes (only fires when prefix is a valid word AND no close single-word typo exists)
const MERGED_EXACT_SUFFIX_WORDS = [
  'you', 'the', 'and', 'for', 'not', 'now', 'out', 'all', 'way', 'day', 'lot',
  'week', 'time', 'month', 'year', 'night', 'morning',
  'in', 'to', 'of', 'on', 'at', 'is', 'it', 'by', 'or', 'as', 'an', 'me', 'we', 'us', 'up',
];

// Longer time/noun suffixes require strong bigram confirmation (e.g. "everyweek" -> "every week")
const MERGED_BIGRAM_GATED_SUFFIXES = new Set(['week', 'time', 'month', 'year', 'night', 'morning']);

// Fuzzy-prefix merged suffixes (strictly limited to high-frequency prepositions/articles to avoid splitting single-word typos)
const MERGED_FUZZY_SUFFIX_WORDS = new Set(['in', 'the', 'to', 'of']);

/**
 * Inspects ONLY tokens already flagged by Harper's primary SpellCheck pass (avoiding O(W)
 * redundant WASM passes on valid words) to detect accidentally merged words like
 * "Thankyou" -> "Thank you", "completlyin" -> "completely in", or "INTHE" -> "IN THE".
 *
 * Guardrail: skips tokens where Harper already found a close single-word spelling fix
 * (edit distance <= 1.25, e.g. "favorit"->"favorite", "neighbour"->"neighbor", "everone"->"everyone")
 * so genuine single-word typos are never falsely split into two words.
 */
export async function detectMergedWords(
  misspelledSpans: Array<{ span: TextSpan; text: string; topSpellSuggestion?: string }>,
  suggestWord: (word: string) => Promise<{ valid: boolean; topSuggestion?: string }>,
  disabledRules: Set<string>,
): Promise<GrammarIssue[]> {
  if (disabledRules.has('MergedWordSplit') || misspelledSpans.length === 0) return [];
  const issues: GrammarIssue[] = [];

  for (const { span, text: token, topSpellSuggestion } of misspelledSpans) {
    if (!/^[A-Za-z]{5,}$/.test(token)) continue;
    // Never split Title-Case proper nouns (e.g. "Howard Frankland Bridge" -> "Frankl and") unless explicit merged word (#111)
    const lower = token.toLowerCase();
    if (
      /^[A-Z][a-z]+$/.test(token) &&
      lower !== 'thankyou' &&
      lower !== 'overthere' &&
      lower !== 'verymuch' &&
      !lower.startsWith('every')
    ) {
      continue;
    }

    // If Harper already has a close single-word correction (distance <= 1.25), trust SpellCheck!
    if (
      topSpellSuggestion &&
      !topSpellSuggestion.includes(' ') &&
      keyboardWeightedDistance(token, topSpellSuggestion) <= 1.25
    ) {
      continue;
    }

    const isAllCaps = token === token.toUpperCase() && token.length > 1;

    for (const suffix of MERGED_EXACT_SUFFIX_WORDS) {
      if (lower.length < suffix.length + 3 || !lower.endsWith(suffix)) continue;
      const prefix = token.slice(0, token.length - suffix.length);
      const prefixCheck = await suggestWord(prefix);
      const casedSuffix = isAllCaps ? suffix.toUpperCase() : suffix;

      if (prefixCheck.valid) {
        if (
          MERGED_BIGRAM_GATED_SUFFIXES.has(suffix) &&
          !isCommonEnglishBigram(`${prefix.toLowerCase()} ${suffix}`)
        ) {
          continue;
        }
        const replacement = `${prefix} ${casedSuffix}`;
        issues.push({
          id: `MergedWordSplit:${span.start}:${span.end}`,
          ruleId: 'MergedWordSplit',
          lintKind: 'Typo',
          category: 'spelling',
          severity: 'error',
          span,
          problemText: token,
          message: `Missing space between "${prefix}" and "${casedSuffix}".`,
          suggestions: [{ kind: 'replace', replacementText: replacement, label: replacement }],
          safeForSpellingFix: true,
          safeForBulkFix: true,
          lesson: buildGrammarLesson(
            'MergedWordSplit',
            'Typo',
            `Add the missing space: "${token}" → "${replacement}".`,
            'Fast typing often skips the space bar before short words like "you", "in", "the", or "to".',
          ),
        });
        break;
      } else if (
        MERGED_FUZZY_SUFFIX_WORDS.has(suffix) &&
        prefix.length >= 7 &&
        prefixCheck.topSuggestion &&
        !prefixCheck.topSuggestion.includes("'") &&
        !prefixCheck.topSuggestion.includes(' ') &&
        keyboardWeightedDistance(prefix, prefixCheck.topSuggestion) <= 1.0 &&
        prefixCheck.topSuggestion.toLowerCase().startsWith(prefix.slice(0, 4).toLowerCase())
      ) {
        const fixedPrefix = preserveCase(prefix, prefixCheck.topSuggestion);
        const replacement = `${fixedPrefix} ${casedSuffix}`;
        issues.push({
          id: `MergedWordSplit:${span.start}:${span.end}`,
          ruleId: 'MergedWordSplit',
          lintKind: 'Typo',
          category: 'spelling',
          severity: 'error',
          span,
          problemText: token,
          message: `Missing space and spelling slip: did you mean "${replacement}"?`,
          suggestions: [{ kind: 'replace', replacementText: replacement, label: replacement }],
          safeForSpellingFix: true,
          safeForBulkFix: true,
          lesson: buildGrammarLesson(
            'MergedWordSplit',
            'Typo',
            `Split and fix "${token}" → "${replacement}".`,
            'When a typo and a missed space collide, standard spellcheckers guess an unrelated single word.',
          ),
        });
        break;
      }
    }
  }

  return issues;
}
