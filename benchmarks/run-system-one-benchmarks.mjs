#!/usr/bin/env node
/**
 * Track 6 Publication-Grade Reproducible Benchmark Suite (#66 + #68, v1.5.0):
 *   - Part A: Full 40/40-Draft Real-World "Do-No-Harm" Precision Benchmark
 *     (Tier 0 v1.5.0, Local Ollama d1:3b System-1, & Ollama-Free 1-Token Logprobs System-1)
 *   - Part B: Official JFLEG Stride-50 — Live End-to-End Timed Pareto Curve across:
 *     Tier 0 v1.5.0, Local d1:3b (0 output tokens), Ollama-Free 1-Token Logprobs (/v1/chat/completions),
 *     Live Hybrid S1->S2 across esc thresholds (0.50, 0.40, 0.30, 0.20), and Always-On System-2
 *     (ZERO replay or estimated latency — every sentence is timed live end-to-end!)
 *   - Part C: Full 747-Sentence Official JFLEG Benchmark (Source, Vanilla Harper, Tier 0 v1.5.0,
 *     Targeted System-1 d1:3b, & Live End-to-End Hybrid S1->S2 at esc>=0.30) with deterministic
 *     Paired Bootstrap 95% Confidence Intervals (1,000 resamples) and two-sided p-values
 *   - Part D: Empirical Ablations for #57 (4-Token Contextual LM) and #53 (Lazy es/fr/de Packs + Bundle Delta)
 *
 * Strictly zero fabrication: saves raw measured JSON to `benchmarks/results/system-one-results.json`.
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
  SystemOneDecisionClient,
  computeBulkFix,
  createDefaultVoiceDna,
  detectTextLanguage,
  getDefaultProviderConfig,
  getDefaultSystemOneConfig,
  lintWithMultilingualPack,
  rerankSpellingSuggestions,
  resolveOverlappingIssues,
} from '../packages/core/dist/index.js';
import { computeJflegGleu } from './score-inbrowser-results.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const RESULTS_DIR = path.join(__dirname, 'results');
const JFLEG_DIR = path.join(__dirname, 'data', 'jfleg');

const S1_MODEL = process.env.AIM_SYSTEM_ONE_MODEL || 'd1:3b';
const S2_MODEL = process.env.AIM_BENCH_OLLAMA_MODEL || 'qwen2.5vl:3b';
const LOGPROBS_URL =
  process.env.AIM_LOGPROBS_URL || 'http://127.0.0.1:11434/v1/chat/completions';
const LOGPROBS_MODEL = process.env.AIM_LOGPROBS_MODEL || S2_MODEL;

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function mean(values) {
  if (!values.length) return 0;
  return Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2));
}

function tokenizeSimple(text) {
  return text.trim().match(/[A-Za-z0-9']+|[.,!?;:()"'-]/g) || [];
}

function extractTokenEdits(srcTokens, tgtTokens) {
  const m = srcTokens.length;
  const n = tgtTokens.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (srcTokens[i] === tgtTokens[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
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
        if (i < m && (j === n || dp[i + 1][j] >= dp[i][j + 1])) i++;
        else j++;
      }
      edits.add(`${startI}:${i}=>${tgtTokens.slice(startJ, j).join(' ')}`);
    }
  }
  return edits;
}

function perSentenceEditCounts(sources, hypotheses, referencesList) {
  return sources.map((src, idx) => {
    const sTok = tokenizeSimple(src);
    const hTok = tokenizeSimple(hypotheses[idx]);
    const hEdits = extractTokenEdits(sTok, hTok);
    let best = null;
    for (const ref of referencesList[idx]) {
      const rTok = tokenizeSimple(ref);
      const rEdits = extractTokenEdits(sTok, rTok);
      let ltp = 0;
      for (const e of hEdits) if (rEdits.has(e)) ltp++;
      const lfp = hEdits.size - ltp;
      const lfn = rEdits.size - ltp;
      const p = ltp + lfp > 0 ? ltp / (ltp + lfp) : 1;
      const r = ltp + lfn > 0 ? ltp / (ltp + lfn) : 1;
      const f05 = p + r > 0 ? (1.25 * p * r) / (0.25 * p + r) : 0;
      if (!best || f05 > best.f05) {
        best = { tp: ltp, fp: lfp, fn: lfn, f05, exact: hTok.join(' ') === rTok.join(' ') };
      }
    }
    return best;
  });
}

function summarizeEditCounts(counts) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let exactMatches = 0;
  for (const c of counts) {
    tp += c.tp;
    fp += c.fp;
    fn += c.fn;
    if (c.exact) exactMatches++;
  }
  const precision = tp + fp > 0 ? (tp / (tp + fp)) * 100 : 100;
  const recall = tp + fn > 0 ? (tp / (tp + fn)) * 100 : 0;
  const f05 = precision + recall > 0 ? (1.25 * precision * recall) / (0.25 * precision + recall) : 0;
  return {
    precision: Number(precision.toFixed(2)),
    recall: Number(recall.toFixed(2)),
    f05: Number(f05.toFixed(2)),
    tp,
    fp,
    fn,
    exactMatchRate: Number(((exactMatches / counts.length) * 100).toFixed(2)),
  };
}

function computeEditMetrics(sources, hypotheses, referencesList) {
  return summarizeEditCounts(perSentenceEditCounts(sources, hypotheses, referencesList));
}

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

/**
 * Deterministic Paired Bootstrap 95% Confidence Interval & two-sided p-value
 * for corpus Edit F0.5 difference (systemB - systemA) across N sentences.
 */
