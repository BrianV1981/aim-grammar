import {
  PRESET_INSTRUCTIONS,
  formatVoiceDnaConstraint,
  type GrammarIssue,
  type RewritePreset,
  type TutorExplanationResult,
  type VoiceDnaProfile,
} from '@aim-grammar/core';

export type ChromeBuiltinAvailability = 'available' | 'downloadable' | 'downloading' | 'unavailable';

export interface ChromeBuiltinStatus {
  available: boolean;
  availability: ChromeBuiltinAvailability;
  apis: {
    proofreader: ChromeBuiltinAvailability;
    rewriter: ChromeBuiltinAvailability;
    languageModel: ChromeBuiltinAvailability;
  };
  message: string;
}

interface ChromeAIHandle {
  availability?: () => Promise<string>;
  capabilities?: () => Promise<{ available?: string }>;
  create: (opts?: Record<string, unknown>) => Promise<{
    proofread?: (text: string) => Promise<{ corrected?: string; correctedInput?: string } | string>;
    rewrite?: (text: string, opts?: Record<string, unknown>) => Promise<string>;
    prompt?: (text: string) => Promise<string>;
    destroy?: () => void;
  }>;
}

function getGlobalApi(name: 'Proofreader' | 'Rewriter' | 'LanguageModel'): ChromeAIHandle | null {
  const g = globalThis as Record<string, unknown>;
  const direct = g[name] as ChromeAIHandle | undefined;
  if (direct && typeof direct.create === 'function') return direct;

  const aiObj = g.ai as Record<string, unknown> | undefined;
  if (aiObj) {
    const legacyKey =
      name === 'LanguageModel' ? 'languageModel' : name.toLowerCase();
    const legacy = aiObj[legacyKey] as ChromeAIHandle | undefined;
    if (legacy && typeof legacy.create === 'function') return legacy;
  }
  return null;
}

async function checkApiAvailability(handle: ChromeAIHandle | null): Promise<ChromeBuiltinAvailability> {
  if (!handle) return 'unavailable';
  try {
    if (typeof handle.availability === 'function') {
      const state = String(await handle.availability()).toLowerCase();
      if (state === 'available' || state === 'readily') return 'available';
      if (state === 'downloadable' || state === 'after-download') return 'downloadable';
      if (state === 'downloading') return 'downloading';
      return 'unavailable';
    }
    if (typeof handle.capabilities === 'function') {
      const caps = await handle.capabilities();
      const state = String(caps?.available ?? '').toLowerCase();
      if (state === 'readily' || state === 'available') return 'available';
      if (state === 'after-download' || state === 'downloadable') return 'downloadable';
      return 'unavailable';
    }
  } catch {
    return 'unavailable';
  }
  return 'unavailable';
}

export async function getChromeBuiltinStatus(): Promise<ChromeBuiltinStatus> {
  const [proofreader, rewriter, languageModel] = await Promise.all([
    checkApiAvailability(getGlobalApi('Proofreader')),
    checkApiAvailability(getGlobalApi('Rewriter')),
    checkApiAvailability(getGlobalApi('LanguageModel')),
  ]);

  const states = [proofreader, rewriter, languageModel];
  const availability: ChromeBuiltinAvailability = states.includes('available')
    ? 'available'
    : states.includes('downloading')
      ? 'downloading'
      : states.includes('downloadable')
        ? 'downloadable'
        : 'unavailable';

  const message =
    availability === 'available'
      ? 'Chrome Built-In AI (Gemini Nano) is ready on-device (0 MB extension overhead).'
      : availability === 'downloadable'
        ? 'Chrome Built-In AI (Gemini Nano) is supported and downloadable on first run.'
        : availability === 'downloading'
          ? 'Chrome is currently downloading Gemini Nano in the background.'
          : 'Chrome Built-In AI (Gemini Nano) is unavailable on this browser/device — use Built-In Neural (WASM/WebGPU) or Ollama.';

  return {
    available: availability === 'available',
    availability,
    apis: { proofreader, rewriter, languageModel },
    message,
  };
}

function assertAllowedByOffline(
  avail: ChromeBuiltinAvailability,
  offlineOnly: boolean,
): void {
  if (avail === 'unavailable') {
    throw new Error(
      'Chrome Built-In AI (Gemini Nano) is unavailable in this browser. Switch to Built-In Browser Neural (SmolLM2 / CoEdIT) or Ollama.',
    );
  }
  if (offlineOnly && avail !== 'available') {
    throw new Error(
      'Offline-Only mode is enabled and Chrome Gemini Nano is not downloaded locally yet. Disable Offline-Only temporarily or switch to a cached local model.',
    );
  }
}

