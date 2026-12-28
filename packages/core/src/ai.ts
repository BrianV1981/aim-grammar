import type {
  AIProviderConfig,
  GrammarIssue,
  IssueCategory,
  LocalBrowserModelId,
  RewritePreset,
  RewriteResult,
  TutorExplanationResult,
} from './types.js';

export type FetchLike = typeof fetch;

export interface LocalBrowserModelSpec {
  id: LocalBrowserModelId;
  label: string;
  sizeLabel: string;
  grammarPrefix: string;
  simplifyPrefix: string;
  description: string;
}

export const LOCAL_BROWSER_MODELS: Record<LocalBrowserModelId, LocalBrowserModelSpec> = {
  'Xenova/t5-base-grammar-correction': {
    id: 'Xenova/t5-base-grammar-correction',
    label: 'T5-Base Grammar Correction (Recommended)',
    sizeLabel: '~238 MB cached once',
    grammarPrefix: 'grammar: ',
    simplifyPrefix: 'grammar: ',
    description: 'Best offline neural grammar accuracy for messy typing and real-word errors.',
  },
  'Xenova/grammar-synthesis-small': {
    id: 'Xenova/grammar-synthesis-small',
    label: 'Grammar Synthesis Small (Fastest)',
    sizeLabel: '~91 MB cached once',
    grammarPrefix: '',
    simplifyPrefix: '',
    description: 'Compact and super fast; great for lighter laptops and instant sentence cleanup.',
  },
  'vikasghodke/quietchip-grammar-coedit-small-onnx': {
    id: 'vikasghodke/quietchip-grammar-coedit-small-onnx',
    label: 'CoEdIT Small (Grammar + Split/Clarity)',
    sizeLabel: '~90 MB cached once',
    grammarPrefix: 'Fix grammatical errors in this sentence: ',
    simplifyPrefix: 'Make this sentence simpler and clearer: ',
    description: 'Instruction-tuned on Grammarly CoEdIT for both grammar fixes and splitting long sentences.',
  },
};

export function getLocalBrowserModelSpec(modelId: string): LocalBrowserModelSpec {
  if (modelId in LOCAL_BROWSER_MODELS) {
    return LOCAL_BROWSER_MODELS[modelId as LocalBrowserModelId];
  }
  return LOCAL_BROWSER_MODELS['Xenova/t5-base-grammar-correction'];
}

const PRESET_INSTRUCTIONS: Record<RewritePreset, string> = {
  minimal_voice_lock:
    'VOICE-LOCK MINIMAL EDIT: Fix only genuine grammar, spelling, and awkward clarity issues. Strictly preserve the author’s unique personality, word choice, cadence, slang, and sentence length. Do NOT turn this into corporate-speak or generic AI prose. Make the smallest possible edits.',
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
  return url.replace(/\/+$/, '');
}

export function getDefaultProviderConfig(provider: AIProviderConfig['provider']): AIProviderConfig {
  switch (provider) {
    case 'local_browser':
      return {
        provider: 'local_browser',
        baseUrl: '',
        apiKey: '',
        model: 'Xenova/t5-base-grammar-correction',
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

export class AimAIClient {
  private readonly fetchFn: FetchLike;

  constructor(fetchFn: FetchLike = fetch) {
    this.fetchFn = fetchFn;
  }

  private assertAvailable(config: AIProviderConfig, offlineOnly: boolean): void {
    if (offlineOnly) {
      throw new Error('Offline-Only mode is enabled. Disable Offline-Only mode to use AI features.');
    }
    if (config.provider === 'local_browser') {
      throw new Error(
        'Built-In Browser Neural GEC runs in the extension offscreen engine, not HTTP fetch.',
      );
    }
    if (config.provider === 'none') {
      throw new Error('No AI provider configured. Choose Ollama, OpenAI-compatible, Gemini, or Anthropic in Settings.');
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
  ): Promise<RewriteResult> {
    const systemPrompt = [
      'You are an expert writing coach for aim-grammar.',
      PRESET_INSTRUCTIONS[preset],
      'Return ONLY the rewritten text with no preamble, quotes, or markdown code fences.',
    ].join('\n');

    const rewrittenText = (
      await this.complete(config, systemPrompt, text, offlineOnly)
    ).trim();

    return {
      originalText: text,
      rewrittenText,
      preset,
      provider: config.provider,
      model: config.model,
    };
  }

  /**
   * Generates a concrete fix/split replacement for an advisory issue that has 0 deterministic fixes
   * (such as LongSentences / Readability / Style).
   */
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
   * Returns pinpoint inline GrammarIssue edits aligned deterministically to exact spans
   * in the input text (never hallucinates offsets, preserves personal voice).
   */
  async analyzeWithContext(
    text: string,
    config: AIProviderConfig,
    offlineOnly = false,
  ): Promise<GrammarIssue[]> {
    if (!text.trim()) return [];

    const systemPrompt = [
      'You are the sentence-context grammar and spelling engine for aim-grammar.',
      'Read the FULL sentence context to catch real-word typos (e.g. "wort\'s" -> "words", "can yo" -> "can you", "leaning" -> "learning"), missing spaces, wrong homophones, subject-verb agreement, adverb/adjective errors, and broken grammar.',
      'STRICT VOICE-LOCK: Fix ONLY genuine spelling, grammar, punctuation, or obvious clarity errors. Do NOT rewrite good informal prose into corporate-speak. Keep every edit as short and surgical as possible.',
      'Return ONLY a JSON array (no markdown fences, no commentary). Return [] if no genuine errors exist.',
      'Each item MUST have keys: "problemText" (EXACT substring from the input), "replacementText", "category" ("spelling"|"grammar"|"punctuation"|"clarity"), "ruleTitle", "message", "whyItMatters", "tip".',
    ].join('\n');

    const raw = await this.complete(config, systemPrompt, text, offlineOnly);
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

      // Prefer finding at or after searchCursor (reading order), falling back to full-text search
      let idx = text.indexOf(problemText, searchCursor);
      if (idx === -1) idx = text.indexOf(problemText);
      if (idx === -1) continue;

      const start = idx;
      const end = idx + problemText.length;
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
    const endpoint = `${baseUrl}/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`;

    const res = await this.fetchFn(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
    const res = await this.fetchFn(`${baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: 1024,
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
