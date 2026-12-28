import { env, pipeline } from '@huggingface/transformers';
import {
  diffCorrectedTextToIssues,
  getLocalBrowserModelSpec,
  isDegenerateNeuralOutput,
  maskTechnicalSyntax,
  splitIntoSentences,
  type GrammarIssue,
  type LocalModelStatus,
} from '@aim-grammar/core';

// Configure Transformers.js strictly for local Chrome MV3 CSP compliance
env.allowLocalModels = false;
env.useBrowserCache = true;
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL('assets/ort/');
  env.backends.onnx.wasm.numThreads = 1;
}

interface DisposablePipeline {
  (input: string, options?: Record<string, unknown>): Promise<Array<{ generated_text?: string }>>;
  dispose?: () => Promise<void> | void;
}

let loadedModelId = '';
let loadedPipeline: DisposablePipeline | null = null;
let opQueue: Promise<unknown> = Promise.resolve();

// Bounded LRU cache for sentence-level neural outputs (eliminates re-running untouched sentences)
const MAX_SENTENCE_CACHE = 128;
const MAX_DIRTY_SENTENCES_PER_CALL = 15;
const sentenceCache = new Map<string, string>();

let currentStatus: LocalModelStatus = {
  state: 'idle',
  modelId: 'vikasghodke/quietchip-grammar-coedit-small-onnx',
  device: 'unknown',
  progress: 0,
  message: 'Not downloaded yet. Click Download & Warm Up to cache locally (~90 MB once).',
};

