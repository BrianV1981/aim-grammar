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

const WRITING_CONTEXT_RE =
  /\b(type|typed|typing|word|words|spell|spelled|spelling|misspell\w*|typo\w*|grammar|sentence\w*|write|wrote|written|writing|text|draft|fix|fixed|autocorrect|correct\w*|mistake\w*)\b/i;

const CONTEXT_PATTERN_RULES: PatternRule[] = [
  {
    ruleId: 'ContextItsVerb',
    lintKind: 'Grammar',
    category: 'grammar',
    // Matches "its works", "its makes", "its needs", "its has", "its does", "its seems", "its is", "its was", "its can", "its will", etc.
    regex:
      /\b(its)\s+(works|makes|needs|does|seems|looks|feels|takes|helps|gives|comes|goes|runs|uses|shows|keeps|gets|has|is|was|can|will|should|would|could|might)\b/gi,
    guard: (match, fullText) => {
      const afterEnd = match.index + match[0].length;
      const tail = fullText.slice(afterEnd, afterEnd + 24);
      // Avoid flagging true noun-phrase uses like "its works of art" or "its works are"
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
    regex: /\b(its)\s+(going|working|not|been|just|really|pretty|very|a|an|the|hard|easy|fine|good|great|better|worse|ready|time|possible|clear|working)\b/gi,
    guard: (match) => {
      // Only trigger when "its" starts a clause or follows a conjunction/verb like "think", "believe", "know", "guess", "seems", "means", "because", "that", ","
      const word2 = match[2].toLowerCase();
      return ['going', 'not', 'been', 'really', 'pretty', 'ready', 'possible'].includes(word2);
    },
    getTargetSpan: (m) => ({ start: m.index, end: m.index + m[1].length }),
    getReplacement: (m) => preserveCase(m[1], "it's"),
    message: (m) => `Did you mean the contraction "it's" ("it is" / "it has") before "${m[2]}"?`,
    lesson: {
      title: 'Contraction "it\'s" vs. Possessive "its"',
      summary: 'Use "it\'s" when you mean "it is" or "it has". Use "its" only for ownership.',
      whyItMatters: 'It\'s/its is one of the most noticed punctuation errors in English.',
      tip: 'Expand it to "it is" or "it has": if the sentence still makes sense, add the apostrophe.',
      examples: [
        { wrong: 'Its going to work.', right: "It's going to work." },
      ],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextPossessiveIts',
    lintKind: 'Punctuation',
    category: 'punctuation',
    regex: /\b(in|at|on|by|for|with|from)\s+(it's)\s+(own|way|best|worst|place|core|base|name|title)\b/gi,
    getTargetSpan: (m) => {
      const start = m.index + m[1].length + 1;
      return { start, end: start + m[2].length };
    },
    getReplacement: (m) => preserveCase(m[2], 'its'),
    message: () => 'Use possessive "its" (no apostrophe) here instead of "it\'s" ("it is").',
    lesson: {
      title: 'Possessive "its" Has No Apostrophe',
      summary: 'Unlike possessive nouns, possessive pronouns (its, hers, yours, theirs) never take an apostrophe.',
      whyItMatters: '"It\'s own" literally reads as "it is own".',
      tip: 'Try substituting "it is": "on it is own" fails, so drop the apostrophe.',
      examples: [
        { wrong: 'It runs on it\'s own.', right: 'It runs on its own.' },
      ],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextAdverbForm',
    lintKind: 'Grammar',
    category: 'grammar',
    regex: /\b(works|worked|runs|ran|acts|performs|speaks|writes)\s+(decent|quick|proper|horrible|terrible|fluent)\b/gi,
    getTargetSpan: (m) => {
      const start = m.index + m[1].length + 1;
      return { start, end: start + m[2].length };
    },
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
      examples: [
        { wrong: 'It misses horribly typed wort\'s.', right: 'It misses horribly typed words.' },
      ],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextYoToYou',
    lintKind: 'Typo',
    category: 'spelling',
    regex: /\b(can|could|will|would|should|do|did|are|were|have|had|if|when|thank|let|help|show|tell|give|ask)\s+(yo)\b/gi,
    getTargetSpan: (m) => {
      const start = m.index + m[1].length + 1;
      return { start, end: start + m[2].length };
    },
    getReplacement: (m) => preserveCase(m[2], 'you'),
    message: () => 'Missing letter "u": did you mean "you"?',
    lesson: {
      title: 'Dropped Letter in Real Word ("yo" → "you")',
      summary: '"Yo" is a valid slang greeting, so basic spellcheckers ignore it even when you meant "you".',
      whyItMatters: 'Following helper verbs like "can", "do", or "will", the pronoun is almost certainly "you".',
      tip: 'Watch for missing trailing letters on short high-frequency words.',
      examples: [
        { wrong: 'Can yo install it?', right: 'Can you install it?' },
      ],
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
    message: () => 'Possible fat-finger typo ("p" is next to "o"): did you mean "of"?',
    lesson: {
      title: 'Adjacent-Key Fat-Finger Typo',
      summary: 'Pressing an adjacent key on QWERTY ("o"+"p") turns "of" into "opf".',
      whyItMatters: 'Short function-word typos interrupt reading flow disproportionately.',
      tip: 'Look out for extra neighbor keys like "opf", "teh", and "y9ou".',
      examples: [
        { wrong: 'The context opf the sentence.', right: 'The context of the sentence.' },
      ],
    },
    safeForSpellingFix: true,
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextModalOfToHave',
    lintKind: 'Grammar',
    category: 'grammar',
    regex: /\b(should|could|would|must|might)\s+(of)\b/gi,
    getTargetSpan: (m) => {
      const start = m.index + m[1].length + 1;
      return { start, end: start + m[2].length };
    },
    getReplacement: (m) => preserveCase(m[2], 'have'),
    message: (m) => `Use "${m[1]} have" instead of "${m[1]} of".`,
    lesson: {
      title: '"Should have", Never "Should of"',
      summary: 'In speech, "should\'ve" sounds like "should of", but the verb is always "have".',
      whyItMatters: '"Of" is a preposition and cannot pair with modal verbs like should, could, or would.',
      tip: 'Either write the full form ("should have") or the contraction ("should\'ve").',
      examples: [
        { wrong: 'We should of tested that first.', right: 'We should have tested that first.' },
      ],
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
      examples: [
        { wrong: 'Your going to love this.', right: "You're going to love this." },
      ],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextComparativeThan',
    lintKind: 'WordChoice',
    category: 'grammar',
    regex: /\b(more|less|better|worse|faster|slower|bigger|smaller|higher|lower|easier|harder|rather|other)\s+(then)\b/gi,
    getTargetSpan: (m) => {
      const start = m.index + m[1].length + 1;
      return { start, end: start + m[2].length };
    },
    getReplacement: (m) => preserveCase(m[2], 'than'),
    message: (m) => `Use "than" for comparisons after "${m[1]}" ("then" refers to time/order).`,
    lesson: {
      title: '"Than" (Comparison) vs. "Then" (Time)',
      summary: 'Use "than" with an "a" for comparisons; use "then" with an "e" for time or sequence.',
      whyItMatters: 'Mixing "then" and "than" blurs whether you are comparing two things or describing what happened next.',
      tip: 'Memory trick: compArison = thAn; timE = thEn.',
      examples: [
        { wrong: 'Harper is faster then cloud tools.', right: 'Harper is faster than cloud tools.' },
      ],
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
      examples: [
        { wrong: 'Their going to ship it.', right: "They're going to ship it." },
      ],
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
      examples: [
        { wrong: 'Im wondering if we should add this.', right: "I'm wondering if we should add this." },
      ],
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
    getTargetSpan: (m) => {
      const idx = m[0].toLowerCase().lastIndexOf('round');
      return { start: m.index + idx, end: m.index + idx + 5 };
    },
    getReplacement: (m) => preserveCase(m[2], 'run'),
    message: () => 'Context typo: in a software/system sentence, did you mean "be run" instead of "be round"?',
    lesson: {
      title: 'Context-Sensitive Verb ("be run" vs. "be round")',
      summary: '"Round" is an adjective for shape; the passive past participle of "run" is "run".',
      whyItMatters: 'Because "round" is a valid dictionary word, spellcheckers pass it silently.',
      tip: 'Use "can be run" when describing a system, program, or task executing.',
      examples: [
        { wrong: 'The system can be round in the background.', right: 'The system can be run in the background.' },
      ],
    },
    safeForBulkFix: true,
  },
  {
    ruleId: 'ContextDoesntVerbBase',
    lintKind: 'Agreement',
    category: 'grammar',
    regex: /\b(doesn't|does not|didn't|did not|don't|do not)\s+(works|makes|needs|has|goes|runs|uses|takes|gives|looks|seems)\b/gi,
    getTargetSpan: (m) => {
      const start = m.index + m[1].length + 1;
      return { start, end: start + m[2].length };
    },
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
      summary: 'Auxiliary verbs (do, does, did) already carry the tense and agreement, so the main verb stays in base form.',
      whyItMatters: 'Double-marking agreement ("doesn\'t works") is a common slip when editing a sentence mid-thought.',
      tip: 'Drop the trailing -s on the main verb whenever "does/doesn\'t" or "did/didn\'t" is in front.',
      examples: [
        { wrong: "It doesn't works offline.", right: "It doesn't work offline." },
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
 * Detects fat-fingered semicolons embedded inside a single word (e.g. "comp;laints" -> "complaints")
 * using a validator callback (backed by Harper) to ensure the healed word is genuinely valid.
 */
export async function detectStrayPunctuationWords(
  originalText: string,
  maskedText: string,
  isValidWord: (candidate: string) => Promise<boolean>,
  disabledRules: Set<string>,
): Promise<GrammarIssue[]> {
  if (disabledRules.has('StrayInWordPunctuation')) return [];
  const issues: GrammarIssue[] = [];
  const regex = /\b([A-Za-z]{2,});([A-Za-z]{2,})\b/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(maskedText)) !== null) {
    const start = match.index;
    const end = match.index + match[0].length;
    const problemText = originalText.slice(start, end);
    const healed = match[1] + match[2];

    if (await isValidWord(healed)) {
      issues.push({
        id: `StrayInWordPunctuation:${start}:${end}`,
        ruleId: 'StrayInWordPunctuation',
        lintKind: 'Typo',
        category: 'spelling',
        severity: 'error',
        span: { start, end },
        problemText,
        message: `Stray semicolon inside "${problemText}": did you mean "${healed}"?`,
        suggestions: [{ kind: 'replace', replacementText: healed, label: healed }],
        safeForSpellingFix: true,
        safeForBulkFix: true,
        lesson: buildGrammarLesson(
          'StrayInWordPunctuation',
          'Typo',
          `Remove the accidental semicolon inside "${healed}".`,
          'Semicolons sit right next to "l" and "p" on QWERTY keyboards and often sneak into words during fast typing.',
        ),
      });
    }
  }

  return issues;
}

const MERGED_SUFFIX_WORDS = ['in', 'the', 'to', 'of', 'on', 'at', 'is', 'it', 'by', 'or', 'as', 'an'];

/**
 * Detects accidentally merged words where a trailing function word got glued onto the previous
 * word (e.g. "completlyin" -> "completely in", "inthe" -> "in the", "ofthe" -> "of the").
 */
export async function detectMergedWords(
  originalText: string,
  maskedText: string,
  suggestWord: (word: string) => Promise<{ valid: boolean; topSuggestion?: string }>,
  disabledRules: Set<string>,
): Promise<GrammarIssue[]> {
  if (disabledRules.has('MergedWordSplit')) return [];
  const issues: GrammarIssue[] = [];
  const regex = /\b([A-Za-z]{5,})\b/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(maskedText)) !== null) {
    const start = match.index;
    const end = match.index + match[0].length;
    const token = originalText.slice(start, end);
    const lower = token.toLowerCase();

    // Only check tokens that Harper considers misspelled
    const whole = await suggestWord(token);
    if (whole.valid) continue;

    for (const suffix of MERGED_SUFFIX_WORDS) {
      if (lower.length < suffix.length + 3 || !lower.endsWith(suffix)) continue;
      const prefix = token.slice(0, token.length - suffix.length);
      const prefixCheck = await suggestWord(prefix);

      if (prefixCheck.valid) {
        const replacement = `${prefix} ${suffix}`;
        issues.push({
          id: `MergedWordSplit:${start}:${end}`,
          ruleId: 'MergedWordSplit',
          lintKind: 'Typo',
          category: 'spelling',
          severity: 'error',
          span: { start, end },
          problemText: token,
          message: `Missing space between "${prefix}" and "${suffix}".`,
          suggestions: [{ kind: 'replace', replacementText: replacement, label: replacement }],
          safeForSpellingFix: true,
          safeForBulkFix: true,
          lesson: buildGrammarLesson(
            'MergedWordSplit',
            'Typo',
            `Add the missing space: "${token}" → "${replacement}".`,
            'Fast typing often skips the space bar before short words like "in", "the", or "to".',
          ),
        });
        break;
      } else if (
        prefix.length >= 6 &&
        prefixCheck.topSuggestion &&
        !prefixCheck.topSuggestion.includes("'") &&
        Math.abs(prefixCheck.topSuggestion.length - prefix.length) <= 1 &&
        prefixCheck.topSuggestion.toLowerCase().startsWith(prefix.slice(0, 3).toLowerCase())
      ) {
        // Handles double-slip like "completlyin" -> ("completly" -> "completely") + " in"
        const replacement = `${prefixCheck.topSuggestion} ${suffix}`;
        issues.push({
          id: `MergedWordSplit:${start}:${end}`,
          ruleId: 'MergedWordSplit',
          lintKind: 'Typo',
          category: 'spelling',
          severity: 'error',
          span: { start, end },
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
