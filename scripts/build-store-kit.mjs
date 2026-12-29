#!/usr/bin/env node
/**
 * Pure-Node Store Submission Kit packager (`npm run package:store-kit`).
 *
 * Produces a drag-and-drop submission folder at `release/store-kit/` containing:
 *   1. `chrome-edge/`   — Chrome Web Store & Microsoft Edge Add-ons (.zip, 1280x800 RGB PNGs,
 *                         440x280 & 1400x560 RGB promo tiles, 128x128 icon, CWS_SUBMISSION_FORM.md)
 *   2. `firefox-amo/`   — Firefox Add-ons (.xpi, clean reproducible source .zip without node_modules/dist,
 *                         BUILD_INSTRUCTIONS.txt, AMO_SUBMISSION_FORM.md)
 *   3. `vscode-openvsx/`— VS Code Marketplace & Open VSX (.vsix + PUBLISH_COMMANDS.txt)
 *   4. `obsidian/`      — Obsidian Community Plugins (main.js, manifest.json, styles.css, versions.json,
 *                         .zip, community-plugins-entry.json, OBSIDIAN_PR_GUIDE.md)
 *   5. `START_HERE.md` & `STORE_KIT_SHA256SUMS.txt`
 *
 * Optional `--mirror-win` flag mirrors `release/store-kit/` to `/mnt/c/Users/<winUser>/aim-grammar-store-kit`
 * (or `AIM_WIN_STORE_KIT_DIR`) on WSL2 so you can drag-and-drop directly from Windows File Explorer.
 */

import { createHash } from 'node:crypto';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildZipBuffer, packageAll } from './package-all.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..');

const STORE_SCREENSHOT_FILES = [
  '01-inline-code-masking-1280x800.png',
  '02-bulk-fix-diff-receipt-1280x800.png',
  '03-slang-decoder-lens-1280x800.png',
  '04-micro-thesaurus-ai-slop-1280x800.png',
  '05-cockpit-privacy-firewall-1280x800.png',
];

const PROMO_TILE_FILES = [
  'small-promo-440x280.png',
  'marquee-promo-1400x560.png',
];

function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function collectFilteredTree(rootDir, relSubPath, excludedNames) {
  const entries = [];
  const startDir = resolve(rootDir, relSubPath);
  if (!existsSync(startDir)) return entries;

  const walk = (currentDir) => {
    for (const item of readdirSync(currentDir).sort()) {
      if (excludedNames.has(item)) continue;
      const fullPath = resolve(currentDir, item);
      const st = statSync(fullPath);
      if (st.isDirectory()) {
        walk(fullPath);
      } else if (st.isFile()) {
        const rel = relative(rootDir, fullPath).split(/[/\\]/).join('/');
        entries.push({ name: rel, data: readFileSync(fullPath) });
      }
    }
  };
  walk(startDir);
  return entries;
}

function buildFirefoxSourceZip(rootDir, version, buildInstructions) {
  const excluded = new Set([
    'node_modules',
    'dist',
    'dist-firefox',
    '.git',
    'release',
    'coverage',
    'tests',
    'test-results',
  ]);

  const rootFiles = ['package.json', 'package-lock.json', 'tsconfig.base.json', 'LICENSE', 'NOTICE'];
  const entries = [];
  for (const rel of rootFiles) {
    const abs = resolve(rootDir, rel);
    if (existsSync(abs)) {
      entries.push({ name: rel, data: readFileSync(abs) });
    }
  }
  entries.push({ name: 'BUILD_INSTRUCTIONS.txt', data: buildInstructions });

  // Include exact workspace sources required to reproduce dist-firefox/ cleanly
  for (const sub of [
    'packages/core/package.json',
    'packages/core/tsconfig.json',
    'apps/extension/package.json',
    'apps/extension/tsconfig.json',
  ]) {
    const abs = resolve(rootDir, sub);
    if (existsSync(abs)) {
      entries.push({ name: sub, data: readFileSync(abs) });
    }
  }
  for (const dir of [
    'packages/core/src',
    'packages/core/packs',
    'apps/extension/public',
    'apps/extension/scripts',
    'apps/extension/src',
  ]) {
    entries.push(...collectFilteredTree(rootDir, dir, excluded));
  }

  // Deduplicate by archive entry path
  const seen = new Set();
  const deduped = [];
  for (const e of entries) {
    const normalized = e.name.replace(/\\/g, '/');
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    deduped.push({ name: normalized, data: e.data });
  }
  return buildZipBuffer(deduped);
}

