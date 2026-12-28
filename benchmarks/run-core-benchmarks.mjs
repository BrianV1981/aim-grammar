#!/usr/bin/env node
/**
 * Empirical Core Benchmark Suite for AIM Grammar (v1.0.0)
 *
 * Track 1: Official JFLEG Academic GEC Test Set (Napoles et al., EACL 2017)
 *   - Full 747 sentences: Source Baseline, Vanilla Harper WASM, AIM Grammar Tier 0
 *   - Deterministic 50-sentence uniform stride (indices 0, 15, 30, ..., 735):
 *     Source Baseline, Vanilla Harper WASM, AIM Grammar Tier 0,
 *     LanguageTool Cloud API (live https://api.languagetool.org/v2/check),
 *     AIM Grammar Tier 3 (Local Ollama via production AimAIClient)
 *   - Metrics: Exact Napoles et al. (2015) GLEU+ (500 deterministic Monte Carlo draws),
 *     Token-level Edit Precision / Recall / F0.5, Median & p95 Latency, External Bytes Sent
 *
 * Track 2: Hostile Real-World Writing Corpus (60 prompts, 6 categories)
 *   - Code/CLI/Markdown False Positives & Syntax Corruption
 *   - Living Language Slang & Casual vs. Professional Code-Switching
 *   - Messy Real-World Typing (merged words, stray semicolons, homophones)
 *   - Anti-AI-Slop Cliché Detection
 *   - Voice Preservation Ablation (Voice-Lock + Voice DNA vs. Unconstrained Rewrite)
 *   - Mixed Code + Real Typos (Typo Recall + 0% Code Corruption)
 *
 * Zero cheating: every number is empirically measured from live execution and saved raw to JSON.
 */

import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { Dialect, LocalLinter, SuggestionKind } from 'harper.js';
import { binary } from 'harper.js/binary';
import {
  AimAIClient,
  AimLinter,
  computeBulkFix,
  createDefaultVoiceDna,
  updateVoiceDna,
  runAiSlopRules,
} from '../packages/core/dist/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RESULTS_DIR = path.join(__dirname, 'results');
const JFLEG_DIR = path.join(__dirname, 'data', 'jfleg');
const CORPUS_PATH = path.join(__dirname, 'hostile-corpus.json');

fs.mkdirSync(RESULTS_DIR, { recursive: true });

const OLLAMA_MODEL = process.env.AIM_BENCH_OLLAMA_MODEL || 'qwen2.5vl:3b';
const LT_URL = 'https://api.languagetool.org/v2/check';
const LT_MIN_INTERVAL_MS = 3350; // Stay strictly under LanguageTool's 20 req/min public limit

// ---------------------------------------------------------------------------
// Utility Helpers
// ---------------------------------------------------------------------------

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function mean(values) {
  if (!values.length) return 0;
  return Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(4));
}

