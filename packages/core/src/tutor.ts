import type {
  AppliedFix,
  GrammarIssue,
  GrammarLesson,
  IssueCategory,
  MistakeLedger,
  MistakeLedgerEntry,
  PracticeDrillQuestion,
  WeeklyWritingWrapped,
} from './types.js';

interface LessonTemplate {
  title: string;
  summary: string;
  whyItMatters: string;
  tip: string;
  examples: { wrong: string; right: string }[];
}

const RULE_LESSONS: Record<string, LessonTemplate> = {
  SpellCheck: {
    title: 'Spelling & Typos',
    summary: 'This word is not in the standard dictionary for your selected English dialect.',
    whyItMatters: 'Consistent spelling keeps readers focused on your ideas instead of tripping over typos.',
    tip: 'If this is a valid name, brand, or jargon term, add it to your personal dictionary once.',
    examples: [
      { wrong: 'I want to leran poroper grammar.', right: 'I want to learn proper grammar.' },
      { wrong: 'We recieved the update.', right: 'We received the update.' },
    ],
  },
  AnA: {
    title: 'Articles: "a" vs. "an"',
    summary: 'Use "an" before vowel sounds and "a" before consonant sounds.',
    whyItMatters: 'Matching the article to the opening sound makes sentences flow smoothly when read aloud.',
    tip: 'Listen to the sound, not the letter: "an hour" (silent h) and "a university" ("yoo" sound).',
    examples: [
      { wrong: 'She wrote a email.', right: 'She wrote an email.' },
      { wrong: 'It took a hour.', right: 'It took an hour.' },
    ],
  },
  RepeatedWords: {
    title: 'Repeated Word',
    summary: 'The same word appears twice in a row unintentionally.',
    whyItMatters: 'Accidental duplicate words are one of the easiest slips to miss when proofreading your own draft.',
    tip: 'Deleting the extra copy immediately tightens the sentence.',
    examples: [
      { wrong: 'Please check the the draft.', right: 'Please check the draft.' },
    ],
  },
  SentenceCapitalization: {
    title: 'Sentence Capitalization',
    summary: 'Start every new sentence with a capital letter.',
    whyItMatters: 'Capital letters act as visual landmarks that signal where a new thought begins.',
    tip: 'After a period, question mark, or exclamation mark, capitalize the first word.',
    examples: [
      { wrong: 'we finished the build. next we ship.', right: 'We finished the build. Next we ship.' },
    ],
  },
  LongSentences: {
    title: 'Sentence Length & Clarity',
    summary: 'This sentence carries many clauses and may be hard to follow in one breath.',
    whyItMatters: 'Shorter sentences improve comprehension and make key points stand out.',
    tip: 'Look for "and", "which", or commas where you can split one long sentence into two crisp ones.',
    examples: [
      {
        wrong: 'We shipped the update yesterday and it fixed the crash and users noticed faster speed.',
        right: 'We shipped the update yesterday. It fixed the crash and noticeably sped up the app.',
      },
    ],
  },
  Spaces: {
    title: 'Spacing & Formatting',
    summary: 'Extra or missing spaces interrupt clean text layout.',
    whyItMatters: 'Single spaces between words and after punctuation are the modern standard across web and print.',
    tip: 'One space after a period or comma keeps paragraphs visually uniform.',
    examples: [
      { wrong: 'Hello  world.', right: 'Hello world.' },
    ],
  },
};

