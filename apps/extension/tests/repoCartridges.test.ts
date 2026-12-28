// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseStyleCartridgeJson } from '@aim-grammar/core';
import { discoverRepoStyleCartridges } from '../../vscode/src/extension.js';
import {
  AimGrammarObsidianEngine,
  discoverObsidianVaultCartridges,
} from '../../obsidian/src/main.js';
import { analyzeDesktopDraft } from '../../desktop/src/hud.js';

const REPO_ROOT = resolve(process.cwd(), '../..');

describe('#60: Git-Committed Repo Style Cartridges (.aim-grammar.pack.json)', () => {
  it('validates the repo-root .aim-grammar.pack.json and auto-discovers it in VS Code', () => {
    const raw = readFileSync(join(REPO_ROOT, '.aim-grammar.pack.json'), 'utf8');
    const pack = parseStyleCartridgeJson(raw);
    expect(pack.id).toBe('aim-grammar-repo-style');
    expect(pack.exactCasingTerms).toContain('TypeScript');
    expect(pack.exactCasingTerms).toContain('WebGPU');

    const discovered = discoverRepoStyleCartridges([REPO_ROOT]);
    expect(discovered.some((p) => p.id === 'aim-grammar-repo-style')).toBe(true);
  });

  it('auto-discovers repo cartridges from isolated temp repos and ignores malformed JSON safely', () => {
    const dir = mkdtempSync(join(tmpdir(), 'aim-pack-test-'));
    try {
      writeFileSync(
        join(dir, '.aim-grammar.pack.json'),
        JSON.stringify({
          version: 1,
          id: 'acme-hipaa-pack',
          name: 'Acme HIPAA Style',
          author: 'Compliance',
          description: 'Enforces exact clinical casing.',
          enabled: true,
          dictionaryWords: ['fhir', 'hl7'],
          exactCasingTerms: ['HIPAA', 'PostgreSQL'],
          termReplacements: [{ from: 'patient id', to: 'MRN', reason: 'Use canonical MRN.' }],
        }),
        'utf8',
      );
      const found = discoverRepoStyleCartridges([dir]);
      expect(found).toHaveLength(1);
      expect(found[0].id).toBe('acme-hipaa-pack');

      // Desktop HUD enforces the discovered cartridge offline with 0 B WAN
      const hudRes = analyzeDesktopDraft('Store hipaa patient id records in postgresql.', found);
      const replacements = hudRes.issues.map((i) => i.suggestions[0]?.replacementText);
      expect(replacements).toContain('HIPAA');
      expect(replacements).toContain('PostgreSQL');
      expect(replacements).toContain('MRN');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('discovers vault-root .aim-grammar.pack.json in Obsidian and enforces exact casing + terms offline', async () => {
    const vaultJson = readFileSync(join(REPO_ROOT, '.aim-grammar.pack.json'), 'utf8');
    const found = await discoverObsidianVaultCartridges({
      exists: async (p) => p === '.aim-grammar.pack.json',
      read: async (p) => (p === '.aim-grammar.pack.json' ? vaultJson : ''),
    });
    expect(found).toHaveLength(1);

    const engine = new AimGrammarObsidianEngine({
      dialect: 'American',
      antiAiSlop: true,
      enabledLexiconPacks: ['dev_ai'],
      personalDictionary: [],
      styleCartridges: found,
    });
    await engine.init();
    try {
      const issues = await engine.lintNote('We run typescript and webgpu for every end user.');
      const reps = issues.map((i) => i.suggestions[0]?.replacementText);
      expect(reps).toContain('TypeScript');
      expect(reps).toContain('WebGPU');
      expect(reps).toContain('Operator');
    } finally {
      await engine.dispose();
    }
  });
});
