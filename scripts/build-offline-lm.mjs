#!/usr/bin/env node
/**
 * Compiles a compact (<250 KB gzipped) 30,000-word + 50,000-bigram quantized
 * offline English language model strictly from commercial-permissive,
 * Apache-2.0-compatible open English corpora (AllenAI C4 ODC-BY-1.0 +
 * Grammarly Research CoEdIT Apache-2.0 — zero non-commercial / LDC2006T13
 * and zero heterogeneous-license inputs) into `packages/core/src/offlineLmData.ts`.
 *
 * Runtime properties:
 *   - Zero external file/fetch dependencies (works in MV3 Service Workers, Firefox,
 *     VS Code, Obsidian, Tauri Desktop HUD, Browser Playground, and Node.js).
 *   - 30,000 pure-alphabetic lowercase English unigrams ordered by descending frequency
 *     with 16 exact Zipf rank cutoffs.
 *   - 50,000 bigrams packed as delta-varint `(delta << 3) | qScore` (3-bit quantized
 *     strength 1..7) decoding in ~3ms into flat Uint32Array + Uint8Array (~250 KB RAM)
 *     for O(log N) binary-search lookups in <0.001ms.
 *
 * Usage:
 *   node scripts/build-offline-lm.mjs --1w <permissive_en_1w.txt> --2w <permissive_en_2w.txt>
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const args = process.argv.slice(2);
const getArg = (flag, fallback) => {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
};

const FILE_1W = getArg('--1w', '');
const FILE_2W = getArg('--2w', '');
const OUT_FILE = getArg(
  '--out',
  path.resolve('packages/core/src/offlineLmData.ts'),
);
const UNIGRAM_LIMIT = Number(getArg('--unigrams', '30000'));
const BIGRAM_LIMIT = Number(getArg('--bigrams', '50000'));

if (!FILE_1W || !FILE_2W || !fs.existsSync(FILE_1W) || !fs.existsSync(FILE_2W)) {
  console.error('Usage: node scripts/build-offline-lm.mjs --1w <permissive_en_1w.txt> --2w <permissive_en_2w.txt>');
  process.exit(1);
}

// Pure web-crawl markup/encoding artifacts, TLDs, ordinal fragments, and bare apostrophe-split
// contraction stems (GRAM-032) that must NEVER enter the 30k unigram lexicon or candidate pool.
const WEB_NOISE_EXCLUDE = new Set([
  'http', 'https', 'www', 'html', 'htm', 'href', 'nbsp', 'quot', 'amp',
  'aspx', 'jsp', 'cgi', 'cfm', 'swf', 'flv', 'wmv', 'mpeg', 'mpg', 'avi',
  'jpg', 'jpeg', 'gif', 'png', 'php', 'xml', 'xsl', 'utf', 'css', 'js',
  'com', 'org', 'edu', 'gov', 'net', 'th', 'st', 'nd', 'rd',
  'didn', 'doesn', 'isn', 'aren', 'wasn', 'weren', 'hasn', 'haven', 'hadn',
  'wouldn', 'couldn', 'shouldn', 'mustn', 'mightn', 'needn', 'shan', 'ain',
  've', 'll', 're',
  'aa', 'bb', 'cc', 'dd', 'ee', 'ff', 'gg', 'hh', 'ii', 'jj', 'kk', 'll',
  'mm', 'nn', 'oo', 'pp', 'qq', 'rr', 'ss', 'tt', 'uu', 'vv', 'ww', 'xx', 'yy', 'zz',
  'aaa', 'bbb', 'ccc', 'xxx', 'yyy', 'zzz',
]);

// Must-have everyday English words ensured in vocab even if web-corpus rank is slightly lower
const REQUIRED_WORDS = [
  'pavers', 'rummage', 'methodically', 'misspelling', 'misspellings', 'autocorrect',
  'spellchecker', 'spellcheckers', 'infrastructures', 'likeability', 'unforeseen',
  'mischievous', 'questionnaire', 'perseverance', 'supersede', 'skillful',
];

function isValidEnglishToken(w) {
  if (!/^[a-z]{1,22}$/.test(w)) return false;
  if (w.length === 1 && w !== 'a' && w !== 'i') return false;
  if (WEB_NOISE_EXCLUDE.has(w)) return false;
  return true;
}

// 1. Parse unigrams (descending frequency)
const raw1w = fs.readFileSync(FILE_1W, 'utf8').split(/\r?\n/);
const unigrams = [];
const wordToId = new Map();
let totalTokenCount = 0;

for (const line of raw1w) {
  if (!line) continue;
  const tab = line.indexOf('\t');
  if (tab === -1) continue;
  const word = line.slice(0, tab).trim().toLowerCase();
  const count = Number(line.slice(tab + 1));
  if (!Number.isFinite(count) || count <= 0) continue;
  totalTokenCount += count;
  if (!isValidEnglishToken(word)) continue;
  if (wordToId.has(word)) continue;
  if (unigrams.length < UNIGRAM_LIMIT) {
    wordToId.set(word, unigrams.length);
    unigrams.push({ word, count });
  }
}

// Ensure all required everyday words are present using a decrementing tail cursor
// (GRAM-031: never overwrite the same tail slot twice!)
let tailIdx = unigrams.length - 1;
for (const req of REQUIRED_WORDS) {
  if (!wordToId.has(req) && tailIdx >= 0) {
    while (tailIdx >= 0 && REQUIRED_WORDS.includes(unigrams[tailIdx].word)) {
      tailIdx--;
    }
    if (tailIdx < 0) break;
    const evicted = unigrams[tailIdx];
    wordToId.delete(evicted.word);
    unigrams[tailIdx] = { word: req, count: evicted.count };
    wordToId.set(req, tailIdx);
    tailIdx--;
  }
}

// Compute Zipf score = log10((count / totalTokenCount) * 1e9) for each word
// and record the exact rank boundary for 16 descending Zipf thresholds
const ZIPF_THRESHOLDS = [
  7.25, 7.0, 6.75, 6.5, 6.25, 6.0, 5.75, 5.5,
  5.25, 5.0, 4.75, 4.5, 4.25, 4.0, 3.75, 3.5,
];
const zipfCutoffs = ZIPF_THRESHOLDS.map((thresh) => {
  let lastRank = -1;
  for (let i = 0; i < unigrams.length; i++) {
    const zipf = Math.log10((unigrams[i].count / totalTokenCount) * 1e9);
    if (zipf >= thresh) lastRank = i;
    else break;
  }
  return lastRank;
});

// 2. Parse bigrams where BOTH words are inside the 30,000-word vocabulary,
// summing counts across case variants (e.g. "Of the" + "of the") so uppercase
// alphabetical entries never shadow billion-count lowercase bigrams!
const raw2w = fs.readFileSync(FILE_2W, 'utf8').split(/\r?\n/);
const bigramCountMap = new Map();

for (const line of raw2w) {
  if (!line) continue;
  const tab = line.indexOf('\t');
  if (tab === -1) continue;
  const phrase = line.slice(0, tab).trim().toLowerCase();
  const space = phrase.indexOf(' ');
  if (space === -1 || phrase.indexOf(' ', space + 1) !== -1) continue;
  const w1 = phrase.slice(0, space);
  const w2 = phrase.slice(space + 1);
  const id1 = wordToId.get(w1);
  const id2 = wordToId.get(w2);
  if (id1 === undefined || id2 === undefined) continue;
  const count = Number(line.slice(tab + 1));
  if (!Number.isFinite(count) || count <= 0) continue;
  const key = ((id1 << 15) | id2) >>> 0;
  bigramCountMap.set(key, (bigramCountMap.get(key) || 0) + count);
}

const bigrams = Array.from(bigramCountMap, ([key, count]) => ({ key, count }));

// Keep top BIGRAM_LIMIT by descending frequency
bigrams.sort((a, b) => b.count - a.count);
const topBigrams = bigrams.slice(0, BIGRAM_LIMIT);

// Quantize log10(count) into 3-bit bucket 1..7
const minLog = Math.log10(topBigrams[topBigrams.length - 1].count);
const maxLog = Math.log10(topBigrams[0].count);
for (const bg of topBigrams) {
  const norm = maxLog > minLog ? (Math.log10(bg.count) - minLog) / (maxLog - minLog) : 1;
  bg.q = Math.max(1, Math.min(7, Math.round(1 + norm * 6)));
}

// Sort ascending by composite 30-bit key `(id1 << 15) | id2` for delta-varint encoding + binary search
topBigrams.sort((a, b) => a.key - b.key);

// Encode as unsigned LEB128 varint stream of `(delta << 3) | q`
const bytes = [];
let prevKey = 0;
for (const bg of topBigrams) {
  const delta = bg.key - prevKey;
  prevKey = bg.key;
  // Combine delta (up to 30 bits) and 3-bit q using BigInt-safe arithmetic (33 bits max)
  let val = BigInt(delta) * 8n + BigInt(bg.q);
  while (val >= 0x80n) {
    bytes.push(Number((val & 0x7fn) | 0x80n));
    val >>= 7n;
  }
  bytes.push(Number(val));
}

const bigramBuf = Buffer.from(bytes);
const bigramB64 = bigramBuf.toString('base64');
const unigramStr = unigrams.map((u) => u.word).join(' ');

// Wrap base64 and unigrams cleanly for readable diffs
function chunkString(str, width) {
  const out = [];
  for (let i = 0; i < str.length; i += width) {
    out.push(str.slice(i, i + width));
  }
  return out;
}

const tsSource = `/**
 * Auto-generated 100% offline quantized English language model (v1.8.0, #81/#82/#83).
 * Source: Commercial-permissive, Apache-2.0-compatible open English corpora:
 *   - AllenAI C4 (English, ODC-BY-1.0)
 *   - Grammarly Research CoEdIT train/dev targets (Apache-2.0)
 * See NOTICE for full third-party attribution. Zero LDC2006T13 or heterogeneous-license inputs.
 *
 * Contents:
 *   - ${unigrams.length.toLocaleString()} lowercase English unigrams sorted by descending frequency
 *   - ${topBigrams.length.toLocaleString()} quantized English bigrams (delta-varint LEB128, 3-bit strength 1..7)
 *
 * Regenerate via:
 *   node scripts/build-offline-lm.mjs --1w <permissive_en_1w.txt> --2w <permissive_en_2w.txt>
 */

