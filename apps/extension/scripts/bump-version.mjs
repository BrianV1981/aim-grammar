import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');

const jsonTargets = [
  resolve(repoRoot, 'package.json'),
  resolve(repoRoot, 'packages/core/package.json'),
  resolve(repoRoot, 'apps/extension/package.json'),
  resolve(repoRoot, 'apps/extension/public/manifest.json'),
  resolve(repoRoot, 'apps/vscode/package.json'),
  resolve(repoRoot, 'apps/obsidian/package.json'),
  resolve(repoRoot, 'apps/obsidian/manifest.json'),
  resolve(repoRoot, 'apps/desktop/package.json'),
  resolve(repoRoot, 'apps/desktop/src-tauri/tauri.conf.json'),
];

const cargoTomlTargets = [
  resolve(repoRoot, 'apps/desktop/src-tauri/Cargo.toml'),
  resolve(repoRoot, 'apps/desktop/src-tauri/hud-core/Cargo.toml'),
];

const rootPkg = JSON.parse(readFileSync(jsonTargets[0], 'utf8'));
const explicit = process.argv[2];

let nextVersion = explicit;
if (!nextVersion) {
  const parts = String(rootPkg.version || '0.2.0')
    .split('.')
    .map((n) => Number.parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  parts[2] += 1;
  nextVersion = parts.join('.');
}

for (const file of jsonTargets) {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  data.version = nextVersion;
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

for (const cargoTomlTarget of cargoTomlTargets) {
  const cargoToml = readFileSync(cargoTomlTarget, 'utf8');
  const updatedCargo = cargoToml.replace(
    /(\[package\][\s\S]*?^version\s*=\s*")[^"]+(")/m,
    `$1${nextVersion}$2`,
  );
  if (updatedCargo === cargoToml && !cargoToml.includes(`version = "${nextVersion}"`)) {
    throw new Error(`Could not update [package] version in ${cargoTomlTarget}`);
  }
  writeFileSync(cargoTomlTarget, updatedCargo, 'utf8');
}

const demoHtmlTarget = resolve(repoRoot, 'docs/demo/index.html');
const demoHtml = readFileSync(demoHtmlTarget, 'utf8');
const updatedDemo = demoHtml
  .replace(/(<title>AIM Grammar v)[^ ]+( —)/, `$1${nextVersion}$2`)
  .replace(/(AIM<span>GRAMMAR<\/span> <span[^>]*>v)[^<]+(<\/span>)/, `$1${nextVersion}$2`);
writeFileSync(demoHtmlTarget, updatedDemo, 'utf8');

const prevVersion = String(rootPkg.version || '').trim();
if (prevVersion && prevVersion !== nextVersion) {
  const escapedPrev = prevVersion.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const prevRe = new RegExp(`v${escapedPrev}\\b`, 'g');
  for (const docRel of ['README.md', 'docs/USER_GUIDE.md']) {
    const docPath = resolve(repoRoot, docRel);
    const docText = readFileSync(docPath, 'utf8');
    const updatedDoc = docText.replace(prevRe, `v${nextVersion}`);
    if (updatedDoc !== docText) {
      writeFileSync(docPath, updatedDoc, 'utf8');
    }
  }
}

const obsidianManifest = JSON.parse(
  readFileSync(resolve(repoRoot, 'apps/obsidian/manifest.json'), 'utf8'),
);
const obsidianVersionsTarget = resolve(repoRoot, 'apps/obsidian/versions.json');
const obsidianVersions = JSON.parse(readFileSync(obsidianVersionsTarget, 'utf8'));
obsidianVersions[nextVersion] = obsidianManifest.minAppVersion || '1.5.0';
writeFileSync(obsidianVersionsTarget, `${JSON.stringify(obsidianVersions, null, 2)}\n`, 'utf8');

console.log(`[aim-grammar] Bumped version to ${nextVersion}`);