const KIND_LESSONS: Record<string, LessonTemplate> = {
  Spelling: RULE_LESSONS.SpellCheck,
  Typo: RULE_LESSONS.SpellCheck,
  Capitalization: RULE_LESSONS.SentenceCapitalization,
  Repetition: RULE_LESSONS.RepeatedWords,
  Formatting: RULE_LESSONS.Spaces,
  Agreement: {
    title: 'Subject-Verb & Pronoun Agreement',
    summary: 'Subjects and verbs (or pronouns) must agree in number—singular with singular, plural with plural.',
    whyItMatters: 'Agreement errors create immediate friction and can confuse who or what is performing the action.',
    tip: 'Strip away middle phrases ("The list of items is...", not "are") to spot the true subject.',
    examples: [
      { wrong: 'This are a test sentence.', right: 'This is a test sentence.' },
      { wrong: 'The team have their own plan.', right: 'The team has its own plan.' },
    ],
  },
  Punctuation: {
    title: 'Punctuation Precision',
    summary: 'Punctuation marks clarify pauses, boundaries, and relationships between ideas.',
    whyItMatters: 'Missing or misplaced punctuation can reverse a sentence’s meaning or create run-ons.',
    tip: 'Read the sentence out loud—natural pauses often reveal where punctuation belongs or does not belong.',
    examples: [
      { wrong: 'Lets eat grandma.', right: "Let's eat, Grandma." },
    ],
  },
  Redundancy: {
    title: 'Conciseness & Redundancy',
    summary: 'Two words here repeat the same meaning.',
    whyItMatters: 'Trimming redundant phrasing makes your writing sharper without changing your voice.',
    tip: 'Keep the stronger single word ("plan" instead of "future plan", "free" instead of "free gift").',
    examples: [
      { wrong: 'It was a free gift.', right: 'It was a gift.' },
    ],
  },
  WordChoice: {
    title: 'Word Choice & Confusables',
    summary: 'A closely related or similar-sounding word fits this context better.',
    whyItMatters: 'Homophones and near-matches (their/there/they’re, affect/effect) slip past basic spellcheckers.',
    tip: 'Check the role of the word: action (verb), thing (noun), or ownership (possessive).',
    examples: [
      { wrong: 'Their going to ship it.', right: "They're going to ship it." },
      { wrong: 'The change had a big affect.', right: 'The change had a big effect.' },
    ],
  },
  Grammar: {
    title: 'Grammar Structure',
    summary: 'Adjusting the grammatical form here aligns the sentence with standard English usage.',
    whyItMatters: 'Solid grammar lets your tone and personality shine without distracting structural hiccups.',
    tip: 'Compare the original phrase with the suggested fix to spot the pattern for next time.',
    examples: [
      { wrong: 'She don’t like paywalls.', right: 'She doesn’t like paywalls.' },
    ],
  },
  Style: {
    title: 'Style & Readability',
    summary: 'This is an optional style suggestion—keep your own voice if the phrasing is intentional.',
    whyItMatters: 'Style suggestions highlight smoother alternatives, but great writing still sounds human.',
    tip: 'Only accept style edits that keep your intended tone intact.',
    examples: [
      { wrong: 'In order to start, click here.', right: 'To start, click here.' },
    ],
  },
};

export function mapLintKindToCategory(lintKind: string, ruleId?: string): IssueCategory {
  if (ruleId === 'SpellCheck' || lintKind === 'Spelling' || lintKind === 'Typo') {
    return 'spelling';
  }
  if (lintKind === 'Punctuation' || lintKind === 'Formatting' || lintKind === 'BoundaryError') {
    return 'punctuation';
  }
  if (lintKind === 'Style' || lintKind === 'Enhancement' || lintKind === 'Regionalism') {
    return 'style';
  }
  if (lintKind === 'Readability' || lintKind === 'Redundancy' || lintKind === 'Repetition') {
    return 'clarity';
  }
  return 'grammar';
}

export function buildGrammarLesson(
  ruleId: string,
  lintKind: string,
  harperMessage: string,
  ruleDescription?: string,
): GrammarLesson {
  const template =
    RULE_LESSONS[ruleId] ??
    KIND_LESSONS[lintKind] ?? {
      title: lintKind || 'Grammar Note',
      summary: harperMessage,
      whyItMatters: 'Understanding the pattern behind an edit helps you catch it naturally while drafting.',
      tip: 'Review the suggested fix and compare it against how the sentence sounds aloud.',
      examples: [],
    };

  return {
    ruleId,
    title: template.title,
    summary: ruleDescription?.trim() || harperMessage || template.summary,
    whyItMatters: template.whyItMatters,
    tip: template.tip,
    examples: template.examples,
  };
}

