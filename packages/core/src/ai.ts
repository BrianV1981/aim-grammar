import { applyMinimalEditGuard } from './diffToIssues.js';
import { maskTechnicalSyntax, overlapsMaskedRange } from './masking.js';
import { formatVoiceDnaConstraint } from './voiceDna.js';
import type {
  AIProviderConfig,
  EngineCapabilities,
  GrammarIssue,
  IssueCategory,
  LocalBrowserModelId,
  RewritePreset,
  RewriteResult,
  TutorExplanationResult,
  VoiceDnaProfile,
} from './types.js';

export type FetchLike = typeof fetch;

const DEFAULT_FETCH_TIMEOUT_MS = 30_000;

export interface LocalBrowserModelSpec {
  id: LocalBrowserModelId;
  label: string;
  sizeLabel: string;
  pipelineTask: 'text2text-generation' | 'text-generation';
  grammarPrefix: string;
  simplifyPrefix: string;
  supportsSimplify: boolean;
  supportsToneRewrite: boolean;
  supportsExplain: boolean;
  description: string;
}

export const LOCAL_BROWSER_MODELS: Record<LocalBrowserModelId, LocalBrowserModelSpec> = {
  'vikasghodke/quietchip-grammar-coedit-small-onnx': {
    id: 'vikasghodke/quietchip-grammar-coedit-small-onnx',
    label: 'CoEdIT Small (Recommended — Compact Grammar + Split)',
    sizeLabel: '~90 MB cached once',
    pipelineTask: 'text2text-generation',
    grammarPrefix: 'Fix grammatical errors in this sentence: ',
    simplifyPrefix: 'Make this sentence simpler and clearer: ',
    supportsSimplify: true,
    supportsToneRewrite: false,
    supportsExplain: false,
    description: 'Compact instruction-tuned T5 model on SIMD WASM for fast contextual grammar fixes and splitting long sentences.',
  },
  'onnx-community/SmolLM2-360M-Instruct-ONNX': {
    id: 'onnx-community/SmolLM2-360M-Instruct-ONNX',
    label: 'SmolLM2-360M Instruct (WebGPU — Full Offline Tone & Tutor)',
    sizeLabel: '~230 MB cached once',
    pipelineTask: 'text-generation',
    grammarPrefix: '',
    simplifyPrefix: '',
    supportsSimplify: true,
    supportsToneRewrite: true,
    supportsExplain: true,
    description: 'Modern causal SLM running on WebGPU (q4f16) — unlocks 100% offline Formal/Casual/Concise rewrites and AI Grammar Tutor.',
  },
  'onnx-community/Qwen2.5-0.5B-Instruct-ONNX': {
    id: 'onnx-community/Qwen2.5-0.5B-Instruct-ONNX',
    label: 'Qwen2.5-0.5B Instruct (WebGPU — High-Precision Tone & Tutor)',
    sizeLabel: '~340 MB cached once',
    pipelineTask: 'text-generation',
    grammarPrefix: '',
    simplifyPrefix: '',
    supportsSimplify: true,
    supportsToneRewrite: true,
    supportsExplain: true,
    description: 'High-precision sub-1B WebGPU SLM with strict instruction adherence for offline tone rewrites and sentence tutoring.',
  },
  'Xenova/t5-base-grammar-correction': {
    id: 'Xenova/t5-base-grammar-correction',
    label: 'T5-Base Grammar Correction (Higher Accuracy)',
    sizeLabel: '~238 MB cached once',
    pipelineTask: 'text2text-generation',
    grammarPrefix: 'grammar: ',
    simplifyPrefix: 'grammar: ',
    supportsSimplify: false,
    supportsToneRewrite: false,
    supportsExplain: false,
    description: 'Larger grammar-focused T5 model for messy typing and real-word errors (grammar correction only).',
  },
  'Xenova/grammar-synthesis-small': {
    id: 'Xenova/grammar-synthesis-small',
    label: 'Grammar Synthesis Small (Fastest)',
    sizeLabel: '~91 MB cached once',
    pipelineTask: 'text2text-generation',
    grammarPrefix: '',
    simplifyPrefix: '',
    supportsSimplify: false,
    supportsToneRewrite: false,
    supportsExplain: false,
    description: 'Lightweight seq2seq grammar model for quick sentence cleanup (grammar correction only).',
  },
};