function enqueueOp<T>(fn: () => Promise<T>): Promise<T> {
  const next = opQueue.then(fn, fn);
  opQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function publishStatus(patch: Partial<LocalModelStatus>): void {
  currentStatus = { ...currentStatus, ...patch };
  chrome.runtime
    .sendMessage({ type: 'OFFSCREEN_MODEL_STATUS', status: currentStatus })
    .catch(() => {
      // Background/dashboard may not be listening right now
    });
}

// Quantized INT8 (q8) T5 ONNX merged decoders are built for SIMD WASM; WebGPU EP triggers
// KV-cache repetition loops ("this this this...") on Windows Dawn/D3D12 drivers.
async function detectPreferredDevice(): Promise<'webgpu' | 'wasm'> {
  return 'wasm';
}

async function disposeLoadedPipeline(): Promise<void> {
  if (!loadedPipeline) return;
  const toDispose = loadedPipeline;
  loadedPipeline = null;
  loadedModelId = '';
  try {
    if (typeof toDispose.dispose === 'function') {
      await toDispose.dispose();
    }
  } catch {
    // ignore disposal errors
  }
}

async function ensurePipelineLocked(
  modelId: string,
  offlineOnly: boolean,
): Promise<DisposablePipeline> {
  const targetModel = getLocalBrowserModelSpec(modelId).id;

  // Enforce strict Offline-Only invariant: never contact Hugging Face when offlineOnly is true
  env.allowRemoteModels = !offlineOnly;

  if (loadedPipeline && loadedModelId === targetModel) {
    return loadedPipeline;
  }

  // Properly dispose previous ONNX WebGPU/WASM session to prevent VRAM leaks
  if (loadedPipeline) {
    await disposeLoadedPipeline();
  }

  const preferredDevice = await detectPreferredDevice();
  publishStatus({
    state: 'downloading',
    modelId: targetModel,
    device: preferredDevice,
    progress: 0,
    message: offlineOnly
      ? `Loading cached ${targetModel} offline (${preferredDevice.toUpperCase()})…`
      : `Loading ${targetModel} on ${preferredDevice.toUpperCase()}…`,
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

  const spec = getLocalBrowserModelSpec(modelId);
  const tryLoad = async (device: 'webgpu' | 'wasm'): Promise<DisposablePipeline> => {
    const runner = (await pipeline('text2text-generation', targetModel, {
      device,
      dtype: 'q8',
      progress_callback: onProgress,
    })) as unknown as DisposablePipeline;

    // Built-in 1-sentence sanity self-test to catch runtime/driver decoder corruption immediately
    const smokeInput = "She don't like paywalls.";
    const smokeOut = await runner(`${spec.grammarPrefix}${smokeInput}`, {
      max_new_tokens: 32,
      do_sample: false,
      num_beams: 1,
      repetition_penalty: 1.15,
      no_repeat_ngram_size: 3,
    });
    const smokeText = smokeOut?.[0]?.generated_text?.trim() || '';
    if (isDegenerateNeuralOutput(smokeInput, smokeText)) {
      await runner.dispose?.();
      throw new Error(`Neural runtime produced degenerate output on ${device.toUpperCase()}`);
    }
    return runner;
  };

  try {
    let runner: DisposablePipeline;
    let activeDevice = preferredDevice;
    try {
      runner = await tryLoad(preferredDevice);
    } catch (firstErr) {
      if (preferredDevice === 'webgpu' && !offlineOnly) {
        activeDevice = 'wasm';
        publishStatus({
          state: 'loading',
          device: 'wasm',
          message: 'WebGPU unavailable for this model; falling back to local WASM CPU…',
        });
        runner = await tryLoad('wasm');
      } else if (preferredDevice === 'webgpu' && offlineOnly) {
        activeDevice = 'wasm';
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
    const rawMsg = err instanceof Error ? err.message : String(err);
    const msg = offlineOnly
      ? `Model not cached locally while Offline-Only is active (${rawMsg})`
      : `Failed to load model: ${rawMsg}`;
    publishStatus({
      state: 'error',
      progress: 0,
      message: msg,
    });
    throw new Error(msg);
  }
}

function getCachedSentence(key: string): string | undefined {
  const val = sentenceCache.get(key);
  if (val !== undefined) {
    // Refresh LRU recency
    sentenceCache.delete(key);
    sentenceCache.set(key, val);
  }
  return val;
}

function setCachedSentence(key: string, value: string): void {
  if (sentenceCache.size >= MAX_SENTENCE_CACHE) {
    const oldest = sentenceCache.keys().next().value;
    if (oldest !== undefined) sentenceCache.delete(oldest);
  }
  sentenceCache.set(key, value);
}

async function runNeuralCorrectionLocked(
  text: string,
  modelId: string,
  mode: 'grammar' | 'simplify',
  offlineOnly: boolean,
  syntaxMasking: boolean,
): Promise<{ correctedText: string; issues: GrammarIssue[]; status: LocalModelStatus }> {
  const spec = getLocalBrowserModelSpec(modelId);
  const runner = await ensurePipelineLocked(spec.id, offlineOnly);
  const prefix = mode === 'simplify' ? spec.simplifyPrefix : spec.grammarPrefix;

  const { maskedRanges } = syntaxMasking ? maskTechnicalSyntax(text) : { maskedRanges: [] };
  const chunks = splitIntoSentences(text);
  if (chunks.length === 0) {
    return { correctedText: text, issues: [], status: currentStatus };
  }

  const allIssues: GrammarIssue[] = [];
  let rebuilt = text;
  const replacements: Array<{ start: number; end: number; fixed: string }> = [];
  let dirtyExecuted = 0;

  for (const chunk of chunks) {
    if (chunk.text.length < 4) continue;

    // Skip sentences that are predominantly masked technical syntax (e.g. fenced code blocks)
    const maskedChars = maskedRanges.reduce((acc, r) => {
      const overlapStart = Math.max(chunk.start, r.start);
      const overlapEnd = Math.min(chunk.end, r.end);
      return acc + Math.max(0, overlapEnd - overlapStart);
    }, 0);
    if (maskedChars > chunk.text.length * 0.5) {
      continue;
    }

    const cacheKey = `${spec.id}|${mode}|${chunk.text}`;
    let generated = getCachedSentence(cacheKey);

    if (generated === undefined) {
      if (dirtyExecuted >= MAX_DIRTY_SENTENCES_PER_CALL) {
        continue;
      }
      dirtyExecuted++;
      const prompt = `${prefix}${chunk.text}`;
      const out = await runner(prompt, {
        max_new_tokens: Math.min(256, Math.max(48, Math.ceil(chunk.text.length * 0.6) + 32)),
        do_sample: false,
        num_beams: 1,
        repetition_penalty: 1.15,
        no_repeat_ngram_size: 3,
      });
      const candidate = out?.[0]?.generated_text?.trim() || chunk.text;
      generated = isDegenerateNeuralOutput(chunk.text, candidate) ? chunk.text : candidate;
      setCachedSentence(cacheKey, generated);
    }

    if (!generated || generated === chunk.text) continue;

    replacements.push({ start: chunk.start, end: chunk.end, fixed: generated });
    const chunkIssues = diffCorrectedTextToIssues(chunk.text, generated, {
      baseOffset: chunk.start,
      ruleId: 'NeuralGEC',
      engineLabel: `Local Neural (${currentStatus.device.toUpperCase()})`,
    });
    allIssues.push(...chunkIssues);
  }

  for (let i = replacements.length - 1; i >= 0; i--) {
    const r = replacements[i];
    rebuilt = rebuilt.slice(0, r.start) + r.fixed + rebuilt.slice(r.end);
  }

  return { correctedText: rebuilt, issues: allIssues, status: currentStatus };
}

interface OffscreenMessage {
  target?: string;
  type:
    | 'OFFSCREEN_PRELOAD'
    | 'OFFSCREEN_GET_STATUS'
    | 'OFFSCREEN_CORRECT_TEXT'
    | 'OFFSCREEN_DISPOSE';
  modelId?: string;
  text?: string;
  mode?: 'grammar' | 'simplify';
  offlineOnly?: boolean;
  syntaxMasking?: boolean;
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

    if (msg.type === 'OFFSCREEN_DISPOSE') {
      enqueueOp(async () => {
        await disposeLoadedPipeline();
        sentenceCache.clear();
        return { disposed: true };
      })
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err) =>
          sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
        );
      return true;
    }

    if (msg.type === 'OFFSCREEN_PRELOAD') {
      enqueueOp(async () => {
        await ensurePipelineLocked(msg.modelId || currentStatus.modelId, Boolean(msg.offlineOnly));
        return currentStatus;
      })
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err) =>
          sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
        );
      return true;
    }

    if (msg.type === 'OFFSCREEN_CORRECT_TEXT') {
      enqueueOp(() =>
        runNeuralCorrectionLocked(
          msg.text || '',
          msg.modelId || currentStatus.modelId,
          msg.mode || 'grammar',
          Boolean(msg.offlineOnly),
          msg.syntaxMasking ?? true,
        ),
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
