import {
  BUILTIN_ENGLISH_PROFILE_LAYER_IDS,
  BUILTIN_ENGLISH_PROFILE_LAYER_ORDER,
} from './profiles.js';
import { matchLeadingCapitalization } from './reranker.js';
import type {
  AimStyleCartridge,
  BuiltinEnglishProfileLayerId,
  CartridgeMacroRule,
  GrammarIssue,
  SnippetEntry,
} from './types.js';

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
 * Extracts canonically ordered, built-in allowlisted English Profile layer IDs from enabled
 * `.aim-pack.json` cartridges (`Q7.4` / `GRAM-033` — arbitrary URLs and unknown IDs ignored).
 */
export function getCartridgeProfileLayerIds(
  cartridges: readonly AimStyleCartridge[] = [],
): BuiltinEnglishProfileLayerId[] {
  const active = new Set<BuiltinEnglishProfileLayerId>();
  for (const pack of cartridges) {
    if (!pack.enabled || !Array.isArray(pack.profileLayers)) continue;
    for (const id of pack.profileLayers) {
      if (typeof id === 'string' && BUILTIN_ENGLISH_PROFILE_LAYER_IDS.has(id)) {
        active.add(id as BuiltinEnglishProfileLayerId);
      }
    }
  }
  if (active.size === 0) return [];
  return BUILTIN_ENGLISH_PROFILE_LAYER_ORDER.filter((id) => active.has(id));
}

/**
 * Extracts enabled slash-macro rules from all active `.aim-pack.json` cartridges so users can
 * share lightweight, zero-JS macro + dictionary plugins cleanly.
 */
export function getCartridgeSnippets(cartridges: readonly AimStyleCartridge[] = []): SnippetEntry[] {
  const out: SnippetEntry[] = [];
  for (const pack of cartridges) {
    if (!pack.enabled || !Array.isArray(pack.macros)) continue;
    pack.macros.forEach((m, idx) => {
      const trigger = typeof m.trigger === 'string' ? m.trigger.trim() : '';
      const body = typeof m.body === 'string' ? m.body : '';
      if (trigger.length < 2 || !body) return;
      out.push({
        id: `cartridge:${pack.id}:macro:${idx}`,
        trigger,
        body,
        description: m.description ? `${pack.name}: ${m.description}` : pack.name,
        enabled: true,
      });
    });
  }
  return out;
}

/**
 * Packages the user's custom slash macros + personal dictionary into a portable, zero-JS
 * `.aim-pack.json` plugin cartridge ready to share via Git, Discord, or Gist.
 */