export function getLocalBrowserModelSpec(modelId: string): LocalBrowserModelSpec {
  if (modelId in LOCAL_BROWSER_MODELS) {
    return LOCAL_BROWSER_MODELS[modelId as LocalBrowserModelId];
  }
  return LOCAL_BROWSER_MODELS['vikasghodke/quietchip-grammar-coedit-small-onnx'];
}

export function getEngineCapabilities(config: AIProviderConfig): EngineCapabilities {
  if (config.provider === 'none') {
    return { grammar: false, simplify: false, toneRewrite: false, explain: false };
  }
  if (config.provider === 'chrome_builtin') {
    return { grammar: true, simplify: true, toneRewrite: true, explain: true };
  }
  if (config.provider === 'local_browser') {
    const spec = getLocalBrowserModelSpec(config.model);
    return {
      grammar: true,
      simplify: spec.supportsSimplify,
      toneRewrite: spec.supportsToneRewrite,
      explain: spec.supportsExplain,
    };
  }
  return { grammar: true, simplify: true, toneRewrite: true, explain: true };
}

export const PRESET_INSTRUCTIONS: Record<RewritePreset, string> = {
  minimal_voice_lock:
    'VOICE-LOCK MINIMAL EDIT: Fix ONLY genuine grammar, spelling, article, agreement, tense, and punctuation errors. Make the smallest possible surgical edits. NEVER replace already-valid words with synonyms (e.g., keep "understand", do not change to "grasp"; keep "for example", do not change to "for instance"). NEVER contract or expand valid verbs (keep "will not" as "will not", keep "do not" as "do not", keep "it will" as "it will"). If the sentence is already grammatically correct, return it completely unchanged.',
  concise:
    'Make the text tighter and more concise by removing filler words while preserving the author’s meaning and natural human voice.',
  formal:
    'Rewrite the text in a clear, polished professional tone suitable for workplace or academic communication without sounding robotic.',
  casual:
    'Rewrite the text in a relaxed, natural, conversational tone while keeping grammar clean.',
  direct:
    'Rewrite the text to be direct, punchy, and action-oriented while keeping the core message intact.',
};

function normalizeBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '');
  if (trimmed && !/^https?:\/\//i.test(trimmed)) {
    throw new Error('Base URL must start with http:// or https://');
  }
  return trimmed;
}

function isWordBoundaryMatch(text: string, idx: number, len: number): boolean {
  const target = text.slice(idx, idx + len);
  const startsWord = /^[\p{L}\p{N}]/u.test(target);
  const endsWord = /[\p{L}\p{N}]$/u.test(target);
  if (startsWord && idx > 0 && /[\p{L}\p{N}]/u.test(text[idx - 1])) {
    return false;
  }
  if (endsWord && idx + len < text.length && /[\p{L}\p{N}]/u.test(text[idx + len])) {
    return false;
  }
  return true;
}

function findBoundarySafeIndex(text: string, needle: string, fromIndex: number): number {
  let pos = text.indexOf(needle, fromIndex);
  while (pos !== -1) {
    if (isWordBoundaryMatch(text, pos, needle.length)) {
      return pos;
    }
    pos = text.indexOf(needle, pos + 1);
  }
  return -1;
}

function createTimeoutSignal(timeoutMs: number): AbortSignal | undefined {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(timeoutMs);
  }
  return undefined;
}

