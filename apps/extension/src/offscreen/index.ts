import { env, pipeline } from '@huggingface/transformers';
import {
  PRESET_INSTRUCTIONS,
  applyMinimalEditGuard,
  diffCorrectedTextToIssues,
  formatVoiceDnaConstraint,
  getLocalBrowserModelSpec,
  isDegenerateNeuralOutput,
  maskTechnicalSyntax,
  splitIntoSentences,
  type GrammarIssue,
  type LocalModelStatus,
  type RewritePreset,
  type TutorExplanationResult,
  type VoiceDnaProfile,
} from '@aim-grammar/core';
import {
  getChromeBuiltinStatus,
  runChromeBuiltinExplain,
  runChromeBuiltinProofread,
  runChromeBuiltinRewrite,
} from './chromeBuiltin.js';

// Configure Transformers.js strictly for local Chrome MV3 CSP compliance
env.allowLocalModels = false;
env.useBrowserCache = true;
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL('assets/ort/');
  env.backends.onnx.wasm.numThreads = 1;
}

interface DisposablePipeline {
  (
    input: string | Array<{ role: string; content: string }>,
    options?: Record<string, unknown>,
  ): Promise<
    Array<{
      generated_text?: string | Array<{ role?: string; content?: string }>;
    }>
  >;
  dispose?: () => Promise<void> | void;
}

let loadedModelId = '';
let loadedTask: 'text2text-generation' | 'text-generation' = 'text2text-generation';
let loadedPipeline: DisposablePipeline | null = null;
let opQueue: Promise<unknown> = Promise.resolve();

const MAX_SENTENCE_CACHE = 128;
const MAX_DIRTY_SENTENCES_PER_CALL = 15;
const sentenceCache = new Map<string, string>();

let currentStatus: LocalModelStatus = {
  state: 'idle',
  modelId: 'vikasghodke/quietchip-grammar-coedit-small-onnx',
  device: 'unknown',
  progress: 0,
  message: 'Not downloaded yet. Click Download & Cache Model to cache locally (~90 MB once).',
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
    .catch(() => {});
}

const SOFTWARE_WEBGPU_RE = /(swiftshader|llvmpipe|softpipe|basic render|microsoft basic|warp)/i;

interface GpuAdapterLike {
  isFallbackAdapter?: boolean;
  info?: {
    vendor?: string;
    architecture?: string;
    device?: string;
    description?: string;
  };
}

export function isHardwareWebGpuAdapter(adapter: GpuAdapterLike | null | undefined): boolean {
  if (!adapter) return false;
  if (adapter.isFallbackAdapter) return false;
  const meta = [
    adapter.info?.vendor,
    adapter.info?.architecture,
    adapter.info?.device,
    adapter.info?.description,
  ]
    .filter(Boolean)
    .join(' ');
  if (meta && SOFTWARE_WEBGPU_RE.test(meta)) {
    return false;
  }
  return true;
}

