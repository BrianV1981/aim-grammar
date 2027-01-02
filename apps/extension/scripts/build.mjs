import { build } from 'esbuild';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const distDir = resolve(rootDir, 'dist');
const assetsDir = resolve(distDir, 'assets');

// Clean dist
if (existsSync(distDir)) {
  rmSync(distDir, { recursive: true, force: true });
}
mkdirSync(assetsDir, { recursive: true });

// Generate clean crisp PNG icons (emerald + slate badge with white "A" mark)
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const rCorner = size * 0.22;
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter type None
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      // Rounded square mask
      const cx = Math.min(x, size - 1 - x);
      const cy = Math.min(y, size - 1 - y);
      let inside = true;
      if (cx < rCorner && cy < rCorner) {
        const dx = rCorner - cx;
        const dy = rCorner - cy;
        inside = dx * dx + dy * dy <= rCorner * rCorner;
      }
      if (!inside) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }
      // Subtle emerald-to-teal diagonal gradient background
      const t = (x + y) / (2 * size);
      let r = Math.round(14 + t * 8);
      let g = Math.round(165 - t * 25);
      let b = Math.round(115 + t * 35);

      // Draw crisp checkmark/pen nib accent in center
      const nx = x / size;
      const ny = y / size;
      const stroke = Math.max(0.085, 1.5 / size);
      // Left leg of checkmark: (0.24, 0.54) -> (0.44, 0.72)
      const d1 = Math.abs((ny - 0.54) - 0.9 * (nx - 0.24));
      const in1 = nx >= 0.22 && nx <= 0.46 && d1 < stroke;
      // Right leg of checkmark: (0.44, 0.72) -> (0.78, 0.30)
      const d2 = Math.abs((ny - 0.72) + 1.235 * (nx - 0.44));
      const in2 = nx >= 0.42 && nx <= 0.80 && d2 < stroke;

      if (in1 || in2) {
        r = 255;
        g = 255;
        b = 255;
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [16, 32, 48, 128]) {
  writeFileSync(resolve(assetsDir, `icon-${size}.png`), createIconPng(size));
}

// Copy static public assets (manifest, html, css) and stamp version from package.json
cpSync(resolve(rootDir, 'public'), distDir, { recursive: true });
const extPkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'));
const distManifestPath = resolve(distDir, 'manifest.json');
const distManifest = JSON.parse(readFileSync(distManifestPath, 'utf8'));
distManifest.version = extPkg.version;
writeFileSync(distManifestPath, `${JSON.stringify(distManifest, null, 2)}\n`, 'utf8');

// Copy Harper WASM binary into dist/assets/
const wasmCandidates = [
  resolve(rootDir, '../../node_modules/harper.js/dist/harper_wasm_bg.wasm'),
  resolve(rootDir, 'node_modules/harper.js/dist/harper_wasm_bg.wasm'),
];
const wasmSource = wasmCandidates.find((p) => existsSync(p));
if (!wasmSource) {
  throw new Error('Could not locate harper_wasm_bg.wasm in node_modules/harper.js/dist/');
}
copyFileSync(wasmSource, resolve(assetsDir, 'harper.wasm'));

// Copy modular opt-in multilingual JSON packs (es/fr/de) as lazy runtime assets (0% English bundle bloat)
const langPacksSrc = resolve(rootDir, '../../packages/core/packs');
const langPacksDest = resolve(assetsDir, 'lang');
if (existsSync(langPacksSrc)) {
  cpSync(langPacksSrc, langPacksDest, { recursive: true });
}

// Copy modular tolerance-only English Profile JSON layers as lazy runtime assets (0 KB cold-boot overhead)
const profileLayersSrc = resolve(rootDir, '../../packages/core/profiles');
const profileLayersDest = resolve(assetsDir, 'profiles');
if (existsSync(profileLayersSrc)) {
  cpSync(profileLayersSrc, profileLayersDest, { recursive: true });
}