export function getDefaultProviderConfig(provider: AIProviderConfig['provider']): AIProviderConfig {
  switch (provider) {
    case 'local_browser':
      return {
        provider: 'local_browser',
        baseUrl: '',
        apiKey: '',
        model: 'vikasghodke/quietchip-grammar-coedit-small-onnx',
      };
    case 'chrome_builtin':
      return {
        provider: 'chrome_builtin',
        baseUrl: '',
        apiKey: '',
        model: 'gemini-nano',
      };
    case 'llama_cpp':
      return {
        provider: 'llama_cpp',
        baseUrl: 'http://127.0.0.1:8080/v1',
        apiKey: '',
        model: 'local-model',
      };
    case 'lm_studio':
      return {
        provider: 'lm_studio',
        baseUrl: 'http://127.0.0.1:1234/v1',
        apiKey: '',
        model: 'local-model',
      };
    case 'ollama':
      return {
        provider: 'ollama',
        baseUrl: 'http://localhost:11434',
        apiKey: '',
        model: 'llama3.2',
      };
    case 'openai_compatible':
      return {
        provider: 'openai_compatible',
        baseUrl: 'http://localhost:1234/v1',
        apiKey: '',
        model: 'local-model',
      };
    case 'gemini':
      return {
        provider: 'gemini',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
        apiKey: '',
        model: 'gemini-2.5-flash',
      };
    case 'anthropic':
      return {
        provider: 'anthropic',
        baseUrl: 'https://api.anthropic.com/v1',
        apiKey: '',
        model: 'claude-3-5-haiku-latest',
      };
    case 'none':
    default:
      return {
        provider: 'none',
        baseUrl: '',
        apiKey: '',
        model: '',
      };
  }
}

export function isLoopbackUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    const h = parsed.hostname.toLowerCase();
    return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]' || h.endsWith('.localhost');
  } catch {
    return false;
  }
}

export function isLocalOnlyAIProvider(config: AIProviderConfig): boolean {
  if (config.provider === 'local_browser' || config.provider === 'chrome_builtin') {
    return true;
  }
  if (config.provider === 'llama_cpp') {
    return isLoopbackUrl(config.baseUrl || 'http://127.0.0.1:8080/v1');
  }
  if (config.provider === 'lm_studio') {
    return isLoopbackUrl(config.baseUrl || 'http://127.0.0.1:1234/v1');
  }
  if (config.provider === 'ollama') {
    return isLoopbackUrl(config.baseUrl || 'http://localhost:11434');
  }
  if (config.provider === 'openai_compatible') {
    return isLoopbackUrl(config.baseUrl || 'http://localhost:1234/v1');
  }
  return false;
}

const defaultBoundFetch: FetchLike = (input, init) => globalThis.fetch(input, init);

export class AimAIClient {
  private readonly fetchFn: FetchLike;
  private readonly timeoutMs: number;

  constructor(fetchFn?: FetchLike, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS) {
    // Wrap native globalThis.fetch so Chromium MV3 WorkerGlobalScope never throws
    // "Failed to execute 'fetch' on 'WorkerGlobalScope': Illegal invocation" (#89).
    this.fetchFn = !fetchFn || fetchFn === globalThis.fetch ? defaultBoundFetch : fetchFn;
    this.timeoutMs = timeoutMs;
  }

  private assertAvailable(config: AIProviderConfig, offlineOnly: boolean): void {
    if (offlineOnly && !isLocalOnlyAIProvider(config)) {
      throw new Error(
        'Offline-Only mode is enabled. External cloud or non-loopback AI endpoints are blocked; use on-device AI or a localhost/127.0.0.1 server.',
      );
    }
    if (config.provider === 'local_browser' || config.provider === 'chrome_builtin') {
      throw new Error(
        'On-device browser AI runs inside the extension offscreen engine, not HTTP fetch.',
      );
    }
    if (config.provider === 'none') {
      throw new Error('No AI provider configured. Choose Built-In Neural, Ollama, OpenAI-compatible, Gemini, or Anthropic in Settings.');
    }
    if (!config.model.trim()) {
      throw new Error('AI model name is required in Settings.');
    }
    if (
      (config.provider === 'gemini' || config.provider === 'anthropic') &&
      !config.apiKey.trim()
    ) {
      throw new Error(`API key is required for ${config.provider}.`);
    }
  }

