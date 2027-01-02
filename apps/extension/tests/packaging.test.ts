import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

const execFileAsync = promisify(execFile);

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');

function listZipEntries(zipPath: string): string[] {
  const buf = readFileSync(zipPath);
  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  expect(eocdOffset, `Valid EOCD signature in ${zipPath}`).toBeGreaterThanOrEqual(0);
  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  const names: string[] = [];
  let cursor = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    expect(buf.readUInt32LE(cursor)).toBe(0x02014b50);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    names.push(buf.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8'));
    cursor += 46 + nameLen + extraLen + commentLen;
  }
  return names;
}

describe('Phase F (#47): Store & Release Packaging (Chrome .zip, Firefox .xpi, VS Code .vsix, Obsidian)', () => {
  it('packages all 4 release artifacts with verified SHA256SUMS and loadable CJS bundles', async () => {
    await execFileAsync('node', [resolve(repoRoot, 'scripts/package-all.mjs')], {
      cwd: repoRoot,
      maxBuffer: 10 * 1024 * 1024,
    });

    const version = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')).version as string;
    const releaseDir = resolve(repoRoot, 'release');
    const artifacts = {
      chromeZip: resolve(releaseDir, `aim-grammar-chrome-v${version}.zip`),
      firefoxXpi: resolve(releaseDir, `aim-grammar-firefox-v${version}.xpi`),
      vscodeVsix: resolve(releaseDir, `aim-grammar-vscode-v${version}.vsix`),
      obsidianZip: resolve(releaseDir, `aim-grammar-obsidian-v${version}.zip`),
      obsidianDir: resolve(releaseDir, 'obsidian'),
      checksums: resolve(releaseDir, 'SHA256SUMS.txt'),
    };
    const result = { releaseDir };

    expect(existsSync(artifacts.chromeZip)).toBe(true);
    expect(existsSync(artifacts.firefoxXpi)).toBe(true);
    expect(existsSync(artifacts.vscodeVsix)).toBe(true);
    expect(existsSync(artifacts.obsidianZip)).toBe(true);
    expect(existsSync(artifacts.checksums)).toBe(true);

    // Chrome Web Store .zip entries
    const chromeEntries = listZipEntries(artifacts.chromeZip);
    expect(chromeEntries).toContain('manifest.json');
    expect(chromeEntries).toContain('dashboard.html');
    expect(chromeEntries).toContain('background.js');
    expect(chromeEntries).toContain('content.js');
    expect(chromeEntries).toContain('offscreen.js');
    expect(chromeEntries).toContain('assets/harper.wasm');
    expect(chromeEntries).toContain('assets/profiles/dialect_en_gb.json');
    expect(chromeEntries).toContain('assets/profiles/dialect_en_ca.json');
    expect(chromeEntries).toContain('assets/profiles/dialect_en_au.json');
    expect(chromeEntries).toContain('assets/profiles/genre_verse.json');
    expect(chromeEntries).toContain('assets/profiles/genre_dialect_fiction.json');
    expect(chromeEntries).toContain('assets/profiles/genre_technical.json');
    expect(chromeEntries).toContain('assets/reading-companion/historical_glossary_v1.json');

    const chromeBuiltManifest = JSON.parse(
      readFileSync(resolve(repoRoot, 'apps/extension/dist/manifest.json'), 'utf8'),
    ) as { options_ui?: { page?: string; open_in_tab?: boolean } };
    expect(chromeBuiltManifest.options_ui).toEqual({
      page: 'dashboard.html',
      open_in_tab: true,
    });

    // Firefox AMO .xpi entries
    const firefoxEntries = listZipEntries(artifacts.firefoxXpi);
    expect(firefoxEntries).toContain('manifest.json');
    expect(firefoxEntries).toContain('dashboard.html');
    expect(firefoxEntries).toContain('background.js');
    expect(firefoxEntries).toContain('assets/harper.wasm');
    expect(firefoxEntries).toContain('assets/profiles/dialect_en_gb.json');
    expect(firefoxEntries).toContain('assets/profiles/dialect_en_ca.json');
    expect(firefoxEntries).toContain('assets/profiles/dialect_en_au.json');
    expect(firefoxEntries).toContain('assets/profiles/genre_verse.json');
    expect(firefoxEntries).toContain('assets/profiles/genre_dialect_fiction.json');
    expect(firefoxEntries).toContain('assets/profiles/genre_technical.json');
    expect(firefoxEntries).toContain('assets/reading-companion/historical_glossary_v1.json');

    // VS Code .vsix OPC structure (incl. lazy extension/assets/profiles/*.json)
    const vsixEntries = listZipEntries(artifacts.vscodeVsix);
    expect(vsixEntries).toContain('[Content_Types].xml');
    expect(vsixEntries).toContain('extension.vsixmanifest');
    expect(vsixEntries).toContain('extension/package.json');
    expect(vsixEntries).toContain('extension/dist/extension.js');
    expect(vsixEntries).toContain('extension/assets/profiles/dialect_en_gb.json');
    expect(vsixEntries).toContain('extension/assets/profiles/dialect_en_ca.json');
    expect(vsixEntries).toContain('extension/assets/profiles/dialect_en_au.json');
    expect(vsixEntries).toContain('extension/assets/profiles/genre_verse.json');
    expect(vsixEntries).toContain('extension/assets/profiles/genre_dialect_fiction.json');
    expect(vsixEntries).toContain('extension/assets/profiles/genre_technical.json');
    expect(vsixEntries).toContain(
      'extension/assets/reading-companion/historical_glossary_v1.json',
    );
    expect(vsixEntries).toContain('extension/LICENSE');
    expect(vsixEntries).toContain('extension/NOTICE');
    expect(vsixEntries).toContain('extension/icon.png');

    // Obsidian production bundle
    const obsidianEntries = listZipEntries(artifacts.obsidianZip);
    expect(obsidianEntries).toContain('main.js');
    expect(obsidianEntries).toContain('manifest.json');
    expect(obsidianEntries).toContain('styles.css');
    expect(obsidianEntries).toContain('versions.json');

    // Verify every entry in SHA256SUMS.txt matches its file on disk
    const sumLines = readFileSync(artifacts.checksums, 'utf8').trim().split('\n');
    expect(sumLines.length).toBe(8);
    for (const line of sumLines) {
      const [expectedHash, relPath] = line.split(/\s{2,}/);
      const actualHash = createHash('sha256')
        .update(readFileSync(resolve(result.releaseDir, relPath)))
        .digest('hex');
      expect(actualHash, `SHA-256 mismatch for ${relPath}`).toBe(expectedHash);
    }

    // Smoke-load the self-contained CJS bundles for Obsidian & VS Code
    const req = createRequire(import.meta.url);
    const obsidianBundle = req(resolve(artifacts.obsidianDir, 'main.js')) as {
      AimGrammarObsidianEngine: new (cfg: unknown) => {
        init: () => Promise<void>;
        bulkFixNote: (md: string, scope: string) => Promise<{ fixedText: string }>;
        dispose: () => Promise<void>;
      };
    };
    const engine = new obsidianBundle.AimGrammarObsidianEngine({
      dialect: 'American',
      antiAiSlop: true,
      enabledLexiconPacks: ['dev_ai'],
      personalDictionary: [],
    });
    await engine.init();
    const fixed = await engine.bulkFixNote('We should of shipped [[WikiLink]] faster then yesterday.', 'safe');
    expect(fixed.fixedText).toContain('should have');
    expect(fixed.fixedText).toContain('[[WikiLink]]');
    await engine.dispose();

    // Verify Obsidian bundle lazily applies non-US dialect layer + US-variant Tutor demotion (#129)
    const caObsEngine = new obsidianBundle.AimGrammarObsidianEngine({
      dialect: 'Canadian',
      antiAiSlop: false,
      enabledLexiconPacks: [],
      personalDictionary: [],
    });
    await caObsEngine.init();
    const caFixed = await caObsEngine.bulkFixNote(
      'Voters across ridings parked in the parkade to check the color while we shoudl fix teh note.',
      'safe',
    );
    expect(caFixed.fixedText).toBe(
      'Voters across ridings parked in the parkade to check the color while we should fix the note.',
    );
    await caObsEngine.dispose();

    const vscodeBundle = req(resolve(repoRoot, 'apps/vscode/dist/extension.js')) as {
      activate: unknown;
      deactivate: unknown;
      createVsCodeGrammarController: unknown;
    };
    expect(typeof vscodeBundle.activate).toBe('function');
    expect(typeof vscodeBundle.deactivate).toBe('function');
    expect(typeof vscodeBundle.createVsCodeGrammarController).toBe('function');
  }, 180_000);

  it('#71: builds complete drag-and-drop Store Submission Kit (CWS/Edge, Firefox AMO source + data_collection_permissions, VS Code/Open VSX, Obsidian) with verified SHA-256 sums', async () => {
    await execFileAsync(
      'node',
      [resolve(repoRoot, 'scripts/build-store-kit.mjs'), '--skip-package-all'],
      {
        cwd: repoRoot,
        maxBuffer: 10 * 1024 * 1024,
      },
    );

    const version = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')).version as string;
    const kitDir = resolve(repoRoot, 'release/store-kit');
    expect(existsSync(resolve(kitDir, 'START_HERE.md'))).toBe(true);

    // Chrome Web Store & Edge Add-ons
    expect(existsSync(resolve(kitDir, `chrome-edge/aim-grammar-chrome-v${version}.zip`))).toBe(true);
    expect(existsSync(resolve(kitDir, 'chrome-edge/icon-128x128.png'))).toBe(true);
    expect(existsSync(resolve(kitDir, 'chrome-edge/promo/small-promo-440x280.png'))).toBe(true);
    expect(existsSync(resolve(kitDir, 'chrome-edge/promo/marquee-promo-1400x560.png'))).toBe(true);

    const manifest = JSON.parse(
      readFileSync(resolve(repoRoot, 'apps/extension/public/manifest.json'), 'utf8'),
    ) as {
      permissions?: string[];
      host_permissions?: string[];
      optional_host_permissions?: string[];
    };
    const cwsForm = readFileSync(resolve(kitDir, 'chrome-edge/CWS_SUBMISSION_FORM.md'), 'utf8');
    for (const perm of [
      ...(manifest.permissions ?? []),
      ...(manifest.host_permissions ?? []),
      ...(manifest.optional_host_permissions ?? []),
    ]) {
      expect(cwsForm, `CWS form missing permission ${perm}`).toContain(`\`${perm}\``);
    }

    // Firefox AMO manifest + clean reproducible source archive
    const firefoxManifest = JSON.parse(
      readFileSync(resolve(repoRoot, 'apps/extension/dist-firefox/manifest.json'), 'utf8'),
    ) as {
      permissions?: string[];
      options_ui?: { page?: string; open_in_tab?: boolean };
      browser_specific_settings?: {
        gecko?: { id?: string; data_collection_permissions?: { required?: string[] } };
      };
    };
    expect(firefoxManifest.options_ui).toEqual({
      page: 'dashboard.html',
      open_in_tab: true,
    });
    expect(firefoxManifest.permissions).not.toContain('offscreen');
    expect(firefoxManifest.browser_specific_settings?.gecko?.id).toBe('aim-grammar@brianv1981.dev');
    expect(firefoxManifest.browser_specific_settings?.gecko?.data_collection_permissions?.required).toEqual([
      'none',
    ]);

    const sourceZip = resolve(kitDir, `firefox-amo/aim-grammar-firefox-source-v${version}.zip`);
    expect(existsSync(sourceZip)).toBe(true);
    const sourceEntries = listZipEntries(sourceZip);
    expect(sourceEntries).toContain('package.json');
    expect(sourceEntries).toContain('package-lock.json');
    expect(sourceEntries).toContain('tsconfig.base.json');
    expect(sourceEntries).toContain('LICENSE');
    expect(sourceEntries).toContain('NOTICE');
    expect(sourceEntries).toContain('BUILD_INSTRUCTIONS.txt');
    expect(sourceEntries).toContain('packages/core/src/linter.ts');
    expect(sourceEntries).toContain('packages/core/profiles/dialect_en_gb.json');
    expect(sourceEntries).toContain('packages/core/profiles/dialect_en_ca.json');
    expect(sourceEntries).toContain('packages/core/profiles/dialect_en_au.json');
    expect(sourceEntries).toContain('packages/core/profiles/genre_verse.json');
    expect(sourceEntries).toContain('packages/core/profiles/genre_dialect_fiction.json');
    expect(sourceEntries).toContain('packages/core/profiles/genre_technical.json');
    expect(sourceEntries).toContain(
      'packages/core/reading-companion/historical_glossary_v1.json',
    );
    expect(sourceEntries).toContain('apps/extension/public/manifest.json');
    expect(sourceEntries.some((e) => e.includes('node_modules/'))).toBe(false);
    expect(sourceEntries.some((e) => e.startsWith('apps/extension/dist/'))).toBe(false);
    expect(sourceEntries.some((e) => e.startsWith('apps/extension/dist-firefox/'))).toBe(false);

    // GRAM-021: every --workspace invoked by root `build:firefox` must exist in the AMO source archive
    const rootPkg = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>;
    };
    const buildFirefoxCmd = rootPkg.scripts?.['build:firefox'] ?? '';
    expect(buildFirefoxCmd).not.toContain('npm run build');
    const wsNameToPkgPath: Record<string, string> = {
      '@aim-grammar/core': 'packages/core/package.json',
      '@aim-grammar/extension': 'apps/extension/package.json',
      'aim-grammar-vscode': 'apps/vscode/package.json',
      'aim-grammar-obsidian': 'apps/obsidian/package.json',
      'aim-grammar-desktop': 'apps/desktop/package.json',
    };
    for (const m of buildFirefoxCmd.matchAll(/--workspace(?:=|\s+)([^\s&]+)/g)) {
      const expectedPkg = wsNameToPkgPath[m[1]];
      expect(expectedPkg, `Unknown workspace in build:firefox: ${m[1]}`).toBeTruthy();
      expect(
        sourceEntries,
        `AMO source zip missing workspace package.json for ${m[1]}`,
      ).toContain(expectedPkg);
    }

    // VS Code & Open VSX + Obsidian
    expect(existsSync(resolve(kitDir, `vscode-openvsx/aim-grammar-vscode-v${version}.vsix`))).toBe(true);
    expect(existsSync(resolve(kitDir, 'vscode-openvsx/PUBLISH_COMMANDS.txt'))).toBe(true);
    expect(existsSync(resolve(kitDir, 'obsidian/versions.json'))).toBe(true);
    expect(existsSync(resolve(kitDir, 'obsidian/community-plugins-entry.json'))).toBe(true);
    const communityEntry = JSON.parse(
      readFileSync(resolve(kitDir, 'obsidian/community-plugins-entry.json'), 'utf8'),
    ) as { description: string };
    expect(communityEntry.description).not.toMatch(/\bobsidian\b/i);
    const obsPrGuide = readFileSync(resolve(kitDir, 'obsidian/OBSIDIAN_PR_GUIDE.md'), 'utf8');
    expect(obsPrGuide).toContain(`gh release create ${version} main.js manifest.json styles.css versions.json`);

    const sumLines = readFileSync(resolve(kitDir, 'STORE_KIT_SHA256SUMS.txt'), 'utf8')
      .trim()
      .split('\n');
    expect(sumLines.length).toBeGreaterThanOrEqual(20);
    for (const line of sumLines) {
      const [expected, rel] = line.split(/\s{2,}/);
      const actual = createHash('sha256').update(readFileSync(resolve(kitDir, rel))).digest('hex');
      expect(actual, `SHA-256 mismatch for ${rel}`).toBe(expected);
    }
  }, 60_000);

  it('#56 (GRAM-010): docs/STORE_LISTING.md documents every manifest.json permission 1:1 and only references existing screenshot assets', () => {
    const manifest = JSON.parse(
      readFileSync(resolve(repoRoot, 'apps/extension/public/manifest.json'), 'utf8'),
    ) as {
      permissions?: string[];
      host_permissions?: string[];
      optional_host_permissions?: string[];
    };
    const storeDoc = readFileSync(resolve(repoRoot, 'docs/STORE_LISTING.md'), 'utf8');

    const allDeclared = [
      ...(manifest.permissions ?? []),
      ...(manifest.host_permissions ?? []),
      ...(manifest.optional_host_permissions ?? []),
    ];
    for (const perm of allDeclared) {
      expect(storeDoc, `Missing manifest permission justification in docs/STORE_LISTING.md: ${perm}`).toContain(
        `\`${perm}\``,
      );
    }

    const screenshotPaths = storeDoc.match(/benchmarks\/[A-Za-z0-9_./-]+\.png/g) ?? [];
    expect(screenshotPaths.length).toBeGreaterThanOrEqual(5);
    for (const relPath of screenshotPaths) {
      expect(existsSync(resolve(repoRoot, relPath)), `Missing store screenshot asset: ${relPath}`).toBe(
        true,
      );
    }
  });

  it('#78: enforces Apache-2.0 LICENSE + A.I.M. Ecosystem NOTICE parity across all workspace & Rust manifests', () => {
    const licenseText = readFileSync(resolve(repoRoot, 'LICENSE'), 'utf8');
    expect(licenseText).toContain('Apache License');
    expect(licenseText).toContain('Version 2.0, January 2004');
    expect(licenseText).toContain('Copyright 2026 Brian (@BrianV1981)');

    const noticeText = readFileSync(resolve(repoRoot, 'NOTICE'), 'utf8');
    expect(noticeText).toContain('AIM Grammar (aim-grammar)');
    expect(noticeText).toContain('A.I.M. Ecosystem');
    expect(noticeText).toContain('Standard Ebooks');
    expect(noticeText).toContain('CC0 1.0');
    expect(noticeText).toContain("Webster's Revised Unabridged Dictionary (1913)");
    expect(noticeText).toContain('Open English WordNet (2024 Edition)');
    expect(noticeText).toContain('CC BY 4.0');
    expect(noticeText).toContain('Section 6');

    const pkgManifests = [
      'package.json',
      'packages/core/package.json',
      'apps/extension/package.json',
      'apps/vscode/package.json',
      'apps/obsidian/package.json',
      'apps/desktop/package.json',
    ];
    for (const rel of pkgManifests) {
      const pkg = JSON.parse(readFileSync(resolve(repoRoot, rel), 'utf8')) as { license?: string };
      expect(pkg.license, `${rel} license`).toBe('Apache-2.0');
    }

    for (const rel of [
      'apps/desktop/src-tauri/Cargo.toml',
      'apps/desktop/src-tauri/hud-core/Cargo.toml',
    ]) {
      const cargo = readFileSync(resolve(repoRoot, rel), 'utf8');
      expect(cargo, `${rel} license`).toContain('license = "Apache-2.0"');
    }
  });
});
