import { isLoopbackUrl } from './ai.js';
import { maskTechnicalSyntax, overlapsMaskedRange } from './masking.js';
import { buildGrammarLesson } from './tutor.js';
import type {
  GrammarIssue,
  IssueSuggestion,
  SystemOneConfig,
  SystemOneProviderType,
} from './types.js';

export interface SystemOneChoiceQuestion {
  type: 'choice';
  instructions: string;
  criteria: Record<string, string>;
}

export interface SystemOneNoulQuestion {
  type: 'noul';
  instructions: string;
}

export type SystemOneQuestion = SystemOneChoiceQuestion | SystemOneNoulQuestion;

export interface SystemOneChoiceAnswer {
  type: 'choice';
  choice: string;
  probabilities: Record<string, number>;
  confidence?: number;
}

export interface SystemOneNoulAnswer {
  type: 'noul';
  noul: number;
}

export type SystemOneAnswer = SystemOneChoiceAnswer | SystemOneNoulAnswer;

export interface SystemOneAdjudicationResult {
  approvedIssues: GrammarIssue[];
  suppressedCount: number;
  s1Called: boolean;
  needsSystem2: boolean;
  needsSystem2Prob: number;
  elapsedMs: number;
  outputTokens: number;
  providerLabel: string;
}

const CONFUSION_SETS: ReadonlyArray<{
  regex: RegExp;
  alts: readonly string[];
  label: string;
}> = [
  { regex: /\bthen\b/gi, alts: ['than'], label: 'comparison vs time' },
  { regex: /\bthan\b/gi, alts: ['then'], label: 'comparison vs time' },
  { regex: /\bwont\b/gi, alts: ["won't", 'want'], label: 'contraction vs verb' },
  { regex: /\blets\b/gi, alts: ["let's"], label: 'contraction vs verb' },
  { regex: /\balot\b/gi, alts: ['a lot', 'allot'], label: 'spacing vs verb' },
  { regex: /\bthing\b/gi, alts: ['think'], label: 'noun vs verb' },
  { regex: /\btheir\b/gi, alts: ['there', "they're"], label: 'homophone' },
  { regex: /\bthere\b/gi, alts: ['their', "they're"], label: 'homophone' },
  { regex: /\byour\b/gi, alts: ["you're"], label: 'possessive vs contraction' },
  { regex: /\bits\b/gi, alts: ["it's"], label: 'possessive vs contraction' },
  { regex: /\baffect\b/gi, alts: ['effect'], label: 'verb vs noun' },
  { regex: /\beffect\b/gi, alts: ['affect'], label: 'noun vs verb' },
  { regex: /\blose\b/gi, alts: ['loose'], label: 'verb vs adjective' },
  { regex: /\bloose\b/gi, alts: ['lose'], label: 'adjective vs verb' },
];

export function getDefaultSystemOneConfig(provider: SystemOneProviderType): SystemOneConfig {
  switch (provider) {
    case 'ollama_systemone':
      return {
        provider: 'ollama_systemone',
        baseUrl: 'http://localhost:11434/v1/systemone',
        apiKey: '',
        model: 'd1:3b',
        confidenceThreshold: 0.65,
        escalateToSystem2: true,
        escalationThreshold: 0.3,
      };
    case 'openrouter_decisions':
      return {
        provider: 'openrouter_decisions',
        baseUrl: 'https://openrouter.ai/api/v1/decisions',
        apiKey: '',
        model: 'cloudflare/clef-flash',
        confidenceThreshold: 0.65,
        escalateToSystem2: true,
        escalationThreshold: 0.3,
      };
    case 'custom_decisions':
      return {
        provider: 'custom_decisions',
        baseUrl: 'http://localhost:11434/v1/systemone',
        apiKey: '',
        model: 'd1:3b',
        confidenceThreshold: 0.65,
        escalateToSystem2: true,
        escalationThreshold: 0.3,
      };
    case 'none':
    default:
      return {
        provider: 'none',
        baseUrl: 'http://localhost:11434/v1/systemone',
        apiKey: '',
        model: 'd1:3b',
        confidenceThreshold: 0.65,
        escalateToSystem2: true,
        escalationThreshold: 0.3,
      };
  }
}