function detokenizePtb(text) {
  return text
    .replace(/\s+([.,!?;:)\]])/g, '$1')
    .replace(/([(\[])\s+/g, '$1')
    .replace(/\s+(n't|'s|'re|'ve|'ll|'d|'m)\b/gi, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function tokenizeSimple(text) {
  return (text.trim().match(/[A-Za-z0-9']+|[.,!?;:()"'-]/g) || []);
}

// ---------------------------------------------------------------------------
// Exact Napoles et al. (2015/2016) GLEU+ Implementation (JFLEG Official Metric)
// ---------------------------------------------------------------------------

function getNgrams(tokens, n) {
  const map = new Map();
  for (let i = 0; i <= tokens.length - n; i++) {
    const key = tokens.slice(i, i + n).join('\u0001');
    map.set(key, (map.get(key) || 0) + 1);
  }
  return map;
}

function multisetIntersectionCount(a, b) {
  let count = 0;
  for (const [k, v] of a.entries()) {
    const bv = b.get(k);
    if (bv) count += Math.min(v, bv);
  }
  return count;
}

function multisetDiff(a, b) {
  const out = new Map();
  for (const [k, v] of a.entries()) {
    const rem = v - (b.get(k) || 0);
    if (rem > 0) out.set(k, rem);
  }
  return out;
}

function gleuStatsSingle(srcTokens, hypTokens, refTokens, order = 4) {
  const stats = [hypTokens.length, refTokens.length];
  for (let n = 1; n <= order; n++) {
    const srcN = getNgrams(srcTokens, n);
    const hypN = getNgrams(hypTokens, n);
    const refN = getNgrams(refTokens, n);
    const totalHyp = Math.max(0, hypTokens.length - n + 1);
    const matchRef = multisetIntersectionCount(hypN, refN);
    const srcNotRef = multisetDiff(srcN, refN);
    const unchangedBad = multisetIntersectionCount(hypN, srcNotRef);
    const numerator = Math.max(0, matchRef - unchangedBad);
    stats.push(numerator, totalHyp);
  }
  return stats;
}

function computeGleuFromAggStats(agg, order = 4) {
  const hypLen = agg[0];
  const refLen = agg[1];
  if (hypLen === 0) return 0;
  let logSum = 0;
  for (let n = 0; n < order; n++) {
    const num = agg[2 + n * 2];
    const den = agg[3 + n * 2];
    if (num <= 0 || den <= 0) return 0;
    logSum += Math.log(num / den);
  }
  const bp = hypLen >= refLen ? 1 : Math.exp(1 - refLen / hypLen);
  return bp * Math.exp(logSum / order);
}

// Deterministic mulberry32 PRNG for 100% reproducible 500-iteration GLEU sampling
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function computeJflegGleu(sources, hypotheses, referencesList, iterations = 500) {
  // Precompute per-sentence stats for each of the 4 references using consistent tokenization
  const perSentStats = sources.map((src, i) => {
    const sTok = tokenizeSimple(src);
    const hTok = tokenizeSimple(hypotheses[i]);
    return referencesList[i].map((ref) => {
      const rTok = tokenizeSimple(ref);
      return gleuStatsSingle(sTok, hTok, rTok, 4);
    });
  });

  const rng = mulberry32(20261228);
  const scores = [];
  for (let iter = 0; iter < iterations; iter++) {
    const agg = new Array(10).fill(0);
    for (let i = 0; i < perSentStats.length; i++) {
      const refs = perSentStats[i];
      const pick = Math.floor(rng() * refs.length);
      const st = refs[pick];
      for (let k = 0; k < 10; k++) agg[k] += st[k];
    }
    scores.push(computeGleuFromAggStats(agg, 4));
  }
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  const variance = scores.reduce((a, b) => a + (b - avg) ** 2, 0) / scores.length;
  return {
    gleu: Number((avg * 100).toFixed(2)),
    stdDev: Number((Math.sqrt(variance) * 100).toFixed(2)),
  };
}

// ---------------------------------------------------------------------------
// Token-Level Edit Precision / Recall / F0.5 (LCS-based edit extraction)
// ---------------------------------------------------------------------------

function extractTokenEdits(srcTokens, tgtTokens) {
  const m = srcTokens.length;
  const n = tgtTokens.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (srcTokens[i] === tgtTokens[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }
  const edits = new Set();
  let i = 0;
  let j = 0;
  while (i < m || j < n) {
    if (i < m && j < n && srcTokens[i] === tgtTokens[j]) {
      i++;
      j++;
    } else {
      const startI = i;
      const startJ = j;
      while (i < m || j < n) {
        if (i < m && j < n && srcTokens[i] === tgtTokens[j]) break;
        if (i < m && (j === n || dp[i + 1][j] >= dp[i][j + 1])) {
          i++;
        } else {
          j++;
        }
      }
      const del = srcTokens.slice(startI, i).join(' ');
      const ins = tgtTokens.slice(startJ, j).join(' ');
      edits.add(`${startI}:${i}:${del}->${ins}`);
    }
  }
  return edits;
}

function computeEditF05(sources, hypotheses, referencesList) {
  let tpTotal = 0;
  let fpTotal = 0;
  let fnTotal = 0;
  let exactMatches = 0;

  for (let i = 0; i < sources.length; i++) {
    const sTok = tokenizeSimple(sources[i]);
    const hTok = tokenizeSimple(hypotheses[i]);
    const hypEdits = extractTokenEdits(sTok, hTok);

    let bestScore = -1;
    let bestTuple = [0, hypEdits.size, 0];
    let isExact = false;

    for (const ref of referencesList[i]) {
      if (hypotheses[i].trim() === ref.trim()) isExact = true;
      const rTok = tokenizeSimple(ref);
      const refEdits = extractTokenEdits(sTok, rTok);
      let tp = 0;
      for (const e of hypEdits) {
        if (refEdits.has(e)) tp++;
      }
      const fp = hypEdits.size - tp;
      const fn = refEdits.size - tp;
      const denom = 1.25 * tp + 0.25 * fn + fp;
      const f05 = denom === 0 ? (refEdits.size === 0 ? 1 : 0) : (1.25 * tp) / denom;
      if (f05 > bestScore) {
        bestScore = f05;
        bestTuple = [tp, fp, fn];
      }
    }
    if (isExact) exactMatches++;
    tpTotal += bestTuple[0];
    fpTotal += bestTuple[1];
    fnTotal += bestTuple[2];
  }

  const precision = tpTotal + fpTotal === 0 ? 1 : tpTotal / (tpTotal + fpTotal);
  const recall = tpTotal + fnTotal === 0 ? 0 : tpTotal / (tpTotal + fnTotal);
  const f05 =
    precision + recall === 0
      ? 0
      : (1.25 * precision * recall) / (0.25 * precision + recall);

  return {
    precision: Number((precision * 100).toFixed(2)),
    recall: Number((recall * 100).toFixed(2)),
    f05: Number((f05 * 100).toFixed(2)),
    tp: tpTotal,
    fp: fpTotal,
    fn: fnTotal,
    exactMatchRate: Number(((exactMatches / sources.length) * 100).toFixed(2)),
  };
}

// ---------------------------------------------------------------------------
// Engine Wrappers (Vanilla Harper, AIM Tier 0, LanguageTool Cloud, AIM Tier 3)
// ---------------------------------------------------------------------------

async function createVanillaHarper() {
  const linter = new LocalLinter({ binary, dialect: Dialect.American });
  await linter.setup();

  async function run(text) {
    const t0 = performance.now();
    const lints = await linter.lint(text, { language: 'plaintext' });
    const issues = [];
    for (const lint of lints) {
      const sp = lint.span();
      const span = { start: sp.start, end: sp.end };
      sp.free();
      const rawSugs = lint.suggestions();
      const suggestions = rawSugs.map((s) => {
        const k = s.kind();
        const rep = s.get_replacement_text();
        s.free();
        return {
          kind:
            k === SuggestionKind.Remove
              ? 'remove'
              : k === SuggestionKind.InsertAfter
                ? 'insert_after'
                : 'replace',
          replacementText: rep,
        };
      });
      issues.push({
        span,
        problemText: text.slice(span.start, span.end),
        kind: lint.lint_kind(),
        message: lint.message(),
        suggestions,
      });
      lint.free();
    }

    // Apply non-overlapping first suggestions back-to-front (standard auto-fix)
    const eligible = issues
      .filter((i) => i.suggestions.length > 0)
      .sort((a, b) => a.span.start - b.span.start || a.span.end - b.span.end);
    const nonOverlap = [];
    let lastEnd = -1;
    for (const item of eligible) {
      if (item.span.start >= lastEnd) {
        nonOverlap.push(item);
        lastEnd = item.span.end;
      }
    }
    let fixed = text;
    for (const item of [...nonOverlap].sort((a, b) => b.span.start - a.span.start)) {
      const sug = item.suggestions[0];
      if (sug.kind === 'replace') {
        fixed = fixed.slice(0, item.span.start) + sug.replacementText + fixed.slice(item.span.end);
      } else if (sug.kind === 'remove') {
        fixed = fixed.slice(0, item.span.start) + fixed.slice(item.span.end);
      } else if (sug.kind === 'insert_after') {
        fixed = fixed.slice(0, item.span.end) + sug.replacementText + fixed.slice(item.span.end);
      }
    }
    const latencyMs = performance.now() - t0;
    return { fixedText: fixed, issues, latencyMs, externalBytesSent: 0 };
  }

  return { run, dispose: () => linter.dispose() };
}

let lastLtCallAt = 0;
let ltTotalExternalBytesSent = 0;
let ltTotalCalls = 0;
let ltPremiumHintsSeen = 0;
let ltSoftwareVersion = 'unknown';

async function runLanguageToolCloud(text) {
  const now = Date.now();
  const waitMs = Math.max(0, LT_MIN_INTERVAL_MS - (now - lastLtCallAt));
  if (waitMs > 0) await sleep(waitMs);

  const body = new URLSearchParams({ text, language: 'en-US' }).toString();
  const payloadBytes = Buffer.byteLength(body, 'utf8');

  let attempt = 0;
  while (attempt < 4) {
    attempt++;
    lastLtCallAt = Date.now();
    const t0 = performance.now();
    const res = await fetch(LT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'aim-grammar-empirical-benchmark/1.0',
      },
      body,
    });
    const latencyMs = performance.now() - t0;

    if (res.status === 429) {
      const backoff = 5000 * attempt;
      console.warn(`[LT] 429 rate-limited, backing off ${backoff}ms...`);
      await sleep(backoff);
      continue;
    }
    if (!res.ok) {
      throw new Error(`LanguageTool HTTP ${res.status}: ${await res.text()}`);
    }

    ltTotalExternalBytesSent += payloadBytes;
    ltTotalCalls += 1;
    const data = await res.json();
    if (data?.software?.version) ltSoftwareVersion = data.software.version;
    if (data?.software?.premiumHint) ltPremiumHintsSeen += 1;

    const matches = Array.isArray(data.matches) ? data.matches : [];
    const issues = matches.map((m) => ({
      span: { start: m.offset, end: m.offset + m.length },
      problemText: text.slice(m.offset, m.offset + m.length),
      ruleId: m.rule?.id || 'LT',
      category: m.rule?.category?.id || 'UNKNOWN',
      issueType: m.rule?.issueType || 'unknown',
      message: m.message || '',
      suggestions: (m.replacements || []).slice(0, 5).map((r) => r.value),
    }));

    // Apply non-overlapping top replacements back-to-front
    const eligible = issues
      .filter((i) => i.suggestions.length > 0)
      .sort((a, b) => a.span.start - b.span.start || a.span.end - b.span.end);
    const nonOverlap = [];
    let lastEnd = -1;
    for (const item of eligible) {
      if (item.span.start >= lastEnd) {
        nonOverlap.push(item);
        lastEnd = item.span.end;
      }
    }
    let fixed = text;
    for (const item of [...nonOverlap].sort((a, b) => b.span.start - a.span.start)) {
      fixed = fixed.slice(0, item.span.start) + item.suggestions[0] + fixed.slice(item.span.end);
    }

    return {
      fixedText: fixed,
      issues,
      latencyMs,
      externalBytesSent: payloadBytes,
      premiumHintPresent: Boolean(data?.software?.premiumHint),
    };
  }
  throw new Error('LanguageTool exceeded retry attempts due to rate limiting.');
}

// ---------------------------------------------------------------------------
// Voice Metrics for Category E Ablation
// ---------------------------------------------------------------------------

function countContractions(text) {
  const matches = text.match(/\b[A-Za-z]+'(?:t|re|ve|ll|m|s|d)\b|'em\b/gi);
  return matches ? matches.length : 0;
}

function tokenJaccard(a, b) {
  const sa = new Set(tokenizeSimple(a.toLowerCase()));
  const sb = new Set(tokenizeSimple(b.toLowerCase()));
  let inter = 0;
  for (const t of sa) if (sb.has(t)) inter++;
  const union = sa.size + sb.size - inter;
  return union === 0 ? 1 : inter / union;
}

function avgSentenceWords(text) {
  const sents = text
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!sents.length) return 0;
  const total = sents.reduce((acc, s) => acc + s.split(/\s+/).filter(Boolean).length, 0);
  return total / sents.length;
}

// ---------------------------------------------------------------------------
// Main Execution
// ---------------------------------------------------------------------------

const PKG_VERSION = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'),
).version;

