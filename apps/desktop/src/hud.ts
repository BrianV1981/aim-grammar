import {
  AimAIClient,
  AimLinter,
  BUILTIN_READING_COMPANION_PACK_ID,
  VALID_READING_COMPANION_DENSITIES,
  compileReadingCompanionGlossary,
  computeBulkFix,
  computeReadabilityStats,
  isLoopbackUrl,
  parseEnglishProfileLayerJson,
  parseReadingCompanionGlossaryJson,
  resolveOverlappingIssues,
  resolveRequiredProfileLayerIds,
  runAiSlopRules,
  runContextGrammarRules,
  runStyleCartridges,
  scanTextForReadingCompanion,
  type AimStyleCartridge,
  type BulkFixResult,
  type BulkFixScope,
  type CompiledReadingCompanionGlossary,
  type EnglishDialect,
  type EnglishEra,
  type EnglishGenre,
  type EnglishProfileLayer,
  type GrammarIssue,
  type ReadabilityStats,
  type ReadingCompanionDensity,
  type ReadingCompanionMatch,
  type RewritePreset,
} from '@aim-grammar/core';
import { binaryInlined as binary } from 'harper.js/binaryInlined';

export interface DesktopHudAnalysis {
  issues: GrammarIssue[];
  stats: ReadabilityStats;
  engine: 'sync-rules' | 'harper-wasm';
  elapsedMs: number;
}

export interface DesktopDiffSegment {
  type: 'same' | 'del' | 'ins';
  text: string;
}

export interface DesktopOllamaOptions {
  baseUrl: string;
  model: string;
  preset?: RewritePreset;
}

let sharedLinterPromise: Promise<AimLinter> | null = null;
let prewarmPromise: Promise<number> | null = null;
let desktopLinterReady = false;
let desktopLinterWarmupMs: number | null = null;
let desktopActiveDialect: EnglishDialect = 'American';
const desktopProfileLayerCache = new Map<string, EnglishProfileLayer | null>();
let desktopReadingGlossaryCache: CompiledReadingCompanionGlossary | null | undefined;

export async function loadDesktopReadingCompanionGlossary(
  density: ReadingCompanionDensity,
  examSafeMode = false,
): Promise<CompiledReadingCompanionGlossary | null> {
  if (examSafeMode || density === 'off' || !VALID_READING_COMPANION_DENSITIES.has(density)) {
    return null;
  }
  if (desktopReadingGlossaryCache !== undefined) {
    return desktopReadingGlossaryCache;
  }
  try {
    const res = await fetch(`./assets/reading-companion/${BUILTIN_READING_COMPANION_PACK_ID}.json`);
    if (!res.ok) {
      desktopReadingGlossaryCache = null;
      return null;
    }
    const pack = parseReadingCompanionGlossaryJson(await res.text());
    desktopReadingGlossaryCache = compileReadingCompanionGlossary(pack);
    return desktopReadingGlossaryCache;
  } catch {
    desktopReadingGlossaryCache = null;
    return null;
  }
}

export async function scanDesktopReadingCompanion(
  text: string,
  options: {
    density: ReadingCompanionDensity;
    era?: EnglishEra;
    examSafeMode?: boolean;
    issues?: readonly GrammarIssue[];
  },
): Promise<ReadingCompanionMatch[]> {
  if (!text.trim() || options.examSafeMode || options.density === 'off') return [];
  const glossary = await loadDesktopReadingCompanionGlossary(
    options.density,
    options.examSafeMode,
  );
  if (!glossary) return [];
  return scanTextForReadingCompanion(text, glossary, {
    density: options.density,
    era: options.era ?? 'modern',
    examSafeMode: options.examSafeMode,
    syntaxMasking: true,
    excludeSpans: (options.issues ?? []).map((i) => i.span),
  });
}

export interface DesktopProfileSelection {
  dialect?: EnglishDialect;
  era?: EnglishEra;
  genres?: readonly EnglishGenre[];
  styleCartridges?: readonly AimStyleCartridge[];
  profileLayers?: readonly EnglishProfileLayer[];
}

/**
 * Lazily fetches `./assets/profiles/<layerId>.json` from Tauri's bundled `frontendDist` (`Guardrail 5`).
 * Performs ZERO `fetch()` calls when on the default `Modern US` profile (`0 KB` cold-boot overhead).
 */