export function createEmptyLedger(): MistakeLedger {
  return {
    totalFixes: 0,
    totalSpellingFixes: 0,
    totalGrammarFixes: 0,
    entries: {},
  };
}

function extractContextSnippet(text: string, start: number, end: number): string {
  const pad = 28;
  const from = Math.max(0, start - pad);
  const to = Math.min(text.length, end + pad);
  const prefix = from > 0 ? '…' : '';
  const suffix = to < text.length ? '…' : '';
  return `${prefix}${text.slice(from, to).replace(/\s+/g, ' ').trim()}${suffix}`;
}

export function recordFixInLedger(
  ledger: MistakeLedger,
  fix: Pick<AppliedFix, 'ruleId' | 'category' | 'problemText' | 'replacementText' | 'originalSpan' | 'lesson'>,
  sourceText: string,
  now = Date.now(),
): MistakeLedger {
  const existing = ledger.entries[fix.ruleId];
  const sample = {
    problemText: fix.problemText,
    fixedText: fix.replacementText,
    contextSnippet: extractContextSnippet(sourceText, fix.originalSpan.start, fix.originalSpan.end),
    timestamp: now,
  };

  const samples = existing ? [sample, ...existing.samples].slice(0, 8) : [sample];

  return {
    totalFixes: ledger.totalFixes + 1,
    totalSpellingFixes: ledger.totalSpellingFixes + (fix.category === 'spelling' ? 1 : 0),
    totalGrammarFixes: ledger.totalGrammarFixes + (fix.category !== 'spelling' ? 1 : 0),
    entries: {
      ...ledger.entries,
      [fix.ruleId]: {
        ruleId: fix.ruleId,
        category: fix.category,
        title: fix.lesson.title,
        count: (existing?.count ?? 0) + 1,
        lastSeen: now,
        samples,
      },
    },
  };
}

export function recordIssueFixInLedger(
  ledger: MistakeLedger,
  issue: GrammarIssue,
  replacementText: string,
  sourceText: string,
  now = Date.now(),
): MistakeLedger {
  return recordFixInLedger(
    ledger,
    {
      ruleId: issue.ruleId,
      category: issue.category,
      problemText: issue.problemText,
      replacementText,
      originalSpan: issue.span,
      lesson: issue.lesson,
    },
    sourceText,
    now,
  );
}

const GRADUATION_DRILL_STREAK = 5;
const GRADUATION_QUIET_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

export function isRuleGraduated(entry: MistakeLedgerEntry, now = Date.now()): boolean {
  if (entry.graduated) return true;
  if ((entry.correctStreak ?? 0) >= GRADUATION_DRILL_STREAK) return true;
  if (entry.count >= 2 && now - entry.lastSeen >= GRADUATION_QUIET_DAYS_MS) return true;
  return false;
}

export function computeWeeklyWritingWrapped(
  ledger: MistakeLedger,
  now = Date.now(),
): WeeklyWritingWrapped {
  const cutoff = now - 7 * 24 * 60 * 60 * 1000;
  let fixesLast7Days = 0;
  let spellingLast7Days = 0;
  let grammarLast7Days = 0;
  let aiSlopAvoided = 0;

  const graduatedRules: WeeklyWritingWrapped['graduatedRules'] = [];
  let topFocusRule: WeeklyWritingWrapped['topFocusRule'] = null;

  for (const entry of Object.values(ledger.entries)) {
    const recentSamples = entry.samples.filter((s) => s.timestamp >= cutoff).length;
    const recentCount = recentSamples > 0 ? recentSamples : entry.lastSeen >= cutoff ? 1 : 0;
    if (recentCount > 0) {
      fixesLast7Days += recentCount;
      if (entry.category === 'spelling') spellingLast7Days += recentCount;
      else grammarLast7Days += recentCount;
    }
    if (entry.ruleId.startsWith('AiSlop')) {
      aiSlopAvoided += entry.count;
    }

    if (isRuleGraduated(entry, now)) {
      graduatedRules.push({
        ruleId: entry.ruleId,
        title: entry.title,
        streak: entry.correctStreak ?? 0,
      });
    } else if (!topFocusRule || entry.count > topFocusRule.count) {
      topFocusRule = { ruleId: entry.ruleId, title: entry.title, count: entry.count };
    }
  }

  return {
    fixesLast7Days,
    spellingLast7Days,
    grammarLast7Days,
    aiSlopAvoided,
    graduatedRules,
    topFocusRule,
  };
}

