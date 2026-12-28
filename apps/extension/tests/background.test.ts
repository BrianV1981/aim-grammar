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

const { handleExtensionRequest } = await import('../src/background/index.js');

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
});