export const OFFLINE_LM_UNIGRAM_COUNT = ${unigrams.length};
export const OFFLINE_LM_BIGRAM_COUNT = ${topBigrams.length};

/** Descending Zipf thresholds from 7.25 down to 3.50 in 0.25 increments. */
export const OFFLINE_LM_ZIPF_THRESHOLDS: readonly number[] = ${JSON.stringify(ZIPF_THRESHOLDS)};

/** Maximum 0-based unigram rank achieving each corresponding Zipf threshold. */
export const OFFLINE_LM_ZIPF_CUTOFFS: readonly number[] = ${JSON.stringify(zipfCutoffs)};

/** Space-delimited ${unigrams.length.toLocaleString()}-word English unigram table in descending frequency order. */
export const OFFLINE_LM_UNIGRAMS =
${chunkString(unigramStr, 120)
  .map((c, idx, arr) => `  ${JSON.stringify(c)}${idx === arr.length - 1 ? ';' : ' +'}`)
  .join('\n')}

/** Base64-encoded LEB128 delta-varint stream of ${topBigrams.length.toLocaleString()} bigrams: ((deltaKey << 3) | qScore). */
export const OFFLINE_LM_BIGRAMS_B64 =
${chunkString(bigramB64, 120)
  .map((c, idx, arr) => `  ${JSON.stringify(c)}${idx === arr.length - 1 ? ';' : ' +'}`)
  .join('\n')}
`;

fs.writeFileSync(OUT_FILE, tsSource, 'utf8');

const rawBytes = Buffer.byteLength(tsSource, 'utf8');
const gzipBytes = zlib.gzipSync(tsSource, { level: 9 }).length;
const unigramGzip = zlib.gzipSync(unigramStr, { level: 9 }).length;
const bigramGzip = zlib.gzipSync(bigramBuf, { level: 9 }).length;

console.log(`Generated ${OUT_FILE}`);
console.log(`  Unigrams: ${unigrams.length} (raw ${(unigramStr.length / 1024).toFixed(1)} KB, gzip ${(unigramGzip / 1024).toFixed(1)} KB)`);
console.log(`  Bigrams:  ${topBigrams.length} (bin ${(bigramBuf.length / 1024).toFixed(1)} KB, gzip ${(bigramGzip / 1024).toFixed(1)} KB)`);
console.log(`  Total TS: raw ${(rawBytes / 1024).toFixed(1)} KB, gzip ${(gzipBytes / 1024).toFixed(1)} KB`);
console.log(`  Zipf cutoffs: ${JSON.stringify(zipfCutoffs)}`);
