import { describe, expect, it } from 'vitest';
import {
  LOCAL_BROWSER_MODELS,
  getDefaultProviderConfig,
  getEngineCapabilities,
  getLocalBrowserModelSpec,
  mergeSettings,
} from '../src/index.js';

describe('Phase C: Chrome Built-In AI (Gemini Nano) & WebGPU Causal SLMs', () => {
  it('#20: registers chrome_builtin provider with full on-device capabilities', () => {
    const cfg = getDefaultProviderConfig('chrome_builtin');
    expect(cfg.provider).toBe('chrome_builtin');
    expect(cfg.model).toBe('gemini-nano');
    expect(getEngineCapabilities(cfg)).toEqual({
      grammar: true,
      simplify: true,
      toneRewrite: true,
      explain: true,
    });

    const merged = mergeSettings({ ai: cfg });
    expect(merged.ai.provider).toBe('chrome_builtin');
  });

  it('#21: registers SmolLM2-360M and Qwen2.5-0.5B causal SLMs with full offline tone & tutor capabilities', () => {
    const smol = getLocalBrowserModelSpec('onnx-community/SmolLM2-360M-Instruct-ONNX');
    expect(smol.pipelineTask).toBe('text-generation');
    expect(smol.supportsToneRewrite).toBe(true);
    expect(smol.supportsExplain).toBe(true);

    const qwen = getLocalBrowserModelSpec('onnx-community/Qwen2.5-0.5B-Instruct-ONNX');
    expect(qwen.pipelineTask).toBe('text-generation');
    expect(
      getEngineCapabilities({
        provider: 'local_browser',
        baseUrl: '',
        apiKey: '',
        model: qwen.id,
      }),
    ).toEqual({
      grammar: true,
      simplify: true,
      toneRewrite: true,
      explain: true,
    });

    // Legacy T5 models remain honest about not supporting tone rewrites
    expect(LOCAL_BROWSER_MODELS['vikasghodke/quietchip-grammar-coedit-small-onnx'].supportsToneRewrite).toBe(false);
  });
});