export function buildUserPluginCartridge(options: {
  name: string;
  author?: string;
  description?: string;
  snippets: readonly SnippetEntry[];
  personalDictionary: readonly string[];
}): AimStyleCartridge {
  const cleanName = options.name.trim() || 'My Custom Macro & Dictionary Pack';
  const slug =
    cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'custom-pack';
  const macros: CartridgeMacroRule[] = options.snippets
    .filter((s) => s.enabled && s.trigger.trim().length >= 2 && s.body.length > 0)
    .slice(0, 200)
    .map((s) => ({
      trigger: s.trigger.trim().slice(0, 40),
      body: s.body.slice(0, 2000),
      ...(s.description?.trim() ? { description: s.description.trim().slice(0, 180) } : {}),
    }))
    .filter((m) => m.trigger.length >= 2 && m.body.length > 0);
  const dictionaryWords = Array.from(
    new Set(options.personalDictionary.map((w) => w.trim()).filter(Boolean)),
  ).slice(0, 500);
  return {
    version: 1,
    id: slug,
    name: cleanName.slice(0, 80),
    author: (options.author?.trim() || 'Local Creator').slice(0, 80),
    description: (
      options.description?.trim() ||
      `Portable macro & custom dictionary plugin (${macros.length} macros, ${dictionaryWords.length} words).`
    ).slice(0, 280),
    enabled: true,
    dictionaryWords,
    exactCasingTerms: [],
    termReplacements: [],
    ...(macros.length > 0 ? { macros } : {}),
  };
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

  const cleanStrArr = (val: unknown, maxLen: number) =>
    Array.isArray(val)
      ? val
          .filter((x): x is string => typeof x === 'string')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, maxLen)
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
          from: r.from.trim().slice(0, 80),
          to: r.to.trim().slice(0, 80),
          reason: typeof r.reason === 'string' ? r.reason.trim().slice(0, 180) : undefined,
        }))
        .filter((r) => r.from.length >= 2 && r.to.length > 0)
        .slice(0, 200)
    : [];

  const macros: CartridgeMacroRule[] = Array.isArray(obj.macros)
    ? obj.macros
        .filter(
          (m): m is CartridgeMacroRule =>
            Boolean(m) &&
            typeof m === 'object' &&
            typeof (m as { trigger?: unknown }).trigger === 'string' &&
            typeof (m as { body?: unknown }).body === 'string',
        )
        .map((m) => ({
          trigger: m.trigger.trim().slice(0, 40),
          body: m.body.slice(0, 2000),
          ...(typeof m.description === 'string' && m.description.trim()
            ? { description: m.description.trim().slice(0, 180) }
            : {}),
        }))
        .filter((m) => m.trigger.length >= 2 && m.body.length > 0)
        .slice(0, 200)
    : [];

  let profileLayers: BuiltinEnglishProfileLayerId[] | undefined;
  if ((obj as Record<string, unknown>).profileLayers !== undefined) {
    const rawLayers = (obj as Record<string, unknown>).profileLayers;
    if (!Array.isArray(rawLayers) || rawLayers.length > BUILTIN_ENGLISH_PROFILE_LAYER_ORDER.length) {
      throw new Error(
        `Invalid .aim-pack.json "profileLayers": must be an array of at most ${BUILTIN_ENGLISH_PROFILE_LAYER_ORDER.length} built-in layer IDs.`,
      );
    }
    const seen = new Set<BuiltinEnglishProfileLayerId>();
    for (const item of rawLayers) {
      if (typeof item !== 'string' || !BUILTIN_ENGLISH_PROFILE_LAYER_IDS.has(item)) {
        throw new Error(
          `Invalid .aim-pack.json "profileLayers" entry "${String(item)}": only built-in allowlisted layer IDs are permitted.`,
        );
      }
      if (seen.has(item as BuiltinEnglishProfileLayerId)) {
        throw new Error(`Duplicate .aim-pack.json "profileLayers" entry "${item}".`);
      }
      seen.add(item as BuiltinEnglishProfileLayerId);
    }
    if (seen.size > 0) {
      profileLayers = BUILTIN_ENGLISH_PROFILE_LAYER_ORDER.filter((id) => seen.has(id));
    }
  }

  return {
    version: 1,
    id: (rawId || `pack-${Date.now()}`).slice(0, 64),
    name: name.slice(0, 80),
    author: (typeof obj.author === 'string' ? obj.author.trim() : 'Local').slice(0, 80),
    description: (typeof obj.description === 'string' ? obj.description.trim() : '').slice(0, 280),
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
    dictionaryWords: cleanStrArr(obj.dictionaryWords, 500),
    exactCasingTerms: cleanStrArr(obj.exactCasingTerms, 200),
    termReplacements,
    ...(macros.length > 0 ? { macros } : {}),
    ...(profileLayers && profileLayers.length > 0 ? { profileLayers } : {}),
  };
}

export function exportStyleCartridgeJson(pack: AimStyleCartridge): string {
  return JSON.stringify(pack, null, 2);
}

/**
 * Validates a parsed JSON object against the `schemas/aim-pack.schema.json` contract
 * (ReDoS-safe literal terms, bounded arrays, strict kebab-case id, version === 1).
 */
