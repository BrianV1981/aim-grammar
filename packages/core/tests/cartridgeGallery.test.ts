import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CURATED_STYLE_CARTRIDGES,
  parseStyleCartridgeJson,
  runStyleCartridges,
  validateStyleCartridgeObject,
} from '../src/cartridges.js';

const REPO_ROOT = resolve(process.cwd(), '../..');

describe('#54: Curated Community .aim-pack.json Style Cartridge Gallery & Schema', () => {
  it('ships valid JSON Schema and 5 curated cartridges matching CURATED_STYLE_CARTRIDGES 1:1', () => {
    const schema = JSON.parse(
      readFileSync(join(REPO_ROOT, 'schemas/aim-pack.schema.json'), 'utf8'),
    ) as { required: string[]; properties: Record<string, unknown> };
    expect(schema.required).toContain('version');
    expect(schema.required).toContain('termReplacements');
    expect(schema.properties.exactCasingTerms).toBeTruthy();

    const files = readdirSync(join(REPO_ROOT, 'cartridges'))
      .filter((f) => f.endsWith('.aim-pack.json'))
      .sort();
    expect(files.length).toBeGreaterThanOrEqual(5);

    const diskIds: string[] = [];
    for (const file of files) {
      const raw = readFileSync(join(REPO_ROOT, 'cartridges', file), 'utf8');
      const obj = JSON.parse(raw);
      const validation = validateStyleCartridgeObject(obj);
      expect(validation.errors, `${file} failed schema validation`).toEqual([]);
      expect(validation.valid).toBe(true);

      const parsed = parseStyleCartridgeJson(raw);
      diskIds.push(parsed.id);

      const bundled = CURATED_STYLE_CARTRIDGES.find((c) => c.id === parsed.id);
      expect(bundled, `Missing bundled entry for ${parsed.id}`).toBeTruthy();
      expect(bundled?.exactCasingTerms).toEqual(parsed.exactCasingTerms);
      expect(bundled?.termReplacements).toEqual(parsed.termReplacements);
      expect(bundled?.dictionaryWords).toEqual(parsed.dictionaryWords);
    }

    expect(diskIds).toEqual(
      [
        'academic-apa',
        'engineering-rfcs',
        'plain-english-legal',
        'punchy-creator-x',
        'support-customer-ops',
      ].sort(),
    );
  });

  it('executes every curated cartridge cleanly offline with ReDoS-safe literal matching', () => {
    const samples: Array<[string, string, string]> = [
      ['engineering-rfcs', 'We utilize postgresql in order to scale.', 'PostgreSQL'],
      ['academic-apa', 'This anova study proves that results are very unique.', 'ANOVA'],
      ['plain-english-legal', 'Pursuant to gdpr, notify us forthwith.', 'GDPR'],
      ['punchy-creator-x', 'Creators leverage youtube for synergy.', 'YouTube'],
      ['support-customer-ops', 'As per my last email, check zendesk sso.', 'Zendesk'],
    ];

    for (const [id, text, expectedCasing] of samples) {
      const pack = CURATED_STYLE_CARTRIDGES.find((c) => c.id === id)!;
      const issues = runStyleCartridges(text, text, [pack], new Set());
      expect(issues.length, `${id} should detect casing + term issues`).toBeGreaterThanOrEqual(2);
      const reps = issues.map((i) => i.suggestions[0]?.replacementText);
      expect(reps).toContain(expectedCasing);
    }
  });
});