export async function loadDesktopProfileLayers(
  profile: DesktopProfileSelection = {},
  knownRuleIds?: ReadonlySet<string>,
): Promise<EnglishProfileLayer[]> {
  if (profile.profileLayers) return [...profile.profileLayers];
  const requiredIds = resolveRequiredProfileLayerIds({
    dialect: profile.dialect ?? 'American',
    era: profile.era ?? 'modern',
    genres: profile.genres ?? [],
    styleCartridges: profile.styleCartridges,
  });
  if (requiredIds.length === 0) return [];

  const loaded = await Promise.all(
    requiredIds.map(async (id) => {
      if (desktopProfileLayerCache.has(id)) {
        return desktopProfileLayerCache.get(id) ?? null;
      }
      try {
        const res = await fetch(`./assets/profiles/${id}.json`);
        if (!res.ok) {
          desktopProfileLayerCache.set(id, null);
          return null;
        }
        const parsed = parseEnglishProfileLayerJson(await res.text(), { knownRuleIds });
        desktopProfileLayerCache.set(id, parsed);
        return parsed;
      } catch {
        desktopProfileLayerCache.set(id, null);
        return null;
      }
    }),
  );
  return loaded.filter((l): l is EnglishProfileLayer => l !== null);
}

async function getDesktopLinter(): Promise<AimLinter> {
  if (!sharedLinterPromise) {
    sharedLinterPromise = (async () => {
      const linter = new AimLinter({ binary });
      await linter.setup();
      desktopLinterReady = true;
      return linter;
    })().catch((err) => {
      sharedLinterPromise = null;
      desktopLinterReady = false;
      throw err;
    });
  }
  return sharedLinterPromise;
}

export function isDesktopLinterReady(): boolean {
  return desktopLinterReady;
}

export function getDesktopLinterWarmupMs(): number | null {
  return desktopLinterWarmupMs;
}

/**
 * Eagerly compiles and JIT-warms Harper WASM on Desktop HUD boot (while the tray window
 * stays hidden) so the user's very first `Alt+Shift+G` capture completes in ~15–30 ms
 * instead of paying a ~1,000 ms cold-start penalty.
 */
export async function prewarmDesktopLinter(): Promise<number> {
  if (desktopLinterReady && desktopLinterWarmupMs !== null) {
    return desktopLinterWarmupMs;
  }
  if (!prewarmPromise) {
    prewarmPromise = (async () => {
      const t0 = performance.now();
      const linter = await getDesktopLinter();
      await linter.lint('Warmup sentence.');
      linter.clearCache();
      desktopLinterReady = true;
      desktopLinterWarmupMs = Math.round((performance.now() - t0) * 10) / 10;
      return desktopLinterWarmupMs;
    })().catch((err) => {
      prewarmPromise = null;
      desktopLinterReady = false;
      throw err;
    });
  }
  return prewarmPromise;
}

/**
 * Synchronous zero-latency offline analyzer sharing `@aim-grammar/core` deterministic
 * context/agreement/article rules, Anti-AI-Slop shield, readability, and Tone Radar.
 */
export function analyzeDesktopDraft(
  text: string,
  styleCartridges: readonly AimStyleCartridge[] = [],
): DesktopHudAnalysis {
  const t0 = performance.now();
  const disabled = new Set<string>();
  const contextIssues = runContextGrammarRules(text, text, disabled);
  const slopIssues = runAiSlopRules(text, text, disabled);
  const cartridgeIssues =
    styleCartridges.length > 0 ? runStyleCartridges(text, text, styleCartridges, disabled) : [];
  const issues = resolveOverlappingIssues([...contextIssues, ...slopIssues, ...cartridgeIssues]);
  return {
    issues,
    stats: computeReadabilityStats(text),
    engine: 'sync-rules',
    elapsedMs: Math.round((performance.now() - t0) * 10) / 10,
  };
}

/**
 * Full offline Harper WASM + 21 deterministic context rules + Anti-AI-Slop + Code-Switching
 * + optional local Style Cartridges analyzer (0 B external egress).
 */