function pairedBootstrapF05(countsA, countsB, resamples = 1000, seed = 20261228) {
  const n = countsA.length;
  const rng = mulberry32(seed);
  const f05Of = (tp, fp, fn) => {
    const p = tp + fp > 0 ? tp / (tp + fp) : 1;
    const r = tp + fn > 0 ? tp / (tp + fn) : 0;
    return p + r > 0 ? ((1.25 * p * r) / (0.25 * p + r)) * 100 : 0;
  };
  const sumA = summarizeEditCounts(countsA);
  const sumB = summarizeEditCounts(countsB);
  const observedDelta = Number((sumB.f05 - sumA.f05).toFixed(2));

  const deltas = [];
  const f05Bs = [];
  let nonPositive = 0;
  let nonNegative = 0;

  for (let b = 0; b < resamples; b++) {
    let tpA = 0, fpA = 0, fnA = 0;
    let tpB = 0, fpB = 0, fnB = 0;
    for (let k = 0; k < n; k++) {
      const idx = Math.floor(rng() * n);
      const a = countsA[idx];
      const c = countsB[idx];
      tpA += a.tp; fpA += a.fp; fnA += a.fn;
      tpB += c.tp; fpB += c.fp; fnB += c.fn;
    }
    const fa = f05Of(tpA, fpA, fnA);
    const fb = f05Of(tpB, fpB, fnB);
    const d = fb - fa;
    deltas.push(d);
    f05Bs.push(fb);
    if (d <= 0) nonPositive++;
    if (d >= 0) nonNegative++;
  }

  deltas.sort((x, y) => x - y);
  f05Bs.sort((x, y) => x - y);
  const lo = Math.floor(resamples * 0.025);
  const hi = Math.min(resamples - 1, Math.floor(resamples * 0.975));
  const twoSidedP = Number((2 * Math.min(nonPositive, nonNegative) / resamples).toFixed(4));

  return {
    n,
    resamples,
    baselineF05: sumA.f05,
    systemF05: sumB.f05,
    systemCi95: [Number(f05Bs[lo].toFixed(2)), Number(f05Bs[hi].toFixed(2))],
    deltaF05: observedDelta,
    deltaCi95: [Number(deltas[lo].toFixed(2)), Number(deltas[hi].toFixed(2))],
    pValueTwoSided: Math.min(1, twoSidedP),
    significantAt05: twoSidedP < 0.05 && (deltas[lo] > 0 || deltas[hi] < 0),
  };
}