function buildCwsFormMarkdown(version, manifest) {
  const perms = manifest.permissions ?? [];
  const hosts = manifest.host_permissions ?? [];
  const optHosts = manifest.optional_host_permissions ?? [];

  return `# Chrome Web Store & Microsoft Edge Add-ons — Copy-Paste Submission Form (v${version})

Upload archive: \`aim-grammar-chrome-v${version}.zip\`
Portal URLs:
- Chrome Web Store: https://chrome.google.com/webstore/devconsole
- Microsoft Edge Add-ons (Free): https://partner.microsoft.com/en-us/dashboard/microsoftedge

---

## 1. Store Listing Tab
- **Title:** AIM Grammar — Free Local-First Grammar Checker & Writing Tutor
- **Summary (130 chars):** Free, 100% local-first grammar checker, 1-click bulk fixer, Anti-AI-Slop Shield, and Grammar Tutor. Zero paywalls, 0 bytes sent.
- **Category:** Productivity
- **Language:** English
- **Icon:** \`icon-128x128.png\` (128×128 PNG)
- **Screenshots (exact 1280×800 RGB PNG, no alpha):**
  1. \`screenshots/01-inline-code-masking-1280x800.png\`
  2. \`screenshots/02-bulk-fix-diff-receipt-1280x800.png\`
  3. \`screenshots/03-slang-decoder-lens-1280x800.png\`
  4. \`screenshots/04-micro-thesaurus-ai-slop-1280x800.png\`
  5. \`screenshots/05-cockpit-privacy-firewall-1280x800.png\`
- **Small Promo Tile (440×280 RGB PNG):** \`promo/small-promo-440x280.png\`
- **Marquee Promo Tile (1400×560 RGB PNG):** \`promo/marquee-promo-1400x560.png\`
- **Official Homepage:** https://github.com/BrianV1981/aim-grammar
- **Support URL:** https://github.com/BrianV1981/aim-grammar/issues
- **Privacy Policy URL:** https://github.com/BrianV1981/aim-grammar/blob/main/docs/STORE_LISTING.md#4-privacy-policy

### Full Description (Copy-Paste)
AIM Grammar is a free, Apache-2.0 open-source, zero-paywall, local-first grammar checker, 1-click bulk fixer, voice-preserving AI writing assistant, and Grammar Tutor powered by Rust/WebAssembly (harper.js) directly inside your browser.

Key Features:
• Instant Offline Grammar & Spelling (Tier 0): Sub-5ms local checking with incremental paragraph caching (29x faster edits on 5,000-word drafts), syntax-aware code/CLI/URL masking (0% code corruption), stray-semicolon healer, merged-word splitter, and 1-click Bulk Fix with non-destructive Ctrl+Z Undo.
• Living Language Packs & Code-Switching Shield: 5 toggleable offline slang/jargon packs (Internet Slang, Gaming, Dev & AI, Finance & Crypto, Trades & Ops) plus per-site Casual vs. Professional tone awareness.
• Anti-AI-Slop Shield, Offline Burstiness Meter & Voice DNA: Detects 27 robotic AI clichés and preserves your natural sentence rhythm.
• Academic Exam-Safe Lock & SHA-256 Receipt: 1-click strict Tier 0 lock disabling all generative AI and exporting a verifiable Zero-AI Authorship Receipt.
• Zero-Daemon In-Browser AI & Optional Local/BYOK LLMs: Supports Chrome Built-In AI (Gemini Nano), in-browser CoEdIT-Small / T5-Base WASM models, local loopback llama.cpp / LM Studio / Ollama, or opt-in BYOK cloud API keys.
• Verifiable 0 B Privacy Firewall: Strict Offline-Only mode is enabled by default (0 external bytes verified via Chrome DevTools Protocol) and logs exact UTF-8 byte counts for every opt-in outbound call.

---

## 2. Privacy Practices Tab
- **Single Purpose Description:**
  Provides local-first, privacy-preserving spelling, grammar, punctuation, register, and writing clarity checking plus optional user-configured AI rewriting inside browser text editors.

- **Data Usage Certification:**
  - Check **NO** for collecting or transmitting user data to developer servers (0 B collected by default; opt-in BYOK calls go directly from the user's browser to the provider the user configures).
  - Check all three Limited Use compliance certifications ("I do not sell or transfer user data...", "I do not use or transfer user data for purposes unrelated to the item's single purpose", "I do not use or transfer user data to determine creditworthiness...").

- **Remote Code:** Select **No, I am not using remote code** (all JavaScript and WebAssembly binaries—including Harper WASM and ONNX Runtime WASM—are bundled inside the extension package; optional neural model weight tensors downloaded from Hugging Face are pure data files, never executable code).

### Permission Justifications (1:1 Mapped to \`manifest.json\`)
- **\`storage\`:** Persists user preferences, personal dictionary, Slash Snippets, Style Cartridges, Mistake Ledger, and the local Privacy Firewall ring buffer locally in \`chrome.storage.local\`.
- **\`unlimitedStorage\`:** Stores user-opted locally cached on-device neural model weights (~90–340 MB) and local Style Cartridge / Mistake Ledger history without hitting Chrome's 10 MB quota.
- **\`activeTab\`:** Allows popup quick actions and diagnostics on the active tab when explicitly clicked by the user.
- **\`offscreen\`:** Hosts local in-browser WebAssembly/WebGPU neural models (\`@huggingface/transformers\`) and Chrome Built-In AI in an isolated extension offscreen document without injecting model runtimes into web pages.
- **Host permissions (${hosts.map((h) => `\`${h}\``).join(', ')}):**
  - \`http://localhost/*\`, \`http://127.0.0.1/*\`: Strictly loopback connections to the user's local llama.cpp (:8080), LM Studio (:1234), or Ollama (:11434) server (0 B external WAN egress).
  - \`https://huggingface.co/*\`, \`https://*.hf.co/*\`: Used ONLY when the user explicitly clicks Download for an on-device neural model to fetch ONNX weight files into local browser cache; hard-blocked in Offline-Only mode.
  - \`https://api.openai.com/*\`, \`https://generativelanguage.googleapis.com/*\`, \`https://api.anthropic.com/*\`, \`https://openrouter.ai/*\`: Opt-in BYOK cloud AI endpoints used ONLY if the user disables Offline-Only mode and supplies their own API key.
  - \`https://api.urbandictionary.com/*\`: Opt-in live fallback for Alt+Click Slang Decoder only when Live Slang Lookup is explicitly enabled (disabled by default; offline glossary handles lookups with 0 B egress).
- **Optional host permissions (${optHosts.map((h) => `\`${h}\``).join(', ')}):** Requested at runtime only if the user explicitly configures a custom self-hosted OpenAI-compatible or Ollama endpoint outside the default allowlist.
- **Content Scripts (\`http://*/*\`, \`https://*/*\`):** Required so the user can check spelling and grammar inside \`<textarea>\`, \`<input>\`, and \`contenteditable\` editors on any website they write on (respecting user domain blocklists/allowlists).
- **Declared Permissions Verification:** ${perms.map((p) => `\`${p}\``).join(', ')}
`;
}

function buildFirefoxBuildInstructions(version) {
  return `AIM Grammar v${version} — Firefox Add-ons (AMO) Reproducible Source Build Instructions