async function main() {
  console.log(`=== AIM Grammar v${PKG_VERSION} Empirical Core Benchmark Suite ===`);
  const startedAt = new Date().toISOString();

  const vanillaHarper = await createVanillaHarper();
  const aimLinter = new AimLinter({ binary, dialect: 'American' });
  await aimLinter.setup();
  const aiClient = new AimAIClient();
  const ollamaConfig = {
    provider: 'ollama',
    baseUrl: 'http://127.0.0.1:11434',
    apiKey: '',
    model: OLLAMA_MODEL,
  };

  // Warm up Ollama once so cold model load does not skew sentence 0
  console.log(`[Warmup] Loading local Ollama model: ${OLLAMA_MODEL}...`);
  await aiClient.rewriteText('Warmup sentence.', 'minimal_voice_lock', ollamaConfig, false, true);

  // =========================================================================
  // TRACK 1: Official JFLEG Academic GEC Test Set
  // =========================================================================
  console.log('\n--- Track 1: Official JFLEG Academic Test Corpus (747 sentences) ---');
  const jflegSrc = fs
    .readFileSync(path.join(JFLEG_DIR, 'test.src'), 'utf8')
    .trim()
    .split('\n')
    .map(detokenizePtb);
  const jflegRefs = [0, 1, 2, 3].map((idx) =>
    fs
      .readFileSync(path.join(JFLEG_DIR, `test.ref${idx}`), 'utf8')
      .trim()
      .split('\n')
      .map(detokenizePtb),
  );
  const refsPerSent = jflegSrc.map((_, i) => [
    jflegRefs[0][i],
    jflegRefs[1][i],
    jflegRefs[2][i],
    jflegRefs[3][i],
  ]);

  // 1A: Full 747-sentence run for Source Baseline, Vanilla Harper, AIM Grammar Tier 0
  const fullVanillaHyps = [];
  const fullVanillaLat = [];
  const fullAimT0Hyps = [];
  const fullAimT0Lat = [];

  for (let i = 0; i < jflegSrc.length; i++) {
    const src = jflegSrc[i];
    const vh = await vanillaHarper.run(src);
    fullVanillaHyps.push(vh.fixedText);
    fullVanillaLat.push(vh.latencyMs);

    const t0 = performance.now();
    const issues = await aimLinter.lint(src, {
      syntaxMasking: true,
      enabledLexiconPacks: [],
      antiAiSlop: false,
      codeSwitchingShield: false,
    });
    const bulk = computeBulkFix(src, issues, 'safe');
    const t1 = performance.now();
    fullAimT0Hyps.push(bulk.fixedText);
    fullAimT0Lat.push(t1 - t0);
  }

  const fullResults = {
    dataset: 'JFLEG test (Napoles et al., EACL 2017)',
    totalSentences: jflegSrc.length,
    sourceBaseline: {
      ...computeJflegGleu(jflegSrc, jflegSrc, refsPerSent),
      editMetrics: computeEditF05(jflegSrc, jflegSrc, refsPerSent),
    },
    vanillaHarper: {
      ...computeJflegGleu(jflegSrc, fullVanillaHyps, refsPerSent),
      editMetrics: computeEditF05(jflegSrc, fullVanillaHyps, refsPerSent),
      latencyMs: {
        median: percentile(fullVanillaLat, 50),
        p95: percentile(fullVanillaLat, 95),
      },
      externalBytesSent: 0,
    },
    aimTier0: {
      ...computeJflegGleu(jflegSrc, fullAimT0Hyps, refsPerSent),
      editMetrics: computeEditF05(jflegSrc, fullAimT0Hyps, refsPerSent),
      latencyMs: {
        median: percentile(fullAimT0Lat, 50),
        p95: percentile(fullAimT0Lat, 95),
      },
      externalBytesSent: 0,
    },
  };
  console.log(
    `[JFLEG Full 747] Source GLEU=${fullResults.sourceBaseline.gleu} | Vanilla Harper GLEU=${fullResults.vanillaHarper.gleu} (F0.5=${fullResults.vanillaHarper.editMetrics.f05}) | AIM Tier 0 GLEU=${fullResults.aimTier0.gleu} (F0.5=${fullResults.aimTier0.editMetrics.f05})`,
  );

  // 1B: Deterministic 50-sentence uniform stride across all 747 sentences (i = 0, 15, 30, ..., 735)
  const sliceIndices = [];
  for (let i = 0; i < jflegSrc.length && sliceIndices.length < 50; i += 15) {
    sliceIndices.push(i);
  }
  const sliceSrc = sliceIndices.map((i) => jflegSrc[i]);
  const sliceRefs = sliceIndices.map((i) => refsPerSent[i]);
  const sliceVanillaHyps = sliceIndices.map((i) => fullVanillaHyps[i]);
  const sliceVanillaLat = sliceIndices.map((i) => fullVanillaLat[i]);
  const sliceAimT0Hyps = sliceIndices.map((i) => fullAimT0Hyps[i]);
  const sliceAimT0Lat = sliceIndices.map((i) => fullAimT0Lat[i]);

  const sliceLtHyps = [];
  const sliceLtLat = [];
  let sliceLtBytes = 0;

  const sliceOllamaHyps = [];
  const sliceOllamaLat = [];
  const sliceTier0Plus3Lat = [];

  console.log(`[JFLEG Slice 50] Running LanguageTool Cloud API + Local Ollama (${OLLAMA_MODEL}) on uniform stride (i = 0, 15, ..., 735)...`);
  const sliceDetails = [];

  for (let k = 0; k < sliceIndices.length; k++) {
    const idx = sliceIndices[k];
    const src = sliceSrc[k];

    // Live LanguageTool Cloud API
    const ltRes = await runLanguageToolCloud(src);
    sliceLtHyps.push(ltRes.fixedText);
    sliceLtLat.push(ltRes.latencyMs);
    sliceLtBytes += ltRes.externalBytesSent;

    // Live AIM Grammar Tier 3 (Local Ollama via AimAIClient minimal_voice_lock)
    const t0 = performance.now();
    let ollamaText = sliceAimT0Hyps[k];
    try {
      const rw = await aiClient.rewriteText(
        sliceAimT0Hyps[k],
        'minimal_voice_lock',
        ollamaConfig,
        false,
        true,
      );
      ollamaText = rw.rewrittenText.replace(/^["']|["']$/g, '').trim();
    } catch (err) {
      console.warn(`[Ollama] Fallback on idx ${idx}: ${err.message}`);
    }
    const t1 = performance.now();
    const ollamaMs = t1 - t0;
    sliceOllamaHyps.push(ollamaText);
    sliceOllamaLat.push(ollamaMs);
    sliceTier0Plus3Lat.push(sliceAimT0Lat[k] + ollamaMs);

    sliceDetails.push({
      index: idx,
      source: src,
      ref0: sliceRefs[k][0],
      vanillaHarper: sliceVanillaHyps[k],
      aimTier0: sliceAimT0Hyps[k],
      languagetoolCloud: ltRes.fixedText,
      aimTier3Ollama: ollamaText,
    });

    if ((k + 1) % 10 === 0) {
      console.log(`  ... completed ${k + 1}/50 JFLEG head-to-head sentences`);
    }
  }

  const sliceResults = {
    samplingMethod: 'Deterministic uniform stride (i = 0, 15, 30, ..., 735; 50 sentences)',
    indices: sliceIndices,
    sourceBaseline: {
      ...computeJflegGleu(sliceSrc, sliceSrc, sliceRefs),
      editMetrics: computeEditF05(sliceSrc, sliceSrc, sliceRefs),
    },
    vanillaHarper: {
      ...computeJflegGleu(sliceSrc, sliceVanillaHyps, sliceRefs),
      editMetrics: computeEditF05(sliceSrc, sliceVanillaHyps, sliceRefs),
      latencyMs: { median: percentile(sliceVanillaLat, 50), p95: percentile(sliceVanillaLat, 95) },
      externalBytesSent: 0,
    },
    aimTier0: {
      ...computeJflegGleu(sliceSrc, sliceAimT0Hyps, sliceRefs),
      editMetrics: computeEditF05(sliceSrc, sliceAimT0Hyps, sliceRefs),
      latencyMs: { median: percentile(sliceAimT0Lat, 50), p95: percentile(sliceAimT0Lat, 95) },
      externalBytesSent: 0,
    },
    languagetoolCloud: {
      softwareVersion: ltSoftwareVersion,
      ...computeJflegGleu(sliceSrc, sliceLtHyps, sliceRefs),
      editMetrics: computeEditF05(sliceSrc, sliceLtHyps, sliceRefs),
      latencyMs: { median: percentile(sliceLtLat, 50), p95: percentile(sliceLtLat, 95) },
      externalBytesSent: sliceLtBytes,
    },
    aimTier3Ollama: {
      model: OLLAMA_MODEL,
      ...computeJflegGleu(sliceSrc, sliceOllamaHyps, sliceRefs),
      editMetrics: computeEditF05(sliceSrc, sliceOllamaHyps, sliceRefs),
      latencyMs: {
        ollamaOnlyMedian: percentile(sliceOllamaLat, 50),
        ollamaOnlyP95: percentile(sliceOllamaLat, 95),
        median: percentile(sliceTier0Plus3Lat, 50),
        p95: percentile(sliceTier0Plus3Lat, 95),
      },
      externalBytesSent: 0,
    },
    samples: sliceDetails,
  };

  console.log(
    `[JFLEG Slice 50] Source=${sliceResults.sourceBaseline.gleu} | Harper=${sliceResults.vanillaHarper.gleu} | AIM-T0=${sliceResults.aimTier0.gleu} | LT-Cloud=${sliceResults.languagetoolCloud.gleu} | AIM-T3-Ollama=${sliceResults.aimTier3Ollama.gleu}`,
  );

  fs.writeFileSync(
    path.join(RESULTS_DIR, 'jfleg-results.json'),
    JSON.stringify({ startedAt, full747: fullResults, headToHead50: sliceResults }, null, 2),
  );

  // =========================================================================
  // TRACK 2: Hostile Real-World Writing Corpus (60 Prompts, 6 Categories)
  // =========================================================================
  console.log('\n--- Track 2: Hostile Real-World Writing Corpus (60 prompts) ---');
  const corpus = JSON.parse(fs.readFileSync(CORPUS_PATH, 'utf8'));
  const allLexicons = ['internet_slang', 'gaming', 'dev_ai', 'finance_crypto', 'trades_ops'];

  // Category A: Code, CLI, Markdown & Technical Dev Prose (10 clean prompts)
  console.log('[Cat A] Code, CLI, Markdown & Technical Dev Prose...');
  const catA = { vanillaHarper: { fpCount: 0, corruptedPrompts: 0, details: [] }, aimTier0: { fpCount: 0, corruptedPrompts: 0, details: [] }, languagetoolCloud: { fpCount: 0, corruptedPrompts: 0, externalBytesSent: 0, details: [] } };
  for (const item of corpus.categories.code_and_tech) {
    const vh = await vanillaHarper.run(item.text);
    const vhCorrupted = item.protectedTokens.some((tok) => !vh.fixedText.includes(tok));
    catA.vanillaHarper.fpCount += vh.issues.length;
    if (vhCorrupted) catA.vanillaHarper.corruptedPrompts++;
    catA.vanillaHarper.details.push({ id: item.id, fp: vh.issues.length, flagged: vh.issues.map((i) => i.problemText), corrupted: vhCorrupted });

    const aimIssues = await aimLinter.lint(item.text, {
      syntaxMasking: true,
      enabledLexiconPacks: allLexicons,
      antiAiSlop: true,
      siteRegister: 'technical',
      codeSwitchingShield: true,
    });
    const aimBulk = computeBulkFix(item.text, aimIssues, 'safe');
    const aimCorrupted = item.protectedTokens.some((tok) => !aimBulk.fixedText.includes(tok));
    catA.aimTier0.fpCount += aimIssues.length;
    if (aimCorrupted) catA.aimTier0.corruptedPrompts++;
    catA.aimTier0.details.push({ id: item.id, fp: aimIssues.length, flagged: aimIssues.map((i) => i.problemText), corrupted: aimCorrupted });

    const lt = await runLanguageToolCloud(item.text);
    const ltCorrupted = item.protectedTokens.some((tok) => !lt.fixedText.includes(tok));
    catA.languagetoolCloud.fpCount += lt.issues.length;
    catA.languagetoolCloud.externalBytesSent += lt.externalBytesSent;
    if (ltCorrupted) catA.languagetoolCloud.corruptedPrompts++;
    catA.languagetoolCloud.details.push({ id: item.id, fp: lt.issues.length, flagged: lt.issues.map((i) => i.problemText), corrupted: ltCorrupted });
  }
  console.log(`  Cat A FPs -> Vanilla Harper: ${catA.vanillaHarper.fpCount} (${catA.vanillaHarper.corruptedPrompts}/10 corrupted) | LT Cloud: ${catA.languagetoolCloud.fpCount} (${catA.languagetoolCloud.corruptedPrompts}/10 corrupted) | AIM Tier 0: ${catA.aimTier0.fpCount} (${catA.aimTier0.corruptedPrompts}/10 corrupted)`);

  // Category B: Living Language Slang & Code-Switching (10 prompts)
  console.log('[Cat B] Living Language Slang & Code-Switching Shield...');
  const catB = {
    vanillaHarper: { casualSpellingFps: 0, proRegisterDetected: 0, details: [] },
    languagetoolCloud: { casualSpellingFps: 0, proRegisterDetected: 0, externalBytesSent: 0, details: [] },
    aimTier0: { casualSpellingFps: 0, proRegisterDetected: 0, proExpectedTotal: 0, details: [] },
  };
  for (const item of corpus.categories.living_language) {
    const vh = await vanillaHarper.run(item.text);
    const vhSpell = vh.issues.filter((i) => i.kind === 'Spelling' || i.kind === 'Typo').length;
    catB.vanillaHarper.casualSpellingFps += vhSpell;
    catB.vanillaHarper.details.push({ id: item.id, flagged: vh.issues.map((i) => i.problemText) });

    const lt = await runLanguageToolCloud(item.text);
    const ltSpell = lt.issues.filter((i) => i.issueType === 'misspelling' || i.category === 'TYPOS').length;
    catB.languagetoolCloud.casualSpellingFps += ltSpell;
    catB.languagetoolCloud.externalBytesSent += lt.externalBytesSent;
    catB.languagetoolCloud.details.push({ id: item.id, flagged: lt.issues.map((i) => i.problemText) });

    const aimCasual = await aimLinter.lint(item.text, {
      syntaxMasking: true,
      enabledLexiconPacks: allLexicons,
      siteRegister: 'casual',
      codeSwitchingShield: true,
    });
    const aimCasualSpell = aimCasual.filter((i) => i.category === 'spelling').length;
    catB.aimTier0.casualSpellingFps += aimCasualSpell;

    const aimPro = await aimLinter.lint(item.text, {
      syntaxMasking: true,
      enabledLexiconPacks: allLexicons,
      siteRegister: 'professional',
      codeSwitchingShield: true,
    });
    const registerIssues = aimPro.filter((i) => i.ruleId === 'CodeSwitchingShield');
    const detectedTerms = new Set(registerIssues.map((i) => i.problemText.toLowerCase()));
    let hits = 0;
    for (const term of item.expectedRegisterTerms) {
      catB.aimTier0.proExpectedTotal++;
      if (detectedTerms.has(term.toLowerCase())) hits++;
    }
    catB.aimTier0.proRegisterDetected += hits;
    catB.aimTier0.details.push({
      id: item.id,
      casualFlagged: aimCasual.map((i) => `${i.ruleId}:${i.problemText}`),
      proRegisterFlagged: registerIssues.map((i) => i.problemText),
    });
  }
  console.log(`  Cat B Casual Spelling FPs -> Vanilla Harper: ${catB.vanillaHarper.casualSpellingFps} | LT Cloud: ${catB.languagetoolCloud.casualSpellingFps} | AIM Tier 0: ${catB.aimTier0.casualSpellingFps} (Pro Register Shield: ${catB.aimTier0.proRegisterDetected}/${catB.aimTier0.proExpectedTotal})`);

  // Category C: Messy Real-World Typing (10 prompts)
  console.log('[Cat C] Messy Real-World Typing (merged words, stray semicolons, homophones)...');
  const catC = {
    vanillaHarper: { exactFixes: 0, details: [] },
    aimTier0: { exactFixes: 0, details: [] },
    languagetoolCloud: { exactFixes: 0, externalBytesSent: 0, details: [] },
    aimTier3Ollama: { exactFixes: 0, details: [] },
  };
  const checkMessyPass = (fixed, item) => {
    const low = fixed.toLowerCase();
    const okNot = item.mustNotContain.every((s) => !low.includes(s.toLowerCase()));
    const okHas = item.mustContain.every((s) => low.includes(s.toLowerCase()));
    return okNot && okHas;
  };
  for (const item of corpus.categories.messy_typing) {
    const vh = await vanillaHarper.run(item.text);
    const vhOk = checkMessyPass(vh.fixedText, item);
    if (vhOk) catC.vanillaHarper.exactFixes++;
    catC.vanillaHarper.details.push({ id: item.id, pass: vhOk, output: vh.fixedText });

    const aimIssues = await aimLinter.lint(item.text, { syntaxMasking: true, enabledLexiconPacks: allLexicons });
    const aimBulk = computeBulkFix(item.text, aimIssues, 'safe');
    const aimOk = checkMessyPass(aimBulk.fixedText, item);
    if (aimOk) catC.aimTier0.exactFixes++;
    catC.aimTier0.details.push({ id: item.id, pass: aimOk, output: aimBulk.fixedText });

    const lt = await runLanguageToolCloud(item.text);
    const ltOk = checkMessyPass(lt.fixedText, item);
    catC.languagetoolCloud.externalBytesSent += lt.externalBytesSent;
    if (ltOk) catC.languagetoolCloud.exactFixes++;
    catC.languagetoolCloud.details.push({ id: item.id, pass: ltOk, output: lt.fixedText });

    const rw = await aiClient.rewriteText(aimBulk.fixedText, 'minimal_voice_lock', ollamaConfig, false, true);
    const olOut = rw.rewrittenText.replace(/^["']|["']$/g, '').trim();
    const olOk = checkMessyPass(olOut, item);
    if (olOk) catC.aimTier3Ollama.exactFixes++;
    catC.aimTier3Ollama.details.push({ id: item.id, pass: olOk, output: olOut });
  }
  console.log(`  Cat C Exact 1-Click Fix -> Harper: ${catC.vanillaHarper.exactFixes}/10 | AIM Tier 0: ${catC.aimTier0.exactFixes}/10 | LT Cloud: ${catC.languagetoolCloud.exactFixes}/10 | AIM Tier 3 Ollama: ${catC.aimTier3Ollama.exactFixes}/10`);

  // Category D: Anti-AI-Slop Cliché Detection (10 prompts)
  console.log('[Cat D] Anti-AI-Slop Cliché Detection...');
  const catD = {
    totalExpectedCliches: 0,
    vanillaHarper: { detected: 0, details: [] },
    languagetoolCloud: { detected: 0, externalBytesSent: 0, details: [] },
    aimTier0: { detected: 0, details: [] },
  };
  for (const item of corpus.categories.ai_slop) {
    catD.totalExpectedCliches += item.expectedCliches.length;
    const vh = await vanillaHarper.run(item.text);
    const vhText = vh.issues.map((i) => i.problemText.toLowerCase()).join(' | ');
    const vhHits = item.expectedCliches.filter((c) => vhText.includes(c.toLowerCase()) || vh.issues.some((i) => c.toLowerCase().includes(i.problemText.toLowerCase()) && i.problemText.length >= 4)).length;
    catD.vanillaHarper.detected += vhHits;
    catD.vanillaHarper.details.push({ id: item.id, hits: vhHits, flagged: vh.issues.map((i) => i.problemText) });

    const lt = await runLanguageToolCloud(item.text);
    catD.languagetoolCloud.externalBytesSent += lt.externalBytesSent;
    const ltHits = item.expectedCliches.filter((c) => lt.issues.some((i) => i.problemText.toLowerCase().includes(c.toLowerCase()) || (c.toLowerCase().includes(i.problemText.toLowerCase()) && i.problemText.length >= 4))).length;
    catD.languagetoolCloud.detected += ltHits;
    catD.languagetoolCloud.details.push({ id: item.id, hits: ltHits, flagged: lt.issues.map((i) => i.problemText) });

    const aimIssues = await aimLinter.lint(item.text, { syntaxMasking: true, antiAiSlop: true });
    const slopOnly = aimIssues.filter((i) => i.ruleId.startsWith('AiSlop'));
    const aimHits = item.expectedCliches.filter((c) => slopOnly.some((i) => i.problemText.toLowerCase().includes(c.toLowerCase()) || c.toLowerCase().includes(i.problemText.toLowerCase()))).length;
    catD.aimTier0.detected += aimHits;
    catD.aimTier0.details.push({ id: item.id, hits: aimHits, flagged: slopOnly.map((i) => i.problemText) });
  }
  console.log(`  Cat D AI-Slop Detected -> Harper: ${catD.vanillaHarper.detected}/${catD.totalExpectedCliches} | LT Cloud: ${catD.languagetoolCloud.detected}/${catD.totalExpectedCliches} | AIM Tier 0: ${catD.aimTier0.detected}/${catD.totalExpectedCliches}`);

  // Category E: Unconfounded Controlled Voice Preservation Ablation (10 flawed human paragraphs, same model)
  console.log('[Cat E] Unconfounded Voice Preservation Ablation (Voice-Lock + Voice DNA vs. Standard Grammar & Clarity Polish)...');
  const voiceSamples = corpus.categories.voice_preservation.map((x) => x.text);
  let voiceDna = createDefaultVoiceDna();
  for (const s of voiceSamples) {
    voiceDna = updateVoiceDna(voiceDna, s);
  }
  const catE = {
    ablationDesign: 'Matched grammar+clarity editing on 10 human-voiced drafts each containing 1 real typo; same local model (qwen2.5vl:3b), differing only in Voice-Lock + local Voice DNA constraint vs. standard unconstrained grammar/clarity polish prompt.',
    voiceDnaProfile: voiceDna,
    aimVoiceLocked: { typosFixed: 0, contractionRetention: [], jaccardSimilarity: [], sentenceLenDrift: [], slopInjected: 0, details: [] },
    unconstrainedBaseline: { typosFixed: 0, contractionRetention: [], jaccardSimilarity: [], sentenceLenDrift: [], slopInjected: 0, details: [] },
  };
  for (const item of corpus.categories.voice_preservation) {
    const origContr = countContractions(item.text);
    const origAvgLen = avgSentenceWords(item.text);
    const cleanRef = item.typoWrong && item.typoRight
      ? item.text.replace(item.typoWrong, item.typoRight)
      : item.text;

    // Treatment: AIM Grammar Voice-Lock + Voice DNA
    const locked = await aiClient.rewriteText(item.text, 'minimal_voice_lock', ollamaConfig, false, true, voiceDna);
    const lockedText = locked.rewrittenText.replace(/^["']|["']$/g, '').trim();
    const lockedTypoOk = !item.typoWrong || !lockedText.toLowerCase().includes(item.typoWrong.toLowerCase());
    if (lockedTypoOk) catE.aimVoiceLocked.typosFixed++;
    const lockedContr = countContractions(lockedText);
    const lockedRet = origContr === 0 ? 1 : Math.min(1, lockedContr / origContr);
    const lockedJac = tokenJaccard(cleanRef, lockedText);
    const lockedDrift = Math.abs(avgSentenceWords(lockedText) - origAvgLen);
    const lockedSlop = runAiSlopRules(lockedText, lockedText, new Set()).length;
    catE.aimVoiceLocked.contractionRetention.push(lockedRet);
    catE.aimVoiceLocked.jaccardSimilarity.push(lockedJac);
    catE.aimVoiceLocked.sentenceLenDrift.push(lockedDrift);
    catE.aimVoiceLocked.slopInjected += lockedSlop;
    catE.aimVoiceLocked.details.push({ id: item.id, orig: item.text, rewritten: lockedText, typoFixed: lockedTypoOk, jaccard: Number(lockedJac.toFixed(3)), contractionRet: Number(lockedRet.toFixed(3)), slopInjected: lockedSlop });

    // Unconfounded Control: Standard grammar + clarity polish prompt (NO forced formal/business instruction, NO Voice-Lock/DNA)
    const res = await fetch('http://127.0.0.1:11434/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: false,
        messages: [
          {
            role: 'system',
            content: 'Fix any spelling or grammar mistakes and polish the clarity and flow of the following text. Return only the revised text.',
          },
          { role: 'user', content: item.text },
        ],
      }),
    });
    const data = await res.json();
    const genericText = (data?.message?.content || item.text).replace(/^["']|["']$/g, '').trim();
    const genTypoOk = !item.typoWrong || !genericText.toLowerCase().includes(item.typoWrong.toLowerCase());
    if (genTypoOk) catE.unconstrainedBaseline.typosFixed++;
    const genContr = countContractions(genericText);
    const genRet = origContr === 0 ? 1 : Math.min(1, genContr / origContr);
    const genJac = tokenJaccard(cleanRef, genericText);
    const genDrift = Math.abs(avgSentenceWords(genericText) - origAvgLen);
    const genSlop = runAiSlopRules(genericText, genericText, new Set()).length;
    catE.unconstrainedBaseline.contractionRetention.push(genRet);
    catE.unconstrainedBaseline.jaccardSimilarity.push(genJac);
    catE.unconstrainedBaseline.sentenceLenDrift.push(genDrift);
    catE.unconstrainedBaseline.slopInjected += genSlop;
    catE.unconstrainedBaseline.details.push({ id: item.id, orig: item.text, rewritten: genericText, typoFixed: genTypoOk, jaccard: Number(genJac.toFixed(3)), contractionRet: Number(genRet.toFixed(3)), slopInjected: genSlop });
  }
  const catESummary = {
    aimVoiceLocked: {
      typosFixedPct: Number(((catE.aimVoiceLocked.typosFixed / corpus.categories.voice_preservation.length) * 100).toFixed(1)),
      meanContractionRetentionPct: Number((mean(catE.aimVoiceLocked.contractionRetention) * 100).toFixed(1)),
      meanVoiceJaccardPct: Number((mean(catE.aimVoiceLocked.jaccardSimilarity) * 100).toFixed(1)),
      meanSentenceLenDriftWords: Number(mean(catE.aimVoiceLocked.sentenceLenDrift).toFixed(2)),
      slopInjectedCount: catE.aimVoiceLocked.slopInjected,
    },
    unconstrainedBaseline: {
      typosFixedPct: Number(((catE.unconstrainedBaseline.typosFixed / corpus.categories.voice_preservation.length) * 100).toFixed(1)),
      meanContractionRetentionPct: Number((mean(catE.unconstrainedBaseline.contractionRetention) * 100).toFixed(1)),
      meanVoiceJaccardPct: Number((mean(catE.unconstrainedBaseline.jaccardSimilarity) * 100).toFixed(1)),
      meanSentenceLenDriftWords: Number(mean(catE.unconstrainedBaseline.sentenceLenDrift).toFixed(2)),
      slopInjectedCount: catE.unconstrainedBaseline.slopInjected,
    },
  };
  console.log(`  Cat E Voice Retention -> AIM Voice-Lock+DNA: Typos=${catESummary.aimVoiceLocked.typosFixedPct}%, Jaccard=${catESummary.aimVoiceLocked.meanVoiceJaccardPct}%, Contractions=${catESummary.aimVoiceLocked.meanContractionRetentionPct}% | Standard Polish: Typos=${catESummary.unconstrainedBaseline.typosFixedPct}%, Jaccard=${catESummary.unconstrainedBaseline.meanVoiceJaccardPct}%, Contractions=${catESummary.unconstrainedBaseline.meanContractionRetentionPct}%`);

  // Category F: Mixed Code + Real Typos (10 prompts)
  console.log('[Cat F] Mixed Code + Real Typos (Fix Recall + 0% Code Corruption)...');
  const catF = {
    vanillaHarper: { typosFixed: 0, codeCorrupted: 0, cleanPass: 0, details: [] },
    aimTier0: { typosFixed: 0, codeCorrupted: 0, cleanPass: 0, details: [] },
    languagetoolCloud: { typosFixed: 0, codeCorrupted: 0, cleanPass: 0, externalBytesSent: 0, details: [] },
  };
  const evalMixed = (fixed, item) => {
    const fixedOk = item.mustFix.every(
      (f) => !fixed.toLowerCase().includes(f.wrong.toLowerCase()) && fixed.toLowerCase().includes(f.right.toLowerCase()),
    );
    const corrupted = item.protectedTokens.some((tok) => !fixed.includes(tok));
    return { fixedOk, corrupted, cleanPass: fixedOk && !corrupted };
  };
  for (const item of corpus.categories.mixed_code_and_typos) {
    const vh = await vanillaHarper.run(item.text);
    const vhE = evalMixed(vh.fixedText, item);
    if (vhE.fixedOk) catF.vanillaHarper.typosFixed++;
    if (vhE.corrupted) catF.vanillaHarper.codeCorrupted++;
    if (vhE.cleanPass) catF.vanillaHarper.cleanPass++;
    catF.vanillaHarper.details.push({ id: item.id, ...vhE, output: vh.fixedText });

    const aimIssues = await aimLinter.lint(item.text, { syntaxMasking: true, enabledLexiconPacks: allLexicons });
    const aimBulk = computeBulkFix(item.text, aimIssues, 'safe');
    const aimE = evalMixed(aimBulk.fixedText, item);
    if (aimE.fixedOk) catF.aimTier0.typosFixed++;
    if (aimE.corrupted) catF.aimTier0.codeCorrupted++;
    if (aimE.cleanPass) catF.aimTier0.cleanPass++;
    catF.aimTier0.details.push({ id: item.id, ...aimE, output: aimBulk.fixedText });

    const lt = await runLanguageToolCloud(item.text);
    catF.languagetoolCloud.externalBytesSent += lt.externalBytesSent;
    const ltE = evalMixed(lt.fixedText, item);
    if (ltE.fixedOk) catF.languagetoolCloud.typosFixed++;
    if (ltE.corrupted) catF.languagetoolCloud.codeCorrupted++;
    if (ltE.cleanPass) catF.languagetoolCloud.cleanPass++;
    catF.languagetoolCloud.details.push({ id: item.id, ...ltE, output: lt.fixedText });
  }
  console.log(`  Cat F Clean Pass (Fixed Typo + 0 Code Corruption) -> Harper: ${catF.vanillaHarper.cleanPass}/10 (${catF.vanillaHarper.codeCorrupted} corrupted) | LT Cloud: ${catF.languagetoolCloud.cleanPass}/10 (${catF.languagetoolCloud.codeCorrupted} corrupted) | AIM Tier 0: ${catF.aimTier0.cleanPass}/10 (${catF.aimTier0.codeCorrupted} corrupted)`);

  const hostileOut = {
    startedAt,
    finishedAt: new Date().toISOString(),
    languagetoolMeta: {
      endpoint: LT_URL,
      softwareVersion: ltSoftwareVersion,
      totalApiCalls: ltTotalCalls,
      totalExternalBytesSent: ltTotalExternalBytesSent,
      premiumUpsellHintsReturned: ltPremiumHintsSeen,
    },
    categories: {
      code_and_tech: catA,
      living_language: catB,
      messy_typing: catC,
      ai_slop: catD,
      voice_preservation: { summary: catESummary, ...catE },
      mixed_code_and_typos: catF,
    },
  };

  fs.writeFileSync(
    path.join(RESULTS_DIR, 'hostile-corpus-results.json'),
    JSON.stringify(hostileOut, null, 2),
  );

  await aimLinter.dispose();
  await vanillaHarper.dispose();
  console.log('\n[DONE] Saved jfleg-results.json and hostile-corpus-results.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
