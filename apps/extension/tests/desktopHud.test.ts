// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  analyzeDesktopDraft,
  analyzeDesktopDraftAsync,
  applyDesktopBulkFix,
  computeDesktopDiffPreview,
  DesktopUndoStack,
  getDesktopLinterWarmupMs,
  isDesktopLinterReady,
  isDesktopEndpointAllowed,
  prewarmDesktopLinter,
  runDesktopLocalOllamaPolish,
} from '../../desktop/src/hud.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');
const desktopDir = resolve(repoRoot, 'apps/desktop');

describe('Phase G (#50): Compiled System-Wide Desktop Hotkey HUD (Tauri v2)', () => {
  it('eagerly pre-warms Harper WASM on boot so first capture is <100ms and masks Anti-AI-Slop in code blocks (#70)', async () => {
    const warmupMs = await prewarmDesktopLinter();
    expect(isDesktopLinterReady()).toBe(true);
    expect(getDesktopLinterWarmupMs()).toBe(warmupMs);
    expect(warmupMs).toBeGreaterThanOrEqual(0);

    // First capture after boot pre-warm should already be hot (<100ms)
    const draftWithCode = [
      'We should of shipped teh release faster then yesterday.',
      '```ts\n// delve into a rich tapestry\nconst teh_var = true;\n```',
    ].join('\n\n');

    const first = await analyzeDesktopDraftAsync(draftWithCode);
    expect(first.engine).toBe('harper-wasm');
    expect(first.elapsedMs).toBeLessThan(100);
    expect(first.issues.some((i) => i.problemText === 'teh')).toBe(true);
    // Code block contents must NOT trigger Anti-AI-Slop or spelling issues
    expect(first.issues.some((i) => i.ruleId.startsWith('AiSlop'))).toBe(false);
    expect(first.issues.some((i) => i.problemText === 'teh_var')).toBe(false);
  }, 30_000);

  it('analyzes drafts with full offline Harper WASM + context rules + Anti-AI-Slop (<200ms warm)', async () => {
    const draft = 'We should of shipped teh release faster then yesterday and delve into a robust tapestry.';
    const syncAnalysis = analyzeDesktopDraft(draft);
    expect(syncAnalysis.issues.length).toBeGreaterThanOrEqual(3);
    expect(syncAnalysis.stats.words).toBe(15);

    // Warm Harper WASM linter
    const first = await analyzeDesktopDraftAsync(draft);
    expect(first.engine).toBe('harper-wasm');
    expect(first.issues.length).toBeGreaterThanOrEqual(4);

    const warm = await analyzeDesktopDraftAsync(draft);
    expect(warm.elapsedMs).toBeLessThan(200);

    const fixed = applyDesktopBulkFix(draft, 'safe', warm.issues);
    expect(fixed.fixedText).toContain('should have');
    expect(fixed.fixedText).toContain('the release');
    expect(fixed.fixedText).toContain('faster than');
  }, 30_000);

  it('produces clean red/green word-level diff previews and bounded non-destructive Undo', () => {
    const before = 'We should of shipped teh build.';
    const after = 'We should have shipped the build.';
    const diff = computeDesktopDiffPreview(before, after);

    expect(diff.some((s) => s.type === 'del' && s.text.includes('of'))).toBe(true);
    expect(diff.some((s) => s.type === 'ins' && s.text.includes('have'))).toBe(true);
    expect(diff.some((s) => s.type === 'del' && s.text.includes('teh'))).toBe(true);
    expect(diff.some((s) => s.type === 'ins' && s.text.includes('the'))).toBe(true);

    const undo = new DesktopUndoStack(2);
    undo.push('v1');
    undo.push('v1'); // dedup
    undo.push('v2');
    undo.push('v3'); // evicts v1
    expect(undo.size).toBe(2);
    expect(undo.pop()).toBe('v3');
    expect(undo.pop()).toBe('v2');
    expect(undo.pop()).toBeUndefined();
  });

  it('strictly blocks non-loopback WAN endpoints to enforce 0 B cloud egress', async () => {
    expect(isDesktopEndpointAllowed('http://127.0.0.1:11434')).toBe(true);
    expect(isDesktopEndpointAllowed('http://localhost:11434')).toBe(true);
    expect(isDesktopEndpointAllowed('http://[::1]:1234/v1')).toBe(true);

    expect(isDesktopEndpointAllowed('https://api.openai.com/v1')).toBe(false);
    expect(isDesktopEndpointAllowed('https://generativelanguage.googleapis.com')).toBe(false);
    expect(isDesktopEndpointAllowed('http://192.168.1.50:11434')).toBe(false);

    await expect(
      runDesktopLocalOllamaPolish('Hello world.', {
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4o-mini',
      }),
    ).rejects.toThrow(/0 B WAN egress/i);
  });

  it('builds self-contained HUD UI bundle, valid PNG/ICO/ICNS icons, Tauri v2 capabilities & strict CSP', () => {
    execSync('npm run build:ui', { cwd: desktopDir, stdio: 'pipe' });

    const distHtml = resolve(desktopDir, 'dist/index.html');
    const distJs = resolve(desktopDir, 'dist/app.js');
    expect(existsSync(distHtml)).toBe(true);
    expect(existsSync(distJs)).toBe(true);

    const tauriDir = resolve(desktopDir, 'src-tauri');
    expect(existsSync(resolve(tauriDir, 'build.rs'))).toBe(true);
    expect(existsSync(resolve(tauriDir, 'capabilities/default.json'))).toBe(true);

    // Verify PNG, ICO, ICNS magic bytes
    const png = readFileSync(resolve(tauriDir, 'icons/128x128.png'));
    expect(png.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));

    const ico = readFileSync(resolve(tauriDir, 'icons/icon.ico'));
    expect(ico.readUInt16LE(0)).toBe(0);
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(ico.readUInt16LE(4)).toBeGreaterThanOrEqual(1);

    const icns = readFileSync(resolve(tauriDir, 'icons/icon.icns'));
    expect(icns.subarray(0, 4).toString('ascii')).toBe('icns');

    // Verify strict zero-WAN CSP in tauri.conf.json
    const conf = JSON.parse(readFileSync(resolve(tauriDir, 'tauri.conf.json'), 'utf8'));
    expect(conf.build.frontendDist).toBe('../dist');
    expect(conf.app.security.csp).toContain("default-src 'self'");
    expect(conf.app.security.csp).not.toMatch(/https?:\/\/(?!127\.0\.0\.1|localhost)/);
  });
});
