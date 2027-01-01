#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..');

function resolveVersion() {
  const arg = process.argv[2]?.trim() || process.env.GITHUB_REF_NAME?.trim();
  if (arg) {
    return arg.replace(/^v/i, '');
  }
  const pkg = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8'));
  return String(pkg.version || '0.0.0').trim();
}

export function renderReleaseNotes(version) {
  const v = version.replace(/^v/i, '');
  const tag = `v${v}`;
  return `## Install AIM Grammar (\`${tag}\`)

**100% free, Apache-2.0 open-source, local-first grammar & writing suite** — zero accounts, zero paywalls, \`0 B\` external network egress by default.

---

### Chrome / Brave / Edge / Arc (3 Steps)
1. Download **\`aim-grammar-chrome-${tag}.zip\`** from **Assets** below and unzip it into a permanent folder (don't delete the folder after loading).
2. Open \`chrome://extensions\` (or \`brave://extensions\` / \`edge://extensions\`) and toggle **Developer mode** **ON** (top right).
3. Click **Load unpacked**, select the unzipped folder, then refresh any open tabs (\`Ctrl+R\` / \`Cmd+R\`).
   - *Updating from an earlier version?* Unzip over the same folder and click the **↻ Reload** icon on the AIM Grammar card.

### Firefox
- **Quick Try (Temporary Add-on):** Download **\`aim-grammar-firefox-${tag}.xpi\`**, open \`about:debugging#/runtime/this-firefox\`, click **Load Temporary Add-on…**, and pick the \`.xpi\` file.

### System-Wide Desktop Hotkey HUD (\`Alt+Shift+G\` in Any App)
- **Windows:** Download and run **\`AIM.Grammar.HUD_${v}_x64-setup.exe\`** (or **\`AIM.Grammar.HUD_${v}_x64_en-US.msi\`**).
- **Linux (Ubuntu / Debian):** Download **\`AIM.Grammar.HUD_${v}_amd64.deb\`** and run \`sudo apt install ./AIM.Grammar.HUD_${v}_amd64.deb\`.
- **macOS (Apple Silicon):** Download **\`AIM.Grammar.HUD_${v}_aarch64.dmg\`** and drag **AIM Grammar** into Applications.
- Press **\`Alt+Shift+G\`** anywhere to proofread selected text 100% offline.

### VS Code & Obsidian
- **VS Code:** Download **\`aim-grammar-vscode-${tag}.vsix\`** → open VS Code Extensions (\`Ctrl+Shift+X\`) → \`⋯\` menu → **Install from VSIX…** (or run \`code --install-extension aim-grammar-vscode-${tag}.vsix\`).
- **Obsidian:** Download **\`aim-grammar-obsidian-${tag}.zip\`** and extract \`main.js\`, \`manifest.json\`, and \`styles.css\` into \`<your-vault>/.obsidian/plugins/aim-grammar/\`, then enable **AIM Grammar** in Obsidian Community Plugins.

### Verify Downloads (Optional SHA-256)
\`\`\`bash
sha256sum -c SHA256SUMS.txt
\`\`\`

> **Docs & Offline Demo:** [Complete User Guide](https://github.com/BrianV1981/aim-grammar/blob/main/docs/USER_GUIDE.md) · [Interactive Browser Mockup](https://github.com/BrianV1981/aim-grammar/blob/main/docs/demo/index.html) · [Privacy Policy & Permissions](https://github.com/BrianV1981/aim-grammar/blob/main/docs/STORE_LISTING.md)

---
`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const version = resolveVersion();
  const outArg = process.argv[3];
  const notes = renderReleaseNotes(version);
  if (outArg === '--stdout') {
    process.stdout.write(notes);
  } else {
    const outPath = resolve(repoRoot, outArg || 'release/RELEASE_NOTES.md');
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, notes, 'utf8');
    console.log(`[aim-grammar] Wrote release notes for v${version} to ${outPath}`);
  }
}
