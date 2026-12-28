// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

// Stub minimal chrome runtime surface before importing offscreen helpers in Node
(globalThis as Record<string, unknown>).chrome = {
  runtime: {
    getURL: (p: string) => `chrome-extension://test/${p}`,
    sendMessage: vi.fn().mockResolvedValue(undefined),
    onMessage: { addListener: vi.fn() },
  },
};

const { isHardwareWebGpuAdapter, stripCausalPreamble } = await import('../src/offscreen/index.js');

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');

describe('Phase G (#51): Zero-Ollama In-Browser Neural Benchmarks & Offscreen Hardening', () => {
  it('rejects software WebGPU adapters (SwiftShader/llvmpipe/WARP/fallback) and accepts real hardware GPUs', () => {
    expect(isHardwareWebGpuAdapter(null)).toBe(false);
    expect(isHardwareWebGpuAdapter({ isFallbackAdapter: true })).toBe(false);
    expect(
      isHardwareWebGpuAdapter({
        info: { vendor: 'google', architecture: 'swiftshader', device: '', description: '' },
      }),
    ).toBe(false);
    expect(
      isHardwareWebGpuAdapter({
        info: { vendor: 'mesa', architecture: 'llvmpipe', description: 'llvmpipe (LLVM 17)' },
      }),
    ).toBe(false);
    expect(
      isHardwareWebGpuAdapter({
        info: { vendor: 'microsoft', description: 'Microsoft Basic Render Driver' },
      }),
    ).toBe(false);

    expect(
      isHardwareWebGpuAdapter({
        isFallbackAdapter: false,
        info: { vendor: 'nvidia', architecture: 'ampere', description: 'NVIDIA RTX 4070' },
      }),
    ).toBe(true);
    expect(
      isHardwareWebGpuAdapter({
        isFallbackAdapter: false,
        info: { vendor: 'apple', architecture: 'common-3', description: 'Apple M3' },
      }),
    ).toBe(true);
  });

  it('strips chatty causal SLM preambles without mangling valid text', () => {
    expect(stripCausalPreamble('Corrected sentence: "We met in the morning."')).toBe(
      'We met in the morning.',
    );
    expect(stripCausalPreamble("Here's the corrected text: There are many bugs.")).toBe(
      'There are many bugs.',
    );
    expect(stripCausalPreamble('The corrected version is: We met in the morning.')).toBe(
      'We met in the morning.',
    );
    expect(stripCausalPreamble('A: The cause was an asteroid.')).toBe(
      'The cause was an asteroid.',
    );
    expect(stripCausalPreamble('Already clean prose.')).toBe('Already clean prose.');
  });

  it('persists verified Zero-Ollama in-browser benchmark results with 0 B post-cache CDP egress and zero host-path leaks', () => {
    const jsonPath = resolve(repoRoot, 'benchmarks/results/inbrowser-ai-results.json');
    expect(existsSync(jsonPath)).toBe(true);

    const rawText = readFileSync(jsonPath, 'utf8');
    expect(rawText).not.toMatch(/\/home\/|C:\\Users\\/i);

    const data = JSON.parse(rawText);
    expect(data.extensionPath).toBe('apps/extension/dist');
    expect(data.tier1ChromeBuiltin).toBeDefined();
    expect(Array.isArray(data.models)).toBe(true);
    expect(data.models.length).toBeGreaterThanOrEqual(3);

    const coedit = data.models.find((m: { modelId: string }) =>
      m.modelId.includes('coedit-small'),
    );
    expect(coedit?.status).toBe('completed');
    expect(coedit?.jflegStride50?.gleu).toBeGreaterThan(50.57); // Beats LanguageTool Cloud Free
    expect(coedit?.postCacheNetworkAudit?.externalBytesSent).toBe(0);
    expect(coedit?.postCacheNetworkAudit?.verdict).toBe('PASS_ZERO_BYTES');

    for (const model of data.models) {
      if (model.status === 'completed') {
        expect(model.postCacheNetworkAudit.externalBytesSent).toBe(0);
        expect(model.postCacheNetworkAudit.externalRequests).toBe(0);
        expect(model.postCacheNetworkAudit.verdict).toBe('PASS_ZERO_BYTES');
      }
    }
  });
});
