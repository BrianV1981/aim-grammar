import type {
  AIProviderConfig,
  GrammarIssue,
  RewritePreset,
  RewriteResult,
  TutorExplanationResult,
} from './types.js';

export type FetchLike = typeof fetch;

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
