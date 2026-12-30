import type {
  AnonymousTypoContribution,
  AnonymousTypoPair,
  MistakeLedger,
  UserSettings,
} from './types.js';

const GENERIC_TYPO_RE = /^[a-z]{2,24}$|^[a-z]{1,18}[;,'’][a-z]{1,4}$|^[a-z]{1,14} [a-z]{1,14}$/;
const GENERIC_FIX_RE = /^[a-z]{2,24}$|^[a-z]{1,18}'[a-z]{1,3}$|^[a-z]{1,14} [a-z]{1,14}$/;

export const SOVEREIGN_CONTRIBUTION_DISCLAIMER =
  'Zero-PII voluntary export: contains ONLY lowercase generic typo->fix pairs and aggregate counts. ' +
  'No sentences, no context, no websites, no timestamps, no proper nouns, no personal dictionary words, and no identity metadata.';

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