  async complete(
    config: AIProviderConfig,
    systemPrompt: string,
    userPrompt: string,
    offlineOnly = false,
  ): Promise<string> {
    this.assertAvailable(config, offlineOnly);

    switch (config.provider) {
      case 'ollama':
        return this.callOllama(config, systemPrompt, userPrompt);
      case 'llama_cpp':
      case 'lm_studio':
      case 'openai_compatible':
        return this.callOpenAICompatible(config, systemPrompt, userPrompt);
      case 'gemini':
        return this.callGemini(config, systemPrompt, userPrompt);
      case 'anthropic':
        return this.callAnthropic(config, systemPrompt, userPrompt);
      case 'none':
      default:
        throw new Error('No AI provider selected.');
    }
  }

  async rewriteText(
    text: string,
    preset: RewritePreset,
    config: AIProviderConfig,
    offlineOnly = false,
    syntaxMasking = true,
    voiceDna?: VoiceDnaProfile,
  ): Promise<RewriteResult> {
    const placeholders: Array<{ token: string; original: string }> = [];
    let promptInput = text;

    if (syntaxMasking) {
      const { maskedRanges } = maskTechnicalSyntax(text);
      if (maskedRanges.length > 0) {
        let rebuilt = '';
        let cursor = 0;
        maskedRanges.forEach((range, idx) => {
          const token = `[[CODE_${idx}]]`;
          placeholders.push({ token, original: text.slice(range.start, range.end) });
          rebuilt += text.slice(cursor, range.start) + token;
          cursor = range.end;
        });
        rebuilt += text.slice(cursor);
        promptInput = rebuilt;
      }
    }

    const systemPrompt = [
      'You are an expert writing coach for aim-grammar.',
      PRESET_INSTRUCTIONS[preset],
      formatVoiceDnaConstraint(voiceDna),
      placeholders.length > 0
        ? 'Preserve every [[CODE_N]] placeholder verbatim in its exact position.'
        : '',
      'Return ONLY the rewritten text with no preamble, quotes, or markdown code fences.',
    ]
      .filter(Boolean)
      .join('\n');

    let rewrittenText = (
      await this.complete(config, systemPrompt, promptInput, offlineOnly)
    ).trim();

    for (const { token, original } of placeholders) {
      rewrittenText = rewrittenText.replaceAll(token, original);
    }

    if (preset === 'minimal_voice_lock') {
      const guarded = applyMinimalEditGuard(text, rewrittenText);
      rewrittenText = guarded.guardedText;
    }

    return {
      originalText: text,
      rewrittenText,
      preset,
      provider: config.provider,
      model: config.model,
    };
  }

  async fixAdvisoryIssue(
    sentence: string,
    issue: GrammarIssue,
    config: AIProviderConfig,
    offlineOnly = false,
  ): Promise<string> {
    const isLongSentence =
      issue.ruleId === 'LongSentences' || /words long/i.test(issue.message);
    const systemPrompt = isLongSentence
      ? [
          'You are a concise writing coach for aim-grammar.',
          'Split this overly long sentence into 2–3 clear, natural sentences AND fix any grammar/spelling slips inside it.',
          'Strictly preserve the writer’s authentic voice and meaning. Do NOT make it sound robotic or corporate.',
          'Return ONLY the improved text with no quotes, preamble, or markdown.',
        ].join('\n')
      : [
          'You are a concise writing coach for aim-grammar.',
          `Resolve this writing issue cleanly while preserving the writer’s authentic voice: ${issue.message}`,
          'Return ONLY the improved text with no quotes, preamble, or markdown.',
        ].join('\n');

    return (await this.complete(config, systemPrompt, sentence, offlineOnly)).trim();
  }

