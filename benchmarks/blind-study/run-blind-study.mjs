#!/usr/bin/env node
/**
 * Phase H (#52): Randomized Blind Human A/B Preference Study Harness.
 *
 * Strictly zero fabrication & zero automated scraping:
 * - `--generate-aim`: runs local AIM Grammar Tier 0 offline across all 40 drafts to populate
 *   `aim_grammar` candidate outputs (0 B WAN).
 * - `--blind-pack <captures.json> [seed]`: randomly permutes candidate labels (`A`, `B`, `C`, `D`)
 *   per draft using a deterministic seeded PRNG, emitting an anonymized `blind-sheet.json` for
 *   human rating and a sealed `blinding-key.json`.
 * - `--score <ratings.json> <blinding-key.json>`: unblinds human ratings across the 3 study axes
 *   (Grammar Accuracy, Preserved Original Voice, Send As-Is Without Re-Editing), computes win rates
 *   and 95% Wilson score confidence intervals, and outputs Markdown + JSON scorecards.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

export const STUDY_AXES = [
  'grammarAccuracy',
  'preservedVoice',
  'sendAsIs',
];

/**
 * Seeded Mulberry32 PRNG for reproducible blind candidate permutation.
 */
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
 * Wilson 95% confidence interval for a binomial proportion (`z = 1.959964`).
 */
export function wilsonInterval95(successes, total) {
  if (total <= 0) {
    return { rate: 0, low: 0, high: 0 };
  }
  const z = 1.959964;
  const p = successes / total;
  const denom = 1 + (z * z) / total;
  const center = (p + (z * z) / (2 * total)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * total)) / total)) / denom;
  return {
    rate: Math.round(p * 1000) / 10,
    low: Math.max(0, Math.round((center - margin) * 1000) / 10),
    high: Math.min(100, Math.round((center + margin) * 1000) / 10),
  };
}

/**
 * Produces an anonymized blind rating sheet + sealed key from captured multi-vendor outputs.
 * Each capture item: `{ id, category, original, outputs: Record<vendorName, string> }`.
 */
export function createBlindPack(captures, seed = 20261228) {
  const rng = mulberry32(seed);
  const labels = ['A', 'B', 'C', 'D', 'E', 'F'];
  const blindSheet = [];
  const key = {};

  for (const item of captures) {
    const vendors = Object.keys(item.outputs).sort();
    const shuffled = [...vendors];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    const candidates = {};
    const mapping = {};
    shuffled.forEach((vendor, idx) => {
      const label = labels[idx];
      candidates[label] = item.outputs[vendor];
      mapping[label] = vendor;
    });

    key[item.id] = mapping;
    blindSheet.push({
      id: item.id,
      category: item.category,
      original: item.original,
      candidates,
      ratings: {
        grammarAccuracyWinner: null,
        preservedVoiceWinner: null,
        sendAsIsLabels: [],
      },
    });
  }

  return {
    seed,
    blindSheet,
    blindingKey: key,
  };
}

/**
 * Unblinds completed human ratings and calculates win rates + 95% Wilson CIs per vendor.
 */
export function scoreBlindRatings(ratingsSheet, blindingKey) {
  const stats = {};
  const ensureVendor = (v) => {
    if (!stats[v]) {
      stats[v] = {
        draftsEvaluated: 0,
        grammarAccuracyWins: 0,
        preservedVoiceWins: 0,
        sendAsIsCount: 0,
      };
    }
    return stats[v];
  };

  let evaluatedDrafts = 0;
  for (const row of ratingsSheet) {
    const map = blindingKey[row.id];
    if (!map) continue;
    const r = row.ratings || {};
    if (!r.grammarAccuracyWinner && !r.preservedVoiceWinner && !(r.sendAsIsLabels?.length > 0)) {
      continue;
    }
    evaluatedDrafts++;
    for (const vendor of Object.values(map)) {
      ensureVendor(vendor).draftsEvaluated++;
    }
    if (r.grammarAccuracyWinner && map[r.grammarAccuracyWinner]) {
      ensureVendor(map[r.grammarAccuracyWinner]).grammarAccuracyWins++;
    }
    if (r.preservedVoiceWinner && map[r.preservedVoiceWinner]) {
      ensureVendor(map[r.preservedVoiceWinner]).preservedVoiceWins++;
    }
    for (const lbl of r.sendAsIsLabels || []) {
      if (map[lbl]) {
        ensureVendor(map[lbl]).sendAsIsCount++;
      }
    }
  }

  const vendors = Object.entries(stats)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([vendor, s]) => ({
      vendor,
      draftsEvaluated: s.draftsEvaluated,
      grammarAccuracy: {
        wins: s.grammarAccuracyWins,
        ...wilsonInterval95(s.grammarAccuracyWins, s.draftsEvaluated),
      },
      preservedVoice: {
        wins: s.preservedVoiceWins,
        ...wilsonInterval95(s.preservedVoiceWins, s.draftsEvaluated),
      },
      sendAsIs: {
        count: s.sendAsIsCount,
        ...wilsonInterval95(s.sendAsIsCount, s.draftsEvaluated),
      },
    }));

  return {
    evaluatedDrafts,
    vendors,
  };
}

