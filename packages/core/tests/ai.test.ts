import { describe, expect, it, vi } from 'vitest';
import { AimAIClient, getDefaultProviderConfig } from '../src/ai.js';
import { buildGrammarLesson } from '../src/tutor.js';
import type { GrammarIssue } from '../src/types.js';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('AimAIClient', () => {
  it('GRAM-003: hard-blocks cloud & non-loopback network requests when offlineOnly is true while allowing localhost Ollama/LM Studio', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ message: { content: 'Hello world.' } }),
    );
    const client = new AimAIClient(fetchMock as unknown as typeof fetch);

    // Cloud and non-loopback endpoints MUST remain hard-blocked under offlineOnly
    await expect(
      client.rewriteText(
        'hello world',
        'minimal_voice_lock',
        { ...getDefaultProviderConfig('gemini'), apiKey: 'test-key' },
        true,
      ),
    ).rejects.toThrow(/Offline-Only mode/);
    await expect(
      client.rewriteText(
        'hello world',
        'minimal_voice_lock',
        { provider: 'ollama', baseUrl: 'http://192.168.1.50:11434', apiKey: '', model: 'llama3.2' },
        true,
      ),
    ).rejects.toThrow(/Offline-Only mode/);
    expect(fetchMock).not.toHaveBeenCalled();

    // Loopback localhost Ollama emits 0 external WAN bytes and MUST succeed under offlineOnly
    const localRes = await client.rewriteText(
      'hello world',
      'minimal_voice_lock',
      getDefaultProviderConfig('ollama'),
      true,
    );
    expect(localRes.rewrittenText).toBe('Hello world.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('calls local Ollama /api/chat for Voice-Lock Minimal Edit rewrites', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ message: { content: 'I should fix all typos in one click.' } }),
    );
    const client = new AimAIClient(fetchMock as unknown as typeof fetch);

    const res = await client.rewriteText(
      'I shoudl fix all typos in one click.',
      'minimal_voice_lock',
      getDefaultProviderConfig('ollama'),
      false,
    );

    expect(res.rewrittenText).toBe('I should fix all typos in one click.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://localhost:11434/api/chat');
    const body = JSON.parse(String(init.body));
    expect(body.messages[0].content).toContain('VOICE-LOCK MINIMAL EDIT');
  });

  it('calls OpenAI-compatible, Gemini, and Anthropic endpoints cleanly', async () => {
    const openAiFetch = vi.fn(async () =>
      jsonResponse({ choices: [{ message: { content: 'Tighter sentence.' } }] }),
    );
    const openAiClient = new AimAIClient(openAiFetch as unknown as typeof fetch);
    const r1 = await openAiClient.rewriteText(
      'A very wordy sentence.',
      'concise',
      { provider: 'openai_compatible', baseUrl: 'http://localhost:1234/v1', apiKey: '', model: 'qwen2.5' },
    );
    expect(r1.rewrittenText).toBe('Tighter sentence.');

    const geminiFetch = vi.fn(async () =>
      jsonResponse({
        candidates: [{ content: { parts: [{ text: '{"explanation":"Use an before vowel sounds.","correctedSentence":"She wrote an email.","ruleTakeaway":"Match a/an to sound."}' }] } }],
      }),
    );
    const geminiClient = new AimAIClient(geminiFetch as unknown as typeof fetch);
    const issue: GrammarIssue = {
      id: 'AnA:10:11',
      ruleId: 'AnA',
      lintKind: 'Grammar',
      category: 'grammar',
      severity: 'warning',
      span: { start: 10, end: 11 },
      problemText: 'a',
      message: 'Use "an" before a vowel sound.',
      suggestions: [{ kind: 'replace', replacementText: 'an', label: 'an' }],
      safeForSpellingFix: false,
      safeForBulkFix: true,
      lesson: buildGrammarLesson('AnA', 'Grammar', 'Use an before vowel sounds.'),
    };
    const explanation = await geminiClient.explainIssue('She wrote a email.', issue, {
      provider: 'gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      apiKey: 'test-key',
      model: 'gemini-2.5-flash',
    });
    expect(explanation.correctedSentence).toBe('She wrote an email.');
    expect(explanation.ruleTakeaway).toBe('Match a/an to sound.');

    const anthropicFetch = vi.fn(async () =>
      jsonResponse({ content: [{ type: 'text', text: 'Direct sentence.' }] }),
    );
    const anthropicClient = new AimAIClient(anthropicFetch as unknown as typeof fetch);
    const r3 = await anthropicClient.rewriteText('Maybe consider doing this.', 'direct', {
      provider: 'anthropic',
      baseUrl: 'https://api.anthropic.com/v1',
      apiKey: 'sk-ant-test',
      model: 'claude-3-5-haiku-latest',
    });
    expect(r3.rewrittenText).toBe('Direct sentence.');
  });
});
