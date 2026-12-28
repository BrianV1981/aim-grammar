import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getChromeBuiltinStatus,
  runChromeBuiltinProofread,
  runChromeBuiltinRewrite,
} from '../src/offscreen/chromeBuiltin.js';

describe('Chrome Built-In AI (Gemini Nano) adapter', () => {
  afterEach(() => {
    const g = globalThis as Record<string, unknown>;
    delete g.Proofreader;
    delete g.Rewriter;
    delete g.LanguageModel;
    delete g.ai;
  });

  it('reports unavailable gracefully on unsupported browsers', async () => {
    const status = await getChromeBuiltinStatus();
    expect(status.available).toBe(false);
    expect(status.availability).toBe('unavailable');
  });

  it('uses Proofreader & Rewriter when available and blocks downloadable models under offlineOnly', async () => {
    const g = globalThis as Record<string, unknown>;
    const destroySpy = vi.fn();
    g.Proofreader = {
      availability: vi.fn(async () => 'available'),
      create: vi.fn(async () => ({
        proofread: vi.fn(async () => ({ corrected: "She doesn't like paywalls." })),
        destroy: destroySpy,
      })),
    };
    g.Rewriter = {
      availability: vi.fn(async () => 'downloadable'),
      create: vi.fn(async () => ({
        rewrite: vi.fn(async () => 'Formal output.'),
        destroy: vi.fn(),
      })),
    };

    const status = await getChromeBuiltinStatus();
    expect(status.available).toBe(true);
    expect(status.apis.proofreader).toBe('available');
    expect(status.apis.rewriter).toBe('downloadable');

    const proof = await runChromeBuiltinProofread("She don't like paywalls.", true);
    expect(proof).toBe("She doesn't like paywalls.");
    expect(destroySpy).toHaveBeenCalled();

    // Must refuse triggering Chrome download while offlineOnly is true
    await expect(runChromeBuiltinRewrite('hey there', 'formal', true)).rejects.toThrow(
      /Offline-Only/,
    );
  });
});