export function renderScorecardMarkdown(scorecard) {
  const lines = [
    `## Blind Human A/B Scorecard (n = ${scorecard.evaluatedDrafts} drafts)`,
    '',
    '| System | Grammar Accuracy Win % (95% CI) | Preserved Voice Win % (95% CI) | Send As-Is % (95% CI) |',
    '|---|---:|---:|---:|',
  ];
  for (const v of scorecard.vendors) {
    lines.push(
      `| ${v.vendor} | ${v.grammarAccuracy.rate}% (${v.grammarAccuracy.low}–${v.grammarAccuracy.high}%) | ${v.preservedVoice.rate}% (${v.preservedVoice.low}–${v.preservedVoice.high}%) | ${v.sendAsIs.rate}% (${v.sendAsIs.low}–${v.sendAsIs.high}%) |`,
    );
  }
  lines.push('');
  return lines.join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];

  if (cmd === '--generate-aim') {
    const { binary } = await import('harper.js/binary');
    const { AimLinter, computeBulkFix } = await import('../../packages/core/dist/index.js');
    const corpus = JSON.parse(readFileSync(resolve(__dirname, 'drafts.json'), 'utf8'));
    const linter = new AimLinter({ binary, dialect: 'American' });
    await linter.setup();
    const captures = [];
    for (const d of corpus.drafts) {
      const issues = await linter.lint(d.text);
      const bulk = computeBulkFix(d.text, issues, 'safe');
      captures.push({
        id: d.id,
        category: d.category,
        original: d.text,
        outputs: {
          aim_grammar_tier0: bulk.fixedText,
          grammarly_pro: null,
          languagetool_premium: null,
          quillbot_premium: null,
        },
      });
    }
    await linter.dispose();
    const outPath = resolve(__dirname, 'captures-template.json');
    writeFileSync(outPath, `${JSON.stringify({ version: 1, captures }, null, 2)}\n`, 'utf8');
    console.log(`[blind-study] Generated AIM Grammar Tier 0 outputs for ${captures.length} drafts → ${outPath}`);
    return;
  }

  if (cmd === '--blind-pack') {
    const inPath = resolve(args[1]);
    const seed = args[2] ? Number.parseInt(args[2], 10) : 20261228;
    const raw = JSON.parse(readFileSync(inPath, 'utf8'));
    const complete = raw.captures.filter((c) =>
      Object.values(c.outputs).every((v) => typeof v === 'string' && v.trim().length > 0),
    );
    if (complete.length === 0) {
      throw new Error('No complete multi-vendor captures found. Fill in vendor outputs before blinding.');
    }
    const pack = createBlindPack(complete, seed);
    writeFileSync(
      resolve(__dirname, 'blind-sheet.json'),
      `${JSON.stringify({ seed: pack.seed, drafts: pack.blindSheet }, null, 2)}\n`,
      'utf8',
    );
    writeFileSync(
      resolve(__dirname, 'blinding-key.json'),
      `${JSON.stringify({ seed: pack.seed, key: pack.blindingKey }, null, 2)}\n`,
      'utf8',
    );
    console.log(`[blind-study] Created randomized blind sheet for ${complete.length} drafts (seed=${seed}).`);
    return;
  }

  if (cmd === '--score') {
    const ratings = JSON.parse(readFileSync(resolve(args[1]), 'utf8'));
    const keyObj = JSON.parse(readFileSync(resolve(args[2]), 'utf8'));
    const scorecard = scoreBlindRatings(ratings.drafts ?? ratings, keyObj.key ?? keyObj);
    console.log(renderScorecardMarkdown(scorecard));
    return;
  }

  console.log('Usage: node run-blind-study.mjs [--generate-aim | --blind-pack <captures.json> [seed] | --score <ratings.json> <blinding-key.json>]');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
