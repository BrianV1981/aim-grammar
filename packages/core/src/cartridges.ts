import { matchLeadingCapitalization } from './reranker.js';
import type { AimStyleCartridge, GrammarIssue } from './types.js';

export const REPO_STYLE_CARTRIDGE_FILENAMES = [
  '.aim-grammar.pack.json',
  'aim-grammar.pack.json',
] as const;

export function mergeStyleCartridges(
  ...lists: Array<readonly AimStyleCartridge[] | undefined>
): AimStyleCartridge[] {
  const byId = new Map<string, AimStyleCartridge>();
  for (const list of lists) {
    if (!list) continue;
    for (const pack of list) {
      byId.set(pack.id, pack);
    }
  }
  return Array.from(byId.values());
}

function escapeLiteral(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function getCartridgeDictionaryWords(cartridges: readonly AimStyleCartridge[] = []): string[] {
  const out = new Set<string>();
  for (const pack of cartridges) {
    if (!pack.enabled) continue;
    for (const w of pack.dictionaryWords) {
      if (w.trim()) out.add(w.trim());
    }
    for (const c of pack.exactCasingTerms) {
      if (c.trim()) out.add(c.trim());
    }
  }
  return Array.from(out);
}

/**
 * ReDoS-proof style cartridge rule runner (strict literal word/phrase matching only —
 * zero untrusted arbitrary regex execution).
 */
export function runStyleCartridges(
  originalText: string,
  maskedText: string,
  cartridges: readonly AimStyleCartridge[],
  disabledRules: ReadonlySet<string>,
): GrammarIssue[] {
  const issues: GrammarIssue[] = [];

  for (const pack of cartridges) {
    if (!pack.enabled) continue;
    const rulePrefix = `Cartridge:${pack.id}`;
    if (disabledRules.has(rulePrefix)) continue;

    // 1. Exact casing enforcement (e.g. "postgresql" -> "PostgreSQL")
    for (const canonical of pack.exactCasingTerms) {
      const clean = canonical.trim();
      if (clean.length < 2) continue;
      const re = new RegExp(`(?<![A-Za-z0-9_])${escapeLiteral(clean)}(?![A-Za-z0-9_])`, 'gi');
      let match: RegExpExecArray | null;
      while ((match = re.exec(maskedText)) !== null) {
        const start = match.index;
        const end = start + match[0].length;
        const problemText = originalText.slice(start, end);
        if (problemText === clean) continue;
        issues.push({
          id: `${rulePrefix}:case:${start}:${end}`,
          ruleId: `${rulePrefix}:case`,
          lintKind: 'Capitalization',
          category: 'style',
          severity: 'warning',
          span: { start, end },
          problemText,
          message: `${pack.name}: use exact casing "${clean}".`,
          suggestions: [{ kind: 'replace', replacementText: clean, label: clean }],
          safeForSpellingFix: false,
          safeForBulkFix: true,
          lesson: {
            ruleId: `${rulePrefix}:case`,
            title: `${pack.name} — Exact Casing`,
            summary: `Style cartridge "${pack.name}" specifies "${clean}" for consistent brand/technical casing.`,
            whyItMatters: 'Consistent product and technical naming signals polish and precision.',
            tip: `Write "${clean}" with its canonical capitalization.`,
            examples: [{ wrong: problemText, right: clean }],
          },
        });
      }
    }

    // 2. Preferred / banned terminology replacements (e.g. "end user" -> "Operator")
    for (const rule of pack.termReplacements) {
      const from = rule.from.trim();
      const to = rule.to.trim();
      if (from.length < 2 || !to) continue;
      const re = new RegExp(
        `(?<![A-Za-z0-9_])${escapeLiteral(from).replace(/\\s\+/g, '\\s+').replace(/\s+/g, '\\s+')}(?![A-Za-z0-9_])`,
        'gi',
      );
      let match: RegExpExecArray | null;
      while ((match = re.exec(maskedText)) !== null) {
        const start = match.index;
        const end = start + match[0].length;
        const problemText = originalText.slice(start, end);
        const replacement = matchLeadingCapitalization(problemText, to);
        issues.push({
          id: `${rulePrefix}:term:${start}:${end}`,
          ruleId: `${rulePrefix}:term`,
          lintKind: 'Style',
          category: 'style',
          severity: 'suggestion',
          span: { start, end },
          problemText,
          message: rule.reason
            ? `${pack.name}: ${rule.reason}`
            : `${pack.name}: prefer "${replacement}" over "${problemText}".`,
          suggestions: [{ kind: 'replace', replacementText: replacement, label: replacement }],
          safeForSpellingFix: false,
          safeForBulkFix: false,
          lesson: {
            ruleId: `${rulePrefix}:term`,
            title: `${pack.name} — Preferred Term`,
            summary: rule.reason || `Prefer "${to}" instead of "${from}".`,
            whyItMatters: 'Shared style cartridges keep solo and team terminology aligned without paid SaaS seats.',
            tip: `Use "${to}" consistently across docs and messages.`,
            examples: [{ wrong: from, right: to }],
          },
        });
      }
    }
  }

  return issues;
}

export function parseStyleCartridgeJson(rawJson: string): AimStyleCartridge {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid .aim-pack.json file: failed to parse JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Style cartridge must be a JSON object.');
  }

  const obj = parsed as Partial<AimStyleCartridge>;
  if (obj.version !== 1) {
    throw new Error('Unsupported style cartridge version (expected version: 1).');
  }

  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (!name) {
    throw new Error('Style cartridge requires a non-empty "name".');
  }

  const rawId =
    typeof obj.id === 'string' && obj.id.trim()
      ? obj.id.trim()
      : name.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');

  const cleanStrArr = (val: unknown) =>
    Array.isArray(val)
      ? val.filter((x): x is string => typeof x === 'string').map((s) => s.trim()).filter(Boolean)
      : [];

  const termReplacements = Array.isArray(obj.termReplacements)
    ? obj.termReplacements
        .filter(
          (r): r is { from: string; to: string; reason?: string } =>
            Boolean(r) &&
            typeof r === 'object' &&
            typeof (r as { from?: unknown }).from === 'string' &&
            typeof (r as { to?: unknown }).to === 'string',
        )
        .map((r) => ({
          from: r.from.trim(),
          to: r.to.trim(),
          reason: typeof r.reason === 'string' ? r.reason.trim() : undefined,
        }))
        .filter((r) => r.from.length >= 2 && r.to.length > 0)
    : [];

  return {
    version: 1,
    id: rawId || `pack-${Date.now()}`,
    name,
    author: typeof obj.author === 'string' ? obj.author.trim() : 'Local',
    description: typeof obj.description === 'string' ? obj.description.trim() : '',
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
    dictionaryWords: cleanStrArr(obj.dictionaryWords),
    exactCasingTerms: cleanStrArr(obj.exactCasingTerms),
    termReplacements,
  };
}

export function exportStyleCartridgeJson(pack: AimStyleCartridge): string {
  return JSON.stringify(pack, null, 2);
}