// Copy lazy Historical Literature Reading & Learning Companion glossary (#133, 0 KB cold-boot overhead)
const readingCompanionSrc = resolve(rootDir, '../../packages/core/reading-companion');
const readingCompanionDest = resolve(assetsDir, 'reading-companion');
if (existsSync(readingCompanionSrc)) {
  cpSync(readingCompanionSrc, readingCompanionDest, { recursive: true });
}

// Copy single required ONNX Runtime WebGPU/SIMD WASM asset (jsep supports both WebGPU and SIMD WASM)
const ortDistCandidates = [
  resolve(rootDir, '../../node_modules/onnxruntime-web/dist'),
  resolve(rootDir, 'node_modules/onnxruntime-web/dist'),
];
const ortDist = ortDistCandidates.find((p) => existsSync(p));
if (!ortDist) {
  throw new Error('Could not locate onnxruntime-web/dist in node_modules');
}
const ortOutDir = resolve(assetsDir, 'ort');
mkdirSync(ortOutDir, { recursive: true });
for (const file of [
  'ort-wasm-simd-threaded.jsep.mjs',
  'ort-wasm-simd-threaded.jsep.wasm',
]) {
  const src = resolve(ortDist, file);
  if (!existsSync(src)) {
    throw new Error(`Required ONNX Runtime file missing: ${src}`);
  }
  copyFileSync(src, resolve(ortOutDir, file));
}

const stubNodeBuiltinsPlugin = {
  name: 'stub-node-builtins',
  setup(b) {
    b.onResolve({ filter: /^crypto$/ }, () => ({ path: 'crypto', namespace: 'shim-crypto' }));
    b.onLoad({ filter: /.*/, namespace: 'shim-crypto' }, () => ({
      contents: 'export default globalThis.crypto; export const webcrypto = globalThis.crypto;',
      loader: 'js',
    }));
    b.onResolve({ filter: /^(fs|path|url|os|sharp|onnxruntime-node)$/ }, (args) => ({
      path: args.path,
      namespace: 'stub-node',
    }));
    b.onLoad({ filter: /.*/, namespace: 'stub-node' }, () => ({
      contents:
        'export default {}; export function readFile() { throw new Error("Node fs unavailable in browser"); } export const existsSync = () => false;',
      loader: 'js',
    }));
  },
};

const sharedOptions = {
  bundle: true,
  minify: true,
  sourcemap: false,
  target: 'chrome120',
  logLevel: 'info',
  plugins: [stubNodeBuiltinsPlugin],
};

// Build Background Service Worker (ESM)
await build({
  ...sharedOptions,
  entryPoints: [resolve(rootDir, 'src/background/index.ts')],
  outfile: resolve(distDir, 'background.js'),
  format: 'esm',
  platform: 'browser',
});

// Build MV3 Offscreen Local Neural GEC Engine (ESM)
await build({
  ...sharedOptions,
  entryPoints: [resolve(rootDir, 'src/offscreen/index.ts')],
  outfile: resolve(distDir, 'offscreen.js'),
  format: 'esm',
  platform: 'browser',
});

// Build Content Script (IIFE - zero chunk imports in MV3 content scripts)
await build({
  ...sharedOptions,
  entryPoints: [resolve(rootDir, 'src/content/index.ts')],
  outfile: resolve(distDir, 'content.js'),
  format: 'iife',
  platform: 'browser',
});

// Build Popup & Dashboard UI scripts (IIFE)
await build({
  ...sharedOptions,
  entryPoints: [resolve(rootDir, 'src/popup/index.ts')],
  outfile: resolve(distDir, 'popup.js'),
  format: 'iife',
  platform: 'browser',
});

await build({
  ...sharedOptions,
  entryPoints: [resolve(rootDir, 'src/dashboard/index.ts')],
  outfile: resolve(distDir, 'dashboard.js'),
  format: 'iife',
  platform: 'browser',
});

console.log('[aim-grammar] Extension built cleanly to', distDir);