  async explainIssue(
    sentence: string,
    issue: GrammarIssue,
    config: AIProviderConfig,
    offlineOnly = false,
  ): Promise<TutorExplanationResult> {
    const systemPrompt = [
      'You are a patient, practical Grammar Tutor inside aim-grammar.',
      'Explain why the highlighted text is an issue in plain conversational English so the writer genuinely learns the rule.',
      'Respond as strict JSON with keys: "explanation", "correctedSentence", "ruleTakeaway". No markdown fences.',
    ].join('\n');

    const topFix = issue.suggestions[0]?.label ?? '(no automatic fix)';
    const userPrompt = [
      `Sentence: ${sentence}`,
      `Flagged text: "${issue.problemText}"`,
      `Rule: ${issue.ruleId} (${issue.lintKind})`,
      `Engine note: ${issue.message}`,
      `Top suggested fix: ${topFix}`,
    ].join('\n');

    const raw = await this.complete(config, systemPrompt, userPrompt, offlineOnly);
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

    try {
      const parsed = JSON.parse(cleaned) as Partial<TutorExplanationResult>;
      return {
        issueId: issue.id,
        explanation: parsed.explanation?.trim() || issue.lesson.summary,
        correctedSentence: parsed.correctedSentence?.trim() || sentence,
        ruleTakeaway: parsed.ruleTakeaway?.trim() || issue.lesson.tip,
        provider: config.provider,
        model: config.model,
      };
    } catch {
      return {
        issueId: issue.id,
        explanation: cleaned || issue.lesson.summary,
        correctedSentence: sentence,
        ruleTakeaway: issue.lesson.tip,
        provider: config.provider,
        model: config.model,
      };
    }
  }

  /**
   * Context-aware sentence grammar & real-word typo analyzer.
   * Masks technical syntax before sending text to the model and aligns returned edits
   * using word-boundary-safe substring matching so spans never splice inside unrelated words.
   */
  async analyzeWithContext(
    text: string,
    config: AIProviderConfig,
    offlineOnly = false,
    syntaxMasking = true,
  ): Promise<GrammarIssue[]> {
    if (!text.trim()) return [];

    const { maskedText, maskedRanges } = syntaxMasking
      ? maskTechnicalSyntax(text)
      : { maskedText: text, maskedRanges: [] };

    const systemPrompt = [
      'You are the sentence-context grammar and spelling engine for aim-grammar.',
      'Read the FULL sentence context to catch real-word typos (e.g. "wort\'s" -> "words", "can yo" -> "can you", "leaning" -> "learning"), missing spaces, wrong homophones, subject-verb agreement, adverb/adjective errors, and broken grammar.',
      'STRICT VOICE-LOCK: Fix ONLY genuine spelling, grammar, punctuation, or obvious clarity errors. Do NOT rewrite good informal prose into corporate-speak. Keep every edit as short and surgical as possible.',
      'Return ONLY a JSON array (no markdown fences, no commentary). Return [] if no genuine errors exist.',
      'Each item MUST have keys: "problemText" (EXACT phrase from the input; include 1-2 surrounding words for short tokens like "a" or "its"), "replacementText", "category" ("spelling"|"grammar"|"punctuation"|"clarity"), "ruleTitle", "message", "whyItMatters", "tip".',
    ].join('\n');

    const raw = await this.complete(config, systemPrompt, maskedText, offlineOnly);
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

    let items: Array<{
      problemText?: string;
      replacementText?: string;
      category?: string;
      ruleTitle?: string;
      message?: string;
      whyItMatters?: string;
      tip?: string;
    }>;

    try {
      const parsed = JSON.parse(cleaned);
      items = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.issues) ? parsed.issues : [];
    } catch {
      return [];
    }

    const validCategories = new Set<IssueCategory>([
      'spelling',
      'grammar',
      'punctuation',
      'style',
      'clarity',
    ]);

    const issues: GrammarIssue[] = [];
    let searchCursor = 0;