/**
 * Returns true when the configured System-1 provider stays strictly on-device / loopback
 * (0 B external WAN egress — permitted under Strict Offline-Only Mode).
 */
export function isLocalOnlySystemOneProvider(
  config: Pick<SystemOneConfig, 'provider' | 'baseUrl'>,
): boolean {
  if (config.provider === 'none') return true;
  if (config.provider === 'ollama_systemone') {
    return isLoopbackUrl(config.baseUrl || 'http://localhost:11434/v1/systemone');
  }
  if (config.provider === 'custom_decisions') {
    return isLoopbackUrl(config.baseUrl || '');
  }
  return false;
}

function matchLeadingCase(orig: string, cand: string): string {
  if (!orig || !cand) return cand;
  if (orig[0] === orig[0].toUpperCase() && orig[0] !== orig[0].toLowerCase()) {
    return cand[0].toUpperCase() + cand.slice(1);
  }
  return cand;
}

/**
 * Proposes high-leverage real-word confusion slots outside masked technical syntax
 * for parallel single-pass System-1 adjudication.
 */
export function proposeRealWordConfusions(text: string, syntaxMasking = true): GrammarIssue[] {
  const masked = syntaxMasking ? maskTechnicalSyntax(text) : { maskedText: text, maskedRanges: [] };
  const out: GrammarIssue[] = [];
  for (const spec of CONFUSION_SETS) {
    spec.regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = spec.regex.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (overlapsMaskedRange({ start, end }, masked.maskedRanges)) continue;
      const orig = m[0];
      const suggestions: IssueSuggestion[] = spec.alts.map((a) => {
        const rep = matchLeadingCase(orig, a);
        return { kind: 'replace', replacementText: rep, label: rep };
      });
      out.push({
        id: `SystemOneConfusion:${start}:${end}`,
        ruleId: 'SystemOneConfusion',
        lintKind: 'Grammar',
        category: 'grammar',
        severity: 'warning',
        span: { start, end },
        problemText: orig,
        message: `Context word-choice check (${spec.label})`,
        suggestions,
        safeForBulkFix: true,
        safeForSpellingFix: false,
        lesson: buildGrammarLesson(
          'SystemOneConfusion',
          'Grammar',
          `Context word-choice check (${spec.label})`,
        ),
      });
    }
  }
  return out;
}

/**
 * Partitions Tier 0 issues into deterministic Fast-Path (<5ms) vs. risky/ambiguous candidates
 * that benefit from calibrated System-1 adjudication (acronyms, compounds, real-word confusions,
 * rare consonant clusters, mid-sentence capitalized terms, and word splits).
 */
export function isRiskyOrAmbiguousIssue(issue: GrammarIssue): boolean {
  if (issue.ruleId === 'SystemOneConfusion') return true;
  const tok = issue.problemText;
  const top = issue.suggestions[0]?.replacementText ?? '';
  if (tok.includes('-') || top.replace(/\s+/g, '').toLowerCase() === tok.toLowerCase()) {
    return true;
  }
  if (issue.ruleId === 'SpellCheck' || issue.ruleId === 'SplitWords') {
    const lower = tok.toLowerCase();
    if (lower === 'wont' || lower === 'alot') return true;
    if (issue.span.start > 0 && /^[A-Z]/.test(tok)) return true;
    if (/ers$/i.test(tok) && /es$/i.test(top)) return true;
    if (/^[a-z]{4,}$/.test(tok) && !/[aeiou]/i.test(tok.slice(0, 2))) return true;
    if (issue.ruleId === 'SplitWords' && top.includes(' ')) return true;
  }
  return false;
}

export function buildOllamaSystemOnePayload(
  model: string,
  state: string,
  questions: Record<string, SystemOneQuestion>,
): Record<string, unknown> {
  return { model, state, questions };
}