================================================================================

Target Environment:
- Operating System: Ubuntu 22.04 / 24.04 Linux, macOS, or Windows 11
- Node.js: v22.x LTS (built & verified on Node v22.22.0)
- npm: v10.x

Exact Reproducible Build Steps:
1. Extract this source archive (\`aim-grammar-firefox-source-v${version}.zip\`) into a clean directory.
2. Run:
     npm ci
     npm run build:firefox
3. The compiled Firefox Manifest V3 extension is written to:
     apps/extension/dist-firefox/

Notes for AMO Reviewers:
- All bundled JS files in \`apps/extension/dist-firefox/\` are produced by \`esbuild\` from TypeScript sources in \`packages/core/src/\` and \`apps/extension/src/\` via \`apps/extension/scripts/build.mjs\` and adapted to Firefox MV3 by \`apps/extension/scripts/build-firefox.mjs\`.
- \`apps/extension/dist-firefox/assets/harper.wasm\` and \`apps/extension/dist-firefox/assets/ort-wasm-simd-threaded.jsep.{mjs,wasm}\` are copied verbatim from pinned npm packages (\`harper.js\` and \`onnxruntime-web\`) recorded in \`package-lock.json\`.
- Default mode is strictly offline (\`offlineOnly: true\`, 0 B external network egress); \`browser_specific_settings.gecko.data_collection_permissions.required\` is \`["none"]\`.
`;
}