async function hasWebGpuAdapter(): Promise<boolean> {
  try {
    const nav = navigator as Navigator & {
      gpu?: { requestAdapter?: () => Promise<GpuAdapterLike | null> };
    };
    if (nav.gpu && typeof nav.gpu.requestAdapter === 'function') {
      const adapter = await nav.gpu.requestAdapter();
      return isHardwareWebGpuAdapter(adapter);
    }
  } catch {
    // WebGPU unavailable
  }
  return false;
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

function extractAssistantText(
  rawOut: Array<{ generated_text?: string | Array<{ role?: string; content?: string }> }>,
): string {
  const first = rawOut?.[0]?.generated_text;
  if (typeof first === 'string') return first.trim();
  if (Array.isArray(first)) {
    const last = first[first.length - 1];
    return String(last?.content ?? '').trim();
  }
  return '';
}

const CAUSAL_PREAMBLE_RE =
  /^(?:(?:here(?:'s| is)\s+)?(?:the\s+)?(?:corrected|revised|fixed|updated)\s+(?:sentence|text|version)(?:\s+is)?|corrected|revised|answer|output|a)\s*:\s*/i;

export function stripCausalPreamble(raw: string): string {
  return raw
    .trim()
    .replace(CAUSAL_PREAMBLE_RE, '')
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .trim();
}

async function runCausalPrompt(
  runner: DisposablePipeline,
  systemPrompt: string,
  userPrompt: string,
  maxNewTokens: number,
): Promise<string> {
  const out = await runner(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    {
      max_new_tokens: maxNewTokens,
      do_sample: false,
      repetition_penalty: 1.12,
    },
  );
  return stripCausalPreamble(extractAssistantText(out));
}

async function ensurePipelineLocked(
  modelId: string,
  offlineOnly: boolean,
): Promise<DisposablePipeline> {
  const spec = getLocalBrowserModelSpec(modelId);
  const targetModel = spec.id;

  env.allowRemoteModels = !offlineOnly;

  if (loadedPipeline && loadedModelId === targetModel) {
    return loadedPipeline;
  }

  if (loadedPipeline) {
    await disposeLoadedPipeline();
  }

  // Quantized q8 T5 seq2seq models run on SIMD WASM (avoids Dawn WebGPU INT8 T5 KV-cache bug);
  // Modern causal SLMs (SmolLM2 / Qwen2.5) prefer WebGPU q4f16 with automatic WASM fallback.
  const preferredDevice: 'webgpu' | 'wasm' =
    spec.pipelineTask === 'text-generation' && (await hasWebGpuAdapter()) ? 'webgpu' : 'wasm';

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

  const tryLoad = async (device: 'webgpu' | 'wasm'): Promise<DisposablePipeline> => {
    // Sub-400M causal SLMs (SmolLM2-360M) collapse instruction-following under 4-bit WASM
    // quantization; pin them to q8 on WASM while keeping q4f16 on hardware WebGPU.
    const dtype =
      spec.pipelineTask === 'text-generation'
        ? device === 'webgpu'
          ? 'q4f16'
          : targetModel.includes('SmolLM2-360M')
            ? 'q8'
            : 'q4'
        : 'q8';

    const runner = (await pipeline(spec.pipelineTask, targetModel, {
      device,
      dtype,
      progress_callback: onProgress,
    })) as unknown as DisposablePipeline;

    // Mandatory 1-sentence warmup self-test to catch driver/KV-cache corruption immediately
    const smokeInput = "She don't like paywalls.";
    let smokeText = '';
    if (spec.pipelineTask === 'text-generation') {
      smokeText = await runCausalPrompt(
        runner,
        'Fix spelling and grammar errors minimally. Return ONLY the corrected sentence.',
        smokeInput,
        32,
      );
    } else {
      const smokeOut = await runner(`${spec.grammarPrefix}${smokeInput}`, {
        max_new_tokens: 32,
        do_sample: false,
        num_beams: 1,
        repetition_penalty: 1.15,
        no_repeat_ngram_size: 3,
      });
      smokeText = extractAssistantText(smokeOut);
    }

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
      if (preferredDevice === 'webgpu') {
        activeDevice = 'wasm';
        publishStatus({
          state: 'loading',
          device: 'wasm',
          message: 'WebGPU unavailable or failed self-test; falling back to local SIMD WASM…',
        });
        runner = await tryLoad('wasm');
      } else {
        throw firstErr;
      }
    }

    loadedPipeline = runner;
    loadedModelId = targetModel;
    loadedTask = spec.pipelineTask;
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

    const maskedChars = maskedRanges.reduce((acc, r) => {
      const overlapStart = Math.max(chunk.start, r.start);
      const overlapEnd = Math.min(chunk.end, r.end);
      return acc + Math.max(0, overlapEnd - overlapStart);
    }, 0);
    if (maskedChars > chunk.text.length * 0.5) continue;

    const cacheKey = `${spec.id}|${mode}|${chunk.text}`;
    let generated = getCachedSentence(cacheKey);

    if (generated === undefined) {
      if (dirtyExecuted >= MAX_DIRTY_SENTENCES_PER_CALL) continue;
      dirtyExecuted++;

      let candidate = chunk.text;
      if (loadedTask === 'text-generation') {
        const sys =
          mode === 'simplify'
            ? 'Make this sentence simpler and clearer while keeping the author’s meaning. Return ONLY the revised sentence.'
            : 'Fix only genuine spelling, punctuation, and grammar errors. Return ONLY the corrected sentence with no explanation.';
        candidate =
          (await runCausalPrompt(
            runner,
            sys,
            chunk.text,
            Math.min(256, Math.max(48, Math.ceil(chunk.text.length * 0.6) + 32)),
          )) || chunk.text;
      } else {
        const out = await runner(`${prefix}${chunk.text}`, {
          max_new_tokens: Math.min(256, Math.max(48, Math.ceil(chunk.text.length * 0.6) + 32)),
          do_sample: false,
          num_beams: 1,
          repetition_penalty: 1.15,
          no_repeat_ngram_size: 3,
        });
        candidate = extractAssistantText(out) || chunk.text;
      }

      generated = isDegenerateNeuralOutput(chunk.text, candidate) ? chunk.text : candidate;
      if (mode === 'grammar' && generated !== chunk.text) {
        generated = applyMinimalEditGuard(chunk.text, generated).guardedText;
      }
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

async function runLocalSlmRewriteLocked(
  text: string,
  modelId: string,
  preset: RewritePreset,
  offlineOnly: boolean,
  voiceDna?: VoiceDnaProfile,
): Promise<string> {
  const spec = getLocalBrowserModelSpec(modelId);
  const runner = await ensurePipelineLocked(spec.id, offlineOnly);
  if (loadedTask !== 'text-generation') {
    throw new Error('Selected local model does not support full tone rewrites.');
  }
  const sys = `${PRESET_INSTRUCTIONS[preset]}\n${formatVoiceDnaConstraint(voiceDna)}\nReturn ONLY the rewritten text with no preamble.`;
  const out = await runCausalPrompt(
    runner,
    sys,
    text,
    Math.min(384, Math.max(80, Math.ceil(text.length * 0.7) + 48)),
  );
  return isDegenerateNeuralOutput(text, out) ? text : out;
}

async function runLocalSlmExplainLocked(
  sentence: string,
  issue: GrammarIssue,
  modelId: string,
  offlineOnly: boolean,
): Promise<TutorExplanationResult> {
  const spec = getLocalBrowserModelSpec(modelId);
  const runner = await ensurePipelineLocked(spec.id, offlineOnly);
  if (loadedTask !== 'text-generation') {
    throw new Error('Selected local model does not support custom AI tutoring.');
  }
  const out = await runCausalPrompt(
    runner,
    'You are a friendly Grammar Tutor. Briefly explain why the flagged phrase should be fixed in 2 plain-English sentences.',
    `Sentence: "${sentence}"\nFlagged: "${issue.problemText}"\nIssue: ${issue.message}`,
    120,
  );
  return {
    issueId: issue.id,
    explanation: out && !isDegenerateNeuralOutput(sentence, out) ? out : issue.lesson.summary,
    correctedSentence: sentence,
    ruleTakeaway: issue.lesson.tip,
    provider: 'local_browser',
    model: spec.id,
  };
}

interface OffscreenMessage {
  target?: string;
  type:
    | 'OFFSCREEN_PRELOAD'
    | 'OFFSCREEN_GET_STATUS'
    | 'OFFSCREEN_CORRECT_TEXT'
    | 'OFFSCREEN_REWRITE_TEXT'
    | 'OFFSCREEN_EXPLAIN_ISSUE'
    | 'OFFSCREEN_CHROME_BUILTIN_STATUS'
    | 'OFFSCREEN_CHROME_BUILTIN_PROOFREAD'
    | 'OFFSCREEN_CHROME_BUILTIN_REWRITE'
    | 'OFFSCREEN_CHROME_BUILTIN_EXPLAIN'
    | 'OFFSCREEN_DISPOSE';
  modelId?: string;
  text?: string;
  sentence?: string;
  issue?: GrammarIssue;
  preset?: RewritePreset;
  voiceDna?: VoiceDnaProfile;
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

    if (msg.type === 'OFFSCREEN_CHROME_BUILTIN_STATUS') {
      getChromeBuiltinStatus()
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err) =>
          sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
        );
      return true;
    }

    if (msg.type === 'OFFSCREEN_CHROME_BUILTIN_PROOFREAD') {
      enqueueOp(async () => {
        const text = msg.text || '';
        const rawCorrected = await runChromeBuiltinProofread(text, Boolean(msg.offlineOnly));
        const correctedText = applyMinimalEditGuard(text, rawCorrected).guardedText;
        const issues = diffCorrectedTextToIssues(text, correctedText, {
          ruleId: 'NeuralGEC',
          engineLabel: 'Chrome Built-In AI (Gemini Nano)',
        });
        return { correctedText, issues };
      })
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err) =>
          sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
        );
      return true;
    }

    if (msg.type === 'OFFSCREEN_CHROME_BUILTIN_REWRITE') {
      enqueueOp(async () => {
        const preset = msg.preset || 'minimal_voice_lock';
        const rawText = msg.text || '';
        const candidate = await runChromeBuiltinRewrite(
          rawText,
          preset,
          Boolean(msg.offlineOnly),
          msg.voiceDna,
        );
        const rewrittenText =
          preset === 'minimal_voice_lock'
            ? applyMinimalEditGuard(rawText, candidate).guardedText
            : candidate;
        return { rewrittenText };
      })
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err) =>
          sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
        );
      return true;
    }

    if (msg.type === 'OFFSCREEN_CHROME_BUILTIN_EXPLAIN') {
      enqueueOp(() =>
        runChromeBuiltinExplain(msg.sentence || '', msg.issue!, Boolean(msg.offlineOnly)),
      )
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err) =>
          sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
        );
      return true;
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

    if (msg.type === 'OFFSCREEN_REWRITE_TEXT') {
      enqueueOp(async () => {
        const preset = msg.preset || 'minimal_voice_lock';
        const rawText = msg.text || '';
        const candidate = await runLocalSlmRewriteLocked(
          rawText,
          msg.modelId || currentStatus.modelId,
          preset,
          Boolean(msg.offlineOnly),
          msg.voiceDna,
        );
        const rewrittenText =
          preset === 'minimal_voice_lock'
            ? applyMinimalEditGuard(rawText, candidate).guardedText
            : candidate;
        return { rewrittenText };
      })
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err) =>
          sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
        );
      return true;
    }

    if (msg.type === 'OFFSCREEN_EXPLAIN_ISSUE') {
      enqueueOp(() =>
        runLocalSlmExplainLocked(
          msg.sentence || '',
          msg.issue!,
          msg.modelId || currentStatus.modelId,
          Boolean(msg.offlineOnly),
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
