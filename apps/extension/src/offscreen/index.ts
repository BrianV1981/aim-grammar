import { env, pipeline } from '@huggingface/transformers';
import {
  diffCorrectedTextToIssues,
  getLocalBrowserModelSpec,
  splitIntoSentences,
  type GrammarIssue,
  type LocalModelStatus,
} from '@aim-grammar/core';

// Configure Transformers.js strictly for local Chrome MV3 CSP compliance
env.allowLocalModels = false;
env.useBrowserCache = true;
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL('assets/ort/');
  // Single-threaded WASM avoids COOP/COEP SharedArrayBuffer blocks in MV3 while keeping SIMD + WebGPU
  env.backends.onnx.wasm.numThreads = 1;
}

type Text2TextRunner = (
  input: string,
  options?: Record<string, unknown>,
) => Promise<Array<{ generated_text?: string }>>;

let loadedModelId = '';
let loadedPipeline: Text2TextRunner | null = null;
let loadingPromise: Promise<Text2TextRunner> | null = null;

let currentStatus: LocalModelStatus = {
  state: 'idle',
  modelId: 'Xenova/t5-base-grammar-correction',
  device: 'unknown',
  progress: 0,
  message: 'Not downloaded yet. Click Download & Warm Up or trigger Smart Fix.',
};

function publishStatus(patch: Partial<LocalModelStatus>): void {
  currentStatus = { ...currentStatus, ...patch };
  chrome.runtime
    .sendMessage({ type: 'OFFSCREEN_MODEL_STATUS', status: currentStatus })
    .catch(() => {
      // Background/dashboard may not be listening right now
    });
}

async function detectPreferredDevice(): Promise<'webgpu' | 'wasm'> {
  try {
    const nav = navigator as Navigator & {
      gpu?: { requestAdapter?: () => Promise<unknown | null> };
    };
    if (nav.gpu && typeof nav.gpu.requestAdapter === 'function') {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return 'webgpu';
    }
  } catch {
    // WebGPU unavailable; fall back cleanly to SIMD WASM
  }
  return 'wasm';
}

async function ensurePipeline(modelId: string): Promise<Text2TextRunner> {
  if (loadedPipeline && loadedModelId === modelId) {
    return loadedPipeline;
  }

  if (loadingPromise && currentStatus.modelId === modelId) {
    return loadingPromise;
  }

  const targetModel = getLocalBrowserModelSpec(modelId).id;
  loadedPipeline = null;
  loadedModelId = '';

  loadingPromise = (async () => {
    const preferredDevice = await detectPreferredDevice();
    publishStatus({
      state: 'downloading',
      modelId: targetModel,
      device: preferredDevice,
      progress: 0,
      message: `Loading ${targetModel} on ${preferredDevice.toUpperCase()}…`,
    });

    const onProgress = (info: { status?: string; progress?: number; file?: string }) => {
      if (typeof info.progress === 'number') {
        const pct = Math.max(0, Math.min(100, Math.round(info.progress)));
        publishStatus({
          state: pct >= 99 ? 'loading' : 'downloading',
          progress: pct,
          message:
            pct >= 99
              ? `Initializing ${targetModel} (${preferredDevice.toUpperCase()})…`
              : `Downloading ${info.file || 'model weights'}: ${pct}%`,
        });
      }
    };

    const tryLoad = async (device: 'webgpu' | 'wasm'): Promise<Text2TextRunner> => {
      const runner = (await pipeline('text2text-generation', targetModel, {
        device,
        dtype: 'q8',
        progress_callback: onProgress,
      })) as unknown as Text2TextRunner;
      return runner;
    };

    try {
      let runner: Text2TextRunner;
      let activeDevice = preferredDevice;
      try {
        runner = await tryLoad(preferredDevice);
      } catch (firstErr) {
        if (preferredDevice === 'webgpu') {
          activeDevice = 'wasm';
          publishStatus({
            state: 'loading',
            device: 'wasm',
            message: 'WebGPU unavailable for this model; falling back to local WASM CPU…',
          });
          runner = await tryLoad('wasm');
        } else {
          throw firstErr;
        }
      }

      loadedPipeline = runner;
      loadedModelId = targetModel;
      publishStatus({
        state: 'ready',
        modelId: targetModel,
        device: activeDevice,
        progress: 100,
        message: `Ready on ${activeDevice.toUpperCase()} (cached locally in browser)`,
      });
      return runner;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      publishStatus({
        state: 'error',
        progress: 0,
        message: `Failed to load model: ${msg}`,
      });
      throw err;
    } finally {
      loadingPromise = null;
    }
  })();

  return loadingPromise;
}

