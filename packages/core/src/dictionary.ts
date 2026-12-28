export interface RegisterSynonym {
  word: string;
  register: 'casual' | 'neutral' | 'formal' | 'punchy';
}

export interface DictionaryEntry {
  word: string;
  pos: 'verb' | 'adj' | 'noun' | 'adv';
  definition: string;
  synonyms: readonly RegisterSynonym[];
  antonyms?: readonly string[];
}

export interface DictionaryLookupResult {
  word: string;
  pos: DictionaryEntry['pos'];
  definition: string;
  synonyms: RegisterSynonym[];
  antonyms: string[];
  attribution: string;
}

const ATTRIBUTION = 'Offline Micro-Thesaurus (Open English WordNet / CC BY 4.0 aligned)';

export const OFFLINE_DICTIONARY: readonly DictionaryEntry[] = [
  {
    word: 'good',
    pos: 'adj',
    definition: 'Of high quality, effective, or satisfactory.',
    synonyms: [
      { word: 'solid', register: 'punchy' },
      { word: 'strong', register: 'neutral' },
      { word: 'great', register: 'casual' },
      { word: 'effective', register: 'formal' },
      { word: 'reliable', register: 'formal' },
    ],
    antonyms: ['poor', 'weak', 'subpar'],
  },
  {
    word: 'bad',
    pos: 'adj',
    definition: 'Poor in quality, harmful, or unsatisfactory.',
    synonyms: [
      { word: 'rough', register: 'casual' },
      { word: 'flawed', register: 'punchy' },
      { word: 'weak', register: 'neutral' },
      { word: 'substandard', register: 'formal' },
      { word: 'harmful', register: 'formal' },
    ],
    antonyms: ['good', 'strong', 'solid'],
  },
  {
    word: 'big',
    pos: 'adj',
    definition: 'Large in size, scale, or significance.',
    synonyms: [
      { word: 'huge', register: 'casual' },
      { word: 'major', register: 'punchy' },
      { word: 'large', register: 'neutral' },
      { word: 'substantial', register: 'formal' },
      { word: 'significant', register: 'formal' },
    ],
    antonyms: ['small', 'minor', 'tiny'],
  },
  {
    word: 'small',
    pos: 'adj',
    definition: 'Limited in size, extent, or importance.',
    synonyms: [
      { word: 'tiny', register: 'casual' },
      { word: 'compact', register: 'punchy' },
      { word: 'minor', register: 'neutral' },
      { word: 'modest', register: 'formal' },
      { word: 'minimal', register: 'formal' },
    ],
    antonyms: ['big', 'large', 'major'],
  },
  {
    word: 'fast',
    pos: 'adj',
    definition: 'Moving or operating at high speed.',
    synonyms: [
      { word: 'snappy', register: 'casual' },
      { word: 'instant', register: 'punchy' },
      { word: 'quick', register: 'neutral' },
      { word: 'rapid', register: 'formal' },
      { word: 'swift', register: 'formal' },
    ],
    antonyms: ['slow', 'sluggish'],
  },
  {
    word: 'slow',
    pos: 'adj',
    definition: 'Taking a long time or lacking speed.',
    synonyms: [
      { word: 'laggy', register: 'casual' },
      { word: 'sluggish', register: 'punchy' },
      { word: 'gradual', register: 'neutral' },
      { word: 'delayed', register: 'formal' },
      { word: 'unhurried', register: 'formal' },
    ],
    antonyms: ['fast', 'quick', 'rapid'],
  },
  {
    word: 'important',
    pos: 'adj',
    definition: 'Of great significance, value, or consequence.',
    synonyms: [
      { word: 'key', register: 'punchy' },
      { word: 'vital', register: 'punchy' },
      { word: 'crucial', register: 'neutral' },
      { word: 'critical', register: 'formal' },
      { word: 'essential', register: 'formal' },
    ],
    antonyms: ['minor', 'trivial'],
  },
  {
    word: 'use',
    pos: 'verb',
    definition: 'Put into service or apply for a purpose.',
    synonyms: [
      { word: 'run', register: 'casual' },
      { word: 'apply', register: 'neutral' },
      { word: 'adopt', register: 'punchy' },
      { word: 'employ', register: 'formal' },
      { word: 'operate', register: 'formal' },
    ],
    antonyms: ['skip', 'avoid'],
  },
  {
    word: 'make',
    pos: 'verb',
    definition: 'Create, build, or cause something to exist.',
    synonyms: [
      { word: 'build', register: 'punchy' },
      { word: 'craft', register: 'punchy' },
      { word: 'create', register: 'neutral' },
      { word: 'produce', register: 'formal' },
      { word: 'generate', register: 'formal' },
    ],
    antonyms: ['destroy', 'remove'],
  },
  {
    word: 'fix',
    pos: 'verb',
    definition: 'Repair an error, defect, or broken system.',
    synonyms: [
      { word: 'patch', register: 'punchy' },
      { word: 'repair', register: 'neutral' },
      { word: 'solve', register: 'neutral' },
      { word: 'resolve', register: 'formal' },
      { word: 'remediate', register: 'formal' },
    ],
    antonyms: ['break', 'corrupt'],
  },
  {
    word: 'help',
    pos: 'verb',
    definition: 'Make a task easier or provide support.',
    synonyms: [
      { word: 'back up', register: 'casual' },
      { word: 'boost', register: 'punchy' },
      { word: 'support', register: 'neutral' },
      { word: 'assist', register: 'formal' },
      { word: 'enable', register: 'formal' },
    ],
    antonyms: ['hinder', 'block'],
  },
  {
    word: 'show',
    pos: 'verb',
    definition: 'Make visible, display, or prove clearly.',
    synonyms: [
      { word: 'reveal', register: 'punchy' },
      { word: 'display', register: 'neutral' },
      { word: 'prove', register: 'punchy' },
      { word: 'demonstrate', register: 'formal' },
      { word: 'illustrate', register: 'formal' },
    ],
    antonyms: ['hide', 'conceal'],
  },
  {
    word: 'change',
    pos: 'verb',
    definition: 'Make or become different.',
    synonyms: [
      { word: 'tweak', register: 'casual' },
      { word: 'shift', register: 'punchy' },
      { word: 'update', register: 'neutral' },
      { word: 'modify', register: 'formal' },
      { word: 'transform', register: 'formal' },
    ],
    antonyms: ['keep', 'preserve'],
  },
  {
    word: 'get',
    pos: 'verb',
    definition: 'Obtain, receive, or achieve.',
    synonyms: [
      { word: 'grab', register: 'casual' },
      { word: 'gain', register: 'punchy' },
      { word: 'receive', register: 'neutral' },
      { word: 'obtain', register: 'formal' },
      { word: 'acquire', register: 'formal' },
    ],
    antonyms: ['lose', 'give'],
  },
  {
    word: 'think',
    pos: 'verb',
    definition: 'Form a view, reason, or consider carefully.',
    synonyms: [
      { word: 'reckon', register: 'casual' },
      { word: 'believe', register: 'neutral' },
      { word: 'expect', register: 'punchy' },
      { word: 'consider', register: 'formal' },
      { word: 'assess', register: 'formal' },
    ],
    antonyms: ['ignore', 'dismiss'],
  },
  {
    word: 'say',
    pos: 'verb',
    definition: 'Express in words or state clearly.',
    synonyms: [
      { word: 'mention', register: 'casual' },
      { word: 'note', register: 'punchy' },
      { word: 'state', register: 'neutral' },
      { word: 'explain', register: 'neutral' },
      { word: 'articulate', register: 'formal' },
    ],
    antonyms: ['withhold', 'omit'],
  },
  {
    word: 'start',
    pos: 'verb',
    definition: 'Begin an action, process, or project.',
    synonyms: [
      { word: 'kick off', register: 'casual' },
      { word: 'launch', register: 'punchy' },
      { word: 'begin', register: 'neutral' },
      { word: 'initiate', register: 'formal' },
    ],
    antonyms: ['stop', 'finish', 'end'],
  },
  {
    word: 'stop',
    pos: 'verb',
    definition: 'Bring to an end or prevent from continuing.',
    synonyms: [
      { word: 'kill', register: 'casual' },
      { word: 'halt', register: 'punchy' },
      { word: 'pause', register: 'neutral' },
      { word: 'block', register: 'punchy' },
      { word: 'cease', register: 'formal' },
    ],
    antonyms: ['start', 'continue', 'resume'],
  },
  {
    word: 'improve',
    pos: 'verb',
    definition: 'Make or become better in quality or performance.',
    synonyms: [
      { word: 'level up', register: 'casual' },
      { word: 'sharpen', register: 'punchy' },
      { word: 'upgrade', register: 'punchy' },
      { word: 'refine', register: 'neutral' },
      { word: 'enhance', register: 'formal' },
    ],
    antonyms: ['worsen', 'degrade'],
  },
  {
    word: 'problem',
    pos: 'noun',
    definition: 'A difficulty, obstacle, or defect needing resolution.',
    synonyms: [
      { word: 'snag', register: 'casual' },
      { word: 'blocker', register: 'punchy' },
      { word: 'issue', register: 'neutral' },
      { word: 'bottleneck', register: 'punchy' },
      { word: 'challenge', register: 'formal' },
    ],
    antonyms: ['solution', 'fix'],
  },
  {
    word: 'idea',
    pos: 'noun',
    definition: 'A thought, plan, or suggestion for action.',
    synonyms: [
      { word: 'angle', register: 'casual' },
      { word: 'plan', register: 'punchy' },
      { word: 'concept', register: 'neutral' },
      { word: 'proposal', register: 'formal' },
      { word: 'strategy', register: 'formal' },
    ],
    antonyms: ['fact', 'reality'],
  },
  {
    word: 'clear',
    pos: 'adj',
    definition: 'Easy to perceive, understand, or interpret.',
    synonyms: [
      { word: 'crisp', register: 'punchy' },
      { word: 'plain', register: 'neutral' },
      { word: 'direct', register: 'punchy' },
      { word: 'transparent', register: 'formal' },
      { word: 'unambiguous', register: 'formal' },
    ],
    antonyms: ['vague', 'murky', 'unclear'],
  },
  {
    word: 'hard',
    pos: 'adj',
    definition: 'Requiring great effort or skill to accomplish.',
    synonyms: [
      { word: 'tough', register: 'casual' },
      { word: 'tricky', register: 'casual' },
      { word: 'demanding', register: 'punchy' },
      { word: 'difficult', register: 'neutral' },
      { word: 'complex', register: 'formal' },
    ],
    antonyms: ['easy', 'simple'],
  },
  {
    word: 'easy',
    pos: 'adj',
    definition: 'Achieved without great effort or difficulty.',
    synonyms: [
      { word: 'breezy', register: 'casual' },
      { word: 'effortless', register: 'punchy' },
      { word: 'simple', register: 'neutral' },
      { word: 'straightforward', register: 'formal' },
    ],
    antonyms: ['hard', 'difficult', 'complex'],
  },
  {
    word: 'really',
    pos: 'adv',
    definition: 'Used to emphasize truth or degree.',
    synonyms: [
      { word: 'truly', register: 'neutral' },
      { word: 'genuinely', register: 'formal' },
      { word: 'decidedly', register: 'formal' },
      { word: 'sharp', register: 'punchy' },
    ],
    antonyms: ['barely', 'scarcely'],
  },
  {
    word: 'very',
    pos: 'adv',
    definition: 'To a high degree (often stronger when replaced by a sharper adjective).',
    synonyms: [
      { word: 'deeply', register: 'neutral' },
      { word: 'highly', register: 'formal' },
      { word: 'notably', register: 'formal' },
      { word: 'remarkably', register: 'punchy' },
    ],
    antonyms: ['slightly', 'barely'],
  },
  {
    word: 'happy',
    pos: 'adj',
    definition: 'Feeling or showing pleasure, satisfaction, or joy.',
    synonyms: [
      { word: 'stoked', register: 'casual' },
      { word: 'thrilled', register: 'punchy' },
      { word: 'glad', register: 'neutral' },
      { word: 'pleased', register: 'formal' },
      { word: 'delighted', register: 'formal' },
    ],
    antonyms: ['sad', 'upset'],
  },
  {
    word: 'angry',
    pos: 'adj',
    definition: 'Feeling strong annoyance, displeasure, or hostility.',
    synonyms: [
      { word: 'mad', register: 'casual' },
      { word: 'furious', register: 'punchy' },
      { word: 'frustrated', register: 'neutral' },
      { word: 'exasperated', register: 'formal' },
    ],
    antonyms: ['calm', 'pleased'],
  },
  {
    word: 'new',
    pos: 'adj',
    definition: 'Recently made, introduced, or discovered.',
    synonyms: [
      { word: 'fresh', register: 'punchy' },
      { word: 'modern', register: 'neutral' },
      { word: 'recent', register: 'neutral' },
      { word: 'novel', register: 'formal' },
    ],
    antonyms: ['old', 'legacy', 'outdated'],
  },
  {
    word: 'old',
    pos: 'adj',
    definition: 'Having existed for a long time or no longer current.',
    synonyms: [
      { word: 'dated', register: 'punchy' },
      { word: 'legacy', register: 'punchy' },
      { word: 'outdated', register: 'neutral' },
      { word: 'previous', register: 'formal' },
    ],
    antonyms: ['new', 'fresh', 'modern'],
  },
  {
    word: 'different',
    pos: 'adj',
    definition: 'Not the same as another; distinct in nature.',
    synonyms: [
      { word: 'unique', register: 'punchy' },
      { word: 'distinct', register: 'formal' },
      { word: 'separate', register: 'neutral' },
      { word: 'varied', register: 'neutral' },
    ],
    antonyms: ['same', 'identical'],
  },
  {
    word: 'nice',
    pos: 'adj',
    definition: 'Pleasant, agreeable, or well-crafted.',
    synonyms: [
      { word: 'slick', register: 'casual' },
      { word: 'clean', register: 'punchy' },
      { word: 'pleasant', register: 'neutral' },
      { word: 'thoughtful', register: 'formal' },
      { word: 'polished', register: 'formal' },
    ],
    antonyms: ['unpleasant', 'rough'],
  },
  {
    word: 'interesting',
    pos: 'adj',
    definition: 'Arousing curiosity, attention, or engagement.',
    synonyms: [
      { word: 'cool', register: 'casual' },
      { word: 'compelling', register: 'punchy' },
      { word: 'engaging', register: 'neutral' },
      { word: 'noteworthy', register: 'formal' },
      { word: 'intriguing', register: 'formal' },
    ],
    antonyms: ['boring', 'dull'],
  },
  {
    word: 'smart',
    pos: 'adj',
    definition: 'Showing quick intelligence, judgment, or clever design.',
    synonyms: [
      { word: 'sharp', register: 'punchy' },
      { word: 'clever', register: 'neutral' },
      { word: 'savvy', register: 'casual' },
      { word: 'astute', register: 'formal' },
      { word: 'strategic', register: 'formal' },
    ],
    antonyms: ['foolish', 'unwise'],
  },
  {
    word: 'simple',
    pos: 'adj',
    definition: 'Uncomplicated, clear, and free of excess complexity.',
    synonyms: [
      { word: 'clean', register: 'punchy' },
      { word: 'plain', register: 'neutral' },
      { word: 'minimal', register: 'punchy' },
      { word: 'streamlined', register: 'formal' },
    ],
    antonyms: ['complex', 'complicated'],
  },
  {
    word: 'strong',
    pos: 'adj',
    definition: 'Having power, resilience, or persuasive force.',
    synonyms: [
      { word: 'solid', register: 'casual' },
      { word: 'bold', register: 'punchy' },
      { word: 'resilient', register: 'formal' },
      { word: 'compelling', register: 'formal' },
    ],
    antonyms: ['weak', 'fragile'],
  },
  {
    word: 'check',
    pos: 'verb',
    definition: 'Examine carefully to confirm accuracy or condition.',
    synonyms: [
      { word: 'scan', register: 'punchy' },
      { word: 'review', register: 'neutral' },
      { word: 'verify', register: 'formal' },
      { word: 'audit', register: 'formal' },
    ],
    antonyms: ['ignore', 'overlook'],
  },
  {
    word: 'need',
    pos: 'verb',
    definition: 'Require something because it is essential or very important.',
    synonyms: [
      { word: 'want', register: 'casual' },
      { word: 'depend on', register: 'neutral' },
      { word: 'require', register: 'formal' },
      { word: 'call for', register: 'punchy' },
    ],
    antonyms: ['spare', 'skip'],
  },
  {
    word: 'send',
    pos: 'verb',
    definition: 'Cause to go or be taken to a destination.',
    synonyms: [
      { word: 'ship', register: 'punchy' },
      { word: 'share', register: 'neutral' },
      { word: 'deliver', register: 'neutral' },
      { word: 'transmit', register: 'formal' },
    ],
    antonyms: ['hold', 'keep'],
  },
  {
    word: 'save',
    pos: 'verb',
    definition: 'Keep safe, store for later, or avoid wasting.',
    synonyms: [
      { word: 'stash', register: 'casual' },
      { word: 'keep', register: 'neutral' },
      { word: 'store', register: 'neutral' },
      { word: 'preserve', register: 'formal' },
      { word: 'conserve', register: 'formal' },
    ],
    antonyms: ['discard', 'waste'],
  },
];

