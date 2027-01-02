import { execSync } from 'node:child_process';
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
import { deflateRawSync } from 'node:zlib';
import { build } from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..');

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

/**
 * Pure-Node deterministic ZIP archive writer (supports Chrome .zip, Firefox .xpi, VS Code .vsix, Obsidian .zip)
 * with zero OS-specific CLI dependencies (works identically on Linux, macOS, and Windows).
 */
export function buildZipBuffer(entries) {
  const sorted = [...entries].sort((a, b) => a.name.localeCompare(b.name));
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  // Fixed DOS timestamp (2026-01-01 00:00:00) for bit-reproducible builds
  const dosTime = 0x0000;
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;

  for (const entry of sorted) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8');
    const compressed = deflateRawSync(raw, { level: 6 });
    const useDeflate = compressed.length < raw.length;
    const method = useDeflate ? 8 : 0;
    const payload = useDeflate ? compressed : raw;
    const checksum = crc32(raw);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // local file header sig
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localParts.push(localHeader, nameBuf, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // central dir sig
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 filename flag
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra len
    centralHeader.writeUInt16LE(0, 32); // comment len
    centralHeader.writeUInt16LE(0, 34); // disk start
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // local header offset

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(sorted.length, 8);
  eocd.writeUInt16LE(sorted.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function collectDirectoryEntries(dir, prefix = '') {
  const entries = [];
  const walk = (currentDir) => {
    for (const item of readdirSync(currentDir).sort()) {
      const fullPath = resolve(currentDir, item);
      const st = statSync(fullPath);
      if (st.isDirectory()) {
        walk(fullPath);
      } else if (st.isFile()) {
        const rel = relative(dir, fullPath).split(/[/\\]/).join('/');
        const name = prefix ? posix.join(prefix, rel) : rel;
        entries.push({ name, data: readFileSync(fullPath) });
      }
    }
  };
  walk(dir);
  return entries;
}

function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildVsixManifest(pkg) {
  const publisher = escapeXml(pkg.publisher || 'BrianV1981');
  const id = escapeXml(pkg.name);
  const version = escapeXml(pkg.version);
  const displayName = escapeXml(pkg.displayName || pkg.name);
  const description = escapeXml(pkg.description || '');
  const categories = escapeXml((pkg.categories || ['Linters']).join(','));
  const tags = escapeXml((pkg.keywords || []).join(','));
  const engine = escapeXml(pkg.engines?.vscode || '^1.85.0');

  return `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="${id}" Version="${version}" Publisher="${publisher}" />
    <DisplayName>${displayName}</DisplayName>
    <Description xml:space="preserve">${description}</Description>
    <Tags>${tags}</Tags>
    <Categories>${categories}</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="${engine}" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionDependencies" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionPack" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="workspace,ui" />
    </Properties>
    <License>extension/LICENSE</License>
    <Icon>extension/icon.png</Icon>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" />
  </Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/icon.png" Addressable="true" />
  </Assets>
</PackageManifest>
`;
}

function buildContentTypesXml() {
  return `<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension=".json" ContentType="application/json" />
  <Default Extension=".js" ContentType="application/javascript" />
  <Default Extension=".md" ContentType="text/markdown" />
  <Default Extension=".png" ContentType="image/png" />
  <Default Extension=".vsixmanifest" ContentType="text/xml" />
  <Default Extension=".xml" ContentType="text/xml" />
  <Override PartName="/extension/LICENSE" ContentType="text/plain" />
  <Override PartName="/extension/NOTICE" ContentType="text/plain" />
</Types>
`;
}

export async function packageAll(options = {}) {
  const rootDir = options.repoRoot ?? repoRoot;
  const skipExtBuild = options.skipExtBuild ?? false;
  const rootPkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'));
  const version = rootPkg.version;
  const releaseDir = resolve(rootDir, 'release');

  if (existsSync(releaseDir)) {
    rmSync(releaseDir, { recursive: true, force: true });
  }
  mkdirSync(releaseDir, { recursive: true });

  // 1. Build @aim-grammar/core, Chromium MV3 dist/, and Firefox MV3 dist-firefox/
  if (!skipExtBuild) {
    execSync('npm run build:firefox', { cwd: rootDir, stdio: 'inherit' });
  }

  const chromeDist = resolve(rootDir, 'apps/extension/dist');
  const firefoxDist = resolve(rootDir, 'apps/extension/dist-firefox');
  const icon128 = resolve(chromeDist, 'assets/icon-128.png');
  const licensePath = resolve(rootDir, 'LICENSE');
  const noticePath = resolve(rootDir, 'NOTICE');

  if (!existsSync(chromeDist) || !existsSync(firefoxDist)) {
    throw new Error('Extension dist/ or dist-firefox/ missing; run npm run build:firefox first.');
  }

  // 2. Package Chrome Web Store .zip
  const chromeZipName = `aim-grammar-chrome-v${version}.zip`;
  const chromeZipPath = resolve(releaseDir, chromeZipName);
  writeFileSync(chromeZipPath, buildZipBuffer(collectDirectoryEntries(chromeDist)));

  // 3. Package Firefox AMO .xpi
  const firefoxXpiName = `aim-grammar-firefox-v${version}.xpi`;
  const firefoxXpiPath = resolve(releaseDir, firefoxXpiName);
  writeFileSync(firefoxXpiPath, buildZipBuffer(collectDirectoryEntries(firefoxDist)));

  // 4. Bundle & package VS Code .vsix (self-contained CJS bundle with inlined @aim-grammar/core & harper WASM + lazy assets/profiles/*.json & assets/reading-companion/*.json)
  const profilesSrcDir = resolve(rootDir, 'packages/core/profiles');
  const readingCompanionSrcDir = resolve(rootDir, 'packages/core/reading-companion');
  const vscodeDir = resolve(rootDir, 'apps/vscode');
  const vscodeDistDir = resolve(vscodeDir, 'dist');
  mkdirSync(vscodeDistDir, { recursive: true });
  if (existsSync(profilesSrcDir)) {
    const vscodeProfilesDest = resolve(vscodeDistDir, 'assets/profiles');
    mkdirSync(vscodeProfilesDest, { recursive: true });
    cpSync(profilesSrcDir, vscodeProfilesDest, { recursive: true });
  }
  if (existsSync(readingCompanionSrcDir)) {
    const vscodeRcDest = resolve(vscodeDistDir, 'assets/reading-companion');
    mkdirSync(vscodeRcDest, { recursive: true });
    cpSync(readingCompanionSrcDir, vscodeRcDest, { recursive: true });
  }
  await build({
    entryPoints: [resolve(vscodeDir, 'src/extension.ts')],
    outfile: resolve(vscodeDistDir, 'extension.js'),
    bundle: true,
    minify: true,
    format: 'cjs',
    platform: 'node',
    target: 'node18',
    external: ['vscode'],
    logLevel: 'silent',
  });

  const vscodePkg = JSON.parse(readFileSync(resolve(vscodeDir, 'package.json'), 'utf8'));
  const packagedVsCodePkg = {
    ...vscodePkg,
    dependencies: undefined,
  };
  const vsixName = `aim-grammar-vscode-v${version}.vsix`;
  const vsixPath = resolve(releaseDir, vsixName);
  const vsixProfileEntries = existsSync(profilesSrcDir)
    ? collectDirectoryEntries(profilesSrcDir, 'extension/assets/profiles')
    : [];
  const vsixReadingCompanionEntries = existsSync(readingCompanionSrcDir)
    ? collectDirectoryEntries(readingCompanionSrcDir, 'extension/assets/reading-companion')
    : [];
  const vsixEntries = [
    { name: '[Content_Types].xml', data: buildContentTypesXml() },
    { name: 'extension.vsixmanifest', data: buildVsixManifest(vscodePkg) },
    { name: 'extension/package.json', data: `${JSON.stringify(packagedVsCodePkg, null, 2)}\n` },
    { name: 'extension/dist/extension.js', data: readFileSync(resolve(vscodeDistDir, 'extension.js')) },
    ...vsixProfileEntries,
    ...vsixReadingCompanionEntries,
    { name: 'extension/README.md', data: readFileSync(resolve(vscodeDir, 'README.md')) },
    { name: 'extension/LICENSE', data: readFileSync(licensePath) },
    ...(existsSync(noticePath) ? [{ name: 'extension/NOTICE', data: readFileSync(noticePath) }] : []),
    { name: 'extension/icon.png', data: readFileSync(icon128) },
  ];
  writeFileSync(vsixPath, buildZipBuffer(vsixEntries));

  // 5. Bundle & package Obsidian production bundle (main.js + manifest.json + styles.css + .zip)
  const obsidianRawProfiles = {};
  if (existsSync(profilesSrcDir)) {
    for (const file of readdirSync(profilesSrcDir).sort()) {
      if (!file.endsWith('.json')) continue;
      const layerId = file.slice(0, -'.json'.length);
      obsidianRawProfiles[layerId] = readFileSync(resolve(profilesSrcDir, file), 'utf8');
    }
  }
  const obsidianGlossaryPath = resolve(readingCompanionSrcDir, 'historical_glossary_v1.json');
  const obsidianRawGlossary = existsSync(obsidianGlossaryPath)
    ? readFileSync(obsidianGlossaryPath, 'utf8')
    : '';
  const obsidianDir = resolve(rootDir, 'apps/obsidian');
  const obsidianDistDir = resolve(obsidianDir, 'dist');
  mkdirSync(obsidianDistDir, { recursive: true });
  const stubNodeBuiltinsPlugin = {
    name: 'stub-node-builtins',
    setup(b) {
      b.onResolve({ filter: /^(node:)?(fs|path|url|os)$/ }, (args) => ({
        path: args.path,
        namespace: 'stub-node',
      }));
      b.onLoad({ filter: /.*/, namespace: 'stub-node' }, () => ({
        contents:
          'export default {}; export function readFile() { throw new Error("Node fs unavailable in browser"); } export function readFileSync() { throw new Error("Node fs unavailable in browser"); } export const existsSync = () => false; export const resolve = (...p) => p.join("/"); export const dirname = (p) => p;',
        loader: 'js',
      }));
    },
  };
  await build({
    entryPoints: [resolve(obsidianDir, 'src/main.ts')],
    outfile: resolve(obsidianDistDir, 'main.js'),
    bundle: true,
    minify: true,
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    external: ['obsidian', '@codemirror/state', '@codemirror/view'],
    define: {
      __OBSIDIAN_BUILTIN_PROFILE_JSONS__: JSON.stringify(obsidianRawProfiles),
      __OBSIDIAN_BUILTIN_GLOSSARY_JSON__: JSON.stringify(obsidianRawGlossary),
    },
    plugins: [stubNodeBuiltinsPlugin],
    logLevel: 'silent',
  });

  const obsidianReleaseDir = resolve(releaseDir, 'obsidian');
  mkdirSync(obsidianReleaseDir, { recursive: true });
  copyFileSync(resolve(obsidianDistDir, 'main.js'), resolve(obsidianReleaseDir, 'main.js'));
  copyFileSync(resolve(obsidianDir, 'manifest.json'), resolve(obsidianReleaseDir, 'manifest.json'));
  copyFileSync(resolve(obsidianDir, 'styles.css'), resolve(obsidianReleaseDir, 'styles.css'));
  copyFileSync(resolve(obsidianDir, 'versions.json'), resolve(obsidianReleaseDir, 'versions.json'));

  const obsidianZipName = `aim-grammar-obsidian-v${version}.zip`;
  const obsidianZipPath = resolve(releaseDir, obsidianZipName);
  writeFileSync(obsidianZipPath, buildZipBuffer(collectDirectoryEntries(obsidianReleaseDir)));

  // 6. Generate SHA256SUMS.txt
  const checksumTargets = [
    chromeZipName,
    firefoxXpiName,
    vsixName,
    obsidianZipName,
    'obsidian/main.js',
    'obsidian/manifest.json',
    'obsidian/styles.css',
    'obsidian/versions.json',
  ];
  const checksumLines = checksumTargets.map(
    (rel) => `${sha256File(resolve(releaseDir, rel))}  ${rel}`,
  );
  const checksumsPath = resolve(releaseDir, 'SHA256SUMS.txt');
  writeFileSync(checksumsPath, `${checksumLines.join('\n')}\n`, 'utf8');

  return {
    version,
    releaseDir,
    artifacts: {
      chromeZip: chromeZipPath,
      firefoxXpi: firefoxXpiPath,
      vscodeVsix: vsixPath,
      obsidianZip: obsidianZipPath,
      obsidianDir: obsidianReleaseDir,
      checksums: checksumsPath,
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await packageAll();
  console.log(`[aim-grammar] Packaged v${result.version} release artifacts into ${result.releaseDir}:`);
  for (const [key, path] of Object.entries(result.artifacts)) {
    console.log(`  - ${key}: ${relative(repoRoot, path)}`);
  }
}