export async function runChromeBuiltinProofread(
  text: string,
  offlineOnly: boolean,
): Promise<string> {
  const proofHandle = getGlobalApi('Proofreader');
  const proofAvail = await checkApiAvailability(proofHandle);
  if (proofHandle && proofAvail !== 'unavailable') {
    assertAllowedByOffline(proofAvail, offlineOnly);
    const session = await proofHandle.create();
    try {
      const res = await session.proofread?.(text);
      if (typeof res === 'string') return res.trim() || text;
      return (res?.corrected || res?.correctedInput || text).trim();
    } finally {
      session.destroy?.();
    }
  }

  const lmHandle = getGlobalApi('LanguageModel');
  const lmAvail = await checkApiAvailability(lmHandle);
  assertAllowedByOffline(lmAvail, offlineOnly);
  const session = await lmHandle!.create({
    systemPrompt:
      'Fix spelling and grammar errors with minimal edits. Return ONLY the corrected text with no commentary.',
  });
  try {
    const out = await session.prompt?.(text);
    return (out || text).trim();
  } finally {
    session.destroy?.();
  }
}

export async function runChromeBuiltinRewrite(
  text: string,
  preset: RewritePreset,
  offlineOnly: boolean,
  voiceDna?: VoiceDnaProfile,
): Promise<string> {
  const rwHandle = getGlobalApi('Rewriter');
  const rwAvail = await checkApiAvailability(rwHandle);
  if (rwHandle && rwAvail !== 'unavailable' && preset !== 'minimal_voice_lock') {
    assertAllowedByOffline(rwAvail, offlineOnly);
    const tone =
      preset === 'formal' ? 'more-formal' : preset === 'casual' ? 'more-casual' : 'as-is';
    const length = preset === 'concise' ? 'shorter' : 'as-is';
    const session = await rwHandle.create({
      tone,
      length,
      sharedContext: `${PRESET_INSTRUCTIONS[preset]} ${formatVoiceDnaConstraint(voiceDna)}`,
    });
    try {
      const out = await session.rewrite?.(text);
      return (out || text).trim();
    } finally {
      session.destroy?.();
    }
  }

  const lmHandle = getGlobalApi('LanguageModel');
  const lmAvail = await checkApiAvailability(lmHandle);
  assertAllowedByOffline(lmAvail, offlineOnly);
  const session = await lmHandle!.create({
    systemPrompt: `${PRESET_INSTRUCTIONS[preset]}\n${formatVoiceDnaConstraint(voiceDna)}\nReturn ONLY the rewritten text.`,
  });
  try {
    const out = await session.prompt?.(text);
    return (out || text).trim();
  } finally {
    session.destroy?.();
  }
}

export async function runChromeBuiltinExplain(
  sentence: string,
  issue: GrammarIssue,
  offlineOnly: boolean,
): Promise<TutorExplanationResult> {
  const lmHandle = getGlobalApi('LanguageModel');
  const lmAvail = await checkApiAvailability(lmHandle);
  assertAllowedByOffline(lmAvail, offlineOnly);
  const session = await lmHandle!.create({
    systemPrompt:
      'You are a friendly Grammar Tutor. Return strict JSON: {"explanation":"...","correctedSentence":"...","ruleTakeaway":"..."}',
  });
  try {
    const raw = (await session.prompt?.(
      `Sentence: "${sentence}"\nFlagged phrase: "${issue.problemText}"\nIssue: ${issue.message}`,
    )) ?? '';
    const cleaned = raw.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
    try {
      const parsed = JSON.parse(cleaned) as {
        explanation?: string;
        correctedSentence?: string;
        ruleTakeaway?: string;
      };
      return {
        issueId: issue.id,
        explanation: parsed.explanation || issue.lesson.summary,
        correctedSentence: parsed.correctedSentence || sentence,
        ruleTakeaway: parsed.ruleTakeaway || issue.lesson.tip,
        provider: 'chrome_builtin',
        model: 'gemini-nano',
      };
    } catch {
      return {
        issueId: issue.id,
        explanation: cleaned || issue.lesson.summary,
        correctedSentence: sentence,
        ruleTakeaway: issue.lesson.tip,
        provider: 'chrome_builtin',
        model: 'gemini-nano',
      };
    }
  } finally {
    session.destroy?.();
  }
}
