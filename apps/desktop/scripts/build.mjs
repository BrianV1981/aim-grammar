import { build } from 'esbuild';
import { copyFileSync, cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const desktopDir = resolve(__dirname, '..');
const distDir = resolve(desktopDir, 'dist');
const iconsDir = resolve(desktopDir, 'src-tauri/icons');

mkdirSync(distDir, { recursive: true });
mkdirSync(iconsDir, { recursive: true });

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
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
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
      const t = (x + y) / (2 * size);
      let r = Math.round(14 + t * 8);
      let g = Math.round(165 - t * 25);
      let b = Math.round(115 + t * 35);

      const nx = x / size;
      const ny = y / size;
      const stroke = Math.max(0.085, 1.5 / size);
      const d1 = Math.abs(ny - 0.54 - 0.9 * (nx - 0.24));
      const in1 = nx >= 0.22 && nx <= 0.46 && d1 < stroke;
      const d2 = Math.abs(ny - 0.72 + 1.235 * (nx - 0.44));
      const in2 = nx >= 0.42 && nx <= 0.8 && d2 < stroke;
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
  ihdr[8] = 8;
  ihdr[9] = 6;

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Valid Windows ICO wrapping PNG payloads (supported natively by Windows & Tauri v2).
 */
function createIcoFromPngs(pngEntries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(pngEntries.length, 4);

  const dirEntries = [];
  let offset = 6 + pngEntries.length * 16;
  for (const { size, data } of pngEntries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0; // palette
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += data.length;
  }
  return Buffer.concat([header, ...dirEntries, ...pngEntries.map((e) => e.data)]);
}

/**
 * Valid macOS ICNS wrapping 128x128 (`ic07`) and 256x256 (`ic08`) PNG blocks.
 */
function createIcnsFromPngs(png128, png256) {
  const block = (tag, payload) => {
    const h = Buffer.alloc(8);
    h.write(tag, 0, 4, 'ascii');
    h.writeUInt32BE(payload.length + 8, 4);
    return Buffer.concat([h, payload]);
  };
  const b1 = block('ic07', png128);
  const b2 = block('ic08', png256);
  const totalLen = 8 + b1.length + b2.length;
  const header = Buffer.alloc(8);
  header.write('icns', 0, 4, 'ascii');
  header.writeUInt32BE(totalLen, 4);
  return Buffer.concat([header, b1, b2]);
}

// 1. Generate deterministic Tauri v2 native icons (PNG + ICO + ICNS)
const png32 = createIconPng(32);
const png128 = createIconPng(128);
const png256 = createIconPng(256);
writeFileSync(resolve(iconsDir, '32x32.png'), png32);
writeFileSync(resolve(iconsDir, '128x128.png'), png128);
writeFileSync(resolve(iconsDir, '128x128@2x.png'), png256);
writeFileSync(resolve(iconsDir, 'icon.png'), png256);
writeFileSync(
  resolve(iconsDir, 'icon.ico'),
  createIcoFromPngs([
    { size: 32, data: png32 },
    { size: 128, data: png128 },
    { size: 256, data: png256 },
  ]),
);
writeFileSync(resolve(iconsDir, 'icon.icns'), createIcnsFromPngs(png128, png256));

// 2. Copy HUD HTML, lazy English Profile JSONs, and lazy Reading Companion glossary to dist/ (0 KB cold-boot overhead in app.js)
copyFileSync(resolve(desktopDir, 'src/index.html'), resolve(distDir, 'index.html'));
const profilesSrc = resolve(desktopDir, '../../packages/core/profiles');
if (existsSync(profilesSrc)) {
  const profilesDest = resolve(distDir, 'assets/profiles');
  mkdirSync(profilesDest, { recursive: true });
  cpSync(profilesSrc, profilesDest, { recursive: true });
}
const readingCompanionSrc = resolve(desktopDir, '../../packages/core/reading-companion');
if (existsSync(readingCompanionSrc)) {
  const rcDest = resolve(distDir, 'assets/reading-companion');
  mkdirSync(rcDest, { recursive: true });
  cpSync(readingCompanionSrc, rcDest, { recursive: true });
}

// 3. Bundle self-contained browser HUD app (reusing @aim-grammar/core + inlined Harper WASM)
const stubNodeBuiltinsPlugin = {
  name: 'stub-node-builtins',
  setup(b) {
    b.onResolve({ filter: /^(fs|path|url|os)$/ }, (args) => ({
      path: args.path,
      namespace: 'stub-node',
    }));
    b.onLoad({ filter: /.*/, namespace: 'stub-node' }, () => ({
      contents:
        'export default {}; export function readFile() { throw new Error("Node fs unavailable in WebView"); } export const existsSync = () => false;',
      loader: 'js',
    }));
  },
};

await build({
  entryPoints: [resolve(desktopDir, 'src/app.ts')],
  outfile: resolve(distDir, 'app.js'),
  bundle: true,
  minify: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  plugins: [stubNodeBuiltinsPlugin],
  logLevel: 'silent',
});

if (!existsSync(resolve(distDir, 'app.js'))) {
  throw new Error('Failed to emit apps/desktop/dist/app.js');
}

console.log('[aim-grammar-desktop] Built HUD UI bundle and Tauri v2 icons cleanly.');