async function runNeuralCorrection(
  text: string,
  modelId: string,
  mode: 'grammar' | 'simplify',
): Promise<{ correctedText: string; issues: GrammarIssue[]; status: LocalModelStatus }> {
  const spec = getLocalBrowserModelSpec(modelId);
  const runner = await ensurePipeline(spec.id);
  const prefix = mode === 'simplify' ? spec.simplifyPrefix : spec.grammarPrefix;

  const chunks = splitIntoSentences(text);
  if (chunks.length === 0) {
    return { correctedText: text, issues: [], status: currentStatus };
  }

  const allIssues: GrammarIssue[] = [];
  let rebuilt = text;
  const replacements: Array<{ start: number; end: number; fixed: string }> = [];

  for (const chunk of chunks) {
    if (chunk.text.length < 4) continue;
    const prompt = `${prefix}${chunk.text}`;
    const out = await runner(prompt, {
      max_new_tokens: Math.min(256, Math.max(48, Math.ceil(chunk.text.length * 0.6) + 32)),
      do_sample: false,
      num_beams: 2,
    });

    const generated = out?.[0]?.generated_text?.trim();
    if (!generated || generated === chunk.text) continue;

    replacements.push({ start: chunk.start, end: chunk.end, fixed: generated });
    const chunkIssues = diffCorrectedTextToIssues(chunk.text, generated, {
      baseOffset: chunk.start,
      ruleId: 'NeuralGEC',
      engineLabel: `Local Neural (${currentStatus.device.toUpperCase()})`,
    });
    allIssues.push(...chunkIssues);
  }

  // Apply replacements back-to-front to return full corrected text as well
  for (let i = replacements.length - 1; i >= 0; i--) {
    const r = replacements[i];
    rebuilt = rebuilt.slice(0, r.start) + r.fixed + rebuilt.slice(r.end);
  }

  return { correctedText: rebuilt, issues: allIssues, status: currentStatus };
}

interface OffscreenMessage {
  target?: string;
  type: 'OFFSCREEN_PRELOAD' | 'OFFSCREEN_GET_STATUS' | 'OFFSCREEN_CORRECT_TEXT';
  modelId?: string;
  text?: string;
  mode?: 'grammar' | 'simplify';
}

chrome.runtime.onMessage.addListener(
  (
    msg: OffscreenMessage,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (res: unknown) => void,
  ) => {
    if (msg?.target !== 'offscreen') return false;

    if (msg.type === 'OFFSCREEN_GET_STATUS') {
      sendResponse({ ok: true, data: currentStatus });
      return false;
    }

    if (msg.type === 'OFFSCREEN_PRELOAD') {
      ensurePipeline(msg.modelId || currentStatus.modelId)
        .then(() => sendResponse({ ok: true, data: currentStatus }))
        .catch((err) =>
          sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
        );
      return true;
    }

    if (msg.type === 'OFFSCREEN_CORRECT_TEXT') {
      runNeuralCorrection(
        msg.text || '',
        msg.modelId || currentStatus.modelId,
        msg.mode || 'grammar',
      )
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err) =>
          sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
        );
      return true;
    }

    return false;
  },
);