export function recordDrillOutcome(
  ledger: MistakeLedger,
  ruleId: string,
  correct: boolean,
  now = Date.now(),
): MistakeLedger {
  const existing = ledger.entries[ruleId];
  if (!existing) return ledger;
  const nextStreak = correct ? (existing.correctStreak ?? 0) + 1 : 0;
  const nextMastered = correct
    ? (existing.masteredCount ?? 0) + 1
    : existing.masteredCount ?? 0;
  const nowGraduated = nextStreak >= GRADUATION_DRILL_STREAK;

  return {
    ...ledger,
    entries: {
      ...ledger.entries,
      [ruleId]: {
        ...existing,
        correctStreak: nextStreak,
        masteredCount: nextMastered,
        graduated: nowGraduated ? true : existing.graduated,
        graduatedAt: nowGraduated && !existing.graduatedAt ? now : existing.graduatedAt,
      },
    },
  };
}

const CATEGORY_TO_LINT_KIND: Record<IssueCategory, string> = {
  spelling: 'Spelling',
  grammar: 'Grammar',
  punctuation: 'Punctuation',
  style: 'Style',
  clarity: 'Redundancy',
};

const CONFUSABLE_DISTRACTORS: Record<string, string[]> = {
  "it's": ['its', 'it is'],
  its: ["it's", 'it'],
  it: ['its', "it's"],
  "you're": ['your', 'yore'],
  your: ["you're", 'yours'],
  "they're": ['their', 'there'],
  their: ["they're", 'there'],
  there: ['their', "they're"],
  than: ['then', 'that'],
  then: ['than', 'when'],
  have: ['of', 'has'],
  an: ['a', 'the'],
  a: ['an', 'the'],
  "i'm": ['Im', 'I'],
  words: ["wort's", 'word'],
  run: ['round', 'ran'],
  you: ['yo', 'your'],
  of: ['opf', 'off'],
};

/**
 * Generates short targeted practice drills prioritized by the user's most frequent
 * unmastered logged mistakes, falling back to core foundational grammar questions if new.
 */
