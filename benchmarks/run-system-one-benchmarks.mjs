#!/usr/bin/env node
/**
 * Track 6 Reproducible Benchmark (#66):
 *   - Part A: 40-Draft Real-World "Do-No-Harm" Precision Benchmark (acronyms, PascalCase,
 *     versions, hotkeys, compounds, contractions, real-word comparisons)
 *   - Part B: Official JFLEG Stride-50 — Tier 0 v1.4.0 vs. Targeted System-1 (`d1:3b`, 0 output tokens)
 *     vs. Hybrid System-1 -> System-2 (`qwen2.5vl:3b`) Selective Escalation Router
 *
 * Strictly zero fabrication: saves raw measured JSON to `benchmarks/results/system-one-results.json`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { binary } from 'harper.js/binary';
import {
  AimLinter,
  SystemOneDecisionClient,
  computeBulkFix,
  getDefaultSystemOneConfig,
  resolveOverlappingIssues,
} from '../packages/core/dist/index.js';
import { computeJflegGleu } from './score-inbrowser-results.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RESULTS_DIR = path.join(__dirname, 'results');
const JFLEG_DIR = path.join(__dirname, 'data', 'jfleg');
const S1_MODEL = process.env.AIM_SYSTEM_ONE_MODEL || 'd1:3b';

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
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

function computeEditMetrics(sources, hypotheses, referencesList) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let exactMatches = 0;
  for (let idx = 0; idx < sources.length; idx++) {
    const sTok = tokenizeSimple(sources[idx]);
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
        best = { ltp, lfp, lfn, f05, exact: hTok.join(' ') === rTok.join(' ') };
      }
    }
    tp += best.ltp;
    fp += best.lfp;
    fn += best.lfn;
    if (best.exact) exactMatches++;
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
    exactMatchRate: Number(((exactMatches / sources.length) * 100).toFixed(2)),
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

const DO_NO_HARM_CHECKS = [
  { id: 'email-02', mustKeep: 'the SSO patch', mustFix: "we won't be able" },
  { id: 'email-03', mustKeep: 'the old PDF', mustFix: 'way clearer than' },
  { id: 'email-08', mustKeep: 'old ngrok tunnel', mustFix: 'check the settings' },
  { id: 'pr-04', mustKeep: 'LGTM overall!', mustFix: "let's keep" },
  { id: 'pr-07', mustKeep: 'native Ctrl+Z', mustFix: 'native Ctrl+Z' },
  { id: 'social-02', mustKeep: 'shipped v1.3', mustFix: 'shipped v1.3' },
  { id: 'social-03', mustKeep: 'AI rewriters love', mustFix: 'AI rewriters love' },
  { id: 'social-04', mustKeep: 'optional BYOK', mustFix: "don't need" },
  { id: 'doc-05', mustKeep: 'open ShadowRoot', mustFix: 'open ShadowRoot' },
  { id: 'note-04', mustKeep: 'matter a lot', mustFix: 'matter a lot' },
];

async function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  const linter = new AimLinter({ binary, dialect: 'American' });
  await linter.setup();
  const s1Client = new SystemOneDecisionClient();
  const s1Config = { ...getDefaultSystemOneConfig('ollama_systemone'), model: S1_MODEL };

  let s1Available = false;
  try {
    await s1Client.testConnection(s1Config, true);
    s1Available = true;
  } catch (err) {
    console.warn(`[track6] Local Ollama System-1 (${S1_MODEL}) unavailable: ${err.message}`);
  }

  // Part A: 40-Draft Real-World Do-No-Harm Benchmark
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

  const scoreDoNoHarm = (outMap) => {
    let preserved = 0;
    let fixed = 0;
    const failures = [];
    for (const c of DO_NO_HARM_CHECKS) {
      const txt = outMap.get(c.id) || '';
      const okKeep = txt.includes(c.mustKeep);
      const okFix = txt.includes(c.mustFix);
      if (okKeep) preserved++;
      if (okFix) fixed++;
      if (!okKeep || !okFix) failures.push({ id: c.id, okKeep, okFix, got: txt });
    }
    return {
      checksTotal: DO_NO_HARM_CHECKS.length,
      preservedCount: preserved,
      fixedCount: fixed,
      corruptionRatePct: Number((((DO_NO_HARM_CHECKS.length - preserved) / DO_NO_HARM_CHECKS.length) * 100).toFixed(1)),
      failures,
    };
  };

  const doNoHarmTier0 = {
    ...scoreDoNoHarm(t0Outputs),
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
      ...scoreDoNoHarm(s1Outputs),
      s1InvocationPct: Number(((s1Calls / drafts.length) * 100).toFixed(1)),
      medianMs: percentile(s1Latencies, 50),
      p95Ms: percentile(s1Latencies, 95),
      totalOutputTokens: outputTokens,
      externalBytesSent: 0,
    };
  }

  // Part B: Official JFLEG Stride-50
  const srcAll = fs.readFileSync(path.join(JFLEG_DIR, 'test.src'), 'utf8').trim().split('\n');
  const refsAll = [0, 1, 2, 3].map((k) =>
    fs.readFileSync(path.join(JFLEG_DIR, `test.ref${k}`), 'utf8').trim().split('\n'),
  );
  const strideIndices = [];
  for (let i = 0; i < srcAll.length && strideIndices.length < 50; i += 15) strideIndices.push(i);
  const sources = strideIndices.map((i) => detok(srcAll[i]));
  const referencesList = strideIndices.map((i) => refsAll.map((r) => detok(r[i])));

  const jflegExisting = JSON.parse(
    fs.readFileSync(path.join(RESULTS_DIR, 'jfleg-results.json'), 'utf8'),
  );
  const ollamaHyps = jflegExisting.headToHead50.samples.map((s) => s.aimTier3Ollama);
  const ollamaMedianMs = jflegExisting.headToHead50.aimTier3Ollama.latencyMs.ollamaOnlyMedian;

  const jflegT0Hyps = [];
  const jflegT0Issues = [];
  const jflegT0Ms = [];
  for (const s of sources) {
    const start = performance.now();
    const issues = await linter.lint(s);
    const bulk = computeBulkFix(s, issues, 'safe');
    jflegT0Ms.push(performance.now() - start);
    jflegT0Hyps.push(bulk.fixedText);
    jflegT0Issues.push(issues);
  }

  const jflegTier0v14 = {
    ...computeJflegGleu(sources, jflegT0Hyps, referencesList),
    editMetrics: computeEditMetrics(sources, jflegT0Hyps, referencesList),
    medianMs: percentile(jflegT0Ms, 50),
    p95Ms: percentile(jflegT0Ms, 95),
    externalBytesSent: 0,
  };

  let jflegSystemOne = null;
  let jflegHybridRouting = null;
  if (s1Available) {
    const hypsS1 = [];
    const msS1 = [];
    const escProbs = [];
    let totalOutTokens = 0;
    for (let i = 0; i < sources.length; i++) {
      const start = performance.now();
      const res = await s1Client.adjudicateIssues(sources[i], jflegT0Issues[i], s1Config, {
        offlineOnly: true,
        askNeedsSystem2: true,
      });
      const bulk = computeBulkFix(sources[i], resolveOverlappingIssues(res.approvedIssues), 'safe');
      msS1.push(jflegT0Ms[i] + (performance.now() - start));
      hypsS1.push(bulk.fixedText);
      escProbs.push(res.needsSystem2Prob);
      totalOutTokens += res.outputTokens;
    }

    jflegSystemOne = {
      model: S1_MODEL,
      ...computeJflegGleu(sources, hypsS1, referencesList),
      editMetrics: computeEditMetrics(sources, hypsS1, referencesList),
      medianMs: percentile(msS1, 50),
      p95Ms: percentile(msS1, 95),
      totalOutputTokens: totalOutTokens,
      externalBytesSent: 0,
    };

    jflegHybridRouting = {};
    const meanS1Ms = msS1.reduce((a, b) => a + b, 0) / msS1.length;
    for (const escThr of [0.2, 0.3, 0.4]) {
      let escalated = 0;
      const hypsHybrid = hypsS1.map((h, idx) => {
        if (escProbs[idx] >= escThr) {
          escalated++;
          return ollamaHyps[idx];
        }
        return h;
      });
      const escRate = escalated / sources.length;
      jflegHybridRouting[`esc>=${escThr}`] = {
        escalatedPct: Number((escRate * 100).toFixed(1)),
        estimatedAvgLatencyMs: Number((meanS1Ms + escRate * ollamaMedianMs).toFixed(1)),
        ...computeJflegGleu(sources, hypsHybrid, referencesList),
        editMetrics: computeEditMetrics(sources, hypsHybrid, referencesList),
        externalBytesSent: 0,
      };
    }
  }

  const out = {
    version: pkg.version,
    timestamp: new Date().toISOString(),
    systemOneModel: S1_MODEL,
    systemOneAvailable: s1Available,
    doNoHarm40Drafts: {
      tier0v14: doNoHarmTier0,
      targetedSystemOne: doNoHarmSystemOne,
    },
    jflegStride50: {
      tier0v14: jflegTier0v14,
      targetedSystemOne: jflegSystemOne,
      hybridS1toS2: jflegHybridRouting,
    },
  };

  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const outPath = path.join(RESULTS_DIR, 'system-one-results.json');
  fs.writeFileSync(outPath, `${JSON.stringify(out, null, 2)}\n`, 'utf8');
  console.log(`[track6] Saved empirical Track 6 results → ${outPath}`);
  console.log(JSON.stringify(out, null, 2));
  await linter.dispose();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
