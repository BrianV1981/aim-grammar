#!/usr/bin/env node
/**
 * Prep & Scoring Engine for Track 5: Zero-Ollama In-Browser Neural Benchmarks (#51).
 *
 * Uses the exact same Napoles et al. (2015/2016) GLEU+ (500 deterministic Monte Carlo draws,
 * seed 20261228), LCS Token-Level Edit Precision / Recall / F0.5, Hostile Cat C pass criteria,
 * and Hostile Cat E unconfounded voice-retention formulas as `run-core-benchmarks.mjs`.
 *
 * Usage:
 *   node benchmarks/score-inbrowser-results.mjs --prepare <prep.json>
 *   node benchmarks/score-inbrowser-results.mjs --score <raw.json> <output.json>
 */

import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { binary } from 'harper.js/binary';
import {
  AimLinter,
  computeBulkFix,
  createDefaultVoiceDna,
  runAiSlopRules,
  updateVoiceDna,
} from '../packages/core/dist/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const JFLEG_DIR = path.join(__dirname, 'data', 'jfleg');
const CORPUS_PATH = path.join(__dirname, 'hostile-corpus.json');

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
  return text.trim().match(/[A-Za-z0-9']+|[.,!?;:()"'-]/g) || [];
}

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

export function computeJflegGleu(sources, hypotheses, referencesList, iterations = 500) {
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

export function computeEditF05(sources, hypotheses, referencesList) {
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

    tpTotal += bestTuple[0];
    fpTotal += bestTuple[1];
    fnTotal += bestTuple[2];
    if (isExact) exactMatches++;
  }

  const precision = tpTotal + fpTotal === 0 ? 1 : tpTotal / (tpTotal + fpTotal);
  const recall = tpTotal + fnTotal === 0 ? 0 : tpTotal / (tpTotal + fnTotal);
  const f05Denom = 0.25 * precision + recall;
  const f05 = f05Denom === 0 ? 0 : (1.25 * precision * recall) / f05Denom;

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

const CONTRACTION_RE =
  /\b(?:don't|doesn't|didn't|can't|won't|wouldn't|shouldn't|couldn't|isn't|aren't|wasn't|weren't|i'm|you're|we're|they're|it's|that's|there's|let's|i've|we've|they've|i'll|we'll)\b/gi;

function countContractions(text) {
  return (text.match(CONTRACTION_RE) || []).length;
}

function avgSentenceWords(text) {
  const words = text.match(/[A-Za-z0-9']+/g) || [];
  const sents = text.split(/[.!?\n]+/).filter((s) => s.trim().length > 0);
  return words.length / Math.max(1, sents.length);
}

function tokenJaccard(a, b) {
  const sa = new Set((a.toLowerCase().match(/[a-z0-9']+/g) || []));
  const sb = new Set((b.toLowerCase().match(/[a-z0-9']+/g) || []));
  if (sa.size === 0 && sb.size === 0) return 1;
  let inter = 0;
  for (const w of sa) {
    if (sb.has(w)) inter++;
  }
  return inter / (sa.size + sb.size - inter);
}

function checkMessyPass(fixed, item) {
  const low = fixed.toLowerCase();
  const okNot = item.mustNotContain.every((s) => !low.includes(s.toLowerCase()));
  const okHas = item.mustContain.every((s) => low.includes(s.toLowerCase()));
  return okNot && okHas;
}

function loadJflegStride50() {
  const srcLines = fs
    .readFileSync(path.join(JFLEG_DIR, 'test.src'), 'utf8')
    .trim()
    .split(/\r?\n/)
    .map(detokenizePtb);
  const refFiles = [0, 1, 2, 3].map((k) =>
    fs
      .readFileSync(path.join(JFLEG_DIR, `test.ref${k}`), 'utf8')
      .trim()
      .split(/\r?\n/)
      .map(detokenizePtb),
  );

  const indices = [];
  for (let i = 0; i < srcLines.length && indices.length < 50; i += 15) {
    indices.push(i);
  }
  return indices.map((idx) => ({
    index: idx,
    source: srcLines[idx],
    refs: refFiles.map((rf) => rf[idx]),
  }));
}

async function preparePayload(outPath) {
  const corpus = JSON.parse(fs.readFileSync(CORPUS_PATH, 'utf8'));
  const stride50 = loadJflegStride50();
  const allLexicons = ['internet_slang', 'gaming', 'dev_ai', 'finance_crypto', 'trades_ops'];

  const linter = new AimLinter({ binary });
  await linter.setup();
  // Warmup
  await linter.lint('Warmup sentence.');

  const jflegItems = [];
  for (const item of stride50) {
    const t0 = performance.now();
    const issues = await linter.lint(item.source, {
      syntaxMasking: true,
      enabledLexiconPacks: [],
    });
    const bulk = computeBulkFix(item.source, issues, 'safe');
    const tier0Ms = Number((performance.now() - t0).toFixed(2));
    jflegItems.push({
      index: item.index,
      source: item.source,
      tier0Text: bulk.fixedText,
      tier0Ms,
      refs: item.refs,
    });
  }

  const catCItems = [];
  for (const item of corpus.categories.messy_typing) {
    const t0 = performance.now();
    const issues = await linter.lint(item.text, {
      syntaxMasking: true,
      enabledLexiconPacks: allLexicons,
    });
    const bulk = computeBulkFix(item.text, issues, 'safe');
    const tier0Ms = Number((performance.now() - t0).toFixed(2));
    catCItems.push({
      id: item.id,
      text: item.text,
      tier0Text: bulk.fixedText,
      tier0Ms,
      mustContain: item.mustContain,
      mustNotContain: item.mustNotContain,
    });
  }

  const voiceSamples = corpus.categories.voice_preservation.map((x) => x.text);
  let voiceDna = createDefaultVoiceDna();
  for (const s of voiceSamples) {
    voiceDna = updateVoiceDna(voiceDna, s);
  }

  const catEItems = corpus.categories.voice_preservation.map((item) => ({
    id: item.id,
    text: item.text,
    typoWrong: item.typoWrong,
    typoRight: item.typoRight,
  }));

  const payload = {
    jflegStride50: jflegItems,
    catC: catCItems,
    catE: catEItems,
    voiceDna,
  };
  fs.writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(`[score-inbrowser] Prepared payload (${jflegItems.length} JFLEG, ${catCItems.length} Cat C, ${catEItems.length} Cat E) -> ${outPath}`);
}

function scoreRawResults(rawPath, outPath) {
  const raw = JSON.parse(fs.readFileSync(rawPath, 'utf8'));
  const corpus = JSON.parse(fs.readFileSync(CORPUS_PATH, 'utf8'));
  const stride50 = loadJflegStride50();
  const sources = stride50.map((x) => x.source);
  const refs = stride50.map((x) => x.refs);

  const scoredModels = [];

  for (const modelRun of raw.models) {
    if (modelRun.status !== 'completed') {
      scoredModels.push(modelRun);
      continue;
    }

    const hyps = modelRun.jfleg.map((r) => r.hypothesis);
    const tier2Latencies = modelRun.jfleg.map((r) => r.latencyMs);
    const combinedLatencies = modelRun.jfleg.map((r) => Number((r.latencyMs + r.tier0Ms).toFixed(2)));
    const gleuRes = computeJflegGleu(sources, hyps, refs, 500);
    const editRes = computeEditF05(sources, hyps, refs);

    // Cat C scoring
    let catCPass = 0;
    const catCDetails = [];
    for (let i = 0; i < corpus.categories.messy_typing.length; i++) {
      const item = corpus.categories.messy_typing[i];
      const out = modelRun.catC[i]?.output ?? '';
      const pass = checkMessyPass(out, item);
      if (pass) catCPass++;
      catCDetails.push({
        id: item.id,
        pass,
        output: out,
        latencyMs: modelRun.catC[i]?.latencyMs ?? 0,
      });
    }

    // Cat E scoring (for causal SLMs supporting rewrite)
    let catESummary = null;
    if (Array.isArray(modelRun.catE) && modelRun.catE.length === corpus.categories.voice_preservation.length) {
      let typosFixed = 0;
      const contrRets = [];
      const jaccards = [];
      const drifts = [];
      let slopInjected = 0;
      const details = [];

      for (let i = 0; i < corpus.categories.voice_preservation.length; i++) {
        const item = corpus.categories.voice_preservation[i];
        const rewritten = (modelRun.catE[i]?.output ?? item.text).replace(/^["']|["']$/g, '').trim();
        const origContr = countContractions(item.text);
        const origAvgLen = avgSentenceWords(item.text);
        const cleanRef =
          item.typoWrong && item.typoRight
            ? item.text.replace(item.typoWrong, item.typoRight)
            : item.text;

        const typoOk =
          !item.typoWrong || !rewritten.toLowerCase().includes(item.typoWrong.toLowerCase());
        if (typoOk) typosFixed++;
        const contrRet = origContr === 0 ? 1 : Math.min(1, countContractions(rewritten) / origContr);
        const jac = tokenJaccard(cleanRef, rewritten);
        const drift = Math.abs(avgSentenceWords(rewritten) - origAvgLen);
        const slop = runAiSlopRules(rewritten, rewritten, new Set()).length;
        contrRets.push(contrRet);
        jaccards.push(jac);
        drifts.push(drift);
        slopInjected += slop;
        details.push({
          id: item.id,
          typoFixed: typoOk,
          jaccard: Number(jac.toFixed(3)),
          contractionRet: Number(contrRet.toFixed(3)),
          slopInjected: slop,
          rewritten,
        });
      }

      catESummary = {
        typosFixedPct: Number(((typosFixed / corpus.categories.voice_preservation.length) * 100).toFixed(1)),
        meanVoiceJaccardPct: Number((mean(jaccards) * 100).toFixed(1)),
        meanContractionRetentionPct: Number((mean(contrRets) * 100).toFixed(1)),
        meanSentenceLenDriftWords: Number(mean(drifts).toFixed(2)),
        slopInjectedCount: slopInjected,
        details,
      };
    }

    scoredModels.push({
      tier: modelRun.tier,
      modelId: modelRun.modelId,
      label: modelRun.label,
      pipelineTask: modelRun.pipelineTask,
      status: 'completed',
      device: modelRun.device,
      coldLoadMs: modelRun.coldLoadMs,
      peakHeapMB: modelRun.peakHeapMB,
      postCacheNetworkAudit: modelRun.postCacheNetworkAudit,
      jflegStride50: {
        gleu: gleuRes.gleu,
        stdDev: gleuRes.stdDev,
        editMetrics: editRes,
        latencyMs: {
          tierOnlyMedian: percentile(tier2Latencies, 50),
          tierOnlyP95: percentile(tier2Latencies, 95),
          combinedMedian: percentile(combinedLatencies, 50),
          combinedP95: percentile(combinedLatencies, 95),
        },
        samples: modelRun.jfleg.slice(0, 10).map((r, idx) => ({
          index: stride50[idx].index,
          source: sources[idx],
          hypothesis: r.hypothesis,
          ref0: refs[idx][0],
          latencyMs: r.latencyMs,
        })),
      },
      hostileCatC: {
        exactFixes: catCPass,
        total: corpus.categories.messy_typing.length,
        passRatePct: Number(((catCPass / corpus.categories.messy_typing.length) * 100).toFixed(1)),
        details: catCDetails,
      },
      hostileCatE: catESummary,
    });
  }

  const finalOut = {
    startedAt: raw.startedAt,
    completedAt: new Date().toISOString(),
    version: raw.version,
    extensionPath: 'apps/extension/dist',
    environment: raw.environment,
    tier1ChromeBuiltin: raw.tier1ChromeBuiltin,
    models: scoredModels,
  };

  fs.writeFileSync(outPath, `${JSON.stringify(finalOut, null, 2)}\n`, 'utf8');
  console.log(`[score-inbrowser] Wrote scored Zero-Ollama results -> ${outPath}`);
  for (const m of scoredModels) {
    if (m.status === 'completed') {
      console.log(
        `  [${m.label}] device=${m.device} | GLEU+=${m.jflegStride50.gleu} | F0.5=${m.jflegStride50.editMetrics.f05} | CatC=${m.hostileCatC.exactFixes}/10 | combinedMedian=${m.jflegStride50.latencyMs.combinedMedian}ms | postCacheWAN=${m.postCacheNetworkAudit.externalBytesSent} B`,
      );
    } else {
      console.log(`  [${m.label}] status=${m.status} (${m.reason || ''})`);
    }
  }
}

const args = process.argv.slice(2);
if (args[0] === '--prepare' && args[1]) {
  await preparePayload(args[1]);
} else if (args[0] === '--score' && args[1] && args[2]) {
  scoreRawResults(args[1], args[2]);
} else if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.error('Usage: score-inbrowser-results.mjs --prepare <prep.json> | --score <raw.json> <out.json>');
  process.exit(1);
}
