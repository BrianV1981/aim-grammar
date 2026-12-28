import { describe, expect, it, vi } from 'vitest';
import { binary } from 'harper.js/binary';
import {
  AimLinter,
  DEFAULT_SETTINGS,
  SystemOneDecisionClient,
  buildOllamaSystemOnePayload,
  buildOpenRouterDecisionsPayload,
  computeBulkFix,
  createEmptyLedger,
  exportUserData,
  getDefaultSystemOneConfig,
  importUserData,
  isLocalOnlySystemOneProvider,
  mergeSettings,
  proposeRealWordConfusions,
  toContentScriptSettings,
} from '../src/index.js';

describe('#66: Tier 0 Do-No-Harm Precision Shield & Universal System-One Decision Layer', () => {
  it('preserves acronyms, PascalCase, versions, hotkeys, and compounds while fixing wont/alot/clearer-then/lets deterministically', async () => {
    const linter = new AimLinter({ binary, dialect: 'American' });
    await linter.setup();
    try {
      const sample =
        "Quick heads up: we wont be able to ship the SSO patch in v1.3 until Thursday. " +
        "LGTM overall! One small ask: lets keep ShadowRoot and Ctrl+Z intact, check the old ngrok tunnel, " +
        "and note that AI rewriters and spellcheckers matter alot — this is way clearer then before while re-running auto-detection.";
      const issues = await linter.lint(sample);
      const bulk = computeBulkFix(sample, issues, 'safe');

      // Zero destructive corruptions
      expect(bulk.fixedText).toContain('the SSO patch');
      expect(bulk.fixedText).toContain('in v1.3');
      expect(bulk.fixedText).toContain('LGTM overall!');
      expect(bulk.fixedText).toContain('ShadowRoot');
      expect(bulk.fixedText).toContain('Ctrl+Z');
      expect(bulk.fixedText).toContain('ngrok tunnel');
      expect(bulk.fixedText).toContain('AI rewriters');
      expect(bulk.fixedText).toContain('spellcheckers');
      expect(bulk.fixedText).toContain('re-running');
      expect(bulk.fixedText).toContain('auto-detection');

      // High-confidence real-world fixes applied cleanly
      expect(bulk.fixedText).toContain("we won't be able");
      expect(bulk.fixedText).toContain("let's keep");
      expect(bulk.fixedText).toContain('matter a lot');
      expect(bulk.fixedText).toContain('way clearer than before');
    } finally {
      await linter.dispose();
    }
  });

  it('strips systemOne secrets in toContentScriptSettings & exportUserData and enforces offlineOnly loopback boundary', () => {
    const withSecret = mergeSettings({
      systemOne: {
        ...getDefaultSystemOneConfig('openrouter_decisions'),
        apiKey: 'sk-or-secret-test-key',
      },
    });
    const contentSettings = toContentScriptSettings(withSecret);
    expect('apiKey' in contentSettings.systemOne).toBe(false);
    expect('baseUrl' in contentSettings.systemOne).toBe(false);
    expect(contentSettings.systemOne.provider).toBe('openrouter_decisions');
    expect(contentSettings.systemOne.model).toBe('cloudflare/clef-flash');

    const backup = exportUserData(withSecret, createEmptyLedger());
    expect('apiKey' in (backup.settings.systemOne ?? {})).toBe(false);

    const restored = importUserData(JSON.stringify(backup), withSecret);
    expect(restored.settings.systemOne.apiKey).toBe('sk-or-secret-test-key');

    // Loopback Ollama System-1 is allowed offline; external OpenRouter Decisions is blocked
    expect(isLocalOnlySystemOneProvider(getDefaultSystemOneConfig('ollama_systemone'))).toBe(true);
    expect(isLocalOnlySystemOneProvider(getDefaultSystemOneConfig('openrouter_decisions'))).toBe(false);
    expect(
      isLocalOnlySystemOneProvider({
        ...getDefaultSystemOneConfig('custom_decisions'),
        baseUrl: 'https://api.typesafe.ai/v1/decisions',
      }),
    ).toBe(false);
    expect(DEFAULT_SETTINGS.systemOne.provider).toBe('none');
  });

  it('formats both Ollama /v1/systemone and OpenRouter /api/v1/decisions wire schemas cleanly', () => {
    const questions = {
      is_err: { type: 'noul' as const, instructions: 'Is this an error?' },
      pick: {
        type: 'choice' as const,
        instructions: 'Pick word',
        criteria: { keep_original: 'Keep then', opt_0: 'Replace with than' },
      },
    };
    const ollamaBody = buildOllamaSystemOnePayload('d1:3b', 'Clearer then before.', questions);
    expect(ollamaBody.model).toBe('d1:3b');
    expect((ollamaBody.questions as Record<string, { type: string }>).pick.type).toBe('choice');

    const orBody = buildOpenRouterDecisionsPayload(
      'cloudflare/clef-flash',
      'Clearer then before.',
      questions,
    );
    expect(orBody.model).toBe('cloudflare/clef-flash');
    const orQ = orBody.questions as Record<string, { noul?: unknown; choice?: { options: string[] } }>;
    expect(orQ.is_err.noul).toBeDefined();
    expect(orQ.pick.choice?.options).toEqual(['keep_original', 'opt_0']);
  });

  it('adjudicates real-word confusions & selective System-2 escalation in a single parallel pass (0 output tokens)', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          model: 'd1:3b',
          answers: {
            q_0: {
              type: 'choice',
              choice: 'opt_0',
              probabilities: { keep_original: 0.03, opt_0: 0.97 },
              confidence: 0.94,
            },
            needs_system2: {
              type: 'noul',
              noul: 0.12,
            },
          },
          usage: { input_tokens: 120, output_tokens: 0 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const client = new SystemOneDecisionClient(fetchMock as unknown as typeof fetch);
    const cfg = getDefaultSystemOneConfig('ollama_systemone');
    const text = "I don't thing it will happen soon.";

    expect(proposeRealWordConfusions(text).some((i) => i.problemText === 'thing')).toBe(true);

    const res = await client.adjudicateIssues(text, [], cfg, {
      offlineOnly: true,
      askNeedsSystem2: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.s1Called).toBe(true);
    expect(res.outputTokens).toBe(0);
    expect(res.needsSystem2).toBe(false);
    expect(res.approvedIssues).toHaveLength(1);
    expect(res.approvedIssues[0].suggestions[0].replacementText).toBe('think');

    // External BYOK OpenRouter Decisions must fail closed under offlineOnly
    await expect(
      client.testConnection(
        { ...getDefaultSystemOneConfig('openrouter_decisions'), apiKey: 'sk-or-test' },
        true,
      ),
    ).rejects.toThrow(/Offline-Only/i);
  });
});