function buildAmoFormMarkdown(version) {
  return `# Firefox Add-ons (AMO) — Copy-Paste Submission Guide (v${version})

Portal URL: https://addons.mozilla.org/en-US/developers/addon/submit/distribution

## Upload Files
1. **Add-on Package (.xpi):** \`aim-grammar-firefox-v${version}.xpi\`
2. **Source Code Upload (Answer "Yes" to minified/bundled code):** \`aim-grammar-firefox-source-v${version}.zip\`
3. **Notes to Reviewer:** Paste the contents of \`BUILD_INSTRUCTIONS.txt\`.

## Listing Metadata
- **Add-on ID (auto-read from manifest):** \`aim-grammar@brianv1981.dev\`
- **Data Collection Declaration (auto-read from manifest):** \`required: ["none"]\` (No data collected)
- **Name:** AIM Grammar — Free Local-First Grammar & Tutor
- **Summary:** Free, 100% local-first grammar checker, 1-click bulk fixer, Anti-AI-Slop Shield, and Grammar Tutor. Zero paywalls, 0 bytes sent.
- **Categories:** Language Support, Productivity
- **License:** Apache-2.0 License
- **Homepage:** https://github.com/BrianV1981/aim-grammar
- **Support Site:** https://github.com/BrianV1981/aim-grammar/issues
- **Privacy Policy:** https://github.com/BrianV1981/aim-grammar/blob/main/docs/STORE_LISTING.md#4-privacy-policy
- **Screenshots:** Reuse the 5 \`1280×800\` PNGs from \`../chrome-edge/screenshots/\`.
`;
}

function buildVsCodeCommands(version) {
  return `AIM Grammar v${version} — VS Code Marketplace & Open VSX Publishing Commands
==========================================================================

Package file: aim-grammar-vscode-v${version}.vsix
Publisher ID: BrianV1981

Option A — Web UI Upload (No CLI required):
1. VS Code Marketplace: https://marketplace.visualstudio.com/manage
   - Create publisher "BrianV1981" (free Microsoft/Azure DevOps account).
   - Click "+ New extension" -> "Visual Studio Code" -> drag & drop \`aim-grammar-vscode-v${version}.vsix\`.
2. Open VSX (Cursor, Windsurf, VSCodium): https://open-vsx.org/user-settings/namespaces
   - Sign in with GitHub, sign Eclipse Open VSX Publisher Agreement, create namespace "BrianV1981".
   - Upload \`aim-grammar-vscode-v${version}.vsix\` or run the CLI command below.

Option B — CLI Publish:
  # VS Code Marketplace (requires Azure DevOps PAT with Marketplace -> Manage scope)
  npx @vscode/vsce publish --packagePath aim-grammar-vscode-v${version}.vsix -p <AZURE_PAT>

  # Open VSX Registry (requires Open VSX personal access token)
  npx ovsx publish aim-grammar-vscode-v${version}.vsix -p <OPENVSX_TOKEN>
`;
}