const EXACT_MAP = new Map<string, DictionaryEntry>();
const REVERSE_INDEX = new Map<string, DictionaryEntry>();

for (const entry of OFFLINE_DICTIONARY) {
  EXACT_MAP.set(entry.word.toLowerCase(), entry);
  for (const syn of entry.synonyms) {
    const key = syn.word.toLowerCase();
    if (!EXACT_MAP.has(key) && !REVERSE_INDEX.has(key)) {
      REVERSE_INDEX.set(key, entry);
    }
  }
}

export function lookupOfflineDictionary(rawWord: string): DictionaryLookupResult | null {
  const clean = rawWord.trim().toLowerCase().replace(/^[^a-z]+|[^a-z]+$/gi, '');
  if (!clean || clean.length < 2) return null;

  const exact = EXACT_MAP.get(clean);
  if (exact) {
    return {
      word: exact.word,
      pos: exact.pos,
      definition: exact.definition,
      synonyms: [...exact.synonyms],
      antonyms: exact.antonyms ? [...exact.antonyms] : [],
      attribution: ATTRIBUTION,
    };
  }

  // Reverse synonym match so users looking up e.g. "substantial" get related swaps including "big"
  const related = REVERSE_INDEX.get(clean);
  if (related) {
    const synonyms: RegisterSynonym[] = [
      { word: related.word, register: 'neutral' },
      ...related.synonyms.filter((s) => s.word.toLowerCase() !== clean),
    ];
    return {
      word: clean,
      pos: related.pos,
      definition: `Related to "${related.word}": ${related.definition}`,
      synonyms: synonyms.slice(0, 5),
      antonyms: related.antonyms ? [...related.antonyms] : [],
      attribution: ATTRIBUTION,
    };
  }

  return null;
}
