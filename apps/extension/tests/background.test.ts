// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, buildGrammarLesson, type GrammarIssue } from '@aim-grammar/core';

// Setup minimal in-memory chrome.* mock before importing background module
const localStore: Record<string, unknown> = {};
const sessionStore: Record<string, unknown> = {};
const mockSendMessage = vi.fn(async () => ({ ok: true, data: {} }));
const mockCreateDocument = vi.fn(async () => undefined);
const mockCloseDocument = vi.fn(async () => undefined);
const mockGetContexts = vi.fn(async () => []);

const chromeMock = {
  runtime: {
    id: 'test-ext-id',
    getURL: (path: string) => `chrome-extension://test-ext-id/${path}`,
    getContexts: mockGetContexts,
    sendMessage: mockSendMessage,
    onMessage: { addListener: vi.fn() },
  },
  storage: {
    local: {
      get: vi.fn(async (key: string) => ({ [key]: localStore[key] })),
      set: vi.fn(async (obj: Record<string, unknown>) => {
        Object.assign(localStore, obj);
      }),
    },
    session: {
      get: vi.fn(async (key: string) => ({ [key]: sessionStore[key] })),
      set: vi.fn(async (obj: Record<string, unknown>) => {
        Object.assign(sessionStore, obj);
      }),
    },
  },
  tabs: {
    query: vi.fn(async () => []),
    sendMessage: vi.fn(async () => undefined),
    create: vi.fn(async () => ({ id: 99 })),
    update: vi.fn(async () => ({ id: 99 })),
  },
  windows: {
    update: vi.fn(async () => undefined),
  },
  offscreen: {
    Reason: { WORKERS: 'WORKERS' },
    createDocument: mockCreateDocument,
    closeDocument: mockCloseDocument,
  },
  commands: {
    onCommand: { addListener: vi.fn() },
  },
};

(globalThis as unknown as { chrome: typeof chromeMock }).chrome = chromeMock;

const { getLinterPoolStats, handleExtensionRequest } = await import('../src/background/index.js');

const PAGE_SENDER = {
  tab: { id: 42 } as chrome.tabs.Tab,
  url: 'https://untrusted.example.com/page',
};

const DASHBOARD_SENDER = {
  url: 'chrome-extension://test-ext-id/dashboard.html',
};