export function buildOpenRouterDecisionsPayload(
  model: string,
  state: string,
  questions: Record<string, SystemOneQuestion>,
): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  for (const [key, q] of Object.entries(questions)) {
    if (q.type === 'noul') {
      mapped[key] = { noul: { instructions: q.instructions } };
    } else {
      const options = Object.keys(q.criteria);
      const optionNotes = Object.entries(q.criteria)
        .map(([k, desc]) => `${k}: ${desc}`)
        .join('; ');
      mapped[key] = {
        choice: {
          options,
          instructions: `${q.instructions} Options: ${optionNotes}`,
        },
      };
    }
  }
  return { model, state, questions: mapped };
}

export function parseSystemOneAnswers(raw: unknown): {
  answers: Record<string, SystemOneAnswer>;
  outputTokens: number;
} {
  if (!raw || typeof raw !== 'object') {
    return { answers: {}, outputTokens: 0 };
  }
  const obj = raw as Record<string, unknown>;
  const rawAnswers = (obj.answers ?? obj.decisions ?? obj.results ?? {}) as Record<string, unknown>;
  const answers: Record<string, SystemOneAnswer> = {};

  for (const [key, val] of Object.entries(rawAnswers)) {
    if (!val || typeof val !== 'object') continue;
    const item = val as Record<string, unknown>;
    if (item.type === 'noul' || typeof item.noul === 'number') {
      answers[key] = {
        type: 'noul',
        noul: typeof item.noul === 'number' ? item.noul : 0,
      };
      continue;
    }
    if (
      item.type === 'choice' ||
      typeof item.choice === 'string' ||
      typeof item.selected === 'string'
    ) {
      const choice =
        typeof item.choice === 'string'
          ? item.choice
          : typeof item.selected === 'string'
            ? item.selected
            : '';
      const rawProbs = (item.probabilities ?? item.distribution ?? {}) as Record<string, unknown>;
      const probabilities: Record<string, number> = {};
      for (const [opt, p] of Object.entries(rawProbs)) {
        if (typeof p === 'number' && Number.isFinite(p)) {
          probabilities[opt] = p;
        }
      }
      answers[key] = {
        type: 'choice',
        choice,
        probabilities,
        confidence: typeof item.confidence === 'number' ? item.confidence : undefined,
      };
    }
  }

  const usage = obj.usage as Record<string, unknown> | undefined;
  const outputTokens = typeof usage?.output_tokens === 'number' ? usage.output_tokens : 0;
  return { answers, outputTokens };
}

function getLocalContextSnippet(text: string, start: number, end: number): string {
  const left = text.slice(Math.max(0, start - 28), start).replace(/\s+/g, ' ');
  const right = text.slice(end, Math.min(text.length, end + 28)).replace(/\s+/g, ' ');
  return `${left}[${text.slice(start, end)}]${right}`.trim();
}

export class SystemOneDecisionClient {
  private readonly fetchImpl: typeof fetch;

  constructor(fetchImpl?: typeof fetch) {
    this.fetchImpl = fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  }

  private assertAllowed(config: SystemOneConfig, offlineOnly: boolean): void {
    if (config.provider === 'none') {
      throw new Error('System-One Decision Router is disabled.');
    }
    if (offlineOnly && !isLocalOnlySystemOneProvider(config)) {
      throw new Error(
        'Offline-Only mode is active: external System-One Decision APIs are blocked. Use local Ollama d1:3b (http://localhost:11434/v1/systemone) or disable Offline-Only.',
      );
    }
    if (!config.model.trim()) {
      throw new Error('Specify a System-1 model name (e.g. d1:3b or cloudflare/clef-flash).');
    }
    if (config.provider === 'openrouter_decisions' && !config.apiKey.trim()) {
      throw new Error('OpenRouter Decisions requires an API key in Settings.');
    }
  }