export function validateStyleCartridgeObject(input: unknown): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, errors: ['Cartridge root must be a JSON object.'] };
  }
  const obj = input as Record<string, unknown>;
  const allowedKeys = new Set([
    '$schema',
    'version',
    'id',
    'name',
    'author',
    'description',
    'enabled',
    'dictionaryWords',
    'exactCasingTerms',
    'termReplacements',
    'macros',
    'profileLayers',
  ]);
  for (const k of Object.keys(obj)) {
    if (!allowedKeys.has(k)) errors.push(`Unexpected property: "${k}"`);
  }
  if (obj.version !== 1) errors.push('version must be 1');
  if (typeof obj.id !== 'string' || !/^[a-z0-9][a-z0-9-]{1,63}$/.test(obj.id)) {
    errors.push('id must be a kebab-case string (2-64 chars)');
  }
  if (typeof obj.name !== 'string' || obj.name.trim().length < 2 || obj.name.length > 80) {
    errors.push('name must be 2-80 chars');
  }
  if (typeof obj.author !== 'string' || obj.author.trim().length < 1 || obj.author.length > 80) {
    errors.push('author must be 1-80 chars');
  }
  if (typeof obj.description !== 'string' || obj.description.length > 280) {
    errors.push('description must be a string <= 280 chars');
  }
  if (typeof obj.enabled !== 'boolean') errors.push('enabled must be boolean');
  if (!Array.isArray(obj.dictionaryWords) || obj.dictionaryWords.length > 500) {
    errors.push('dictionaryWords must be an array (<= 500 items)');
  }
  if (!Array.isArray(obj.exactCasingTerms) || obj.exactCasingTerms.length > 200) {
    errors.push('exactCasingTerms must be an array (<= 200 items)');
  }
  if (!Array.isArray(obj.termReplacements) || obj.termReplacements.length > 200) {
    errors.push('termReplacements must be an array (<= 200 items)');
  } else {
    for (const r of obj.termReplacements) {
      if (!r || typeof r !== 'object') {
        errors.push('termReplacements entry must be an object');
        continue;
      }
      const rule = r as Record<string, unknown>;
      if (typeof rule.from !== 'string' || rule.from.trim().length < 2 || rule.from.length > 80) {
        errors.push('termReplacements[].from must be 2-80 chars');
      }
      if (typeof rule.to !== 'string' || rule.to.trim().length < 1 || rule.to.length > 80) {
        errors.push('termReplacements[].to must be 1-80 chars');
      }
      if (rule.reason !== undefined && (typeof rule.reason !== 'string' || rule.reason.length > 180)) {
        errors.push('termReplacements[].reason must be a string <= 180 chars');
      }
    }
  }
  if (obj.macros !== undefined) {
    if (!Array.isArray(obj.macros) || obj.macros.length > 200) {
      errors.push('macros must be an array (<= 200 items)');
    } else {
      const allowedMacroKeys = new Set(['trigger', 'body', 'description']);
      for (const m of obj.macros) {
        if (!m || typeof m !== 'object' || Array.isArray(m)) {
          errors.push('macros entry must be an object');
          continue;
        }
        const macro = m as Record<string, unknown>;
        for (const mk of Object.keys(macro)) {
          if (!allowedMacroKeys.has(mk)) {
            errors.push(`Unexpected macros property: "${mk}"`);
          }
        }
        if (
          typeof macro.trigger !== 'string' ||
          macro.trigger.trim().length < 2 ||
          macro.trigger.length > 40
        ) {
          errors.push('macros[].trigger must be 2-40 chars');
        }
        if (typeof macro.body !== 'string' || macro.body.length < 1 || macro.body.length > 2000) {
          errors.push('macros[].body must be 1-2000 chars');
        }
        if (
          macro.description !== undefined &&
          (typeof macro.description !== 'string' || macro.description.length > 180)
        ) {
          errors.push('macros[].description must be a string <= 180 chars');
        }
      }
    }
  }
  if (obj.profileLayers !== undefined) {
    if (
      !Array.isArray(obj.profileLayers) ||
      obj.profileLayers.length > BUILTIN_ENGLISH_PROFILE_LAYER_ORDER.length
    ) {
      errors.push(
        `profileLayers must be an array (<= ${BUILTIN_ENGLISH_PROFILE_LAYER_ORDER.length} built-in layer IDs)`,
      );
    } else {
      const seenLayers = new Set<string>();
      for (const layerId of obj.profileLayers) {
        if (typeof layerId !== 'string' || !BUILTIN_ENGLISH_PROFILE_LAYER_IDS.has(layerId)) {
          errors.push(
            `profileLayers entry "${String(layerId)}" is not an allowlisted built-in English Profile layer ID`,
          );
          continue;
        }
        if (seenLayers.has(layerId)) {
          errors.push(`Duplicate profileLayers entry "${layerId}"`);
        }
        seenLayers.add(layerId);
      }
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * 100% bundled offline Curated Community Style Cartridge Gallery (#54).
 * Mirrors `cartridges/*.aim-pack.json` 1:1 with zero external network calls (0 B WAN).
 */
export const CURATED_STYLE_CARTRIDGES: readonly AimStyleCartridge[] = [
  {
    version: 1,
    id: 'engineering-rfcs',
    name: 'Engineering RFCs',
    author: 'AIM Grammar Community',
    description:
      'Crisp RFC/ADR technical writing: canonical tech casing, active requirement language, and zero vague filler.',
    enabled: true,
    dictionaryWords: [
      'idempotent', 'idempotency', 'backpressure', 'rollout', 'rollback', 'runbook',
      'observability', 'slo', 'slos', 'sla', 'grpc', 'protobuf', 'sharding',
      'failover', 'quorum', 'monorepo', 'worktree',
    ],
    exactCasingTerms: [
      'TypeScript', 'JavaScript', 'PostgreSQL', 'GraphQL', 'Kubernetes',
      'GitHub', 'WebGPU', 'WebAssembly', 'OAuth', 'OpenAPI',
    ],
    termReplacements: [
      { from: 'in order to', to: 'to', reason: 'Tighten RFC prose by cutting redundant filler.' },
      { from: 'utilize', to: 'use', reason: 'Prefer direct, concrete engineering verbs.' },
      { from: 'at this point in time', to: 'now', reason: 'Replace wordy time phrases with direct wording.' },
      { from: 'due to the fact that', to: 'because', reason: 'Keep causal explanations direct in design docs.' },
      { from: 'whitelist', to: 'allowlist', reason: 'Use clear, standard security terminology.' },
      { from: 'blacklist', to: 'blocklist', reason: 'Use clear, standard security terminology.' },
    ],
  },
  {
    version: 1,
    id: 'academic-apa',
    name: 'Academic APA',
    author: 'AIM Grammar Community',
    description:
      'APA 7th-edition clarity: concise scholarly phrasing, clean statistical notation casing, and zero colloquial padding.',
    enabled: true,
    dictionaryWords: [
      'anova', 'manova', 'likert', 'cronbach', 'p-value', 'effect-size', 'pretest',
      'posttest', 'covariate', 'confounder', 'longitudinal', 'meta-analysis', 'preprint',
    ],
    exactCasingTerms: ['APA', 'ANOVA', 'MANOVA', 'IRB', 'DOI', 'p-value', "Cohen's d"],
    termReplacements: [
      { from: 'a lot of', to: 'many', reason: 'Use precise academic quantifiers in APA manuscripts.' },
      { from: 'proves that', to: 'suggests that', reason: 'Empirical studies provide evidence rather than absolute proof.' },
      { from: 'in regards to', to: 'regarding', reason: 'Use standard formal preposition phrasing.' },
      { from: 'irregardless', to: 'regardless', reason: "Use standard academic form 'regardless'." },
      { from: 'very unique', to: 'unique', reason: "'Unique' is an absolute adjective and needs no intensifier." },
    ],
  },
  {
    version: 1,
    id: 'plain-english-legal',
    name: 'Plain-English Legal',
    author: 'AIM Grammar Community',
    description:
      'Replaces archaic legalese with clear, enforceable plain English while keeping core statutory terms intact.',
    enabled: true,
    dictionaryWords: [
      'indemnify', 'indemnification', 'severability', 'subprocessor', 'subprocessors',
      'arbitration', 'fiduciary', 'force majeure', 'licensor', 'licensee',
      'sublicense', 'gdpr', 'hipaa', 'ccpa',
    ],
    exactCasingTerms: ['GDPR', 'HIPAA', 'CCPA', 'SOC 2', 'NDA', 'DPA', 'MSA'],
    termReplacements: [
      { from: 'prior to', to: 'before', reason: "Plain-English legal standard: use 'before' instead of 'prior to'." },
      { from: 'subsequent to', to: 'after', reason: "Plain-English legal standard: use 'after'." },
      { from: 'pursuant to', to: 'under', reason: "Replace archaic legalese with clear 'under'." },
      { from: 'in the event that', to: 'if', reason: 'Shorter conditionals reduce ambiguity in contracts.' },
      { from: 'heretofore', to: 'until now', reason: 'Avoid archaic adverbs in modern agreements.' },
      { from: 'forthwith', to: 'immediately', reason: "State concrete timing instead of 'forthwith'." },
    ],
  },
  {
    version: 1,
    id: 'punchy-creator-x',
    name: 'Punchy Creator / X',
    author: 'AIM Grammar Community',
    description:
      'High-signal creator threads, newsletters, and social posts: trims corporate fluff and keeps human rhythm punchy.',
    enabled: true,
    dictionaryWords: [
      'substack', 'indie', 'shipped', 'shipping', 'build-in-public', 'clickthrough',
      'repost', 'bookmark', 'paywall', 'paywalls', 'open-source', 'local-first',
    ],
    exactCasingTerms: ['YouTube', 'Substack', 'GitHub', 'LinkedIn', 'Reddit', 'OpenAI'],
    termReplacements: [
      { from: 'leverage', to: 'use', reason: 'Sound like a human creator, not a corporate deck.' },
      { from: 'synergy', to: 'fit', reason: 'Cut buzzwords to keep reader trust high.' },
      { from: "in today's fast-paced world", to: 'today', reason: 'Drop generic filler hooks that kill retention.' },
      { from: 'I just wanted to reach out', to: 'Quick note', reason: 'Open with value instead of apologetic filler.' },
      { from: 'game-changer', to: 'breakthrough', reason: 'Avoid overused hype clichés.' },
    ],
  },
  {
    version: 1,
    id: 'support-customer-ops',
    name: 'Support & Customer Ops',
    author: 'AIM Grammar Community',
    description:
      'Empathetic, clear customer support replies: eliminates passive-aggressive phrasing and keeps resolution steps crisp.',
    enabled: true,
    dictionaryWords: [
      'zendesk', 'intercom', 'triage', 'triaged', 'escalate', 'escalated',
      'workaround', 'repro', 'onboarding', 'offboarding', 'chargeback', 'prorated',
    ],
    exactCasingTerms: ['Zendesk', 'Intercom', 'SSO', 'SAML', '2FA', 'MFA'],
    termReplacements: [
      { from: 'as per my last email', to: 'to recap', reason: 'Avoid passive-aggressive phrasing in support threads.' },
      { from: 'please be advised', to: 'please note', reason: 'Use warm, direct customer language.' },
      { from: 'at your earliest convenience', to: 'when you have a moment', reason: 'Keep follow-ups natural and human.' },
      { from: 'sorry for the inconvenience', to: 'sorry for the trouble', reason: 'Sound genuinely helpful rather than scripted.' },
      { from: 'user error', to: 'configuration mismatch', reason: 'Focus on fixing the issue without blaming the customer.' },
    ],
  },
] as const;
