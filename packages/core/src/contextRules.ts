import { getWordFrequencyTier, isCommonEnglishBigram } from './contextualLm.js';
import { keyboardWeightedDistance } from './reranker.js';
import { buildGrammarLesson } from './tutor.js';
import type { GrammarIssue, GrammarLesson, IssueCategory, TextSpan } from './types.js';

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
      const after = fullText.slice(match.index + match[0].length, match.index + match[0].length + 24);
      // Preserve idiomatic transitive verb "effect change / effect a change / effect reforms"
      if (/^\s+(?:a\s+|the\s+|real\s+|lasting\s+|positive\s+|meaningful\s+)?(?:change|changes|reform|reforms|policy|policies|cure|settlement)\b/i.test(after)) {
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
    regex:
      /\b(wont)\s+(be|have|do|get|go|make|work|ship|need|let|take|see|know|run|stop|fail|break|crash|change|matter|last|happen|help|fit|allow|cause|return|send|show|start|support)\b/gi,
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
    ruleId: 'ContextComparativeThan',
    lintKind: 'Grammar',
    category: 'grammar',
    regex:
      /\b(better|worse|faster|slower|clearer|simpler|easier|harder|cleaner|stronger|weaker|higher|lower|more|less|bigger|smaller|longer|shorter|older|newer|earlier|later|safer|cheaper|smarter|quicker|closer|further|farther|rather)\s+(then)\b/gi,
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
    regex: /\b(should|could|would|must|might)\s+(of)\b/gi,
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

/**
 * Detects stray semicolons or commas embedded inside or directly between words:
 * 1. Merged single word ("comp;laints" -> "complaints", "com,parisons" -> "comparisons")
 * 2. Adjacent-key semicolon contraction slip ("don;t" -> "don't", "it;s" -> "it's")
 * 3. Missing space around stray semicolon between two valid words ("the;morning" -> "the morning")
 *
 * Guardrails:
 * - Skips HTML entities ("&amp;foo").
 * - For commas ("left,right"), ONLY merges into "leftright" when "leftright" is a valid word AND
 *   NOT both halves are valid standalone words (so real comma lists like "red,blue" or "yes,no"
 *   are never falsely merged).
 */
export async function detectStrayPunctuationWords(
  originalText: string,
  maskedText: string,
  isValidWord: (candidate: string) => Promise<boolean>,
  disabledRules: Set<string>,
): Promise<GrammarIssue[]> {
  if (disabledRules.has('StrayInWordPunctuation')) return [];
  const issues: GrammarIssue[] = [];
  const regex = /\b([A-Za-z]{2,})([;,])([A-Za-z]{1,})\b/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(maskedText)) !== null) {
    const start = match.index;
    const end = match.index + match[0].length;
    // Skip HTML entities like "&nbsp;word" or "&amp;foo"
    if (start > 0 && maskedText[start - 1] === '&') continue;

    const left = match[1];
    const punct = match[2];
    const right = match[3];
    const problemText = originalText.slice(start, end);
    const healed = left + right;

    let replacement: string | null = null;
    let message = '';
    let lessonTitle = '';

    if (punct === ',') {
      // Mid-word stray comma (e.g. "com,parisons" -> "comparisons", "som,ething" -> "something").
      // Never merge if both halves are already valid standalone words (e.g. "red,blue", "yes,no").
      if (right.length >= 2 && (await isValidWord(healed))) {
        const leftValid = await isValidWord(left);
        const rightValid = await isValidWord(right);
        if (!leftValid || !rightValid) {
          replacement = healed;
          message = `Stray comma inside "${problemText}": did you mean "${healed}"?`;
          lessonTitle = `Remove the accidental comma inside "${healed}".`;
        }
      }
    } else if (right.length >= 2 && (await isValidWord(healed))) {
      replacement = healed;
      message = `Stray semicolon inside "${problemText}": did you mean "${healed}"?`;
      lessonTitle = `Remove the accidental semicolon inside "${healed}".`;
    } else if (right.length <= 2 && (await isValidWord(`${left}'${right}`))) {
      replacement = `${left}'${right}`;
      message = `Stray semicolon instead of apostrophe in "${problemText}": did you mean "${replacement}"?`;
      lessonTitle = `Replace the accidental semicolon with an apostrophe: "${replacement}".`;
    } else if (
      left.length >= 2 &&
      right.length >= 2 &&
      (await isValidWord(left)) &&
      (await isValidWord(right))
    ) {
      replacement = `${left} ${right}`;
      message = `Stray semicolon between "${left}" and "${right}": did you mean "${replacement}"?`;
      lessonTitle = `Replace the stray semicolon with a space: "${problemText}" → "${replacement}".`;
    }

    if (replacement) {
      issues.push({
        id: `StrayInWordPunctuation:${start}:${end}`,
        ruleId: 'StrayInWordPunctuation',
        lintKind: 'Typo',
        category: 'spelling',
        severity: 'error',
        span: { start, end },
        problemText,
        message,
        suggestions: [{ kind: 'replace', replacementText: replacement, label: replacement }],
        safeForSpellingFix: true,
        safeForBulkFix: true,
        lesson: buildGrammarLesson(
          'StrayInWordPunctuation',
          'Typo',
          lessonTitle,
          'Semicolons and commas sit directly adjacent to "l", "k", "m", and "\'" on QWERTY keyboards and often sneak into words during fast typing.',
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

/**
 * Detects accidental mid-word spaces where a single English word was split into two fragments
 * (e.g. "cancel ling" -> "canceling", "method ically" -> "methodically", "hel lo" -> "hello").
 *
 * Strict Do-No-Harm guardrails (GRAM-024):
 * - When BOTH `left` and `right` are valid standalone dictionary words, NEVER merges them
 *   unless `right` is in `STRICT_BOUND_SUFFIX_FRAGMENTS` (non-standalone bound suffixes + "ling")
 *   and `left` is not a short function word.
 * - Never merges common English bigrams or known valid two-word phrases.
 * - Requires the joined word `left + right` (or boundary-deduped US spelling like "canceling")
 *   to be a verified dictionary word.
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

    const leftLower = left.toLowerCase();
    const rightLower = right.toLowerCase();

    // Skip capitalized proper nouns / Title Case (e.g. "New York", "Mac Book")
    if (right[0] >= 'A' && right[0] <= 'Z') continue;

    const pair = `${leftLower} ${rightLower}`;
    if (DO_NOT_JOIN_SPLIT_PAIRS.has(pair) || isCommonEnglishBigram(pair)) continue;

    const leftTier = getWordFrequencyTier(leftLower);
    const rightTier = getWordFrequencyTier(rightLower);

    // If BOTH tokens are everyday high-frequency English words, never collapse them
    if (leftTier > 0 && rightTier > 0) continue;

    const isStrictBoundSuffix =
      STRICT_BOUND_SUFFIX_FRAGMENTS.has(rightLower) &&
      !SHORT_FUNCTION_LEFT_WORDS.has(leftLower) &&
      leftLower.length >= 3;

    // Fast O(1) zero-WASM path (GRAM-025): when the caller provides in-document spelling validity
    // from Harper's already-executed organizedLints pass, eliminate 99%+ of valid two-word pairs
    // with ZERO WASM calls before ever probing a synthetic joined candidate.
    if (isSpanValidInDoc) {
      const leftValid = isSpanValidInDoc(start, start + left.length);
      const rightValid = isSpanValidInDoc(end - right.length, end);
      if (leftValid && rightValid && !isStrictBoundSuffix) continue;
    }

    // Verify synthetic joined candidate (only reached when at least one side is misspelled,
    // right is a strict bound suffix, or no in-document predicate was supplied).
    let joined = left + right;
    if (!(await isValidWord(joined))) {
      // Handle American/British doubled boundary consonant (e.g. "cancel ling" -> "canceling" in US English)
      if (leftLower[leftLower.length - 1] === rightLower[0] && right.length >= 3) {
        const deduped = left + right.slice(1);
        if (await isValidWord(deduped)) {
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
      const leftValid = await isValidWord(left);
      const rightValid = await isValidWord(right);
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
  'in', 'to', 'of', 'on', 'at', 'is', 'it', 'by', 'or', 'as', 'an', 'me', 'we', 'us', 'up',
];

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

    // If Harper already has a close single-word correction (distance <= 1.25), trust SpellCheck!
    if (
      topSpellSuggestion &&
      !topSpellSuggestion.includes(' ') &&
      keyboardWeightedDistance(token, topSpellSuggestion) <= 1.25
    ) {
      continue;
    }

    const lower = token.toLowerCase();
    const isAllCaps = token === token.toUpperCase() && token.length > 1;

    for (const suffix of MERGED_EXACT_SUFFIX_WORDS) {
      if (lower.length < suffix.length + 3 || !lower.endsWith(suffix)) continue;
      const prefix = token.slice(0, token.length - suffix.length);
      const prefixCheck = await suggestWord(prefix);
      const casedSuffix = isAllCaps ? suffix.toUpperCase() : suffix;

      if (prefixCheck.valid) {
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