function buildObsidianPrGuide(version, minAppVersion) {
  return `# Obsidian Community Plugins — Submission Guide (v${version})

Files included in this folder:
- \`main.js\`
- \`manifest.json\`
- \`styles.css\`
- \`versions.json\` (\`{"${version}": "${minAppVersion}"}\`)
- \`aim-grammar-obsidian-v${version}.zip\`
- \`community-plugins-entry.json\`

## Steps to Submit PR to \`obsidianmd/obsidian-releases\`
1. **Create the Bare-Version GitHub Release:** Obsidian's plugin installer requires the GitHub Release tag to match \`manifest.json\`'s \`version\` string **exactly with no leading \`v\`** (and note that \`.github/workflows/release.yml\` triggers only on \`v*\` tags). Publish the bare-version release with the required files attached directly from this folder:
   \`\`\`bash
   gh release create ${version} main.js manifest.json styles.css versions.json \\
     --repo BrianV1981/aim-grammar \\
     --title "${version}" \\
     --notes "Obsidian Community Plugin release ${version}"
   \`\`\`
   *(Alternatively, mirror these 4 files into a dedicated \`BrianV1981/aim-grammar-obsidian\` repo and cut release \`${version}\` there.)*
2. Fork https://github.com/obsidianmd/obsidian-releases.
3. Append the JSON object in \`community-plugins-entry.json\` to the end of \`community-plugins.json\`.
4. Open a PR titled \`Add AIM Grammar plugin\` and check off Obsidian's submission checklist.
`;
}

function buildStartHere(version) {
  return `# AIM Grammar v${version} — Store Submission Kit

Everything required to publish AIM Grammar to **5 extension & plugin stores** is packaged and SHA-256 verified inside this folder.

## Recommended Launch Order

| Order | Store | Cost | Folder | Upload Artifact(s) | Typical Review |
|---:|---|---|---|---|---|
| 1 | **VS Code Marketplace + Open VSX** *(Cursor, Windsurf)* | $0 | \`vscode-openvsx/\` | \`aim-grammar-vscode-v${version}.vsix\` | Minutes |
| 2 | **Chrome Web Store** *(Chrome, Brave, Arc, Vivaldi)* | $5 one-time | \`chrome-edge/\` | \`aim-grammar-chrome-v${version}.zip\` + 5× 1280×800 PNGs + 440×280 & 1400×560 promo tiles | 1–5 business days |
| 3 | **Microsoft Edge Add-ons** | $0 | \`chrome-edge/\` | Exact same \`aim-grammar-chrome-v${version}.zip\` + screenshots/promo tiles | 1–3 business days |
| 4 | **Firefox Add-ons (AMO)** | $0 | \`firefox-amo/\` | \`aim-grammar-firefox-v${version}.xpi\` + \`aim-grammar-firefox-source-v${version}.zip\` | 1–3 business days |
| 5 | **Obsidian Community Plugins** | $0 | \`obsidian/\` | PR to \`obsidianmd/obsidian-releases\` using \`community-plugins-entry.json\` | 1–2 weeks |

## Verification
Run \`sha256sum -c STORE_KIT_SHA256SUMS.txt\` inside this directory to verify bit-integrity of every archive and store image.
`;
}

function resolveWindowsMirrorDir() {
  if (process.env.AIM_WIN_STORE_KIT_DIR) {
    return process.env.AIM_WIN_STORE_KIT_DIR;
  }
  const winUser = process.env.AIM_WIN_USER || process.env.USER || '';
  if (!winUser) return null;
  const candidate = `/mnt/c/Users/${winUser}`;
  if (!existsSync(candidate)) return null;
  return `${candidate}/aim-grammar-store-kit`;
}

