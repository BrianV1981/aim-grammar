import { getWordFrequencyRank, getWordFrequencyTier } from './contextualLm.js';
import type {
  AnonymousTypoContribution,
  AnonymousTypoPair,
  MistakeLedger,
  UserSettings,
} from './types.js';

const GENERIC_TYPO_RE = /^[a-z]{2,24}$|^[a-z]{1,18}[;,'’][a-z]{1,4}$|^[a-z]{1,14} [a-z]{1,14}$/;
const GENERIC_FIX_RE = /^[a-z]{2,24}$|^[a-z]{1,18}'[a-z]{1,3}$|^[a-z]{1,14} [a-z]{1,14}$/;

// Common lowercase personal first names & org tokens stripped even when typed without capitals (#102)
const COMMON_LOWERCASE_PII_TOKENS = new Set([
  'aaron', 'abigail', 'adam', 'adrian', 'adriana', 'alex', 'alexander', 'alexis', 'alice',
  'alicia', 'allison', 'alyssa', 'amanda', 'amber', 'amy', 'andrea', 'andrew', 'angela',
  'anna', 'anthony', 'ariana', 'arianna', 'ashley', 'austin', 'ayrianna', 'benjamin', 'beth',
  'brandon', 'brian', 'brianna', 'brittany', 'brooke', 'caleb', 'cameron', 'carlos', 'caroline',
  'catherine', 'charles', 'charlotte', 'chloe', 'chris', 'christian', 'christina', 'christopher',
  'claire', 'cody', 'connor', 'courtney', 'daniel', 'danielle', 'david', 'derek', 'diego',
  'dylan', 'edward', 'elena', 'elijah', 'elizabeth', 'emily', 'emma', 'eric', 'erica', 'ethan',
  'evan', 'gabriel', 'garrett', 'george', 'grace', 'gregory', 'hailey', 'hannah', 'heather',
  'henry', 'hunter', 'isaac', 'isabella', 'jack', 'jackson', 'jacob', 'james', 'jamie', 'jane',
  'jared', 'jason', 'jasmine', 'jeffrey', 'jenna', 'jennifer', 'jeremy', 'jess', 'jesse',
  'jessica', 'john', 'jonathan', 'jordan', 'jose', 'joseph', 'josh', 'joshua', 'julia',
  'julian', 'julie', 'justin', 'kaitlyn', 'karen', 'katherine', 'kathryn', 'katie', 'kayla',
  'kelly', 'kenneth', 'kevin', 'kimberly', 'kristen', 'kristin', 'kyle', 'laura', 'lauren',
  'leah', 'liam', 'lindsay', 'lisa', 'logan', 'lucas', 'luke', 'madison', 'maria', 'marie',
  'mark', 'martha', 'mary', 'mason', 'mateo', 'matthew', 'megan', 'melanie', 'melissa', 'mia',
  'michael', 'michelle', 'molly', 'monica', 'morgan', 'natalie', 'nathan', 'nicholas', 'nicole',
  'noah', 'olivia', 'owen', 'paige', 'patricia', 'patrick', 'paul', 'peter', 'rachel', 'rebecca',
  'richard', 'robert', 'ryan', 'samantha', 'samuel', 'sandra', 'sara', 'sarah', 'savannah',
  'scott', 'sean', 'shannon', 'shelby', 'sierra', 'sofia', 'sophia', 'stephanie', 'stephen',
  'steven', 'sydney', 'taylor', 'thomas', 'tiffany', 'timothy', 'travis', 'trevor', 'tyler',
  'vanessa', 'victoria', 'vincent', 'william', 'zachary',
  // Common company / org suffix tokens
  'acme', 'corp', 'llc', 'inc', 'ltd', 'gmbh',
]);

function isKnownGenericEnglishWord(word: string): boolean {
  if (!word) return false;
  if (getWordFrequencyRank(word) >= 0 || getWordFrequencyTier(word) > 0) return true;
  if (word.includes("'")) {
    const [stem] = word.split("'");
    if (stem && (getWordFrequencyRank(stem) >= 0 || getWordFrequencyTier(stem) > 0)) return true;
  }
  return false;
}

export const SOVEREIGN_CONTRIBUTION_DISCLAIMER =
  'Zero-PII voluntary export: contains ONLY lowercase generic English typo->fix pairs and aggregate counts. ' +
  'No sentences, no context, no websites, no timestamps, no capitalized proper nouns, no common personal names, no personal dictionary words, and no identity metadata.';

function isSafeGenericPair(
  rawTypo: string,
  rawFix: string,
  personalDictLower: ReadonlySet<string>,
): { typo: string; fix: string } | null {
  const trimmedTypo = rawTypo.trim();
  const trimmedFix = rawFix.trim();
  if (!trimmedTypo || !trimmedFix) return null;

  // Strictly reject any capitalized word (proper nouns, names, brands, places)
  if (/[A-Z]/.test(trimmedTypo) || /[A-Z]/.test(trimmedFix)) return null;
  // Strictly reject digits, emails, URLs, paths, handles, or secrets
  if (/[0-9@/:\\._#]/.test(trimmedTypo) || /[0-9@/:\\._#]/.test(trimmedFix)) return null;

  if (!GENERIC_TYPO_RE.test(trimmedTypo) || !GENERIC_FIX_RE.test(trimmedFix)) return null;
  if (trimmedTypo === trimmedFix) return null;

  // Never leak any word the user placed in their Personal Dictionary
  if (personalDictLower.has(trimmedTypo) || personalDictLower.has(trimmedFix)) return null;
  for (const part of trimmedFix.split(' ')) {
    if (personalDictLower.has(part)) return null;
  }

  // Filter lowercase personal first names, org tokens, and unknown non-dictionary targets (#102)
  const allTokens = [...trimmedTypo.split(' '), ...trimmedFix.split(' ')];
  for (const tok of allTokens) {
    if (COMMON_LOWERCASE_PII_TOKENS.has(tok)) return null;
  }
  for (const fixPart of trimmedFix.split(' ')) {
    if (!isKnownGenericEnglishWord(fixPart)) return null;
  }

  return { typo: trimmedTypo, fix: trimmedFix };
}

/**
 * Builds a strictly zero-PII, user-inspectable voluntary typo-pair contribution from local
 * typing statistics (`personalReplacements`, `missLog`, and `ledger` spelling fixes).
 *
 * Guarantees:
 * - Zero sentences or surrounding context
 * - Zero hostnames, URLs, timestamps, or user/device IDs
 * - Zero capitalized proper nouns, numbers, emails, paths, or personal dictionary terms
 */
export function buildAnonymousTypoContribution(
  settings: Pick<UserSettings, 'personalDictionary' | 'personalReplacements' | 'missLog'>,
  ledger?: Pick<MistakeLedger, 'entries'> | null,
): AnonymousTypoContribution {
  const personalDictLower = new Set(
    (settings.personalDictionary ?? []).map((w) => w.trim().toLowerCase()).filter(Boolean),
  );
  const counts = new Map<string, AnonymousTypoPair>();

  const addCandidate = (rawTypo: string, rawFix: string, weight = 1) => {
    const clean = isSafeGenericPair(rawTypo, rawFix, personalDictLower);
    if (!clean) return;
    const key = `${clean.typo}=>${clean.fix}`;
    const prev = counts.get(key);
    if (prev) {
      prev.count += weight;
    } else {
      counts.set(key, { typo: clean.typo, fix: clean.fix, count: weight });
    }
  };

  for (const [k, v] of Object.entries(settings.personalReplacements ?? {})) {
    addCandidate(k, v, 1);
  }

  for (const entry of settings.missLog ?? []) {
    if (entry.action === 'custom_fix' || entry.action === 'pick_alt') {
      addCandidate(entry.problemText, entry.userFix, 1);
    }
  }

  if (ledger?.entries) {
    for (const entry of Object.values(ledger.entries)) {
      if (entry.category !== 'spelling') continue;
      for (const sample of entry.samples ?? []) {
        addCandidate(sample.problemText, sample.fixedText, 1);
      }
    }
  }

  const pairs = Array.from(counts.values())
    .sort((a, b) => b.count - a.count || a.typo.localeCompare(b.typo))
    .slice(0, 250);

  return {
    schema: 'aim-grammar-anonymous-typos-v1',
    disclaimer: SOVEREIGN_CONTRIBUTION_DISCLAIMER,
    pairCount: pairs.length,
    pairs,
  };
}

export function formatAnonymousContributionMarkdown(
  contribution: AnonymousTypoContribution,
): string {
  if (contribution.pairs.length === 0) {
    return 'No generic lowercase typo pairs available to share yet.';
  }
  const lines = [
    `### Voluntary Zero-PII Typo Contribution (${contribution.pairs.length} pairs)`,
    '',
    `> ${contribution.disclaimer}`,
    '',
    '| Typo | Intended Fix | Count |',
    '|------|--------------|-------|',
    ...contribution.pairs.map((p) => `| \`${p.typo}\` | \`${p.fix}\` | ${p.count} |`),
  ];
  return lines.join('\n');
}
