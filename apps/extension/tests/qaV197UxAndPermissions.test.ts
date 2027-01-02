// @vitest-environment node
import { execFile } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { activate, deactivate, type VsCodeLike } from '../../vscode/src/extension.js';

const execFileAsync = promisify(execFile);

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');

describe('v1.9.7 UX Clarity, Optional Host Permissions, VS Code Add-Word & Docs (#101, #102, #103, #106)', () => {
  it('#101: ships live plain-English AI & System-One guide callouts, Advanced Settings reference tables, and zero competitor names in dashboard.html', () => {
    const html = readFileSync(resolve(repoRoot, 'apps/extension/public/dashboard.html'), 'utf8');
    const ts = readFileSync(resolve(repoRoot, 'apps/extension/src/dashboard/index.ts'), 'utf8');

    expect(html).toContain('id="ai-provider-guide"');
    expect(html).toContain('id="s1-provider-guide"');
    expect(html).toContain('Compare All 5 Built-In Models');
    expect(html).toContain('Advanced Settings Table: Compare System-One Options');
    expect(html).toContain('Most users leave this Disabled');
    expect(html).toContain('https://openrouter.ai/api/v1');
    expect(html).toContain('https://api.deepseek.com/v1');
    expect(html).not.toMatch(/\b(Grammarly|LanguageTool|QuillBot|ProWritingAid)\b/i);

    expect(ts).toContain('AI_PROVIDER_GUIDES');
    expect(ts).toContain('SYSTEM_ONE_GUIDES');
    expect(ts).toContain('renderGuideCallout');
    expect(ts).toContain('deepseek/deepseek-chat');
  });

  it('#106: keeps opt-in cloud AI & Urban Dictionary hosts out of upfront manifest.json host_permissions', () => {
    const manifest = JSON.parse(
      readFileSync(resolve(repoRoot, 'apps/extension/public/manifest.json'), 'utf8'),
    ) as {
      host_permissions?: string[];
      optional_host_permissions?: string[];
    };

    const upfront = manifest.host_permissions ?? [];
    expect(upfront).toContain('http://localhost/*');
    expect(upfront).toContain('http://127.0.0.1/*');
    expect(upfront).toContain('https://huggingface.co/*');
    expect(upfront).not.toContain('https://api.openai.com/*');
    expect(upfront).not.toContain('https://generativelanguage.googleapis.com/*');
    expect(upfront).not.toContain('https://api.anthropic.com/*');
    expect(upfront).not.toContain('https://openrouter.ai/*');
    expect(upfront).not.toContain('https://api.urbandictionary.com/*');
    expect(manifest.optional_host_permissions).toContain('https://*/*');
  });

  it('#102 & #103: enforces honest Exam-Safe integrity digest copy, README 3-step install, USER_GUIDE HUD default, and root package.json metadata', () => {
    const readme = readFileSync(resolve(repoRoot, 'README.md'), 'utf8');
    const userGuide = readFileSync(resolve(repoRoot, 'docs/USER_GUIDE.md'), 'utf8');
    const rootPkg = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')) as {
      engines?: { node?: string };
      repository?: { url?: string };
    };

    expect(readme).toContain('### Install in 3 Steps');
    expect(readme).toContain('**Prerequisites:**');
    expect(readme).not.toContain('SHA-256 signed');
    expect(userGuide).toContain('Inside Bottom-Right');
    expect(userGuide).not.toContain('SHA-256 signed');
    expect(rootPkg.engines?.node).toBeTruthy();
    expect(rootPkg.repository?.url).toContain('BrianV1981/aim-grammar');
  });

  it('#103: VS Code aimGrammar.addWord opens input box and persists custom word into aimGrammar.personalDictionary', async () => {
    let personalDict: string[] = ['existingword'];
    const registered = new Map<string, () => Promise<void> | void>();
    const infoMessages: string[] = [];

    const mockVscode: VsCodeLike = {
      DiagnosticSeverity: { Error: 0, Warning: 1, Information: 2 },
      CodeActionKind: { QuickFix: 'quickfix' },
      Range: class {
        constructor(public start: unknown, public end: unknown) {}
      },
      Diagnostic: class {
        source?: string;
        code?: string;
        constructor(public range: unknown, public message: string, public severity: number) {}
      },
      CodeAction: class {
        edit?: unknown;
        diagnostics?: unknown[];
        isPreferred?: boolean;
        constructor(public title: string, public kind: unknown) {}
      },
      WorkspaceEdit: class {
        replace() {}
      },
      languages: {
        createDiagnosticCollection: () => ({
          set() {},
          delete() {},
          dispose() {},
        }),
        registerCodeActionsProvider: () => ({ dispose() {} }),
      },
      workspace: {
        getConfiguration: () => ({
          get: <T>(key: string, fallback: T): T => {
            if (key === 'personalDictionary') return personalDict as unknown as T;
            return fallback;
          },
          update: async (key: string, value: unknown) => {
            if (key === 'personalDictionary' && Array.isArray(value)) {
              personalDict = value as string[];
            }
          },
        }),
        onDidChangeTextDocument: () => ({ dispose() {} }),
        onDidOpenTextDocument: () => ({ dispose() {} }),
        applyEdit: async () => true,
      },
      window: {
        showInformationMessage: (msg: string) => {
          infoMessages.push(msg);
        },
        showInputBox: async () => 'LanceDB',
      },
      commands: {
        registerCommand: (id, cb) => {
          registered.set(id, cb);
          return { dispose() {} };
        },
      },
    };

    const subs: Array<{ dispose: () => void }> = [];
    await activate({ subscriptions: subs }, mockVscode);

    const addWordCmd = registered.get('aimGrammar.addWord');
    expect(addWordCmd).toBeTypeOf('function');
    await addWordCmd!();

    expect(personalDict).toEqual(['existingword', 'LanceDB']);
    expect(infoMessages.some((m) => m.includes('Added "LanceDB"'))).toBe(true);

    await deactivate();
  });

  it('#107: renders multi-platform install instructions for GitHub Releases and wires body_path in release.yml', async () => {
    const releaseYml = readFileSync(resolve(repoRoot, '.github/workflows/release.yml'), 'utf8');
    expect(releaseYml).toContain('scripts/render-release-notes.mjs');
    expect(releaseYml).toContain('body_path: release/RELEASE_NOTES.md');
    expect(releaseYml).toContain('generate_release_notes: true');

    const { stdout: notes } = await execFileAsync(
      'node',
      [resolve(repoRoot, 'scripts/render-release-notes.mjs'), 'v1.9.7', '--stdout'],
      { cwd: repoRoot },
    );
    expect(notes).toContain('aim-grammar-chrome-v1.9.7.zip');
    expect(notes).toContain('aim-grammar-firefox-v1.9.7.xpi');
    expect(notes).toContain('aim-grammar-vscode-v1.9.7.vsix');
    expect(notes).toContain('aim-grammar-obsidian-v1.9.7.zip');
    expect(notes).toContain('sudo apt install ./AIM.Grammar.HUD_1.9.7_amd64.deb');
    expect(notes).toContain('AIM.Grammar.HUD_1.9.7_x64-setup.exe');
    expect(notes).toContain('AIM.Grammar.HUD_1.9.7_aarch64.dmg');
    expect(notes).not.toContain('aim-grammar-desktop_');
    expect(notes).toContain('chrome://extensions');
    expect(notes).toContain('Alt+Shift+G');
    expect(notes).toContain('sha256sum -c SHA256SUMS.txt');
  });

  it('#108: ships manual opt-in Check for Updates UI, admin-only gating, Offline-Only block, and zero upfront api.github.com permission', () => {
    const manifest = JSON.parse(
      readFileSync(resolve(repoRoot, 'apps/extension/public/manifest.json'), 'utf8'),
    ) as { host_permissions?: string[] };
    expect(manifest.host_permissions ?? []).not.toContain('https://api.github.com/*');

    const html = readFileSync(resolve(repoRoot, 'apps/extension/public/dashboard.html'), 'utf8');
    const dashTs = readFileSync(resolve(repoRoot, 'apps/extension/src/dashboard/index.ts'), 'utf8');
    const bgTs = readFileSync(resolve(repoRoot, 'apps/extension/src/background/index.ts'), 'utf8');

    expect(html).toContain('data-setting-card="softwareUpdates"');
    expect(html).toContain('id="btn-check-updates"');
    expect(html).toContain('id="btn-header-check-updates"');
    expect(html).toContain('0 B AUTOMATIC');
    expect(dashTs).toContain("type: 'CHECK_FOR_UPDATES'");
    expect(dashTs).toContain("ensureCustomOriginPermission('https://api.github.com/')");

    expect(bgTs).toContain("'CHECK_FOR_UPDATES'");
    expect(bgTs).toContain("case 'CHECK_FOR_UPDATES':");
    expect(bgTs).toContain("action: 'update_check'");
    expect(bgTs).toContain('offlineBlocked: true');
  });

  it('#109: wires native Open GitHub Issue button on Reported Issues Queue with URL-length fallback', () => {
    const html = readFileSync(resolve(repoRoot, 'apps/extension/public/dashboard.html'), 'utf8');
    const dashTs = readFileSync(resolve(repoRoot, 'apps/extension/src/dashboard/index.ts'), 'utf8');
    expect(html).toContain('id="btn-open-reports-github"');
    expect(dashTs).toContain('btn-open-reports-github');
    expect(dashTs).toContain('https://github.com/BrianV1981/aim-grammar/issues/new?');
    expect(dashTs).toContain('fullUrl.length <= 7500');
  });

  it('#110: wires zero-account anonymous ticket portal into inline popover, Settings Cockpit, and Cloudflare Worker config', () => {
    const html = readFileSync(resolve(repoRoot, 'apps/extension/public/dashboard.html'), 'utf8');
    const dashTs = readFileSync(resolve(repoRoot, 'apps/extension/src/dashboard/index.ts'), 'utf8');
    const overlayTs = readFileSync(resolve(repoRoot, 'apps/extension/src/content/overlay.ts'), 'utf8');
    const wrangler = readFileSync(resolve(repoRoot, 'workers/ticket-portal/wrangler.jsonc'), 'utf8');

    expect(html).toContain('id="btn-open-reports-portal"');
    expect(html).toContain('id="btn-portal-anon-share"');
    expect(dashTs).toContain('https://aim-grammar-tickets.aim-ecosystem.workers.dev');
    expect(overlayTs).toContain('ag-chip-portal');
    expect(overlayTs).toContain('https://aim-grammar-tickets.aim-ecosystem.workers.dev');
    expect(wrangler).toContain('0x4AAAAAAHMHm-1NYvPKyUD9');
    expect(wrangler).toContain('"enabled": true');
  });

  it('GRAM-036 & GRAM-037: enforces private-vertical redaction across tracked sources & wires Worker tests into root npm test', () => {
    const forbidden = [
      ['skor', 'bane'].join(''),
      ['ayri', 'anna'].join(''),
    ];
    const filesToCheck = [
      'workers/ticket-portal/src/worker.js',
      'workers/ticket-portal/wrangler.jsonc',
      'workers/ticket-portal/tests/worker.test.mjs',
      'packages/core/src/anonymousContrib.ts',
      'packages/core/src/linter.ts',
      'packages/core/tests/qaV197Regressions.test.ts',
    ];
    for (const rel of filesToCheck) {
      const content = readFileSync(resolve(repoRoot, rel), 'utf8').toLowerCase();
      for (const token of forbidden) {
        expect(content, `Forbidden private-vertical token found in ${rel}`).not.toContain(token);
      }
    }

    // Guardrail 3.3 (#127/#129): scan every shipped packages/core/profiles/*.json file for zero
    // private-vertical tokens, zero workstation paths, and zero raw book sentences.
    const profilesDir = resolve(repoRoot, 'packages/core/profiles');
    if (existsSync(profilesDir)) {
      const profileFiles = readdirSync(profilesDir).filter((f) => f.endsWith('.json'));
      expect(profileFiles.length).toBeGreaterThanOrEqual(6);
      const workstationLeakRe = /(?:\/home\/|\/mnt\/c\/users\/|c:\\users\\|~\/)/i;
      for (const file of profileFiles) {
        const raw = readFileSync(resolve(profilesDir, file), 'utf8');
        const lower = raw.toLowerCase();
        for (const token of forbidden) {
          expect(lower, `Forbidden private-vertical token in profiles/${file}`).not.toContain(token);
        }
        expect(workstationLeakRe.test(raw), `Workstation path leak in profiles/${file}`).toBe(
          false,
        );
        const parsed = JSON.parse(raw) as { protectWords?: string[] };
        for (const w of parsed.protectWords ?? []) {
          expect(w.includes(' '), `Multi-word excerpt in profiles/${file}: "${w}"`).toBe(false);
        }
      }
    }

    const rootPkg = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>;
    };
    expect(rootPkg.scripts?.test).toContain('node --test workers/ticket-portal/tests/worker.test.mjs');
  });

  it('#131 (Phase I.4): enforces 4-host English Profile UI & preset parity across Extension, VS Code, Obsidian, and Desktop HUD', async () => {
    const dashHtml = readFileSync(resolve(repoRoot, 'apps/extension/public/dashboard.html'), 'utf8');
    for (const id of [
      'id="pref-english-preset"',
      'id="pref-english-era"',
      'id="pref-genre-verse"',
      'id="pref-genre-fiction"',
      'id="pref-genre-technical"',
      'id="site-profile-host-input"',
      'id="btn-add-site-profile"',
    ]) {
      expect(dashHtml).toContain(id);
    }

    const popupHtml = readFileSync(resolve(repoRoot, 'apps/extension/public/popup.html'), 'utf8');
    expect(popupHtml).toContain('id="select-english-preset"');
    expect(popupHtml).toContain('id="select-site-profile"');

    const vscodePkg = JSON.parse(
      readFileSync(resolve(repoRoot, 'apps/vscode/package.json'), 'utf8'),
    ) as {
      contributes?: { configuration?: { properties?: Record<string, unknown> } };
    };
    const vsProps = vscodePkg.contributes?.configuration?.properties ?? {};
    expect(vsProps['aimGrammar.dialect']).toBeTruthy();
    expect(vsProps['aimGrammar.englishPreset']).toBeTruthy();
    expect(vsProps['aimGrammar.englishEra']).toBeTruthy();
    expect(vsProps['aimGrammar.englishGenres']).toBeTruthy();

    const desktopHtml = readFileSync(resolve(repoRoot, 'apps/desktop/src/index.html'), 'utf8');
    for (const id of [
      'id="hud-preset"',
      'id="hud-dialect"',
      'id="hud-era"',
      'id="hud-genre-verse"',
      'id="hud-genre-fiction"',
      'id="hud-genre-technical"',
    ]) {
      expect(desktopHtml).toContain(id);
    }

    const { registerObsidianGrammarPlugin } = await import('../../obsidian/src/main.js');
    const commands: string[] = [];
    const obsEngine = await registerObsidianGrammarPlugin(
      {
        addCommand: (cmd) => {
          commands.push(cmd.id);
        },
        addStatusBarItem: () =>
          ({
            className: '',
            textContent: '',
            classList: { add() {}, remove() {}, toggle() {} },
          }) as unknown as HTMLElement,
      },
      () => {},
    );
    expect(commands).toContain('aim-grammar-preset-modern-us');
    expect(commands).toContain('aim-grammar-preset-uk-writer');
    expect(commands).toContain('aim-grammar-preset-classic-texts');
    expect(commands).toContain('aim-grammar-preset-fiction');
    expect(commands).toContain('aim-grammar-preset-technical');

    await obsEngine.setPreset('fiction');
    expect(obsEngine.getProfileState()).toEqual({
      dialect: 'American',
      englishEra: 'modern',
      englishGenres: ['dialect_fiction'],
      englishPreset: 'fiction',
    });
    const ficRes = await obsEngine.bulkFixNote(
      '"Where wuz yer feller?" she asked \'em while we shoudl fix teh note.',
      'safe',
    );
    expect(ficRes.fixedText).toBe(
      '"Where wuz yer feller?" she asked \'em while we should fix the note.',
    );
    await obsEngine.dispose();
  });
});