  async callDecisions(
    state: string,
    questions: Record<string, SystemOneQuestion>,
    config: SystemOneConfig,
    offlineOnly: boolean,
  ): Promise<{
    answers: Record<string, SystemOneAnswer>;
    outputTokens: number;
    elapsedMs: number;
  }> {
    this.assertAllowed(config, offlineOnly);

    const isOpenRouter = config.provider === 'openrouter_decisions';
    const endpoint =
      config.baseUrl.trim() ||
      (isOpenRouter
        ? 'https://openrouter.ai/api/v1/decisions'
        : 'http://localhost:11434/v1/systemone');
    const body = isOpenRouter
      ? buildOpenRouterDecisionsPayload(config.model.trim(), state, questions)
      : buildOllamaSystemOnePayload(config.model.trim(), state, questions);

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (config.apiKey.trim()) {
      headers.Authorization = `Bearer ${config.apiKey.trim()}`;
    }
    if (isOpenRouter) {
      headers['HTTP-Referer'] = 'https://github.com/BrianV1981/aim-grammar';
      headers['X-Title'] = 'AIM Grammar';
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    const t0 = performance.now();
    try {
      const res = await this.fetchImpl(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const elapsedMs = Math.round((performance.now() - t0) * 10) / 10;
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`System-1 HTTP ${res.status}: ${errText.slice(0, 160) || res.statusText}`);
      }
      const parsed = parseSystemOneAnswers(await res.json());
      return { ...parsed, elapsedMs };
    } finally {
      clearTimeout(timer);
    }
  }

  async testConnection(
    config: SystemOneConfig,
    offlineOnly: boolean,
  ): Promise<{ ok: boolean; reply: string; elapsedMs: number }> {
    const { answers, elapsedMs, outputTokens } = await this.callDecisions(
      'Quick heads up: we wont be able to ship the SSO patch until Thursday.',
      {
        is_sso_typo: {
          type: 'noul',
          instructions: 'Is "SSO" a spelling mistake that should be changed to "So"?',
        },
        fix_wont: {
          type: 'choice',
          instructions: 'Choose the best replacement for "wont" in "we wont be able to ship".',
          criteria: {
            keep_original: 'Keep "wont" unchanged',
            opt_0: 'Replace with "won\'t"',
            opt_1: 'Replace with "want"',
          },
        },
      },
      config,
      offlineOnly,
    );
    const ssoProb = answers.is_sso_typo?.type === 'noul' ? answers.is_sso_typo.noul : 0;
    const wontChoice = answers.fix_wont?.type === 'choice' ? answers.fix_wont.choice : 'unknown';
    return {
      ok: true,
      elapsedMs,
      reply: `Connected (${config.model}) in ${elapsedMs}ms · 0 output tokens (${outputTokens}) · SSO typo P=${ssoProb.toFixed(2)}, wont→${wontChoice}`,
    };
  }

