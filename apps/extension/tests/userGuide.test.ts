import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const extRoot = process.cwd();
const repoRoot = resolve(extRoot, '../..');

describe('#65: In-App Settings User Guide, Popup Shortcut & Standalone Interactive Playground', () => {
  it('wires the searchable User Guide & Docs tab into dashboard.html, dashboard/index.ts, and popup', () => {
    const dashHtml = readFileSync(resolve(extRoot, 'public/dashboard.html'), 'utf8');
    const dashTs = readFileSync(resolve(extRoot, 'src/dashboard/index.ts'), 'utf8');
    const popupHtml = readFileSync(resolve(extRoot, 'public/popup.html'), 'utf8');
    const popupTs = readFileSync(resolve(extRoot, 'src/popup/index.ts'), 'utf8');
    const messagesTs = readFileSync(resolve(extRoot, 'src/shared/messages.ts'), 'utf8');

    expect(dashHtml).toContain('data-tab="guide"');
    expect(dashHtml).toContain('id="tab-guide"');
    expect(dashHtml).toContain('data-setting-card="guideInteractive"');
    expect(dashHtml).toContain('data-setting-card="guideShortcuts"');
    expect(dashHtml).toContain('data-setting-card="guideAiStack"');
    expect(dashHtml).toContain('data-setting-card="guideExamPrivacy"');
    for (const kbd of ['Alt+Shift+S', 'Alt+Shift+F', 'Alt+Shift+A', 'Alt+Shift+M', 'Alt+Shift+H', 'Alt+Shift+G']) {
      expect(dashHtml).toContain(kbd);
    }

    expect(dashTs).toContain("guide: 'USER GUIDE & DOCS'");
    expect(dashTs).toContain("tabName === 'guide'");
    expect(dashTs).toContain('setupUserGuidePanel()');

    expect(popupHtml).toContain('id="btn-open-guide"');
    expect(popupTs).toContain("tab: 'guide'");
    expect(messagesTs).toContain("'guide'");
  });

  it('ships self-contained offline Interactive Playground (docs/demo/index.html) and honest #52 baseline template', () => {
    const rootPkg = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')) as {
      version: string;
    };
    const demoHtml = readFileSync(resolve(repoRoot, 'docs/demo/index.html'), 'utf8');
    expect(demoHtml).toContain(`AIM Grammar v${rootPkg.version}`);
    expect(demoHtml).toContain(`v${rootPkg.version}</span>`);
    expect(demoHtml).toContain('EXTERNAL SENT: 0 B');
    expect(demoHtml).toContain('VERIFIED_ZERO_AI');
    expect(demoHtml).not.toMatch(/https?:\/\/(cdn\.|unpkg\.com|fonts\.googleapis\.com)/i);

    const template = JSON.parse(
      readFileSync(resolve(repoRoot, 'benchmarks/blind-study/captures-template.json'), 'utf8'),
    ) as {
      captures: Array<{
        outputs: {
          aim_grammar_tier0: string | null;
          grammarly_pro: string | null;
          languagetool_premium: string | null;
          quillbot_premium: string | null;
        };
      }>;
    };
    expect(template.captures).toHaveLength(40);
    for (const item of template.captures) {
      expect(typeof item.outputs.aim_grammar_tier0).toBe('string');
      expect(item.outputs.grammarly_pro).toBeNull();
      expect(item.outputs.languagetool_premium).toBeNull();
      expect(item.outputs.quillbot_premium).toBeNull();
    }
  });

  it('GRAM-035: keeps README.md and docs/USER_GUIDE.md synced with root package.json version', () => {
    const rootPkg = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')) as {
      version: string;
    };
    const v = rootPkg.version;
    const readme = readFileSync(resolve(repoRoot, 'README.md'), 'utf8');
    const userGuide = readFileSync(resolve(repoRoot, 'docs/USER_GUIDE.md'), 'utf8');

    expect(readme).toContain(`# AIM Grammar (\`v${v}\`)`);
    expect(readme).toContain(`## Workspaces (\`v${v}\`)`);
    expect(userGuide).toContain(`# AIM Grammar — Complete User Guide (\`v${v}\`)`);
    expect(userGuide).toContain(`aim-grammar-chrome-v${v}.zip`);
    expect(userGuide).toContain(`aim-grammar-firefox-v${v}.xpi`);
    expect(userGuide).toContain(`aim-grammar-vscode-v${v}.vsix`);
  });
});
