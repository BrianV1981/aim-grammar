// @vitest-environment node
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');

function readPngIhdr(pngPath: string): { width: number; height: number; bitDepth: number; colorType: number } {
  const buf = readFileSync(pngPath);
  expect(buf.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  expect(buf.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf.readUInt8(24),
    colorType: buf.readUInt8(25), // 2 = Truecolor RGB (no alpha channel; CWS/Edge requirement)
  };
}

describe('#71: Store Submission Kit Visual Assets & Obsidian Metadata', () => {
  it('validates all 7 tracked Chrome/Edge visual assets have exact RGB PNG dimensions (zero alpha)', () => {
    const assetsDir = resolve(repoRoot, 'docs/store-assets');
    const screenshots = [
      '01-inline-code-masking-1280x800.png',
      '02-bulk-fix-diff-receipt-1280x800.png',
      '03-slang-decoder-lens-1280x800.png',
      '04-micro-thesaurus-ai-slop-1280x800.png',
      '05-cockpit-privacy-firewall-1280x800.png',
    ];
    for (const file of screenshots) {
      const ihdr = readPngIhdr(resolve(assetsDir, file));
      expect(ihdr.width, `${file} width`).toBe(1280);
      expect(ihdr.height, `${file} height`).toBe(800);
      expect(ihdr.colorType, `${file} must be RGB (no alpha)`).toBe(2);
    }

    const smallPromo = readPngIhdr(resolve(assetsDir, 'small-promo-440x280.png'));
    expect(smallPromo.width).toBe(440);
    expect(smallPromo.height).toBe(280);
    expect(smallPromo.colorType).toBe(2);

    const marqueePromo = readPngIhdr(resolve(assetsDir, 'marquee-promo-1400x560.png'));
    expect(marqueePromo.width).toBe(1400);
    expect(marqueePromo.height).toBe(560);
    expect(marqueePromo.colorType).toBe(2);
  });

  it('keeps apps/obsidian/versions.json synchronized and passes obsidian-plugin-bot manifest rules (GRAM-022)', () => {
    const version = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')).version as string;
    const obsManifest = JSON.parse(
      readFileSync(resolve(repoRoot, 'apps/obsidian/manifest.json'), 'utf8'),
    ) as { id: string; name: string; description: string; version: string; minAppVersion: string };
    const versions = JSON.parse(
      readFileSync(resolve(repoRoot, 'apps/obsidian/versions.json'), 'utf8'),
    ) as Record<string, string>;

    expect(obsManifest.version).toBe(version);
    expect(versions[version]).toBe(obsManifest.minAppVersion);
    // obsidian-plugin-bot rejects IDs, names, or descriptions containing "Obsidian" and requires trailing period
    expect(obsManifest.id).not.toMatch(/\bobsidian\b/i);
    expect(obsManifest.name).not.toMatch(/\bobsidian\b/i);
    expect(obsManifest.description).not.toMatch(/\bobsidian\b/i);
    expect(obsManifest.description.endsWith('.')).toBe(true);
  });

  it('GRAM-021: keeps root build:firefox decoupled from aim-grammar-desktop so clean-room AMO source archives build cleanly', () => {
    const rootPkg = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>;
    };
    const buildFirefox = rootPkg.scripts?.['build:firefox'] ?? '';
    expect(buildFirefox).not.toContain('npm run build');
    expect(buildFirefox).not.toContain('aim-grammar-desktop');

    const referencedWorkspaces = Array.from(
      buildFirefox.matchAll(/--workspace(?:=|\s+)([^\s&]+)/g),
      (m) => m[1],
    );
    expect(referencedWorkspaces).toEqual(['@aim-grammar/core', '@aim-grammar/extension']);

    const storeKitScript = readFileSync(resolve(repoRoot, 'scripts/build-store-kit.mjs'), 'utf8');
    expect(storeKitScript).toContain('packages/core/package.json');
    expect(storeKitScript).toContain('apps/extension/package.json');
  });

  it('#98: permanently codifies Extension Details "Extension options" settings link (options_ui -> dashboard.html)', () => {
    const manifest = JSON.parse(
      readFileSync(resolve(repoRoot, 'apps/extension/public/manifest.json'), 'utf8'),
    ) as { options_ui?: { page?: string; open_in_tab?: boolean } };

    expect(manifest.options_ui).toEqual({
      page: 'dashboard.html',
      open_in_tab: true,
    });
    const dashboardHtml = readFileSync(
      resolve(repoRoot, 'apps/extension/public/dashboard.html'),
      'utf8',
    );
    expect(dashboardHtml).toContain('AIM Grammar');
  });
});