export async function analyzeDesktopDraftAsync(
  text: string,
  styleCartridges: readonly AimStyleCartridge[] = [],
  profile: DesktopProfileSelection = {},
): Promise<DesktopHudAnalysis> {
  const t0 = performance.now();
  if (!text.trim()) {
    return {
      issues: [],
      stats: computeReadabilityStats(text),
      engine: 'harper-wasm',
      elapsedMs: 0,
    };
  }
  try {
    const linter = await getDesktopLinter();
    const targetDialect = profile.dialect ?? 'American';
    if (targetDialect !== desktopActiveDialect) {
      await linter.setDialect(targetDialect);
      desktopActiveDialect = targetDialect;
    }
    const profileLayers = await loadDesktopProfileLayers(
      { ...profile, styleCartridges },
      linter.getKnownRuleIds(),
    );
    const issues = await linter.lint(text, {
      antiAiSlop: true,
      styleCartridges: styleCartridges.length > 0 ? [...styleCartridges] : undefined,
      profileLayers,
    });
    return {
      issues,
      stats: computeReadabilityStats(text),
      engine: 'harper-wasm',
      elapsedMs: Math.round((performance.now() - t0) * 10) / 10,
    };
  } catch {
    return analyzeDesktopDraft(text, styleCartridges);
  }
}

export function applyDesktopBulkFix(
  text: string,
  scope: BulkFixScope = 'safe',
  precomputedIssues?: GrammarIssue[],
): BulkFixResult {
  const issues = precomputedIssues ?? analyzeDesktopDraft(text).issues;
  return computeBulkFix(text, issues, scope);
}

/**
 * Word-preserving LCS diff for red/green HUD preview receipts.
 */
export function computeDesktopDiffPreview(before: string, after: string): DesktopDiffSegment[] {
  if (before === after) {
    return before ? [{ type: 'same', text: before }] : [];
  }

  const tokenize = (s: string) => s.match(/\S+|\s+/g) ?? [];
  const a = tokenize(before);
  const b = tokenize(after);

  // Guard pathological huge paste sizes so HUD diff stays instant (<5ms)
  if (a.length * b.length > 160_000) {
    return [
      ...(before ? [{ type: 'del' as const, text: before }] : []),
      ...(after ? [{ type: 'ins' as const, text: after }] : []),
    ];
  }

  const n = a.length;
  const m = b.length;
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));

  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const raw: DesktopDiffSegment[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      raw.push({ type: 'same', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: 'del', text: a[i] });
      i++;
    } else {
      raw.push({ type: 'ins', text: b[j] });
      j++;
    }
  }
  while (i < n) raw.push({ type: 'del', text: a[i++] });
  while (j < m) raw.push({ type: 'ins', text: b[j++] });

  const merged: DesktopDiffSegment[] = [];
  for (const seg of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === seg.type) {
      prev.text += seg.text;
    } else {
      merged.push({ ...seg });
    }
  }
  return merged;
}

/**
 * Non-destructive bounded Undo stack for HUD edits.
 */
export class DesktopUndoStack {
  private readonly stack: string[] = [];
  private readonly maxEntries: number;

  constructor(maxEntries = 32) {
    this.maxEntries = Math.max(1, maxEntries);
  }

  push(snapshot: string): void {
    if (this.stack.length > 0 && this.stack[this.stack.length - 1] === snapshot) {
      return;
    }
    if (this.stack.length >= this.maxEntries) {
      this.stack.shift();
    }
    this.stack.push(snapshot);
  }

  pop(): string | undefined {
    return this.stack.pop();
  }

  get size(): number {
    return this.stack.length;
  }

  clear(): void {
    this.stack.length = 0;
  }
}

/**
 * Strict 0 B WAN egress guard for Desktop HUD optional local AI polish.
 * Only loopback Ollama / LM Studio endpoints are allowed.
 */
export function isDesktopEndpointAllowed(url: string): boolean {
  return isLoopbackUrl(url);
}

/**
 * Optional local-only Ollama polish strictly bounded to loopback (`127.0.0.1` / `localhost`).
 * Defaults to `minimal_voice_lock` so edits preserve author voice and pass `applyMinimalEditGuard`.
 */
export async function runDesktopLocalOllamaPolish(
  text: string,
  options: DesktopOllamaOptions,
): Promise<{ rewritten: string; elapsedMs: number }> {
  const trimmedUrl = options.baseUrl.trim();
  if (!isDesktopEndpointAllowed(trimmedUrl)) {
    throw new Error(
      `Desktop HUD blocks non-loopback endpoints to preserve 0 B WAN egress: "${trimmedUrl}"`,
    );
  }
  const t0 = performance.now();
  const client = new AimAIClient();
  const result = await client.rewriteText(
    text,
    options.preset ?? 'minimal_voice_lock',
    {
      provider: 'ollama',
      baseUrl: trimmedUrl,
      apiKey: '',
      model: options.model.trim() || 'qwen2.5vl:3b',
    },
    true,
  );
  return {
    rewritten: result.rewrittenText,
    elapsedMs: Math.round((performance.now() - t0) * 10) / 10,
  };
}
