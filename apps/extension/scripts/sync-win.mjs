import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const distDir = resolve(__dirname, '../dist');

if (!existsSync(distDir)) {
  throw new Error(`Extension dist folder not found at ${distDir}. Run "npm run build" first.`);
}

const winUser = process.env.AIM_WIN_USER || process.env.USER || '';
const targetDir =
  process.env.AIM_WIN_EXT_DIR || (winUser ? `/mnt/c/Users/${winUser}/aim-grammar-ext` : '');

if (!targetDir || (!process.env.AIM_WIN_EXT_DIR && !existsSync(`/mnt/c/Users/${winUser}`))) {
  throw new Error(
    `Could not locate Windows user folder. Set AIM_WIN_USER=<windows-username> or AIM_WIN_EXT_DIR=/mnt/c/Users/<name>/aim-grammar-ext.`,
  );
}

if (existsSync(targetDir)) {
  rmSync(targetDir, { recursive: true, force: true });
}
mkdirSync(targetDir, { recursive: true });
cpSync(distDir, targetDir, { recursive: true });

const winPath = targetDir
  .replace(/^\/mnt\/([a-z])\//i, (_, d) => `${d.toUpperCase()}:\\`)
  .replace(/\//g, '\\');
console.log(`[aim-grammar] Synced unpacked extension to ${targetDir}`);
console.log(`[aim-grammar] Windows Load Unpacked path: ${winPath}`);
