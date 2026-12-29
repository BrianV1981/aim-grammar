import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const chromeDist = resolve(rootDir, 'dist');
const firefoxDist = resolve(rootDir, 'dist-firefox');

if (!existsSync(chromeDist)) {
  throw new Error('Chromium dist/ missing — run `npm run build` before `npm run build:firefox`.');
}

if (existsSync(firefoxDist)) {
  rmSync(firefoxDist, { recursive: true, force: true });
}
cpSync(chromeDist, firefoxDist, { recursive: true });

const manifestPath = resolve(firefoxDist, 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

// Adapt Chromium MV3 manifest cleanly to Firefox MV3 WebExtension spec
manifest.permissions = (manifest.permissions || []).filter((p) => p !== 'offscreen');
manifest.background = {
  scripts: ['background.js'],
  type: 'module',
};
manifest.browser_specific_settings = {
  gecko: {
    id: 'aim-grammar@brianv1981.dev',
    strict_min_version: '121.0',
    data_collection_permissions: {
      required: ['none'],
    },
  },
};

writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log('[aim-grammar] Firefox MV3 extension built cleanly to', firefoxDist);