describe('background router security, Offline-Only, capabilities, and storage mutex', () => {
  beforeEach(() => {
    for (const k of Object.keys(localStore)) delete localStore[k];
    for (const k of Object.keys(sessionStore)) delete sessionStore[k];
    vi.clearAllMocks();
  });

  it('B2: blocks untrusted webpage content scripts from privileged admin actions and never leaks secrets', async () => {
    // Store an API key via privileged dashboard
    await handleExtensionRequest(
      {
        type: 'UPDATE_SETTINGS',
        settings: {
          ai: {
            provider: 'gemini',
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
            apiKey: 'super-secret-api-key',
            model: 'gemini-2.5-flash',
          },
        },
      },
      DASHBOARD_SENDER,
    );

    // Content script MUST be rejected on privileged actions
    await expect(
      handleExtensionRequest({ type: 'GET_STATE' }, PAGE_SENDER),
    ).rejects.toThrow(/Unauthorized sender/);
    await expect(
      handleExtensionRequest({ type: 'UPDATE_SETTINGS', settings: { offlineOnly: false } }, PAGE_SENDER),
    ).rejects.toThrow(/Unauthorized sender/);
    await expect(
      handleExtensionRequest({ type: 'RESET_LEDGER' }, PAGE_SENDER),
    ).rejects.toThrow(/Unauthorized sender/);

    // Content script gets sanitized GET_CONTENT_STATE with zero secrets or ledger
    const tabState = (await handleExtensionRequest(
      { type: 'GET_CONTENT_STATE' },
      PAGE_SENDER,
    )) as { settings: { ai: Record<string, unknown> }; ledger?: unknown };

    expect(tabState.ledger).toBeUndefined();
    expect('apiKey' in tabState.settings.ai).toBe(false);
    expect('baseUrl' in tabState.settings.ai).toBe(false);
  });

  it('B1: strictly blocks uncached local_browser Hugging Face downloads when offlineOnly is true', async () => {
    await handleExtensionRequest(
      {
        type: 'UPDATE_SETTINGS',
        settings: {
          offlineOnly: true,
          ai: DEFAULT_SETTINGS.ai,
        },
      },
      DASHBOARD_SENDER,
    );

    await expect(
      handleExtensionRequest({ type: 'PRELOAD_LOCAL_MODEL' }, DASHBOARD_SENDER),
    ).rejects.toThrow(/Offline-Only/);
    expect(mockCreateDocument).not.toHaveBeenCalled();

    await expect(
      handleExtensionRequest(
        { type: 'REWRITE_TEXT', text: 'hello world', preset: 'minimal_voice_lock' },
        PAGE_SENDER,
      ),
    ).rejects.toThrow(/Offline-Only/);
    expect(mockCreateDocument).not.toHaveBeenCalled();
  });

  it('M4: refuses unsupported tone rewrites and AI explanations honestly on local_browser', async () => {
    await expect(
      handleExtensionRequest(
        { type: 'REWRITE_TEXT', text: 'Hey buddy', preset: 'formal' },
        PAGE_SENDER,
      ),
    ).rejects.toThrow(/Tone rewrites.*require Ollama/i);

    const sampleIssue: GrammarIssue = {
      id: 'SpellCheck:0:4',
      ruleId: 'SpellCheck',
      lintKind: 'Spelling',
      category: 'spelling',
      severity: 'error',
      span: { start: 0, end: 4 },
      problemText: 'tset',
      message: 'typo',
      suggestions: [{ kind: 'replace', replacementText: 'test', label: 'test' }],
      safeForSpellingFix: true,
      safeForBulkFix: true,
      lesson: buildGrammarLesson('SpellCheck', 'Spelling', 'typo'),
    };

    await expect(
      handleExtensionRequest(
        { type: 'EXPLAIN_ISSUE_AI', sentence: 'tset this', issue: sampleIssue },
        PAGE_SENDER,
      ),
    ).rejects.toThrow(/require .*Ollama/i);
  });

  it('M5: serializes concurrent RECORD_SINGLE_FIX writes without dropping ledger increments', async () => {
    const issue: GrammarIssue = {
      id: 'SpellCheck:0:6',
      ruleId: 'SpellCheck',
      lintKind: 'Spelling',
      category: 'spelling',
      severity: 'error',
      span: { start: 0, end: 6 },
      problemText: 'shoudl',
      message: 'typo',
      suggestions: [{ kind: 'replace', replacementText: 'should', label: 'should' }],
      safeForSpellingFix: true,
      safeForBulkFix: true,
      lesson: buildGrammarLesson('SpellCheck', 'Spelling', 'typo'),
    };

    await Promise.all([
      handleExtensionRequest(
        { type: 'RECORD_SINGLE_FIX', issue, replacementText: 'should', sourceText: 'shoudl work' },
        PAGE_SENDER,
      ),
      handleExtensionRequest(
        { type: 'RECORD_SINGLE_FIX', issue, replacementText: 'should', sourceText: 'shoudl work' },
        PAGE_SENDER,
      ),
      handleExtensionRequest(
        { type: 'RECORD_SINGLE_FIX', issue, replacementText: 'should', sourceText: 'shoudl work' },
        PAGE_SENDER,
      ),
    ]);

    const state = (await handleExtensionRequest({ type: 'GET_STATE' }, DASHBOARD_SENDER)) as {
      ledger: { totalFixes: number };
    };
    expect(state.ledger.totalFixes).toBe(3);
  });

  it('persists selected color theme and broadcasts sanitized theme to content scripts', async () => {
    await handleExtensionRequest(
      { type: 'UPDATE_SETTINGS', settings: { theme: 'cyber' } },
      DASHBOARD_SENDER,
    );

    const tabState = (await handleExtensionRequest(
      { type: 'GET_CONTENT_STATE' },
      PAGE_SENDER,
    )) as { settings: { theme: string; ai: Record<string, unknown> } };

    expect(tabState.settings.theme).toBe('cyber');
    expect('apiKey' in tabState.settings.ai).toBe(false);
  });

  it('Issue #13: allows dashboard opened in a browser tab (sender.tab + extension URL) to preload local neural model while blocking untrusted tabs and foreign extensions', async () => {
    const DASHBOARD_TAB_SENDER = {
      id: 'test-ext-id',
      tab: { id: 7 } as chrome.tabs.Tab,
      url: 'chrome-extension://test-ext-id/dashboard.html',
    };
    const UNTRUSTED_NO_URL_TAB = {
      tab: { id: 88 } as chrome.tabs.Tab,
    };
    const FOREIGN_EXTENSION_SENDER = {
      id: 'evil-ext-id',
      tab: { id: 9 } as chrome.tabs.Tab,
      url: 'chrome-extension://evil-ext-id/dashboard.html',
    };

    // Simulate cold-start race on first offscreen sendMessage, succeeding on retry
    mockSendMessage
      .mockRejectedValueOnce(new Error('Could not establish connection. Receiving end does not exist.'))
      .mockResolvedValueOnce({
        ok: true,
        data: {
          state: 'ready',
          modelId: 'vikasghodke/quietchip-grammar-coedit-small-onnx',
          device: 'webgpu',
          progress: 100,
          message: 'Ready on WEBGPU',
        },
      });

    const res = (await handleExtensionRequest(
      { type: 'PRELOAD_LOCAL_MODEL', modelId: 'vikasghodke/quietchip-grammar-coedit-small-onnx' },
      DASHBOARD_TAB_SENDER,
    )) as { status: { state: string; device: string } };

    expect(mockCreateDocument).toHaveBeenCalledTimes(1);
    expect(res.status.state).toBe('ready');
    expect(res.status.device).toBe('webgpu');

    await expect(
      handleExtensionRequest({ type: 'GET_STATE' }, UNTRUSTED_NO_URL_TAB),
    ).rejects.toThrow(/Unauthorized sender/);
    await expect(
      handleExtensionRequest({ type: 'GET_STATE' }, FOREIGN_EXTENSION_SENDER),
    ).rejects.toThrow(/Unauthorized sender/);
  });

  it('Phase A (#15/#16): resolves offline slang glossary, blocks live Urban Dictionary when offlineOnly is true, and updates per-site register', async () => {
    const offlineHit = (await handleExtensionRequest(
      { type: 'LOOKUP_SLANG', term: 'lowkey' },
      PAGE_SENDER,
    )) as { result: { source: string } | null; liveUsed: boolean };
    expect(offlineHit.result?.source).toBe('offline_glossary');
    expect(offlineHit.liveUsed).toBe(false);

    await handleExtensionRequest(
      { type: 'UPDATE_SETTINGS', settings: { liveSlangLookup: true, offlineOnly: true } },
      DASHBOARD_SENDER,
    );
    const blocked = (await handleExtensionRequest(
      { type: 'LOOKUP_SLANG', term: 'obscuretermnotoffline999' },
      PAGE_SENDER,
    )) as { result: unknown; liveUsed: boolean; offlineBlocked?: boolean };
    expect(blocked.result).toBeNull();
    expect(blocked.liveUsed).toBe(false);
    expect(blocked.offlineBlocked).toBe(true);

    const regRes = (await handleExtensionRequest(
      { type: 'SET_SITE_REGISTER', hostname: 'mail.google.com', register: 'casual' },
      DASHBOARD_SENDER,
    )) as { settings: { siteRegisters: Record<string, string> } };
    expect(regRes.settings.siteRegisters['mail.google.com']).toBe('casual');
  });

  it('GRAM-001/003/008: logs model downloads with UTF-8 bytes, allows chrome_builtin under offlineOnly, and guards missing chrome.offscreen on Firefox', async () => {
    // 1. PRELOAD_LOCAL_MODEL records huggingface.co model_download audit event when uncached
    mockSendMessage.mockResolvedValueOnce({
      ok: true,
      data: {
        state: 'ready',
        modelId: 'vikasghodke/quietchip-grammar-coedit-small-onnx',
        device: 'wasm',
        progress: 100,
        message: 'Ready on WASM',
      },
    });
    await handleExtensionRequest(
      { type: 'PRELOAD_LOCAL_MODEL', modelId: 'vikasghodke/quietchip-grammar-coedit-small-onnx' },
      DASHBOARD_SENDER,
    );
    const auditRes = (await handleExtensionRequest(
      { type: 'GET_PRIVACY_AUDIT' },
      DASHBOARD_SENDER,
    )) as { audit: { totalExternalBytes: number; events: Array<{ action: string; host: string }> } };
    expect(auditRes.audit.totalExternalBytes).toBeGreaterThan(0);
    expect(auditRes.audit.events[0]?.action).toBe('model_download');
    expect(auditRes.audit.events[0]?.host).toBe('huggingface.co');

    // 2. chrome_builtin is permitted under offlineOnly=true (on-device Gemini Nano)
    await handleExtensionRequest(
      {
        type: 'UPDATE_SETTINGS',
        settings: {
          offlineOnly: true,
          ai: { provider: 'chrome_builtin', baseUrl: '', apiKey: '', model: 'gemini-nano' },
        },
      },
      DASHBOARD_SENDER,
    );
    mockSendMessage.mockResolvedValueOnce({
      ok: true,
      data: { correctedText: 'Fixed locally.', issues: [] },
    });
    const ctxRes = (await handleExtensionRequest(
      { type: 'ANALYZE_CONTEXT_AI', text: 'Fixd locally.' },
      PAGE_SENDER,
    )) as { issues: unknown[] };
    expect(Array.isArray(ctxRes.issues)).toBe(true);

    // 3. Firefox MV3 (no chrome.offscreen) throws a clean message instead of TypeError
    const origOffscreen = chromeMock.offscreen;
    (chromeMock as unknown as { offscreen?: typeof origOffscreen }).offscreen = undefined;
    try {
      await expect(
        handleExtensionRequest(
          { type: 'REWRITE_TEXT', text: 'Hello world.', preset: 'minimal_voice_lock' },
          PAGE_SENDER,
        ),
      ).rejects.toThrow(/Chromium MV3 offscreen support/i);
    } finally {
      chromeMock.offscreen = origOffscreen;
    }
  });

  it('#58: hard-locks all generative AI in Exam-Safe Mode, logs Tier 0 fixes, and generates signed VERIFIED_ZERO_AI receipt', async () => {
    // Enable Exam-Safe Mode and start a fresh assignment session
    await handleExtensionRequest(
      { type: 'UPDATE_SETTINGS', settings: { examSafeMode: true } },
      DASHBOARD_SENDER,
    );
    await handleExtensionRequest({ type: 'RESET_EXAM_SESSION' }, DASHBOARD_SENDER);
    await handleExtensionRequest({ type: 'CLEAR_PRIVACY_AUDIT' }, DASHBOARD_SENDER);

    // Unprivileged webpage cannot read or reset exam receipt
    await expect(
      handleExtensionRequest({ type: 'GET_EXAM_RECEIPT' }, PAGE_SENDER),
    ).rejects.toThrow(/Unauthorized/i);

    // Generative AI paths are hard-locked off
    const autoCtx = (await handleExtensionRequest(
      { type: 'ANALYZE_CONTEXT_AI', text: 'She don\'t like tests.' },
      PAGE_SENDER,
    )) as { issues: unknown[] };
    expect(autoCtx.issues).toHaveLength(0);

    await expect(
      handleExtensionRequest(
        { type: 'REWRITE_TEXT', text: 'Hello world.', preset: 'formal' },
        PAGE_SENDER,
      ),
    ).rejects.toThrow(/Exam-Safe Lock/i);

    // Record a deterministic Tier 0 spelling fix
    await handleExtensionRequest(
      {
        type: 'RECORD_SINGLE_FIX',
        hostname: 'canvas.instructure.com',
        sourceText: 'We shoudl submit our essay today.',
        replacementText: 'should',
        issue: {
          id: 'SpellCheck:3:9',
          ruleId: 'SpellCheck',
          lintKind: 'Spelling',
          category: 'spelling',
          severity: 'error',
          span: { start: 3, end: 9 },
          problemText: 'shoudl',
          message: 'Possible typo',
          suggestions: [{ kind: 'replace', replacementText: 'should', label: 'should' }],
          safeForBulkFix: true,
          safeForSpellingFix: true,
          lesson: {
            ruleId: 'SpellCheck',
            title: 'Spelling',
            summary: '',
            whyItMatters: '',
            tip: '',
            examples: [],
          },
        },
      },
      PAGE_SENDER,
    );

    const { receipt, markdown } = (await handleExtensionRequest(
      { type: 'GET_EXAM_RECEIPT' },
      DASHBOARD_SENDER,
    )) as {
      receipt: {
        verdict: string;
        examSafeModeActive: boolean;
        integrityHashSha256Hex?: string;
        summary: { totalDeterministicFixes: number; generativeRewritesCount: number; externalNetworkBytes: number };
      };
      markdown: string;
    };

    expect(receipt.verdict).toBe('VERIFIED_ZERO_AI');
    expect(receipt.examSafeModeActive).toBe(true);
    expect(receipt.summary.totalDeterministicFixes).toBe(1);
    expect(receipt.summary.generativeRewritesCount).toBe(0);
    expect(receipt.summary.externalNetworkBytes).toBe(0);
    expect(receipt.integrityHashSha256Hex).toMatch(/^[a-f0-9]{64}$/);
    expect(markdown).toContain('VERIFIED_ZERO_AI');
    expect(markdown).toContain('shoudl');
    expect(markdown).toContain('should');
  });

  it('GRAM-015: only logs REWRITE_TEXT after generative output succeeds (failed validation preserves VERIFIED_ZERO_AI)', async () => {
    await handleExtensionRequest(
      { type: 'UPDATE_SETTINGS', settings: { examSafeMode: false, offlineOnly: true, ai: DEFAULT_SETTINGS.ai } },
      DASHBOARD_SENDER,
    );
    await handleExtensionRequest({ type: 'RESET_EXAM_SESSION' }, DASHBOARD_SENDER);
    await handleExtensionRequest({ type: 'CLEAR_PRIVACY_AUDIT' }, DASHBOARD_SENDER);

    // Unsupported tone rewrite throws before any generative model runs
    await expect(
      handleExtensionRequest(
        { type: 'REWRITE_TEXT', text: 'Hey team, quick update.', preset: 'formal' },
        PAGE_SENDER,
      ),
    ).rejects.toThrow(/Tone rewrites/i);

    // Uncached local_browser under offlineOnly throws before any generative model runs
    await expect(
      handleExtensionRequest(
        { type: 'REWRITE_TEXT', text: 'Hello world.', preset: 'minimal_voice_lock' },
        PAGE_SENDER,
      ),
    ).rejects.toThrow(/Offline-Only/i);

    const { receipt } = (await handleExtensionRequest(
      { type: 'GET_EXAM_RECEIPT' },
      DASHBOARD_SENDER,
    )) as {
      receipt: { verdict: string; summary: { generativeRewritesCount: number } };
    };
    expect(receipt.summary.generativeRewritesCount).toBe(0);
    expect(receipt.verdict).toBe('VERIFIED_ZERO_AI');
  });

  it('GRAM-015: records local generative edits from FIX_ADVISORY_ISSUE & AI SMART_FIX_CONTEXT even when Exam-Safe is toggled off and back on, and gates overlay canSimplify', async () => {
    const longIssue: GrammarIssue = {
      id: 'LongSentences:0:80',
      ruleId: 'LongSentences',
      lintKind: 'Readability',
      category: 'style',
      severity: 'suggestion',
      span: { start: 0, end: 80 },
      problemText: 'This is a very long sentence that keeps going on and on without any pause at all.',
      message: 'Long sentence',
      suggestions: [],
      safeForSpellingFix: false,
      safeForBulkFix: false,
      lesson: buildGrammarLesson('LongSentences', 'Readability', 'Long sentence'),
    };

    // 1. Toggle Exam-Safe OFF, run local 0 B WAN FIX_ADVISORY_ISSUE, then re-enable Exam-Safe
    await handleExtensionRequest(
      { type: 'UPDATE_SETTINGS', settings: { examSafeMode: false, offlineOnly: false, ai: DEFAULT_SETTINGS.ai } },
      DASHBOARD_SENDER,
    );
    await handleExtensionRequest({ type: 'RESET_EXAM_SESSION' }, DASHBOARD_SENDER);
    await handleExtensionRequest({ type: 'CLEAR_PRIVACY_AUDIT' }, DASHBOARD_SENDER);

    mockSendMessage.mockResolvedValueOnce({
      ok: true,
      data: {
        correctedText: 'This sentence is shorter. It reads much more clearly.',
        issues: [],
        status: {
          state: 'ready',
          modelId: DEFAULT_SETTINGS.ai.model,
          device: 'wasm',
          progress: 100,
          message: 'Ready on WASM',
        },
      },
    });
    const advisoryRes = (await handleExtensionRequest(
      {
        type: 'FIX_ADVISORY_ISSUE',
        sentence: longIssue.problemText,
        issue: longIssue,
      },
      PAGE_SENDER,
    )) as { replacementText: string };
    expect(advisoryRes.replacementText).toContain('shorter');

    // Clear privacy audit (0 B external) and toggle Exam-Safe back ON — receipt MUST NOT certify VERIFIED_ZERO_AI
    await handleExtensionRequest({ type: 'CLEAR_PRIVACY_AUDIT' }, DASHBOARD_SENDER);
    await handleExtensionRequest(
      { type: 'UPDATE_SETTINGS', settings: { examSafeMode: true } },
      DASHBOARD_SENDER,
    );
    const afterAdvisory = (await handleExtensionRequest(
      { type: 'GET_EXAM_RECEIPT' },
      DASHBOARD_SENDER,
    )) as {
      receipt: { verdict: string; summary: { generativeRewritesCount: number; externalNetworkBytes: number } };
    };
    expect(afterAdvisory.receipt.summary.externalNetworkBytes).toBe(0);
    expect(afterAdvisory.receipt.summary.generativeRewritesCount).toBe(1);
    expect(afterAdvisory.receipt.verdict).toBe('GENERATIVE_EDITS_RECORDED');

    // 2. Fresh session: toggle Exam-Safe OFF, run 0 B WAN chrome_builtin SMART_FIX_CONTEXT, then re-enable Exam-Safe
    await handleExtensionRequest(
      {
        type: 'UPDATE_SETTINGS',
        settings: {
          examSafeMode: false,
          offlineOnly: true,
          ai: { provider: 'chrome_builtin', baseUrl: '', apiKey: '', model: 'gemini-nano' },
        },
      },
      DASHBOARD_SENDER,
    );
    await handleExtensionRequest({ type: 'RESET_EXAM_SESSION' }, DASHBOARD_SENDER);
    await handleExtensionRequest({ type: 'CLEAR_PRIVACY_AUDIT' }, DASHBOARD_SENDER);

    const neuralIssue: GrammarIssue = {
      id: 'NeuralGEC:15:20',
      ruleId: 'NeuralGEC',
      lintKind: 'Grammar',
      category: 'grammar',
      severity: 'error',
      span: { start: 15, end: 20 },
      problemText: 'store',
      message: 'Context AI grammar fix',
      suggestions: [{ kind: 'replace', replacementText: 'market', label: 'market' }],
      safeForSpellingFix: false,
      safeForBulkFix: true,
      lesson: buildGrammarLesson('NeuralGEC', 'Grammar', 'Context AI grammar fix'),
    };
    mockSendMessage.mockResolvedValueOnce({
      ok: true,
      data: {
        correctedText: 'We went to the market yesterday.',
        issues: [neuralIssue],
      },
    });
    const wasmBytes = readFileSync(
      resolve(process.cwd(), '../../node_modules/harper.js/dist/harper_wasm_bg.wasm'),
    );
    const wasmFetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith('assets/harper.wasm')) {
        return new Response(wasmBytes, {
          status: 200,
          headers: { 'content-type': 'application/wasm' },
        });
      }
      throw new Error(`Unexpected fetch in test: ${url}`);
    });

    try {
      const smartRes = (await handleExtensionRequest(
        {
          type: 'SMART_FIX_CONTEXT',
          text: 'We went to the store yesterday.',
          hostname: 'canvas.instructure.com',
        },
        PAGE_SENDER,
      )) as { usedAI: boolean; result: { fixedText: string; applied: unknown[] } };
      expect(smartRes.usedAI).toBe(true);
      expect(smartRes.result.fixedText).toBe('We went to the market yesterday.');
    } finally {
      wasmFetchSpy.mockRestore();
    }

    await handleExtensionRequest(
      { type: 'UPDATE_SETTINGS', settings: { examSafeMode: true } },
      DASHBOARD_SENDER,
    );
    const afterSmartFix = (await handleExtensionRequest(
      { type: 'GET_EXAM_RECEIPT' },
      DASHBOARD_SENDER,
    )) as {
      receipt: { verdict: string; summary: { generativeRewritesCount: number; externalNetworkBytes: number } };
    };
    expect(afterSmartFix.receipt.summary.externalNetworkBytes).toBe(0);
    expect(afterSmartFix.receipt.summary.generativeRewritesCount).toBe(1);
    expect(afterSmartFix.receipt.verdict).toBe('GENERATIVE_EDITS_RECORDED');

    // 3. Static contract guard: overlay.ts gates advisory AI simplify button on !settings.examSafeMode
    const overlaySrc = readFileSync(resolve(process.cwd(), 'src/content/overlay.ts'), 'utf8');
    expect(overlaySrc).toMatch(/const canSimplify\s*=\s*!settings\.examSafeMode\s*&&/);
  });

  it('GRAM-016: SMART_FIX_CONTEXT (Alt+Shift+A) respects #53 opt-in multilingual packs (es) instead of falling back to English Harper WASM', async () => {
    const esPackJson = readFileSync(resolve(process.cwd(), '../../packages/core/packs/es.json'), 'utf8');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(esPackJson, {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    try {
      await handleExtensionRequest(
        {
          type: 'UPDATE_SETTINGS',
          settings: {
            enabledLanguages: ['es'],
            ai: { provider: 'none', baseUrl: '', apiKey: '', model: '' },
          },
        },
        DASHBOARD_SENDER,
      );

      const res = (await handleExtensionRequest(
        {
          type: 'SMART_FIX_CONTEXT',
          text: 'Hola, necesito informacion rapida y tambien revisa porfavor.',
          hostname: 'correo.ejemplo.es',
        },
        PAGE_SENDER,
      )) as { result: { fixedText: string; applied: Array<{ problemText: string; replacementText: string }> } };

      expect(res.result.applied.length).toBeGreaterThanOrEqual(3);
      expect(res.result.fixedText).toContain('información');
      expect(res.result.fixedText).toContain('también');
      expect(res.result.fixedText).toContain('por favor');
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('#66: enforces admin gate, strips systemOne API key, logs Privacy Firewall UTF-8 bytes, and routes SMART_FIX_CONTEXT via System-1 (skipping System-2 when confident)', async () => {
    await handleExtensionRequest(
      {
        type: 'UPDATE_SETTINGS',
        settings: {
          offlineOnly: false,
          examSafeMode: false,
          ai: { provider: 'chrome_builtin', baseUrl: '', apiKey: '', model: 'gemini-nano' },
          systemOne: {
            provider: 'openrouter_decisions',
            baseUrl: 'https://openrouter.ai/api/v1/decisions',
            apiKey: 'sk-or-secret-s1-key',
            model: 'cloudflare/clef-flash',
            confidenceThreshold: 0.65,
            escalateToSystem2: true,
            escalationThreshold: 0.3,
          },
        },
      },
      DASHBOARD_SENDER,
    );
    await handleExtensionRequest({ type: 'CLEAR_PRIVACY_AUDIT' }, DASHBOARD_SENDER);

    // 1. Content scripts never see systemOne.apiKey or baseUrl and cannot invoke TEST_SYSTEM_ONE_CONNECTION
    const tabState = (await handleExtensionRequest(
      { type: 'GET_CONTENT_STATE' },
      PAGE_SENDER,
    )) as { settings: { systemOne: Record<string, unknown> } };
    expect('apiKey' in tabState.settings.systemOne).toBe(false);
    expect('baseUrl' in tabState.settings.systemOne).toBe(false);
    expect(tabState.settings.systemOne.provider).toBe('openrouter_decisions');

    await expect(
      handleExtensionRequest({ type: 'TEST_SYSTEM_ONE_CONNECTION' }, PAGE_SENDER),
    ).rejects.toThrow(/Unauthorized sender/);

    // 2. SMART_FIX_CONTEXT invokes System-1 (OpenRouter BYOK), applies real-word fix, logs Privacy Firewall, and SKIPS System-2 (needs_system2=0.08 < 0.30)
    const wasmBytes = readFileSync(
      resolve(process.cwd(), '../../node_modules/harper.js/dist/harper_wasm_bg.wasm'),
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith('assets/harper.wasm')) {
        return new Response(wasmBytes, { status: 200, headers: { 'content-type': 'application/wasm' } });
      }
      if (url.includes('openrouter.ai/api/v1/decisions')) {
        return new Response(
          JSON.stringify({
            model: 'cloudflare/clef-flash',
            answers: {
              q_0: { type: 'choice', choice: 'opt_0', probabilities: { keep_original: 0.04, opt_0: 0.96 } },
              needs_system2: { type: 'noul', noul: 0.08 },
            },
            usage: { input_tokens: 95, output_tokens: 0 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    try {
      const smartRes = (await handleExtensionRequest(
        { type: 'SMART_FIX_CONTEXT', text: "I don't thing it will break.", hostname: 'docs.example.com' },
        PAGE_SENDER,
      )) as { usedAI: boolean; usedSystemOne?: boolean; result: { fixedText: string } };

      expect(smartRes.usedAI).toBe(true); // GRAM-018: System-1 adjudication reports AI assistance
      expect(smartRes.usedSystemOne).toBe(true);
      expect(smartRes.result.fixedText).toBe("I don't think it will break.");
      expect(mockSendMessage).not.toHaveBeenCalled(); // System-2 offscreen/cloud was still skipped!

      const auditRes = (await handleExtensionRequest(
        { type: 'GET_PRIVACY_AUDIT' },
        DASHBOARD_SENDER,
      )) as { audit: { totalExternalBytes: number; events: Array<{ action: string; host: string }> } };
      expect(auditRes.audit.totalExternalBytes).toBeGreaterThan(0);
      expect(auditRes.audit.events[0]?.action).toBe('cloud_ai');
      expect(auditRes.audit.events[0]?.host).toBe('openrouter.ai');
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('GRAM-017: UPDATE_SETTINGS shallow-merges partial systemOne patches (preserving apiKey/fields) and btn-test-s1 saves & requests origin permission before testing', async () => {
    await handleExtensionRequest(
      {
        type: 'UPDATE_SETTINGS',
        settings: {
          systemOne: {
            provider: 'openrouter_decisions',
            baseUrl: 'https://openrouter.ai/api/v1/decisions',
            apiKey: 'sk-or-preserve-me',
            model: 'cloudflare/clef-flash',
            confidenceThreshold: 0.65,
            escalateToSystem2: true,
            escalationThreshold: 0.3,
          },
        },
      },
      DASHBOARD_SENDER,
    );

    // Partial systemOne update (e.g. slider threshold tweak) must NOT wipe apiKey, provider, baseUrl, or model
    const updated = (await handleExtensionRequest(
      {
        type: 'UPDATE_SETTINGS',
        settings: {
          systemOne: { confidenceThreshold: 0.72 },
        },
      },
      DASHBOARD_SENDER,
    )) as {
      settings: {
        systemOne: {
          provider: string;
          baseUrl: string;
          apiKey: string;
          model: string;
          confidenceThreshold: number;
          escalationThreshold: number;
          escalateToSystem2: boolean;
        };
      };
    };

    expect(updated.settings.systemOne.provider).toBe('openrouter_decisions');
    expect(updated.settings.systemOne.baseUrl).toBe('https://openrouter.ai/api/v1/decisions');
    expect(updated.settings.systemOne.apiKey).toBe('sk-or-preserve-me');
    expect(updated.settings.systemOne.model).toBe('cloudflare/clef-flash');
    expect(updated.settings.systemOne.confidenceThreshold).toBe(0.72);
    expect(updated.settings.systemOne.escalationThreshold).toBe(0.3);
    expect(updated.settings.systemOne.escalateToSystem2).toBe(true);

    // Static contract guard: btn-test-s1 persists form inputs and requests origin permission before TEST_SYSTEM_ONE_CONNECTION
    const dashSrc = readFileSync(resolve(process.cwd(), 'src/dashboard/index.ts'), 'utf8');
    const testBtnStart = dashSrc.indexOf("el<HTMLButtonElement>('btn-test-s1')");
    const testBtnEnd = dashSrc.indexOf("el<HTMLSelectElement>('local-model-select')", testBtnStart);
    expect(testBtnStart).toBeGreaterThan(-1);
    expect(testBtnEnd).toBeGreaterThan(testBtnStart);
    const testBtnSlice = dashSrc.slice(testBtnStart, testBtnEnd);
    expect(testBtnSlice).toContain('readSystemOneForm()');
    expect(testBtnSlice).toContain('ensureCustomOriginPermission');
    expect(testBtnSlice).toContain("type: 'UPDATE_SETTINGS'");
    expect(testBtnSlice).toContain("type: 'TEST_SYSTEM_ONE_CONNECTION'");
    expect(testBtnSlice.indexOf("type: 'UPDATE_SETTINGS'")).toBeLessThan(
      testBtnSlice.indexOf("type: 'TEST_SYSTEM_ONE_CONNECTION'"),
    );
  });

  it('#68: ANALYZE_CONTEXT_AI pause-checking routes through Ollama-free llama.cpp logprobs System-1 first, skips System-2 when confident, escalates when uncertain, and respects Exam-Safe Lock', async () => {
    const wasmBytes = readFileSync(
      resolve(process.cwd(), '../../node_modules/harper.js/dist/harper_wasm_bg.wasm'),
    );

    await handleExtensionRequest(
      {
        type: 'UPDATE_SETTINGS',
        settings: {
          offlineOnly: true,
          examSafeMode: false,
          autoContextAI: true,
          ai: { provider: 'chrome_builtin', baseUrl: '', apiKey: '', model: 'gemini-nano' },
          systemOne: {
            provider: 'llama_cpp_decisions',
            baseUrl: 'http://127.0.0.1:8080/v1/chat/completions',
            apiKey: '',
            model: 'qwen2.5-3b-q4',
            confidenceThreshold: 0.65,
            escalateToSystem2: true,
            escalationThreshold: 0.3,
          },
        },
      },
      DASHBOARD_SENDER,
    );
    await handleExtensionRequest({ type: 'CLEAR_PRIVACY_AUDIT' }, DASHBOARD_SENDER);

    let shouldEscalate = false;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith('assets/harper.wasm')) {
        return new Response(wasmBytes, { status: 200, headers: { 'content-type': 'application/wasm' } });
      }
      if (url.includes('127.0.0.1:8080/v1/chat/completions')) {
        const body = JSON.parse(String(init?.body ?? '{}'));
        const userPrompt = String(body.messages?.[1]?.content ?? '');
        const isNoul = userPrompt.includes('YES or NO');
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: { content: isNoul ? (shouldEscalate ? 'YES' : 'NO') : 'B' },
                logprobs: {
                  content: [
                    {
                      token: isNoul ? (shouldEscalate ? 'YES' : 'NO') : 'B',
                      logprob: -0.05,
                      top_logprobs: isNoul
                        ? shouldEscalate
                          ? [
                              { token: 'YES', logprob: -0.05 },
                              { token: 'NO', logprob: -3.0 },
                            ]
                          : [
                              { token: 'NO', logprob: -0.05 },
                              { token: 'YES', logprob: -3.0 },
                            ]
                        : [
                            { token: 'B', logprob: -0.05 },
                            { token: 'A', logprob: -3.0 },
                          ],
                    },
                  ],
                },
              },
            ],
            usage: { completion_tokens: 1 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    try {
      // 1. Confident sentence: System-1 returns confusion fix and SKIPS System-2 (0 B external WAN)
      mockSendMessage.mockClear();
      const pauseRes = (await handleExtensionRequest(
        {
          type: 'ANALYZE_CONTEXT_AI',
          text: 'Weather this works locally depends on configuration.',
          hostname: 'docs.example.com',
        },
        PAGE_SENDER,
      )) as { issues: Array<{ ruleId: string; suggestions: Array<{ replacementText: string }> }> };

      expect(mockSendMessage).not.toHaveBeenCalled();
      expect(pauseRes.issues.some((i) => i.suggestions[0]?.replacementText === 'Whether')).toBe(true);

      const auditRes = (await handleExtensionRequest(
        { type: 'GET_PRIVACY_AUDIT' },
        DASHBOARD_SENDER,
      )) as { audit: { totalExternalBytes: number; events: Array<{ action: string; host: string }> } };
      expect(auditRes.audit.totalExternalBytes).toBe(0);
      expect(auditRes.audit.events[0]?.action).toBe('local_server_ai');
      expect(auditRes.audit.events[0]?.host).toBe('127.0.0.1');

      // 2. Uncertain sentence (needs_system2 >= 0.30): escalates to System-2 cleanly
      shouldEscalate = true;
      mockSendMessage.mockResolvedValueOnce({
        ok: true,
        data: { correctedText: 'Whether this works locally depends on configuration.', issues: [] },
      });
      await handleExtensionRequest(
        {
          type: 'ANALYZE_CONTEXT_AI',
          text: 'Weather this works locally depends on configuration.',
          hostname: 'docs.example.com',
        },
        PAGE_SENDER,
      );
      expect(mockSendMessage).toHaveBeenCalledTimes(1);

      // 3. Academic Exam-Safe Lock hard-blocks ANALYZE_CONTEXT_AI even when System-1 is configured
      await handleExtensionRequest(
        { type: 'UPDATE_SETTINGS', settings: { examSafeMode: true } },
        DASHBOARD_SENDER,
      );
      mockSendMessage.mockClear();
      const examRes = (await handleExtensionRequest(
        {
          type: 'ANALYZE_CONTEXT_AI',
          text: 'Weather this works locally depends on configuration.',
          hostname: 'canvas.instructure.com',
        },
        PAGE_SENDER,
      )) as { issues: unknown[] };
      expect(examRes.issues).toEqual([]);
      expect(mockSendMessage).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('GRAM-019: exposes isLocalLoopback in GET_CONTENT_STATE and gates overlay & popup UI controls on loopback allowance under offlineOnly', async () => {
    await handleExtensionRequest(
      {
        type: 'UPDATE_SETTINGS',
        settings: {
          offlineOnly: true,
          examSafeMode: false,
          autoContextAI: true,
          ai: { provider: 'llama_cpp', baseUrl: 'http://127.0.0.1:8080/v1', apiKey: '', model: 'local-gguf' },
          systemOne: {
            provider: 'llama_cpp_decisions',
            baseUrl: 'http://127.0.0.1:8080/v1/chat/completions',
            apiKey: '',
            model: 'local-gguf',
            confidenceThreshold: 0.65,
            escalateToSystem2: true,
            escalationThreshold: 0.3,
          },
        },
      },
      DASHBOARD_SENDER,
    );

    const contentState = (await handleExtensionRequest(
      { type: 'GET_CONTENT_STATE' },
      PAGE_SENDER,
    )) as {
      settings: {
        ai: { provider: string; isLocalLoopback: boolean };
        systemOne: { provider: string; isLocalLoopback: boolean };
      };
    };
    expect(contentState.settings.ai.provider).toBe('llama_cpp');
    expect(contentState.settings.ai.isLocalLoopback).toBe(true);
    expect(contentState.settings.systemOne.provider).toBe('llama_cpp_decisions');
    expect(contentState.settings.systemOne.isLocalLoopback).toBe(true);
    expect('baseUrl' in contentState.settings.ai).toBe(false);
    expect('apiKey' in contentState.settings.systemOne).toBe(false);

    // Contract guards: overlay.ts & popup/index.ts honor loopback providers + systemOne under offlineOnly
    const overlaySrc = readFileSync(resolve(process.cwd(), 'src/content/overlay.ts'), 'utf8');
    expect(overlaySrc).toContain('settings.ai.isLocalLoopback');
    expect(overlaySrc).toContain('settings.systemOne?.isLocalLoopback');
    expect(overlaySrc).toContain("settings.ai.provider === 'llama_cpp'");
    expect(overlaySrc).toContain("'llama.cpp'");
    expect(overlaySrc).toContain("'LM Studio'");
    expect(overlaySrc).toContain('if (aiAvailable || systemOneAvailable)');

    const popupSrc = readFileSync(resolve(process.cwd(), 'src/popup/index.ts'), 'utf8');
    expect(popupSrc).toContain('isLocalOnlyAIProvider');
    expect(popupSrc).toContain('isLocalOnlySystemOneProvider');
    expect(popupSrc).toContain("enginePill.textContent = 'LLAMA.CPP'");
    expect(popupSrc).toContain('const canUseAi = aiAllowed || s1Allowed;');
  });

  it('#73: SMART_FIX_CONTEXT runs staged Wheel-of-Fortune Stage 1 deterministic fixes BEFORE sending clean text to System-2 AI', async () => {
    const modelId = 'vikasghodke/quietchip-grammar-coedit-small-onnx';
    localStore['aim_grammar_cached_models_v1'] = [modelId];

    await handleExtensionRequest(
      {
        type: 'UPDATE_SETTINGS',
        settings: {
          offlineOnly: true,
          examSafeMode: false,
          systemOne: {
            provider: 'none',
            baseUrl: '',
            apiKey: '',
            model: '',
            confidenceThreshold: 0.65,
            escalateToSystem2: true,
            escalationThreshold: 0.3,
          },
          ai: {
            provider: 'local_browser',
            baseUrl: '',
            apiKey: '',
            model: modelId,
          },
        },
      },
      DASHBOARD_SENDER,
    );

    const capturedOffscreenTexts: string[] = [];
    mockSendMessage.mockImplementation((async (msg?: { type?: string; text?: string }) => {
      if (msg?.type === 'OFFSCREEN_CORRECT_TEXT') {
        const received = String(msg.text ?? '');
        capturedOffscreenTexts.push(received);
        const target = 'legitimate test';
        const idx = received.indexOf(target);
        const aiIssue: GrammarIssue[] =
          idx >= 0
            ? [
                {
                  id: `NeuralGEC:${idx}:${idx + target.length}`,
                  ruleId: 'NeuralGEC',
                  lintKind: 'Grammar',
                  category: 'grammar',
                  severity: 'warning',
                  span: { start: idx, end: idx + target.length },
                  problemText: target,
                  message: 'Pluralize "test" to match "comparisons".',
                  suggestions: [
                    {
                      kind: 'replace',
                      replacementText: 'legitimate tests',
                      label: 'legitimate tests',
                    },
                  ],
                  safeForSpellingFix: false,
                  safeForBulkFix: true,
                  lesson: buildGrammarLesson('NeuralGEC', 'Grammar', 'Plural agreement.'),
                },
              ]
            : [];
        return {
          ok: true,
          data: {
            correctedText: received.replace('legitimate test', 'legitimate tests'),
            issues: aiIssue,
            status: {
              state: 'ready',
              modelId,
              device: 'wasm',
              progress: 100,
              message: 'Ready',
            },
          },
        };
      }
      return { ok: true, data: {} };
    }) as typeof mockSendMessage);

    const messy = 'Did you run legitimate test and com,parisons before it trned out wel?';
    const res = (await handleExtensionRequest(
      {
        type: 'SMART_FIX_CONTEXT',
        text: messy,
        hostname: 'mail.google.com',
      },
      PAGE_SENDER,
    )) as {
      result: {
        originalText: string;
        fixedText: string;
        summary: string;
        skipped: unknown[];
        applied: Array<{
          originalSpan: { start: number; end: number };
          problemText: string;
          replacementText: string;
        }>;
      };
      usedAI: boolean;
    };

    expect(res.usedAI).toBe(true);
    expect(capturedOffscreenTexts.length).toBe(1);
    // Critical #73 invariant: System-2 AI received CLEAN Stage-1 text (NOT raw "com,parisons" / "trned" / "wel"!)
    expect(capturedOffscreenTexts[0]).toBe(
      'Did you run legitimate test and comparisons before it turned out well?',
    );
    expect(capturedOffscreenTexts[0]).not.toContain('com,parisons');
    expect(capturedOffscreenTexts[0]).not.toContain('trned');

    // GRAM-023: Complete BulkFixResult with non-undefined summary, skipped array, and originalText-coordinate spans
    expect(res.result.summary).toBe('Fixed 4 issues');
    expect(Array.isArray(res.result.skipped)).toBe(true);
    expect(res.result.originalText).toBe(messy);
    expect(res.result.fixedText).toBe(
      'Did you run legitimate tests and comparisons before it turned out well?',
    );
    expect(res.result.applied.length).toBe(4);

    // Verify descending DOM splicing on original `messy` produces exact `fixedText`
    let domText = messy;
    for (const fix of [...res.result.applied].sort(
      (a, b) => b.originalSpan.start - a.originalSpan.start,
    )) {
      expect(domText.slice(fix.originalSpan.start, fix.originalSpan.end)).toBe(fix.problemText);
      domText =
        domText.slice(0, fix.originalSpan.start) +
        fix.replacementText +
        domText.slice(fix.originalSpan.end);
    }
    expect(domText).toBe(res.result.fixedText);
  });

  it('#76: SAVE_PERSONAL_FIX, suggestion #2 boost, and admin-only IMPORT/EXPORT_PERSONAL_PROFILE work end-to-end', async () => {
    // 1. Save a custom personal typo fix from a page tab
    const saved = (await handleExtensionRequest(
      {
        type: 'SAVE_PERSONAL_FIX',
        problemText: 'florb',
        replacementText: 'quarterly',
        suggestedTop: 'floor',
        contextSnippet: 'review the florb report',
      },
      PAGE_SENDER,
    )) as { settings: { personalReplacements: Record<string, string>; missLog: unknown[] } };
    expect(saved.settings.personalReplacements.florb).toBe('quarterly');
    expect(saved.settings.missLog.length).toBe(1);

    // 2. Picking suggestion #2 automatically boosts its personal weight
    await handleExtensionRequest(
      {
        type: 'RECORD_SINGLE_FIX',
        issue: {
          id: 'SpellCheck:10:13',
          ruleId: 'SpellCheck',
          lintKind: 'Spelling',
          category: 'spelling',
          severity: 'error',
          span: { start: 10, end: 13 },
          problemText: 'wrd',
          message: 'Possible spelling mistake.',
          suggestions: [
            { kind: 'replace', replacementText: 'ward', label: 'ward' },
            { kind: 'replace', replacementText: 'word', label: 'word' },
          ],
          safeForSpellingFix: true,
          safeForBulkFix: true,
          lesson: buildGrammarLesson('SpellCheck', 'Spelling', 'Spelling'),
        },
        replacementText: 'word',
        sourceText: 'Check the wrd count now.',
        hostname: 'example.com',
        suggestionIndex: 1,
      },
      PAGE_SENDER,
    );

    // 3. Untrusted webpage sender MUST be blocked from IMPORT/EXPORT_PERSONAL_PROFILE
    await expect(
      handleExtensionRequest({ type: 'EXPORT_PERSONAL_PROFILE' }, PAGE_SENDER),
    ).rejects.toThrow(/Unauthorized sender/i);
    await expect(
      handleExtensionRequest(
        { type: 'IMPORT_PERSONAL_PROFILE', json: '{"version":1}' },
        PAGE_SENDER,
      ),
    ).rejects.toThrow(/Unauthorized sender/i);

    // 4. Privileged dashboard sender can export & import safely
    const exported = (await handleExtensionRequest(
      { type: 'EXPORT_PERSONAL_PROFILE' },
      DASHBOARD_SENDER,
    )) as {
      profile: {
        version: number;
        personalReplacements: Record<string, string>;
        suggestionBoosts: Record<string, Record<string, number>>;
      };
    };
    expect(exported.profile.version).toBe(1);
    expect(exported.profile.personalReplacements.florb).toBe('quarterly');
    expect(exported.profile.suggestionBoosts.wrd?.word).toBe(1);

    const imported = (await handleExtensionRequest(
      {
        type: 'IMPORT_PERSONAL_PROFILE',
        json: JSON.stringify({
          version: 1,
          personalDictionary: ['mycustomterm'],
          personalReplacements: { zzzfix: 'resolved' },
        }),
      },
      DASHBOARD_SENDER,
    )) as { addedWords: number; addedReplacements: number };
    expect(imported.addedWords).toBe(1);
    expect(imported.addedReplacements).toBe(1);

    // 5. LINT_TEXT immediately applies saved personal typo memory
    const linted = (await handleExtensionRequest(
      { type: 'LINT_TEXT', text: 'Check the florb and zzzfix items with mycustomterm.' },
      PAGE_SENDER,
    )) as { issues: GrammarIssue[] };
    expect(
      linted.issues.find((i) => i.problemText === 'florb')?.suggestions[0]?.replacementText,
    ).toBe('quarterly');
    expect(
      linted.issues.find((i) => i.problemText === 'zzzfix')?.suggestions[0]?.replacementText,
    ).toBe('resolved');
    expect(linted.issues.some((i) => i.problemText === 'mycustomterm')).toBe(false);

    // GRAM-026: Unprivileged RECORD_SINGLE_FIX / SAVE_PERSONAL_FIX with __proto__/constructor must NOT pollute Object.prototype
    await handleExtensionRequest(
      {
        type: 'RECORD_SINGLE_FIX',
        issue: {
          id: 'SpellCheck:0:9',
          ruleId: 'SpellCheck',
          lintKind: 'Spelling',
          category: 'spelling',
          severity: 'error',
          span: { start: 0, end: 9 },
          problemText: '__proto__',
          message: 'Hostile payload',
          suggestions: [
            { kind: 'replace', replacementText: 'a', label: 'a' },
            { kind: 'replace', replacementText: 'pollutedSwKey', label: 'pollutedSwKey' },
          ],
          safeForSpellingFix: true,
          safeForBulkFix: true,
          lesson: buildGrammarLesson('SpellCheck', 'Spelling', 'Spelling'),
        },
        replacementText: 'pollutedSwKey',
        sourceText: '__proto__ test',
        hostname: 'evil.example',
        suggestionIndex: 1,
      },
      PAGE_SENDER,
    );
    await handleExtensionRequest(
      {
        type: 'SAVE_PERSONAL_FIX',
        problemText: 'constructor',
        replacementText: 'hacked',
      },
      PAGE_SENDER,
    );
    expect(({} as Record<string, unknown>).pollutedSwKey).toBeUndefined();
    const afterProto = (await handleExtensionRequest(
      { type: 'LINT_TEXT', text: 'The class constructor and toString method work cleanly.' },
      PAGE_SENDER,
    )) as { issues: GrammarIssue[] };
    expect(Array.isArray(afterProto.issues)).toBe(true);
  }, 15_000);

  it('#89 (BUG-02) & #92 (BUG-11): blocks TEST_AI_CONNECTION under Exam-Safe Lock and rejects prototype keys in SET_SITE_REGISTER / SET_SITE_LANGUAGE', async () => {
    await handleExtensionRequest(
      {
        type: 'UPDATE_SETTINGS',
        settings: {
          examSafeMode: true,
          ai: {
            provider: 'llama_cpp',
            baseUrl: 'http://127.0.0.1:8080/v1',
            apiKey: '',
            model: 'local-model',
          },
        },
      },
      DASHBOARD_SENDER,
    );

    await expect(
      handleExtensionRequest({ type: 'TEST_AI_CONNECTION' }, DASHBOARD_SENDER),
    ).rejects.toThrow(/Exam-Safe Lock/i);
    expect(mockSendMessage).not.toHaveBeenCalled();

    // Also reject when provider is local_browser under examSafeMode
    await handleExtensionRequest(
      {
        type: 'UPDATE_SETTINGS',
        settings: {
          examSafeMode: true,
          ai: {
            provider: 'local_browser',
            baseUrl: '',
            apiKey: '',
            model: 'vikasghodke/quietchip-grammar-coedit-small-onnx',
          },
        },
      },
      DASHBOARD_SENDER,
    );
    await expect(
      handleExtensionRequest({ type: 'TEST_AI_CONNECTION' }, DASHBOARD_SENDER),
    ).rejects.toThrow(/Exam-Safe Lock/i);

    // Reject unsafe prototype keys in SET_SITE_REGISTER & SET_SITE_LANGUAGE
    await handleExtensionRequest(
      { type: 'SET_SITE_REGISTER', hostname: 'constructor', register: 'casual' },
      DASHBOARD_SENDER,
    );
    await handleExtensionRequest(
      { type: 'SET_SITE_REGISTER', hostname: 'toString', register: 'technical' },
      DASHBOARD_SENDER,
    );
    await handleExtensionRequest(
      { type: 'SET_SITE_LANGUAGE', hostname: 'constructor', language: 'fr' },
      PAGE_SENDER,
    );
    await handleExtensionRequest(
      { type: 'SET_SITE_LANGUAGE', hostname: 'toString', language: 'de' },
      PAGE_SENDER,
    );

    const state = (await handleExtensionRequest({ type: 'GET_STATE' }, DASHBOARD_SENDER)) as {
      settings: {
        siteRegisters: Record<string, string>;
        siteLanguages: Record<string, string>;
      };
    };
    expect(Object.hasOwn(state.settings.siteRegisters, 'constructor')).toBe(false);
    expect(Object.hasOwn(state.settings.siteRegisters, 'tostring')).toBe(false);
    expect(Object.hasOwn(state.settings.siteLanguages, 'constructor')).toBe(false);
    expect(Object.hasOwn(state.settings.siteLanguages, 'tostring')).toBe(false);
  });

  it('GRAM-034: DISABLE_CURRENT_SITE blocks frame host for cross-origin iframes and parent tab host for about:srcdoc iframes', async () => {
    const crossOriginFrameSender: chrome.runtime.MessageSender = {
      id: 'test-ext-id',
      url: 'https://widget.example.test/composer',
      tab: { id: 77, url: 'https://hostapp.example.test/inbox' } as chrome.tabs.Tab,
    };

    const res1 = (await handleExtensionRequest(
      { type: 'DISABLE_CURRENT_SITE', hostname: 'widget.example.test' },
      crossOriginFrameSender,
    )) as { settings: { blockedDomains: string[] } };
    expect(res1.settings.blockedDomains).toContain('widget.example.test');
    expect(res1.settings.blockedDomains).not.toContain('hostapp.example.test');

    const srcdocFrameSender: chrome.runtime.MessageSender = {
      id: 'test-ext-id',
      url: 'about:srcdoc',
      tab: { id: 78, url: 'https://hostapp.example.test/inbox' } as chrome.tabs.Tab,
    };

    const res2 = (await handleExtensionRequest(
      { type: 'DISABLE_CURRENT_SITE', hostname: 'hostapp.example.test' },
      srcdocFrameSender,
    )) as { settings: { blockedDomains: string[] } };
    expect(res2.settings.blockedDomains).toContain('hostapp.example.test');
  });

  it('#137 (BUG-23): CHECK_FOR_UPDATES is blocked with 0 B WAN during Exam-Safe Mode even when offlineOnly is false', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      await handleExtensionRequest(
        {
          type: 'UPDATE_SETTINGS',
          settings: {
            offlineOnly: false,
            examSafeMode: true,
          },
        },
        DASHBOARD_SENDER,
      );

      const res = (await handleExtensionRequest(
        { type: 'CHECK_FOR_UPDATES' },
        DASHBOARD_SENDER,
      )) as { offlineBlocked?: boolean; updateAvailable?: boolean; message?: string };

      expect(res.offlineBlocked).toBe(true);
      expect(res.updateAvailable).toBe(false);
      expect(res.message).toMatch(/Exam-Safe Mode/i);
      expect(fetchSpy).not.toHaveBeenCalled();

      const receiptRes = (await handleExtensionRequest(
        { type: 'GET_EXAM_RECEIPT' },
        DASHBOARD_SENDER,
      )) as {
        receipt: { summary: { externalNetworkBytes: number } };
      };
      expect(receiptRes.receipt.summary.externalNetworkBytes).toBe(0);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('#128 (Guardrail 1 & 5): triggers 0 profile asset fetches on default Modern US and lazily applies assets/profiles/*.json across LINT_TEXT and SMART_FIX_CONTEXT', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      // 1. Default Modern US -> 0 profile asset fetches (0 KB cold-boot overhead)
      await handleExtensionRequest(
        {
          type: 'LINT_TEXT',
          text: 'We noted the connexion in the manuscript.',
          hostname: 'docs.example.test',
        },
        PAGE_SENDER,
      );
      const profileFetchesDefault = fetchSpy.mock.calls.filter((c) =>
        String(c[0]).includes('assets/profiles/'),
      );
      expect(profileFetchesDefault).toHaveLength(0);

      // 2. Enable siteProfiles override (`era: '19th'`) for gutenberg.org -> lazily fetches `era_19th.json`
      //    and protects "connexion" across BOTH LINT_TEXT and staged SMART_FIX_CONTEXT
      const syntheticEra19Layer = JSON.stringify({
        schemaVersion: 1,
        layerId: 'era_19th',
        layerVersion: '1.0.0',
        axis: 'era',
        bcp47: null,
        era: '19th',
        genre: null,
        title: '19th-Century Prose',
        protectWords: ['connexion', 'waggon'],
        demoteEdits: [],
        suppressRules: [],
        provenance: {
          sources: [{ name: 'Standard Ebooks', license: 'CC0-1.0' }],
          build: {
            repo: 'BrianV1981/aim-grammar-lab',
            script: 'profiles/scripts/build-era-layer.mjs',
            labCommit: '44729bc',
            engineCommit: '4115701',
            thresholds: { minBooks: 25 },
            candidateCount: 10,
            acceptedCount: 2,
            reviewedAt: '2027-01-02',
          },
        },
      });

      fetchSpy.mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('assets/profiles/era_19th.json')) {
          return new Response(syntheticEra19Layer, { status: 200 });
        }
        return new Response('Not found', { status: 404 });
      });

      await handleExtensionRequest(
        {
          type: 'UPDATE_SETTINGS',
          settings: {
            siteProfiles: {
              'gutenberg.org': { era: '19th', genres: [] },
            },
            ai: { ...DEFAULT_SETTINGS.ai, provider: 'none' },
          },
        },
        DASHBOARD_SENDER,
      );

      const lintRes = (await handleExtensionRequest(
        {
          type: 'LINT_TEXT',
          text: 'We shoudl preserve the connexion in this chapter.',
          hostname: 'www.gutenberg.org',
        },
        PAGE_SENDER,
      )) as { issues: GrammarIssue[] };

      expect(
        lintRes.issues.filter((i) => i.problemText.toLowerCase() === 'connexion'),
      ).toHaveLength(0);
      expect(
        lintRes.issues.some((i) => i.problemText.toLowerCase() === 'shoudl'),
      ).toBe(true);

      const smartRes = (await handleExtensionRequest(
        {
          type: 'SMART_FIX_CONTEXT',
          text: 'We shoudl preserve the connexion in this chapter.',
          hostname: 'www.gutenberg.org',
        },
        PAGE_SENDER,
      )) as { result: { fixedText: string } };

      expect(smartRes.result.fixedText).toBe('We should preserve the connexion in this chapter.');

      // 3. Phase I.2 (#129): Switching dialect to Canadian lazily loads shipped dialect_en_ca.json,
      //    protects Canadian vocabulary ("ridings", "parkade"), demotes US "color" out of Fix Safe /
      //    SMART_FIX_CONTEXT, and still fixes genuine typos ("shoudl" -> "should").
      const realCaLayer = readFileSync(
        resolve(process.cwd(), '../../packages/core/profiles/dialect_en_ca.json'),
        'utf8',
      );
      fetchSpy.mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('assets/profiles/dialect_en_ca.json')) {
          return new Response(realCaLayer, { status: 200 });
        }
        return new Response('Not found', { status: 404 });
      });

      await handleExtensionRequest(
        {
          type: 'UPDATE_SETTINGS',
          settings: {
            dialect: 'Canadian',
            siteProfiles: {},
            ai: { ...DEFAULT_SETTINGS.ai, provider: 'none' },
          },
        },
        DASHBOARD_SENDER,
      );

      const caText =
        'Voters in federal ridings parked in the parkade to admire the color while we shoudl fix teh sign.';
      const caLintRes = (await handleExtensionRequest(
        {
          type: 'LINT_TEXT',
          text: caText,
          hostname: 'news.example.ca',
        },
        PAGE_SENDER,
      )) as { issues: GrammarIssue[] };

      expect(
        caLintRes.issues.filter((i) =>
          ['ridings', 'parkade'].includes(i.problemText.toLowerCase()),
        ),
      ).toHaveLength(0);
      const colorIssue = caLintRes.issues.find((i) => i.problemText.toLowerCase() === 'color');
      expect(colorIssue?.safeForBulkFix).toBe(false);
      expect(colorIssue?.safeForSpellingFix).toBe(false);
      expect(colorIssue?.severity).toBe('suggestion');

      const caSmartRes = (await handleExtensionRequest(
        {
          type: 'SMART_FIX_CONTEXT',
          text: caText,
          hostname: 'news.example.ca',
        },
        PAGE_SENDER,
      )) as { result: { fixedText: string } };
      expect(caSmartRes.result.fixedText).toBe(
        'Voters in federal ridings parked in the parkade to admire the color while we should fix the sign.',
      );

      // 4. Phase I.4 (#131): SET_SITE_PROFILE + cartridge profileLayers lazily load genre_dialect_fiction.json
      const realFictionLayer = readFileSync(
        resolve(process.cwd(), '../../packages/core/profiles/genre_dialect_fiction.json'),
        'utf8',
      );
      fetchSpy.mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('assets/profiles/genre_dialect_fiction.json')) {
          return new Response(realFictionLayer, { status: 200 });
        }
        return new Response('Not found', { status: 404 });
      });

      await handleExtensionRequest(
        {
          type: 'UPDATE_SETTINGS',
          settings: {
            dialect: 'American',
            englishEra: 'modern',
            englishGenres: [],
            siteProfiles: {},
          },
        },
        DASHBOARD_SENDER,
      );

      const siteProfRes = (await handleExtensionRequest(
        {
          type: 'SET_SITE_PROFILE',
          hostname: 'archiveofourown.org',
          profile: { era: 'modern', genres: ['dialect_fiction'] },
        },
        DASHBOARD_SENDER,
      )) as { settings: typeof DEFAULT_SETTINGS };
      expect(siteProfRes.settings.siteProfiles['archiveofourown.org']).toEqual({
        era: 'modern',
        genres: ['dialect_fiction'],
      });

      // Prototype-pollution host must be rejected safely
      const protoRes = (await handleExtensionRequest(
        {
          type: 'SET_SITE_PROFILE',
          hostname: '__proto__',
          profile: { era: '18th', genres: ['verse'] },
        },
        DASHBOARD_SENDER,
      )) as { settings: typeof DEFAULT_SETTINGS };
      expect(Object.hasOwn(protoRes.settings.siteProfiles, '__proto__')).toBe(false);

      const ficText = '"Where wuz yer feller?" she asked \'em while we shoudl fix teh draft.';
      const ficSmart = (await handleExtensionRequest(
        {
          type: 'SMART_FIX_CONTEXT',
          text: ficText,
          hostname: 'archiveofourown.org',
        },
        PAGE_SENDER,
      )) as { result: { fixedText: string } };
      expect(ficSmart.result.fixedText).toBe(
        '"Where wuz yer feller?" she asked \'em while we should fix the draft.',
      );
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('#132 (Phase I.4b): isolates per-site dialect overrides across concurrent en-US and en-GB tabs via AimLinterDialectPool with zero WASM resets', async () => {
    const wasmBytes = readFileSync(
      resolve(process.cwd(), '../../node_modules/harper.js/dist/harper_wasm_bg.wasm'),
    );
    const realGbLayer = readFileSync(
      resolve(process.cwd(), '../../packages/core/profiles/dialect_en_gb.json'),
      'utf8',
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('assets/harper.wasm')) {
        return new Response(wasmBytes, {
          status: 200,
          headers: { 'content-type': 'application/wasm' },
        });
      }
      if (url.endsWith('assets/profiles/dialect_en_gb.json')) {
        return new Response(realGbLayer, { status: 200 });
      }
      return new Response('Not found', { status: 404 });
    });

    try {
      await handleExtensionRequest(
        {
          type: 'UPDATE_SETTINGS',
          settings: {
            dialect: 'American',
            englishEra: 'modern',
            englishGenres: [],
            siteProfiles: {},
            ai: { ...DEFAULT_SETTINGS.ai, provider: 'none' },
            systemOne: { ...DEFAULT_SETTINGS.systemOne, provider: 'none' },
          },
        },
        DASHBOARD_SENDER,
      );

      // Pin bbc.co.uk to British (en-GB) while keeping global default on American (en-US)
      const pinRes = (await handleExtensionRequest(
        {
          type: 'SET_SITE_PROFILE',
          hostname: 'www.bbc.co.uk',
          profile: { dialect: 'British', era: 'modern', genres: [] },
        },
        DASHBOARD_SENDER,
      )) as { settings: typeof DEFAULT_SETTINGS };
      expect(pinRes.settings.siteProfiles['bbc.co.uk']).toEqual({
        dialect: 'British',
        era: 'modern',
        genres: [],
      });

      const sharedDraft =
        'Pedestrians on the kerb admired the color while we shoudl fix teh headline.';

      // Tab A: gmail.com uses global American (en-US) -> "color" is clean (0 issues)
      const usTab1 = (await handleExtensionRequest(
        { type: 'LINT_TEXT', text: sharedDraft, hostname: 'mail.google.com' },
        PAGE_SENDER,
      )) as { issues: GrammarIssue[] };
      expect(usTab1.issues.filter((i) => i.problemText.toLowerCase() === 'color')).toHaveLength(0);

      // Tab B: bbc.co.uk uses per-site British (en-GB) -> "kerb" protected, US "color" Tutor-demoted
      const ukTab1 = (await handleExtensionRequest(
        { type: 'LINT_TEXT', text: sharedDraft, hostname: 'www.bbc.co.uk' },
        PAGE_SENDER,
      )) as { issues: GrammarIssue[] };
      expect(ukTab1.issues.filter((i) => i.problemText.toLowerCase() === 'kerb')).toHaveLength(0);
      const ukColor = ukTab1.issues.find((i) => i.problemText.toLowerCase() === 'color');
      expect(ukColor?.safeForBulkFix).toBe(false);
      expect(ukColor?.safeForSpellingFix).toBe(false);
      expect(ukColor?.severity).toBe('suggestion');

      const poolBeforePingPong = getLinterPoolStats();
      expect(poolBeforePingPong.activeDialects).toContain('American');
      expect(poolBeforePingPong.activeDialects).toContain('British');

      // Ping-pong back to Tab A (en-US) and Tab B (en-GB): pool hits increment with 0 evictions
      const usSmart = (await handleExtensionRequest(
        { type: 'SMART_FIX_CONTEXT', text: sharedDraft, hostname: 'mail.google.com' },
        PAGE_SENDER,
      )) as { result: { fixedText: string } };
      const ukSmart = (await handleExtensionRequest(
        { type: 'SMART_FIX_CONTEXT', text: sharedDraft, hostname: 'www.bbc.co.uk' },
        PAGE_SENDER,
      )) as { result: { fixedText: string } };

      expect(usSmart.result.fixedText).toBe(
        'Pedestrians on the kerb admired the color while we should fix the headline.',
      );
      expect(ukSmart.result.fixedText).toBe(
        'Pedestrians on the kerb admired the color while we should fix the headline.',
      );

      const poolAfterPingPong = getLinterPoolStats();
      expect(poolAfterPingPong.hits).toBeGreaterThanOrEqual(poolBeforePingPong.hits + 2);
      expect(poolAfterPingPong.evictions).toBe(poolBeforePingPong.evictions);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