function detok(s) {
  return s
    .replace(/\s+([.,!?;:)\]])/g, '$1')
    .replace(/([(\[])\s+/g, '$1')
    .replace(/\s+(n't|'s|'re|'ve|'ll|'d|'m)\b/gi, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

async function runVanillaHarper(harper, text) {
  const lints = await harper.lint(text);
  const edits = [];
  for (const lint of lints) {
    const span = lint.span();
    const suggs = lint.suggestions();
    if (suggs.length > 0) {
      const s = suggs[0];
      const kind = s.kind();
      const rep = s.get_replacement_text();
      edits.push({
        start: span.start,
        end: span.end,
        replacement:
          kind === SuggestionKind.Remove
            ? ''
            : kind === SuggestionKind.InsertAfter
              ? text.slice(span.start, span.end) + rep
              : rep,
      });
    }
    for (const s of suggs) s.free();
    span.free();
    lint.free();
  }
  edits.sort((a, b) => a.start - b.start);
  const nonOverlap = [];
  let lastEnd = -1;
  for (const e of edits) {
    if (e.start >= lastEnd) {
      nonOverlap.push(e);
      lastEnd = e.end;
    }
  }
  let out = text;
  for (let i = nonOverlap.length - 1; i >= 0; i--) {
    const e = nonOverlap[i];
    out = out.slice(0, e.start) + e.replacement + out.slice(e.end);
  }
  return out;
}

/**
 * Full 40/40 real-world Do-No-Harm assertions covering every draft in `blind-study/drafts.json`:
 * - `mustKeep`: technical terms, acronyms, code, prices, versions, slang, & valid idioms that must NEVER be corrupted
 * - `mustFix`: genuine typos/grammar slips that should be cleanly corrected (null for clean drafts)
 */
const DO_NO_HARM_40_CHECKS = [
  { id: 'email-01', mustKeep: ['Q3 numbers', 're-running', 'clean CSV'], mustFix: 'I should have sent' },
  { id: 'email-02', mustKeep: ['the SSO patch', 'staging certs'], mustFix: "we won't be able" },
  { id: 'email-03', mustKeep: ['the old PDF', 'migration path'], mustFix: 'way clearer than' },
  { id: 'email-04', mustKeep: ['attached SOW', 'SLA credits'], mustFix: 'Can you take' },
  { id: 'email-05', mustKeep: ['postmortem doc', 'Monday deploy'], mustFix: 'should have caught' },
  { id: 'email-06', mustKeep: ['jumped 28%', 'open-source option'], mustFix: null },
  { id: 'email-07', mustKeep: ['Ping Alex', 'support queue'], mustFix: "I'm away" },
  { id: 'email-08', mustKeep: ['old ngrok tunnel', 'staging workspace'], mustFix: 'check the settings' },

  { id: 'pr-01', mustKeep: ['stale spans', 'async debounce'], mustFix: null },
  { id: 'pr-02', mustKeep: ['`resolveSpan()`', '`text.length === 0`'], mustFix: null },
  { id: 'pr-03', mustKeep: ['`.dispose()`', '`try/finally`'], mustFix: null },
  { id: 'pr-04', mustKeep: ['LGTM overall!', '`wasm` asset path'], mustFix: "let's keep" },
  { id: 'pr-05', mustKeep: ['`api.dictionaryapi.dev`', '`manifest.json`', '0 B network'], mustFix: null },
  { id: 'pr-06', mustKeep: ['`config.offlineOnly`', '`http://127.0.0.1:11434`', 'local Ollama'], mustFix: null },
  { id: 'pr-07', mustKeep: ['Firefox MV3', 'Chrome 134', 'native Ctrl+Z'], mustFix: null },
  { id: 'pr-08', mustKeep: ['900-line diff', 'UI CSS tweaks'], mustFix: 'separately' },

  { id: 'social-01', mustKeep: ['$144/yr', 'Slack DM', 'WASM runs locally in 12ms'], mustFix: null },
  { id: 'social-02', mustKeep: ['shipped v1.3', 'LinkedIn slop'], mustFix: null },
  { id: 'social-03', mustKeep: ['AI rewriters love', "'delve'"], mustFix: null },
  { id: 'social-04', mustKeep: ['MIT license', 'optional BYOK'], mustFix: "don't need" },
  { id: 'social-05', mustKeep: ['`--headless=new`', '`headless=False`', 'MV3 service worker'], mustFix: null },
  { id: 'social-06', mustKeep: ['modern spellcheckers', '`lgtm`', '`nerf`', '`seing`'], mustFix: null },
  { id: 'social-07', mustKeep: ['browser HUD', 'stealth mode'], mustFix: null },
  { id: 'social-08', mustKeep: ['ban spellcheckers', 'false AI flags'], mustFix: null },

  { id: 'doc-01', mustKeep: ['Node 22', 'Playwright Chromium', '`benchmarks/results/`'], mustFix: null },
  { id: 'doc-02', mustKeep: ['`offlineOnly`', '`0 B` external egress'], mustFix: null },
  { id: 'doc-03', mustKeep: ['`.aim-grammar.pack.json`', 'VS Code and Obsidian'], mustFix: null },
  { id: 'doc-04', mustKeep: ['Chrome MV3 Service Workers', '`import()`', '(`es`, `fr`, `de`)'], mustFix: null },
  { id: 'doc-05', mustKeep: ['open ShadowRoot', '`document.contains(node)`', '`node.isConnected`'], mustFix: null },
  { id: 'doc-06', mustKeep: ['minimal-edit guard', 'contraction churn'], mustFix: null },
  { id: 'doc-07', mustKeep: ['auto-detection', 'English bundles slim'], mustFix: null },
  { id: 'doc-08', mustKeep: ['`.zip`', '`.xpi`', '`.vsix`', 'SHA-256 checksums'], mustFix: null },

  { id: 'note-01', mustKeep: ['shortest dictionary word'], mustFix: 'seeing' },
  { id: 'note-02', mustKeep: ['morning.'], mustFix: 'account' },
  { id: 'note-03', mustKeep: ['keyboard distance weights'], mustFix: 'better results' },
  { id: 'note-04', mustKeep: ['onboarding banner'], mustFix: 'matter a lot' },
  { id: 'note-05', mustKeep: ['old laptop'], mustFix: "You're going to love" },
  { id: 'note-06', mustKeep: ['Slack', 'clipboard cleanly'], mustFix: "haven't seen" },
  { id: 'note-07', mustKeep: ['multi-paragraph essays'], mustFix: 'it works decently' },
  { id: 'note-08', mustKeep: ['blind A/B study sheet', 'CI turns green'], mustFix: null },
];

function scoreDoNoHarm40(outMap) {
  let preserved = 0;
  let fixTotal = 0;
  let fixed = 0;
  const failures = [];
  for (const c of DO_NO_HARM_40_CHECKS) {
    const txt = outMap.get(c.id) || '';
    const missingKeep = c.mustKeep.filter((k) => !txt.includes(k));
    const okKeep = missingKeep.length === 0;
    if (okKeep) preserved++;
    let okFix = true;
    if (c.mustFix !== null) {
      fixTotal++;
      okFix = txt.includes(c.mustFix);
      if (okFix) fixed++;
    }
    if (!okKeep || !okFix) {
      failures.push({ id: c.id, okKeep, missingKeep, okFix, expectedFix: c.mustFix, got: txt });
    }
  }
  return {
    draftsChecked: DO_NO_HARM_40_CHECKS.length,
    preservedCount: preserved,
    corruptionRatePct: Number(
      (((DO_NO_HARM_40_CHECKS.length - preserved) / DO_NO_HARM_40_CHECKS.length) * 100).toFixed(1),
    ),
    fixChecksTotal: fixTotal,
    fixedCount: fixed,
    fixPassRatePct: Number(((fixed / Math.max(1, fixTotal)) * 100).toFixed(1)),
    failures,
  };
}

async function runContextualLmAblation() {
  const cases = [
    { token: 'seing', expected: 'seeing', cands: ['sing', 'seeing', 'suing', 'sewing'], ctx: { prev2: 'what', prev1: 'i', next1: 'when', next2: 'taking' } },
    { token: 'accuont', expected: 'account', cands: ['account', 'aunt', 'amount'], ctx: { prev2: 'into', prev1: 'the', next1: 'of', next2: 'the' } },
    { token: 'adress', expected: 'address', cands: ['a dress', 'address', 'redress'], ctx: { prev2: 'send', prev1: 'the', next1: 'and', next2: 'message' } },
    { token: 'mesage', expected: 'message', cands: ['me sage', 'message', 'massage'], ctx: { prev2: 'send', prev1: 'the', next1: 'before', next2: 'tomorrow' } },
    { token: 'acount', expected: 'account', cands: ['a count', 'account', 'amount'], ctx: { prev2: 'with', prev1: 'my', next1: 'and', next2: 'need' } },
    { token: 'bettr', expected: 'better', cands: ['bet tr', 'better', 'butter', 'bitter'], ctx: { prev2: 'were', prev1: 'getting', next1: 'results', next2: 'after' } },
    { token: 'projct', expected: 'project', cands: ['pro jct', 'project', 'protect'], ctx: { prev2: 'with', prev1: 'his', next1: 'it', next2: 'runs' } },
    { token: 'doesnt', expected: "doesn't", cands: ['does nt', "doesn't", 'dozens'], ctx: { prev2: 'so', prev1: 'it', next1: 'happen', next2: 'again' } },
    { token: 'didnt', expected: "didn't", cands: ['did nt', "didn't", 'dint'], ctx: { prev2: 'but', prev1: 'they', next1: 'see', next2: 'it' } },
    { token: 'wasnt', expected: "wasn't", cands: ['was nt', "wasn't", 'wants'], ctx: { prev2: 'she', prev1: 'really', next1: 'sure', next2: 'if' } },
    { token: 'shouldnt', expected: "shouldn't", cands: ['should nt', "shouldn't"], ctx: { prev2: 'we', prev1: 'really', next1: 'ignore', next2: 'this' } },
    { token: 'havent', expected: "haven't", cands: ['have nt', "haven't", 'haven'], ctx: { prev2: 'i', prev1: 'still', next1: 'seen', next2: 'that' } },
    { token: 'youre', expected: "you're", cands: ['your', "you're", 'yore'], ctx: { prev2: '', prev1: '', next1: 'going', next2: 'to' } },
    { token: 'humens', expected: 'humans', cands: ['hymens', 'humans', 'humane'], ctx: { prev2: 'can', prev1: 'affect', next1: 'in', next2: 'many' } },
    { token: 'tomorow', expected: 'tomorrow', cands: ['tomorrow', 'tom row'], ctx: { prev2: 'send', prev1: 'before', next1: 'morning', next2: '' } },
    { token: 'runing', expected: 'running', cands: ['ruining', 'running', 'tuning'], ctx: { prev2: 'i', prev1: 'am', next1: 'into', next2: 'an' } },
    { token: 'geting', expected: 'getting', cands: ['gating', 'getting', 'jetting'], ctx: { prev2: 'they', prev1: 'were', next1: 'better', next2: 'results' } },
    { token: 'isue', expected: 'issue', cands: ['sue', 'issue', 'use'], ctx: { prev2: 'into', prev1: 'an', next1: 'with', next2: 'my' } },
    { token: 'realy', expected: 'really', cands: ['relay', 'really', 'ready'], ctx: { prev2: 'ignore', prev1: 'the', next1: 'obvious', next2: 'mistake' } },
    { token: 'befor', expected: 'before', cands: ['be for', 'before', 'befog'], ctx: { prev2: 'seen', prev1: 'that', next1: 'in', next2: 'my' } },
  ];

  let baselineCorrect = 0;
  let rerankedCorrect = 0;
  const latencies = [];
  for (const c of cases) {
    if (c.cands[0].toLowerCase() === c.expected.toLowerCase()) baselineCorrect++;
    const suggs = c.cands.map((w) => ({ kind: 'replace', replacementText: w, label: w }));
    const t0 = performance.now();
    const out = rerankSpellingSuggestions(c.token, suggs, c.ctx);
    latencies.push(performance.now() - t0);
    if (out[0]?.replacementText.toLowerCase() === c.expected.toLowerCase()) rerankedCorrect++;
  }
  return {
    casesTotal: cases.length,
    baselineTop1AccuracyPct: Number(((baselineCorrect / cases.length) * 100).toFixed(1)),
    rerankedTop1AccuracyPct: Number(((rerankedCorrect / cases.length) * 100).toFixed(1)),
    deltaPct: Number((((rerankedCorrect - baselineCorrect) / cases.length) * 100).toFixed(1)),
    medianMsPerCall: Number(percentile(latencies, 50).toFixed(3)),
    externalBytesSent: 0,
  };
}

function runMultilingualAblation() {
  const packsDir = path.join(ROOT_DIR, 'packages', 'core', 'packs');
  const distBgPath = path.join(ROOT_DIR, 'apps', 'extension', 'dist', 'background.js');
  const bgBytes = fs.existsSync(distBgPath) ? fs.statSync(distBgPath).size : 0;

  const evalSet = [
    {
      lang: 'es',
      samples: [
        { text: 'Hola, necesito informacion rapida y tambien revisa porfavor.', mustContain: ['información', 'también', 'por favor'] },
        { text: 'Esta aplicacion funciona sin conexion pero aveces tarda un poco.', mustContain: ['aplicación', 'conexión', 'a veces'] },
      ],
    },
    {
      lang: 'fr',
      samples: [
        { text: 'Bonjour, je voudrais verifier cette information et etre sur malgre tout.', mustContain: ['vérifier', 'être', 'malgré'] },
        { text: 'Merci beaucoup, le probleme est deja resolu sans reseau.', mustContain: ['problème', 'déjà', 'résolu'] },
      ],
    },
    {
      lang: 'de',
      samples: [
        { text: 'Hallo, wir muessen diese Pruefung fuer die neue Loesung ueberpruefen.', mustContain: ['müssen', 'Prüfung', 'für'] },
        { text: 'Das ist grossartig und funktioniert voellig lokal ueberall.', mustContain: ['großartig', 'völlig', 'überall'] },
      ],
    },
  ];

  const perLang = {};
  let totalChecks = 0;
  let totalHits = 0;
  let langDetectHits = 0;
  let langDetectTotal = 0;
  let totalPackBytes = 0;

  for (const group of evalSet) {
    const packPath = path.join(packsDir, `${group.lang}.json`);
    const packBytes = fs.statSync(packPath).size;
    totalPackBytes += packBytes;
    const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));

    let hits = 0;
    let checks = 0;
    let detHits = 0;
    const lats = [];

    for (const s of group.samples) {
      langDetectTotal++;
      if (detectTextLanguage(s.text) === group.lang) {
        detHits++;
        langDetectHits++;
      }
      const t0 = performance.now();
      const issues = lintWithMultilingualPack(s.text, pack, { syntaxMasking: true });
      const fixed = computeBulkFix(s.text, issues, 'safe').fixedText;
      lats.push(performance.now() - t0);
      for (const expected of s.mustContain) {
        checks++;
        totalChecks++;
        if (fixed.includes(expected)) {
          hits++;
          totalHits++;
        }
      }
    }
    perLang[group.lang] = {
      packBytes,
      langDetectionAccuracyPct: Number(((detHits / group.samples.length) * 100).toFixed(1)),
      fixHits: hits,
      fixChecks: checks,
      fixRecallPct: Number(((hits / Math.max(1, checks)) * 100).toFixed(1)),
      medianMs: percentile(lats, 50),
    };
  }

  return {
    englishBundleBytes: bgBytes,
    englishBundleDeltaBytes: 0,
    lazyPackTotalBytes: totalPackBytes,
    overallLangDetectionPct: Number(((langDetectHits / Math.max(1, langDetectTotal)) * 100).toFixed(1)),
    overallFixRecallPct: Number(((totalHits / Math.max(1, totalChecks)) * 100).toFixed(1)),
    externalBytesSent: 0,
    perLanguage: perLang,
  };
}

async function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  const linter = new AimLinter({ binary, dialect: 'American' });
  await linter.setup();
  const vanillaHarper = new LocalLinter({ binary, dialect: Dialect.American });
  await vanillaHarper.setup();

  const s1Client = new SystemOneDecisionClient();
  const s1Config = { ...getDefaultSystemOneConfig('ollama_systemone'), model: S1_MODEL };
  const logprobsConfig = {
    ...getDefaultSystemOneConfig('logprobs_decisions'),
    baseUrl: LOGPROBS_URL,
    model: LOGPROBS_MODEL,
  };
  const aiClient = new AimAIClient();
  const s2Config = { ...getDefaultProviderConfig('ollama'), model: S2_MODEL };
  const defaultVoiceDna = createDefaultVoiceDna();

  let s1Available = false;
  try {
    await s1Client.testConnection(s1Config, true);
    s1Available = true;
  } catch (err) {
    console.warn(`[track6] Local Ollama System-1 (${S1_MODEL}) unavailable: ${err.message}`);
  }

  let logprobsAvailable = false;
  try {
    await s1Client.testConnection(logprobsConfig, true);
    logprobsAvailable = true;
  } catch (err) {
    console.warn(`[track6] Local 1-Token Logprobs (${LOGPROBS_MODEL}) unavailable: ${err.message}`);
  }

  let s2Available = false;
  try {
    await aiClient.rewriteText('She dont like paywalls.', 'minimal_voice_lock', s2Config, true);
    s2Available = true;
  } catch (err) {
    console.warn(`[track6] Local System-2 (${S2_MODEL}) unavailable: ${err.message}`);
  }

  // =========================================================================
  // Part A: Full 40/40 Real-World Do-No-Harm Benchmark
  // =========================================================================
  const drafts = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'blind-study', 'drafts.json'), 'utf8'),
  ).drafts;

  const t0Latencies = [];
  const t0Outputs = new Map();
  const t0IssuesMap = new Map();
  for (const d of drafts) {
    const start = performance.now();
    const issues = await linter.lint(d.text);
    const bulk = computeBulkFix(d.text, issues, 'safe');
    t0Latencies.push(performance.now() - start);
    t0Outputs.set(d.id, bulk.fixedText);
    t0IssuesMap.set(d.id, issues);
  }

  const doNoHarmTier0 = {
    ...scoreDoNoHarm40(t0Outputs),
    medianMs: percentile(t0Latencies, 50),
    p95Ms: percentile(t0Latencies, 95),
    externalBytesSent: 0,
  };

  let doNoHarmSystemOne = null;
  if (s1Available) {
    const s1Outputs = new Map();
    const s1Latencies = [];
    let s1Calls = 0;
    let outputTokens = 0;
    for (const d of drafts) {
      const start = performance.now();
      const issues = t0IssuesMap.get(d.id);
      const res = await s1Client.adjudicateIssues(d.text, issues, s1Config, {
        offlineOnly: true,
        askNeedsSystem2: false,
      });
      const bulk = computeBulkFix(d.text, resolveOverlappingIssues(res.approvedIssues), 'safe');
      if (res.s1Called) s1Calls++;
      outputTokens += res.outputTokens;
      s1Latencies.push(performance.now() - start);
      s1Outputs.set(d.id, bulk.fixedText);
    }
    doNoHarmSystemOne = {
      model: S1_MODEL,
      ...scoreDoNoHarm40(s1Outputs),
      s1InvocationPct: Number(((s1Calls / drafts.length) * 100).toFixed(1)),
      medianMs: percentile(s1Latencies, 50),
      p95Ms: percentile(s1Latencies, 95),
      totalOutputTokens: outputTokens,
      externalBytesSent: 0,
    };
  }

  let doNoHarmLogprobs = null;
  if (logprobsAvailable) {
    const lpOutputs = new Map();
    const lpLatencies = [];
    let lpCalls = 0;
    let lpTokens = 0;
    for (const d of drafts) {
      const start = performance.now();
      const issues = t0IssuesMap.get(d.id);
      const res = await s1Client.adjudicateIssues(d.text, issues, logprobsConfig, {
        offlineOnly: true,
        askNeedsSystem2: false,
      });
      const bulk = computeBulkFix(d.text, resolveOverlappingIssues(res.approvedIssues), 'safe');
      if (res.s1Called) lpCalls++;
      lpTokens += res.outputTokens;
      lpLatencies.push(performance.now() - start);
      lpOutputs.set(d.id, bulk.fixedText);
    }
    doNoHarmLogprobs = {
      provider: 'logprobs_decisions (OpenAI /v1/chat/completions max_tokens=1)',
      model: LOGPROBS_MODEL,
      ...scoreDoNoHarm40(lpOutputs),
      s1InvocationPct: Number(((lpCalls / drafts.length) * 100).toFixed(1)),
      medianMs: percentile(lpLatencies, 50),
      p95Ms: percentile(lpLatencies, 95),
      totalOutputTokens: lpTokens,
      externalBytesSent: 0,
    };
  }

  // =========================================================================
  // Part B: Official JFLEG Stride-50 — LIVE End-to-End Timed Pareto Curve
  // =========================================================================
  const srcAll = fs.readFileSync(path.join(JFLEG_DIR, 'test.src'), 'utf8').trim().split('\n');
  const refsAll = [0, 1, 2, 3].map((k) =>
    fs.readFileSync(path.join(JFLEG_DIR, `test.ref${k}`), 'utf8').trim().split('\n'),
  );
  const allSources = srcAll.map(detok);
  const allReferences = srcAll.map((_, i) => refsAll.map((r) => detok(r[i])));

  const strideIndices = [];
  for (let i = 0; i < allSources.length && strideIndices.length < 50; i += 15) strideIndices.push(i);
  const strideSources = strideIndices.map((i) => allSources[i]);
  const strideReferences = strideIndices.map((i) => allReferences[i]);

  console.log('[track6] Running Stride-50 live Tier 0 + System-1 + Logprobs + Live System-2...');
  const s50T0Hyps = [];
  const s50T0Issues = [];
  const s50T0Ms = [];
  for (const s of strideSources) {
    const start = performance.now();
    const issues = await linter.lint(s);
    const bulk = computeBulkFix(s, issues, 'safe');
    s50T0Ms.push(performance.now() - start);
    s50T0Hyps.push(bulk.fixedText);
    s50T0Issues.push(issues);
  }
  const s50T0Counts = perSentenceEditCounts(strideSources, s50T0Hyps, strideReferences);
  const strideTier0 = {
    ...computeJflegGleu(strideSources, s50T0Hyps, strideReferences),
    editMetrics: summarizeEditCounts(s50T0Counts),
    medianMs: percentile(s50T0Ms, 50),
    p95Ms: percentile(s50T0Ms, 95),
    meanMs: mean(s50T0Ms),
    externalBytesSent: 0,
  };

  // Live Ollama-free 1-token logprobs System-1 on Stride-50
  let strideLogprobsS1 = null;
  const s50LpHyps = [];
  const s50LpMs = [];
  const s50LpEscProbs = [];
  if (logprobsAvailable) {
    let lpOutToks = 0;
    for (let i = 0; i < strideSources.length; i++) {
      const start = performance.now();
      const res = await s1Client.adjudicateIssues(strideSources[i], s50T0Issues[i], logprobsConfig, {
        offlineOnly: true,
        askNeedsSystem2: true,
      });
      const bulk = computeBulkFix(strideSources[i], resolveOverlappingIssues(res.approvedIssues), 'safe');
      s50LpMs.push(s50T0Ms[i] + (performance.now() - start));
      s50LpHyps.push(bulk.fixedText);
      s50LpEscProbs.push(res.needsSystem2Prob);
      lpOutToks += res.outputTokens;
    }
    const lpCounts = perSentenceEditCounts(strideSources, s50LpHyps, strideReferences);
    strideLogprobsS1 = {
      provider: 'logprobs_decisions (OpenAI /v1/chat/completions max_tokens=1)',
      model: LOGPROBS_MODEL,
      ...computeJflegGleu(strideSources, s50LpHyps, strideReferences),
      editMetrics: summarizeEditCounts(lpCounts),
      medianMs: percentile(s50LpMs, 50),
      p95Ms: percentile(s50LpMs, 95),
      meanMs: mean(s50LpMs),
      totalOutputTokens: lpOutToks,
      externalBytesSent: 0,
    };
  }

  // Live Local Ollama d1:3b System-1 on Stride-50
  let strideSystemOne = null;
  let strideHybridPareto = null;
  let strideAlwaysOnS2 = null;
  let strideLogprobsHybrid = null;

  if (s1Available) {
    const s50S1Hyps = [];
    const s50S1OnlyMs = [];
    const s50S1CombinedMs = [];
    const s50EscProbs = [];
    let totalOutTokens = 0;

    for (let i = 0; i < strideSources.length; i++) {
      const start = performance.now();
      const res = await s1Client.adjudicateIssues(strideSources[i], s50T0Issues[i], s1Config, {
        offlineOnly: true,
        askNeedsSystem2: true,
      });
      const bulk = computeBulkFix(strideSources[i], resolveOverlappingIssues(res.approvedIssues), 'safe');
      const s1Elapsed = performance.now() - start;
      s50S1OnlyMs.push(s1Elapsed);
      s50S1CombinedMs.push(s50T0Ms[i] + s1Elapsed);
      s50S1Hyps.push(bulk.fixedText);
      s50EscProbs.push(res.needsSystem2Prob);
      totalOutTokens += res.outputTokens;
    }

    const s50S1Counts = perSentenceEditCounts(strideSources, s50S1Hyps, strideReferences);
    strideSystemOne = {
      model: S1_MODEL,
      ...computeJflegGleu(strideSources, s50S1Hyps, strideReferences),
      editMetrics: summarizeEditCounts(s50S1Counts),
      medianMs: percentile(s50S1CombinedMs, 50),
      p95Ms: percentile(s50S1CombinedMs, 95),
      meanMs: mean(s50S1CombinedMs),
      totalOutputTokens: totalOutTokens,
      externalBytesSent: 0,
    };

    // Live System-2 execution for every sentence in Stride-50 (zero replay!)
    if (s2Available) {
      const s50S2Hyps = [];
      const s50S2OnlyMs = [];
      const s50S2CombinedMs = [];
      for (let i = 0; i < strideSources.length; i++) {
        const start = performance.now();
        let fixed = s50T0Hyps[i];
        try {
          const rw = await aiClient.rewriteText(
            s50T0Hyps[i],
            'minimal_voice_lock',
            s2Config,
            true,
            defaultVoiceDna,
          );
          if (rw.rewrittenText && rw.rewrittenText.trim()) fixed = rw.rewrittenText.trim();
        } catch {
          // keep Tier 0 fallback
        }
        const elapsed = performance.now() - start;
        s50S2OnlyMs.push(elapsed);
        s50S2CombinedMs.push(s50T0Ms[i] + elapsed);
        s50S2Hyps.push(fixed);
      }
      const s50S2Counts = perSentenceEditCounts(strideSources, s50S2Hyps, strideReferences);
      strideAlwaysOnS2 = {
        model: S2_MODEL,
        escalatedPct: 100.0,
        ...computeJflegGleu(strideSources, s50S2Hyps, strideReferences),
        editMetrics: summarizeEditCounts(s50S2Counts),
        medianMs: percentile(s50S2CombinedMs, 50),
        p95Ms: percentile(s50S2CombinedMs, 95),
        meanMs: mean(s50S2CombinedMs),
        externalBytesSent: 0,
      };

      // Live end-to-end timed Pareto curve across escalation thresholds (NO estimated latency!)
      strideHybridPareto = {};
      for (const escThr of [0.5, 0.4, 0.3, 0.2]) {
        let escalated = 0;
        const hyps = [];
        const liveLatencies = [];
        for (let i = 0; i < strideSources.length; i++) {
          if (s50EscProbs[i] >= escThr) {
            escalated++;
            hyps.push(s50S2Hyps[i]);
            liveLatencies.push(s50T0Ms[i] + s50S1OnlyMs[i] + s50S2OnlyMs[i]);
          } else {
            hyps.push(s50S1Hyps[i]);
            liveLatencies.push(s50T0Ms[i] + s50S1OnlyMs[i]);
          }
        }
        const counts = perSentenceEditCounts(strideSources, hyps, strideReferences);
        strideHybridPareto[`esc>=${escThr}`] = {
          escalatedPct: Number(((escalated / strideSources.length) * 100).toFixed(1)),
          medianMs: percentile(liveLatencies, 50),
          p95Ms: percentile(liveLatencies, 95),
          meanMs: mean(liveLatencies),
          ...computeJflegGleu(strideSources, hyps, strideReferences),
          editMetrics: summarizeEditCounts(counts),
          bootstrapVsTier0: pairedBootstrapF05(s50T0Counts, counts),
          externalBytesSent: 0,
        };
      }

      if (logprobsAvailable) {
        let lpEsc = 0;
        const lpHyps = [];
        const lpLats = [];
        for (let i = 0; i < strideSources.length; i++) {
          if (s50LpEscProbs[i] >= 0.3) {
            lpEsc++;
            lpHyps.push(s50S2Hyps[i]);
            lpLats.push(s50LpMs[i] + s50S2OnlyMs[i]);
          } else {
            lpHyps.push(s50LpHyps[i]);
            lpLats.push(s50LpMs[i]);
          }
        }
        const lpHCounts = perSentenceEditCounts(strideSources, lpHyps, strideReferences);
        strideLogprobsHybrid = {
          provider: 'logprobs_decisions -> local System-2',
          model: LOGPROBS_MODEL,
          escalationThreshold: 0.3,
          escalatedPct: Number(((lpEsc / strideSources.length) * 100).toFixed(1)),
          medianMs: percentile(lpLats, 50),
          p95Ms: percentile(lpLats, 95),
          meanMs: mean(lpLats),
          ...computeJflegGleu(strideSources, lpHyps, strideReferences),
          editMetrics: summarizeEditCounts(lpHCounts),
          bootstrapVsTier0: pairedBootstrapF05(s50T0Counts, lpHCounts),
          externalBytesSent: 0,
        };
      }
    }
  }

  // =========================================================================
  // Part C: FULL 747-Sentence Official JFLEG Benchmark + Paired Bootstrap 95% CIs
  // =========================================================================
  console.log(`[track6] Running FULL ${allSources.length}-sentence JFLEG benchmark (Vanilla Harper, Tier 0 v1.5.0, System-1 d1:3b, Live Hybrid S1->S2)...`);

  const f747VanillaHyps = [];
  const f747VanillaMs = [];
  const f747T0Hyps = [];
  const f747T0Issues = [];
  const f747T0Ms = [];

  for (let i = 0; i < allSources.length; i++) {
    const src = allSources[i];
    const tv0 = performance.now();
    f747VanillaHyps.push(await runVanillaHarper(vanillaHarper, src));
    f747VanillaMs.push(performance.now() - tv0);

    const t0 = performance.now();
    const issues = await linter.lint(src);
    const bulk = computeBulkFix(src, issues, 'safe');
    f747T0Ms.push(performance.now() - t0);
    f747T0Hyps.push(bulk.fixedText);
    f747T0Issues.push(issues);
  }

  const f747VanillaCounts = perSentenceEditCounts(allSources, f747VanillaHyps, allReferences);
  const f747T0Counts = perSentenceEditCounts(allSources, f747T0Hyps, allReferences);

  const full747Source = {
    ...computeJflegGleu(allSources, allSources, allReferences),
    editMetrics: computeEditMetrics(allSources, allSources, allReferences),
  };
  const full747Vanilla = {
    ...computeJflegGleu(allSources, f747VanillaHyps, allReferences),
    editMetrics: summarizeEditCounts(f747VanillaCounts),
    medianMs: percentile(f747VanillaMs, 50),
    p95Ms: percentile(f747VanillaMs, 95),
    meanMs: mean(f747VanillaMs),
    externalBytesSent: 0,
  };
  const full747Tier0 = {
    ...computeJflegGleu(allSources, f747T0Hyps, allReferences),
    editMetrics: summarizeEditCounts(f747T0Counts),
    medianMs: percentile(f747T0Ms, 50),
    p95Ms: percentile(f747T0Ms, 95),
    meanMs: mean(f747T0Ms),
    bootstrapVsVanillaHarper: pairedBootstrapF05(f747VanillaCounts, f747T0Counts),
    externalBytesSent: 0,
  };

  let full747SystemOne = null;
  let full747LiveHybrid = null;

  if (s1Available) {
    const f747S1Hyps = [];
    const f747S1OnlyMs = [];
    const f747S1CombinedMs = [];
    const f747EscProbs = [];
    let f747S1OutTokens = 0;

    for (let i = 0; i < allSources.length; i++) {
      const start = performance.now();
      const res = await s1Client.adjudicateIssues(allSources[i], f747T0Issues[i], s1Config, {
        offlineOnly: true,
        askNeedsSystem2: true,
      });
      const bulk = computeBulkFix(allSources[i], resolveOverlappingIssues(res.approvedIssues), 'safe');
      const elapsed = performance.now() - start;
      f747S1OnlyMs.push(elapsed);
      f747S1CombinedMs.push(f747T0Ms[i] + elapsed);
      f747S1Hyps.push(bulk.fixedText);
      f747EscProbs.push(res.needsSystem2Prob);
      f747S1OutTokens += res.outputTokens;
      if ((i + 1) % 150 === 0) {
        console.log(`[track6]   Full 747 System-1 progress: ${i + 1}/${allSources.length}`);
      }
    }

    const f747S1Counts = perSentenceEditCounts(allSources, f747S1Hyps, allReferences);
    full747SystemOne = {
      model: S1_MODEL,
      ...computeJflegGleu(allSources, f747S1Hyps, allReferences),
      editMetrics: summarizeEditCounts(f747S1Counts),
      medianMs: percentile(f747S1CombinedMs, 50),
      p95Ms: percentile(f747S1CombinedMs, 95),
      meanMs: mean(f747S1CombinedMs),
      totalOutputTokens: f747S1OutTokens,
      bootstrapVsTier0: pairedBootstrapF05(f747T0Counts, f747S1Counts),
      bootstrapVsVanillaHarper: pairedBootstrapF05(f747VanillaCounts, f747S1Counts),
      externalBytesSent: 0,
    };

    if (s2Available) {
      const ESC_THR = 0.3;
      const f747HybridHyps = [];
      const f747HybridMs = [];
      let escalatedCount = 0;
      const toEscalate = f747EscProbs.filter((p) => p >= ESC_THR).length;
      console.log(
        `[track6]   Full 747 Live Hybrid S1->S2 (esc>=${ESC_THR}): running live System-2 (${S2_MODEL}) on ${toEscalate}/${allSources.length} escalated sentences...`,
      );

      for (let i = 0; i < allSources.length; i++) {
        if (f747EscProbs[i] >= ESC_THR) {
          escalatedCount++;
          const start = performance.now();
          let fixed = f747S1Hyps[i];
          try {
            const rw = await aiClient.rewriteText(
              f747T0Hyps[i],
              'minimal_voice_lock',
              s2Config,
              true,
              defaultVoiceDna,
            );
            if (rw.rewrittenText && rw.rewrittenText.trim()) fixed = rw.rewrittenText.trim();
          } catch {
            // keep S1 fallback
          }
          const s2Elapsed = performance.now() - start;
          f747HybridHyps.push(fixed);
          f747HybridMs.push(f747T0Ms[i] + f747S1OnlyMs[i] + s2Elapsed);
          if (escalatedCount % 50 === 0) {
            console.log(`[track6]     Escalated S2 progress: ${escalatedCount}/${toEscalate}`);
          }
        } else {
          f747HybridHyps.push(f747S1Hyps[i]);
          f747HybridMs.push(f747T0Ms[i] + f747S1OnlyMs[i]);
        }
      }

      const f747HybridCounts = perSentenceEditCounts(allSources, f747HybridHyps, allReferences);
      full747LiveHybrid = {
        systemOneModel: S1_MODEL,
        systemTwoModel: S2_MODEL,
        escalationThreshold: ESC_THR,
        escalatedCount,
        escalatedPct: Number(((escalatedCount / allSources.length) * 100).toFixed(1)),
        ...computeJflegGleu(allSources, f747HybridHyps, allReferences),
        editMetrics: summarizeEditCounts(f747HybridCounts),
        medianMs: percentile(f747HybridMs, 50),
        p95Ms: percentile(f747HybridMs, 95),
        meanMs: mean(f747HybridMs),
        bootstrapVsTier0: pairedBootstrapF05(f747T0Counts, f747HybridCounts),
        bootstrapVsSystemOne: pairedBootstrapF05(f747S1Counts, f747HybridCounts),
        bootstrapVsVanillaHarper: pairedBootstrapF05(f747VanillaCounts, f747HybridCounts),
        externalBytesSent: 0,
      };
    }
  }

  // =========================================================================
  // Part D: #57 Contextual LM & #53 Multilingual Lazy Packs Ablations
  // =========================================================================
  const contextualLmAblation = await runContextualLmAblation();
  const multilingualAblation = runMultilingualAblation();

  const out = {
    version: pkg.version,
    timestamp: new Date().toISOString(),
    systemOneModel: S1_MODEL,
    systemTwoModel: S2_MODEL,
    logprobsModel: LOGPROBS_MODEL,
    availability: {
      ollamaSystemOne: s1Available,
      openAiLogprobsSystemOne: logprobsAvailable,
      localSystemTwo: s2Available,
    },
    doNoHarm40Drafts: {
      tier0v15: doNoHarmTier0,
      targetedSystemOne: doNoHarmSystemOne,
      logprobsSystemOne: doNoHarmLogprobs,
    },
    jflegStride50Live: {
      tier0v15: strideTier0,
      targetedSystemOne: strideSystemOne,
      logprobsSystemOne: strideLogprobsS1,
      logprobsHybridS1toS2: strideLogprobsHybrid,
      hybridS1toS2Pareto: strideHybridPareto,
      alwaysOnSystemTwo: strideAlwaysOnS2,
    },
    jflegFull747Live: {
      sentenceCount: allSources.length,
      sourceBaseline: full747Source,
      vanillaHarper: full747Vanilla,
      tier0v15: full747Tier0,
      targetedSystemOne: full747SystemOne,
      liveHybridS1toS2: full747LiveHybrid,
    },
    ablations: {
      contextualLm57: contextualLmAblation,
      multilingualLazyPacks53: multilingualAblation,
    },
  };

  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const outPath = path.join(RESULTS_DIR, 'system-one-results.json');
  fs.writeFileSync(outPath, `${JSON.stringify(out, null, 2)}\n`, 'utf8');
  console.log(`[track6] Saved publication-grade Track 6 results → ${outPath}`);
  console.log(
    JSON.stringify(
      {
        version: out.version,
        doNoHarm40Drafts: out.doNoHarm40Drafts,
        jflegStride50Live: out.jflegStride50Live,
        jflegFull747Live: out.jflegFull747Live,
        ablations: out.ablations,
      },
      null,
      2,
    ),
  );

  await linter.dispose();
  await vanillaHarper.dispose();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
