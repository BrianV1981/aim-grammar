import { SLANG_GLOSSARY } from './lexicons.js';
import { matchLeadingCapitalization } from './reranker.js';
import { normalizeDomain } from './storage.js';
import type { GrammarIssue, WritingRegister } from './types.js';

export const DEFAULT_SITE_REGISTERS: Readonly<Record<string, WritingRegister>> = {
  'mail.google.com': 'professional',
  'outlook.live.com': 'professional',
  'outlook.office.com': 'professional',
  'linkedin.com': 'professional',
  'docs.google.com': 'professional',
  'notion.so': 'neutral',
  'x.com': 'casual',
  'twitter.com': 'casual',
  'reddit.com': 'casual',
  'discord.com': 'casual',
  'twitch.tv': 'casual',
  'youtube.com': 'casual',
  'instagram.com': 'casual',
  'bsky.app': 'casual',
  'github.com': 'technical',
  'gitlab.com': 'technical',
  'linear.app': 'technical',
  'stackoverflow.com': 'technical',
  'jira.atlassian.com': 'technical',
};

export function resolveSiteRegister(
  hostname: string | undefined,
  overrides: Readonly<Record<string, WritingRegister>> = {},
): { register: WritingRegister; isDefault: boolean } {
  const host = normalizeDomain(hostname ?? '');
  if (!host) return { register: 'neutral', isDefault: true };

  // 1. User explicit overrides (exact or suffix domain match)
  for (const [domain, reg] of Object.entries(overrides)) {
    const clean = normalizeDomain(domain);
    if (clean && (host === clean || host.endsWith(`.${clean}`))) {
      return { register: reg, isDefault: false };
    }
  }

  // 2. Built-in defaults
  for (const [domain, reg] of Object.entries(DEFAULT_SITE_REGISTERS)) {
    if (host === domain || host.endsWith(`.${domain}`)) {
      return { register: reg, isDefault: true };
    }
  }

  return { register: 'neutral', isDefault: true };
}

interface SwapRule {
  term: string;
  regex: RegExp;
  swaps: readonly string[];
  definition: string;
}

const SWAP_RULES: readonly SwapRule[] = SLANG_GLOSSARY.filter(
  (entry) => entry.professionalSwaps && entry.professionalSwaps.length > 0,
)
  .sort((a, b) => b.term.length - a.term.length)
  .map((entry) => {
    const escaped = entry.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    return {
      term: entry.term,
      regex: new RegExp(`(?<![A-Za-z0-9_'])${escaped}(?![A-Za-z0-9_'])`, 'gi'),
      swaps: entry.professionalSwaps!,
      definition: entry.definition,
    };
  });

/**
 * Code-Switching Shield:
 * When writing on a `professional` site (like Gmail or LinkedIn), emits gentle, non-destructive
 * `clarity` advisories for casual slang terms with 1-click professional alternatives.
 * Never runs on `casual` / `neutral` / `technical` sites, and NEVER marks slang as a typo or
 * includes it in bulk auto-fix.
 */
export function runCodeSwitchingShield(
  originalText: string,
  maskedText: string,
  register: WritingRegister,
  disabledRules: ReadonlySet<string>,
): GrammarIssue[] {
  if (register !== 'professional') return [];
  if (disabledRules.has('CodeSwitchingShield')) return [];

  const issues: GrammarIssue[] = [];
  const claimed: Array<{ start: number; end: number }> = [];

  for (const rule of SWAP_RULES) {
    rule.regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = rule.regex.exec(maskedText)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      if (claimed.some((r) => start < r.end && end > r.start)) {
        continue;
      }
      claimed.push({ start, end });
      const problemText = originalText.slice(start, end);
      const suggestions = rule.swaps.slice(0, 3).map((swap) => {
        const matched = matchLeadingCapitalization(problemText, swap);
        return {
          kind: 'replace' as const,
          replacementText: matched,
          label: matched,
        };
      });

      issues.push({
        id: `CodeSwitchingShield:${start}:${end}`,
        ruleId: 'CodeSwitchingShield',
        lintKind: 'Register',
        category: 'clarity',
        severity: 'suggestion',
        span: { start, end },
        problemText,
        message: `Casual slang "${problemText}" detected in a Professional draft — keep your voice or swap for a formal alternative.`,
        suggestions,
        safeForSpellingFix: false,
        safeForBulkFix: false,
        lesson: {
          ruleId: 'CodeSwitchingShield',
          title: 'Code-Switching Shield (Register)',
          summary: `"${rule.term}" is valid informal slang (${rule.definition})`,
          whyItMatters:
            'Matching your register to your audience keeps formal emails and proposals crystal clear without forcing you to give up slang on casual sites.',
          tip: 'Click a formal swap to polish for work, or click "Ignore rule" / switch this site to Casual in the Popup.',
          examples: [
            {
              wrong: `We are ${rule.term} behind schedule.`,
              right: `We are ${rule.swaps[0]} behind schedule.`,
            },
          ],
        },
      });
    }
  }

  return issues;
}