export function generatePracticeDrills(
  ledger: MistakeLedger,
  limit = 5,
  now = Date.now(),
): PracticeDrillQuestion[] {
  const questions: PracticeDrillQuestion[] = [];
  const rankedEntries = Object.values(ledger.entries).sort((a, b) => {
    const gradA = isRuleGraduated(a, now) ? 1 : 0;
    const gradB = isRuleGraduated(b, now) ? 1 : 0;
    if (gradA !== gradB) return gradA - gradB;
    const scoreA = a.count - (a.correctStreak ?? 0) * 2;
    const scoreB = b.count - (b.correctStreak ?? 0) * 2;
    return scoreB - scoreA || b.lastSeen - a.lastSeen;
  });

  for (const entry of rankedEntries) {
    if (questions.length >= limit) break;
    const sample = entry.samples.find(
      (s) => s.problemText.trim() && s.fixedText.trim() && s.problemText !== s.fixedText,
    );
    if (!sample) continue;

    const lesson = buildGrammarLesson(
      entry.ruleId,
      CATEGORY_TO_LINT_KIND[entry.category] ?? 'Grammar',
      entry.title,
    );

    const optionSet = new Set<string>([sample.fixedText, sample.problemText]);
    const confusables = CONFUSABLE_DISTRACTORS[sample.fixedText.toLowerCase()] ?? [];
    for (const c of confusables) {
      if (optionSet.size >= 3) break;
      optionSet.add(c);
    }
    if (optionSet.size < 3) {
      const altCase =
        sample.fixedText[0] === sample.fixedText[0].toUpperCase()
          ? sample.fixedText.toLowerCase()
          : sample.fixedText[0].toUpperCase() + sample.fixedText.slice(1);
      optionSet.add(altCase);
    }

    const options = Array.from(optionSet);
    const shift = entry.ruleId.length % options.length;
    const rotated = options.map((_, idx) => options[(idx + shift) % options.length]);
    const correctIndex = rotated.indexOf(sample.fixedText);

    questions.push({
      id: `drill-${entry.ruleId}-${sample.timestamp}`,
      ruleId: entry.ruleId,
      category: entry.category,
      prompt: `From your recent writing (${entry.count}x): choose the best replacement for "${sample.problemText}".`,
      sentence: sample.contextSnippet,
      options: rotated,
      correctIndex,
      explanation: `${lesson.whyItMatters} Tip: ${lesson.tip}`,
      lesson,
    });
  }

  const starterDrills: PracticeDrillQuestion[] = [
    {
      id: 'starter-an-a',
      ruleId: 'AnA',
      category: 'grammar',
      prompt: 'Choose the right article based on the opening sound:',
      sentence: 'It took ___ hour to finish the draft.',
      options: ['a', 'an', 'the'],
      correctIndex: 1,
      explanation: 'Use "an" before a vowel sound. Because the "h" in "hour" is silent, it begins with an "ow" vowel sound.',
      lesson: buildGrammarLesson('AnA', 'Grammar', 'Use "an" before vowel sounds.'),
    },
    {
      id: 'starter-their-theyre',
      ruleId: 'WordChoice',
      category: 'grammar',
      prompt: 'Pick the correct homophone for "they are":',
      sentence: '___ building a free, local-first grammar tool.',
      options: ['Their', "They're", 'There'],
      correctIndex: 1,
      explanation: '"They\'re" is the contraction for "they are". "Their" shows possession, and "there" refers to a place.',
      lesson: buildGrammarLesson('WordChoice', 'WordChoice', 'Distinguish their, there, and they’re.'),
    },
    {
      id: 'starter-agreement',
      ruleId: 'Agreement',
      category: 'grammar',
      prompt: 'Match the verb to the true subject ("list", not "items"):',
      sentence: 'The list of grammar rules ___ easy to review.',
      options: ['is', 'are', 'were'],
      correctIndex: 0,
      explanation: 'The subject is the singular noun "list", so it takes the singular verb "is".',
      lesson: buildGrammarLesson('Agreement', 'Agreement', 'Subjects and verbs must agree in number.'),
    },
    {
      id: 'starter-effect-affect',
      ruleId: 'AffectEffect',
      category: 'grammar',
      prompt: 'Choose the noun meaning "a result":',
      sentence: 'Daily practice had a huge ___ on my writing speed.',
      options: ['affect', 'effect', 'effective'],
      correctIndex: 1,
      explanation: '"Effect" is usually a noun meaning result; "affect" is usually a verb meaning to influence.',
      lesson: buildGrammarLesson('WordChoice', 'WordChoice', 'Distinguish affect (verb) and effect (noun).'),
    },
    {
      id: 'starter-redundancy',
      ruleId: 'Redundancy',
      category: 'clarity',
      prompt: 'Trim the redundant wording without losing meaning:',
      sentence: 'We need to plan ahead for next week.',
      options: ['We need to plan for next week.', 'We need to future plan ahead for next week.', 'We need to ahead plan for next week.'],
      correctIndex: 0,
      explanation: '"Plan" already implies thinking ahead, so dropping "ahead" keeps the sentence crisp.',
      lesson: buildGrammarLesson('Redundancy', 'Redundancy', 'Remove words that repeat the same meaning.'),
    },
  ];

  for (const starter of starterDrills) {
    if (questions.length >= limit) break;
    if (!questions.some((q) => q.ruleId === starter.ruleId)) {
      questions.push(starter);
    }
  }

  return questions.slice(0, limit);
}