  /**
   * Targeted Fast-Path + Parallel System-1 Adjudicator + Selective System-2 Router:
   * - Unambiguous deterministic Tier 0 issues pass straight through at 0 ms.
   * - Risky/ambiguous issues + real-word confusion slots are evaluated in ONE single forward pass.
   * - Optional `needs_system2` noul gate flags only uncertain/complex sentences for System-2 AI.
   */
  async adjudicateIssues(
    text: string,
    tier0Issues: GrammarIssue[],
    config: SystemOneConfig,
    options: {
      offlineOnly?: boolean;
      syntaxMasking?: boolean;
      includeConfusions?: boolean;
      askNeedsSystem2?: boolean;
    } = {},
  ): Promise<SystemOneAdjudicationResult> {
    const {
      offlineOnly = false,
      syntaxMasking = true,
      includeConfusions = true,
      askNeedsSystem2 = config.escalateToSystem2,
    } = options;

    if (config.provider === 'none') {
      return {
        approvedIssues: tier0Issues,
        suppressedCount: 0,
        s1Called: false,
        needsSystem2: true,
        needsSystem2Prob: 1,
        elapsedMs: 0,
        outputTokens: 0,
        providerLabel: 'none',
      };
    }

    const candidates = tier0Issues.map((i) => ({ ...i, suggestions: [...i.suggestions] }));
    const forcedS1Ids = new Set<string>();

    if (includeConfusions) {
      for (const conf of proposeRealWordConfusions(text, syntaxMasking)) {
        const overlap = candidates.find(
          (x) => !(x.span.end <= conf.span.start || x.span.start >= conf.span.end),
        );
        if (overlap) {
          const seen = new Set(overlap.suggestions.map((s) => s.replacementText.toLowerCase()));
          for (const s of conf.suggestions) {
            if (!seen.has(s.replacementText.toLowerCase())) {
              overlap.suggestions.push(s);
              seen.add(s.replacementText.toLowerCase());
            }
          }
          forcedS1Ids.add(overlap.id);
        } else {
          candidates.push(conf);
        }
      }
    }

    const fastPath: GrammarIssue[] = [];
    const toAdjudicate: GrammarIssue[] = [];
    for (const issue of candidates) {
      if (issue.suggestions.length === 0) {
        fastPath.push(issue);
      } else if (forcedS1Ids.has(issue.id) || isRiskyOrAmbiguousIssue(issue)) {
        toAdjudicate.push(issue);
      } else {
        fastPath.push(issue);
      }
    }

    if (toAdjudicate.length === 0 && !askNeedsSystem2) {
      return {
        approvedIssues: fastPath,
        suppressedCount: 0,
        s1Called: false,
        needsSystem2: false,
        needsSystem2Prob: 0,
        elapsedMs: 0,
        outputTokens: 0,
        providerLabel: `${config.provider} (${config.model})`,
      };
    }

    const questions: Record<string, SystemOneQuestion> = {};
    const metaByKey = new Map<string, { issue: GrammarIssue; topAlts: IssueSuggestion[] }>();

    // Cap per-pass questions at 12 to keep single-pass latency low on long drafts
    toAdjudicate.slice(0, 12).forEach((issue, idx) => {
      const key = `q_${idx}`;
      const snippet = getLocalContextSnippet(text, issue.span.start, issue.span.end);
      const criteria: Record<string, string> = {
        keep_original: `Keep "${issue.problemText}" unchanged (valid word, acronym, tech term, compound, or author style)`,
      };
      const topAlts = issue.suggestions.slice(0, 3);
      topAlts.forEach((s, j) => {
        criteria[`opt_${j}`] = `Replace "${issue.problemText}" with "${s.replacementText}"`;
      });
      questions[key] = {
        type: 'choice',
        instructions: `In "${snippet}", should "${issue.problemText}" be kept unchanged or replaced to fix a genuine spelling/grammar error?`,
        criteria,
      };
      metaByKey.set(key, { issue, topAlts });
    });

    if (askNeedsSystem2) {
      questions.needs_system2 = {
        type: 'noul',
        instructions:
          'Does this text contain multi-word grammatical errors (wrong verb tense, missing articles/prepositions, awkward syntax, or subject-verb disagreement) that require a sentence-level rewrite?',
      };
    }

    const { answers, elapsedMs, outputTokens } = await this.callDecisions(
      text,
      questions,
      config,
      offlineOnly,
    );

    const threshold = Math.min(0.99, Math.max(0.35, config.confidenceThreshold || 0.65));
    const approvedFromS1: GrammarIssue[] = [];
    let suppressedCount = 0;

    for (const [key, meta] of metaByKey.entries()) {
      const ans = answers[key];
      if (!ans || ans.type !== 'choice') continue;
      const chosen = ans.choice;
      const chosenProb = ans.probabilities[chosen] ?? 0;
      const keepProb = ans.probabilities.keep_original ?? 0;
      if (chosen !== 'keep_original' && chosenProb >= threshold && chosenProb > keepProb) {
        const optIdx = Number(chosen.replace('opt_', ''));
        const chosenSugg = meta.topAlts[optIdx];
        if (chosenSugg) {
          approvedFromS1.push({
            ...meta.issue,
            safeForBulkFix: true,
            suggestions: [chosenSugg],
          });
        }
      } else {
        suppressedCount += 1;
      }
    }

    const needsSystem2Prob =
      answers.needs_system2?.type === 'noul' ? answers.needs_system2.noul : 0;
    const escThreshold = Math.min(0.95, Math.max(0.05, config.escalationThreshold ?? 0.3));

    return {
      approvedIssues: [...approvedFromS1, ...fastPath],
      suppressedCount,
      s1Called: true,
      needsSystem2: askNeedsSystem2 ? needsSystem2Prob >= escThreshold : false,
      needsSystem2Prob,
      elapsedMs,
      outputTokens,
      providerLabel: `${config.provider} (${config.model})`,
    };
  }
}