export async function buildStoreKit(options = {}) {
  const rootDir = options.repoRoot ?? repoRoot;
  const skipPackageAll = options.skipPackageAll ?? false;
  const mirrorWin = options.mirrorWin ?? false;

  const pkgResult = skipPackageAll
    ? {
        version: JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8')).version,
        releaseDir: resolve(rootDir, 'release'),
      }
    : await packageAll({ repoRoot: rootDir });

  const version = pkgResult.version;
  const releaseDir = pkgResult.releaseDir;
  const kitDir = resolve(releaseDir, 'store-kit');
  const storeAssetsDir = resolve(rootDir, 'docs/store-assets');
  const manifestPath = resolve(rootDir, 'apps/extension/public/manifest.json');
  const icon128Path = resolve(rootDir, 'apps/extension/dist/assets/icon-128.png');
  const obsidianManifestPath = resolve(rootDir, 'apps/obsidian/manifest.json');

  for (const img of [...STORE_SCREENSHOT_FILES, ...PROMO_TILE_FILES]) {
    const abs = resolve(storeAssetsDir, img);
    if (!existsSync(abs)) {
      throw new Error(
        `Missing store graphic ${relPath(rootDir, abs)}. Run \`python3 scripts/render-store-assets.py\`.`,
      );
    }
  }

  if (existsSync(kitDir)) {
    rmSync(kitDir, { recursive: true, force: true });
  }

  const chromeDir = resolve(kitDir, 'chrome-edge');
  const chromeShotsDir = resolve(chromeDir, 'screenshots');
  const chromePromoDir = resolve(chromeDir, 'promo');
  const firefoxDir = resolve(kitDir, 'firefox-amo');
  const vscodeDir = resolve(kitDir, 'vscode-openvsx');
  const obsidianDir = resolve(kitDir, 'obsidian');

  for (const d of [chromeShotsDir, chromePromoDir, firefoxDir, vscodeDir, obsidianDir]) {
    mkdirSync(d, { recursive: true });
  }

  // 1. Chrome Web Store & Edge Add-ons
  const chromeZipName = `aim-grammar-chrome-v${version}.zip`;
  copyFileSync(resolve(releaseDir, chromeZipName), resolve(chromeDir, chromeZipName));
  copyFileSync(icon128Path, resolve(chromeDir, 'icon-128x128.png'));
  for (const shot of STORE_SCREENSHOT_FILES) {
    copyFileSync(resolve(storeAssetsDir, shot), resolve(chromeShotsDir, shot));
  }
  for (const promo of PROMO_TILE_FILES) {
    copyFileSync(resolve(storeAssetsDir, promo), resolve(chromePromoDir, promo));
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  writeFileSync(resolve(chromeDir, 'CWS_SUBMISSION_FORM.md'), buildCwsFormMarkdown(version, manifest), 'utf8');

  // 2. Firefox AMO (.xpi + reproducible source .zip + instructions)
  const firefoxXpiName = `aim-grammar-firefox-v${version}.xpi`;
  const firefoxSourceZipName = `aim-grammar-firefox-source-v${version}.zip`;
  const buildInstructions = buildFirefoxBuildInstructions(version);
  copyFileSync(resolve(releaseDir, firefoxXpiName), resolve(firefoxDir, firefoxXpiName));
  writeFileSync(resolve(firefoxDir, 'BUILD_INSTRUCTIONS.txt'), buildInstructions, 'utf8');
  writeFileSync(
    resolve(firefoxDir, firefoxSourceZipName),
    buildFirefoxSourceZip(rootDir, version, buildInstructions),
  );
  writeFileSync(resolve(firefoxDir, 'AMO_SUBMISSION_FORM.md'), buildAmoFormMarkdown(version), 'utf8');

  // 3. VS Code Marketplace & Open VSX
  const vsixName = `aim-grammar-vscode-v${version}.vsix`;
  copyFileSync(resolve(releaseDir, vsixName), resolve(vscodeDir, vsixName));
  writeFileSync(resolve(vscodeDir, 'PUBLISH_COMMANDS.txt'), buildVsCodeCommands(version), 'utf8');

  // 4. Obsidian Community Plugins
  const obsidianZipName = `aim-grammar-obsidian-v${version}.zip`;
  const obsidianManifest = JSON.parse(readFileSync(obsidianManifestPath, 'utf8'));
  copyFileSync(resolve(releaseDir, obsidianZipName), resolve(obsidianDir, obsidianZipName));
  for (const f of ['main.js', 'manifest.json', 'styles.css', 'versions.json']) {
    copyFileSync(resolve(releaseDir, 'obsidian', f), resolve(obsidianDir, f));
  }
  const communityEntry = {
    id: obsidianManifest.id,
    name: obsidianManifest.name,
    author: obsidianManifest.author,
    description: obsidianManifest.description,
    repo: 'BrianV1981/aim-grammar',
  };
  writeFileSync(
    resolve(obsidianDir, 'community-plugins-entry.json'),
    `${JSON.stringify(communityEntry, null, 2)}\n`,
    'utf8',
  );
  writeFileSync(
    resolve(obsidianDir, 'OBSIDIAN_PR_GUIDE.md'),
    buildObsidianPrGuide(version, obsidianManifest.minAppVersion || '1.5.0'),
    'utf8',
  );

  // 5. Master START_HERE.md & STORE_KIT_SHA256SUMS.txt
  writeFileSync(resolve(kitDir, 'START_HERE.md'), buildStartHere(version), 'utf8');

  const allKitFiles = [];
  const walkKit = (dir) => {
    for (const item of readdirSync(dir).sort()) {
      const full = resolve(dir, item);
      const st = statSync(full);
      if (st.isDirectory()) {
        walkKit(full);
      } else if (st.isFile() && item !== 'STORE_KIT_SHA256SUMS.txt') {
        allKitFiles.push(relative(kitDir, full).split(/[/\\]/).join('/'));
      }
    }
  };
  walkKit(kitDir);
  allKitFiles.sort();

  const checksumsPath = resolve(kitDir, 'STORE_KIT_SHA256SUMS.txt');
  const checksumLines = allKitFiles.map((rel) => `${sha256File(resolve(kitDir, rel))}  ${rel}`);
  writeFileSync(checksumsPath, `${checksumLines.join('\n')}\n`, 'utf8');

  let windowsMirrorPath = null;
  if (mirrorWin) {
    const winDest = resolveWindowsMirrorDir();
    if (winDest) {
      if (existsSync(winDest)) {
        rmSync(winDest, { recursive: true, force: true });
      }
      cpSync(kitDir, winDest, { recursive: true });
      windowsMirrorPath = winDest;
    }
  }

  return {
    version,
    kitDir,
    fileCount: allKitFiles.length,
    checksumsPath,
    windowsMirrorPath,
  };
}

function relPath(rootDir, target) {
  return relative(rootDir, target).split(/[/\\]/).join(posix.sep);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mirrorWin = process.argv.includes('--mirror-win');
  const skipPackageAll = process.argv.includes('--skip-package-all');
  const res = await buildStoreKit({ mirrorWin, skipPackageAll });
  console.log(
    `[aim-grammar] Store Submission Kit v${res.version} ready (${res.fileCount} files) at ${relative(repoRoot, res.kitDir)}`,
  );
  if (res.windowsMirrorPath) {
    const winDisplay = res.windowsMirrorPath.replace(/^\/mnt\/([a-z])\//i, (_, d) => `${d.toUpperCase()}:\\`).replace(/\//g, '\\');
    console.log(`[aim-grammar] Mirrored Store Submission Kit to Windows: ${winDisplay}`);
  }
}