    for (const item of items) {
      const problemText = typeof item.problemText === 'string' ? item.problemText : '';
      const replacementText = typeof item.replacementText === 'string' ? item.replacementText : '';
      if (!problemText || problemText === replacementText) continue;

      let idx = findBoundarySafeIndex(text, problemText, searchCursor);
      if (idx === -1) idx = findBoundarySafeIndex(text, problemText, 0);
      if (idx === -1) continue;

      const start = idx;
      const end = idx + problemText.length;
      if (syntaxMasking && overlapsMaskedRange({ start, end }, maskedRanges)) {
        continue;
      }
      if (issues.some((existing) => start < existing.span.end && end > existing.span.start)) {
        continue;
      }
      searchCursor = end;

      const category: IssueCategory = validCategories.has(item.category as IssueCategory)
        ? (item.category as IssueCategory)
        : 'grammar';
      const ruleTitle = item.ruleTitle?.trim() || 'Context Grammar';
      const message = item.message?.trim() || `Replace "${problemText}" with "${replacementText}".`;

      issues.push({
        id: `ContextAI:${start}:${end}`,
        ruleId: 'ContextAI',
        lintKind: 'ContextAI',
        category,
        severity: category === 'spelling' ? 'error' : 'warning',
        span: { start, end },
        problemText,
        message,
        suggestions: [
          {
            kind: replacementText.length === 0 ? 'remove' : 'replace',
            replacementText,
            label: replacementText || `Remove "${problemText}"`,
          },
        ],
        safeForSpellingFix: category === 'spelling',
        safeForBulkFix: true,
        lesson: {
          ruleId: 'ContextAI',
          title: ruleTitle,
          summary: message,
          whyItMatters:
            item.whyItMatters?.trim() ||
            'Using sentence context catches real-word typos and grammar slips that dictionary checks miss.',
          tip: item.tip?.trim() || 'Compare the original phrase against the corrected sentence aloud.',
          examples: [{ wrong: problemText, right: replacementText }],
        },
      });
    }

    issues.sort((a, b) => a.span.start - b.span.start);
    return issues;
  }

  private async callOllama(
    config: AIProviderConfig,
    systemPrompt: string,
    userPrompt: string,
  ): Promise<string> {
    const baseUrl = normalizeBaseUrl(config.baseUrl || 'http://localhost:11434');
    const res = await this.fetchFn(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: createTimeoutSignal(this.timeoutMs),
      body: JSON.stringify({
        model: config.model,
        stream: false,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`Ollama request failed (${res.status}): ${await res.text()}`);
    }
    const data = (await res.json()) as { message?: { content?: string } };
    const content = data.message?.content?.trim();
    if (!content) throw new Error('Ollama returned an empty response.');
    return content;
  }

  private async callOpenAICompatible(
    config: AIProviderConfig,
    systemPrompt: string,
    userPrompt: string,
  ): Promise<string> {
    const baseUrl = normalizeBaseUrl(config.baseUrl || 'http://localhost:1234/v1');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (config.apiKey.trim()) {
      headers.Authorization = `Bearer ${config.apiKey.trim()}`;
    }

    const res = await this.fetchFn(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      signal: createTimeoutSignal(this.timeoutMs),
      body: JSON.stringify({
        model: config.model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`OpenAI-compatible request failed (${res.status}): ${await res.text()}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error('Model returned an empty response.');
    return content;
  }

  private async callGemini(
    config: AIProviderConfig,
    systemPrompt: string,
    userPrompt: string,
  ): Promise<string> {
    const baseUrl = normalizeBaseUrl(
      config.baseUrl || 'https://generativelanguage.googleapis.com/v1beta',
    );
    const endpoint = `${baseUrl}/models/${encodeURIComponent(config.model)}:generateContent`;

    const res = await this.fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.apiKey.trim(),
      },
      signal: createTimeoutSignal(this.timeoutMs),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.2 },
      }),
    });

    if (!res.ok) {
      throw new Error(`Gemini request failed (${res.status}): ${await res.text()}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const content = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!content) throw new Error('Gemini returned an empty response.');
    return content;
  }

  private async callAnthropic(
    config: AIProviderConfig,
    systemPrompt: string,
    userPrompt: string,
  ): Promise<string> {
    const baseUrl = normalizeBaseUrl(config.baseUrl || 'https://api.anthropic.com/v1');
    const maxTokens = Math.min(4096, Math.max(1024, Math.ceil(userPrompt.length * 0.8) + 256));

    const res = await this.fetchFn(`${baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      signal: createTimeoutSignal(this.timeoutMs),
      body: JSON.stringify({
        model: config.model,
        max_tokens: maxTokens,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    });

    if (!res.ok) {
      throw new Error(`Anthropic request failed (${res.status}): ${await res.text()}`);
    }
    const data = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const content = data.content?.find((c) => c.type === 'text')?.text?.trim();
    if (!content) throw new Error('Anthropic returned an empty response.');
    return content;
  }
}
