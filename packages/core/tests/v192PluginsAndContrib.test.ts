import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildAnonymousTypoContribution,
  buildUserPluginCartridge,
  CURATED_STYLE_CARTRIDGES,
  findSnippetExpansion,
  formatAnonymousContributionMarkdown,
  getCartridgeSnippets,
  mergeSettings,
  parseStyleCartridgeJson,
  validateStyleCartridgeObject,
} from '../src/index.js';

describe('#88 v1.9.2: .aim-pack.json macro+dictionary plugins & Zero-PII Anonymous Typo Contributor', () => {
  it('supports lightweight shareable macros + custom dictionary words inside .aim-pack.json plugins', () => {
    const pack = buildUserPluginCartridge({
      name: 'Support & Dev Macros',
      author: 'Community',
      snippets: [
        { id: '1', trigger: '/lgtm', body: 'Looks good to me — ready to merge!', enabled: true },
        { id: '2', trigger: '/off', body: 'Disabled macro', enabled: false },
      ],
      personalDictionary: ['Kubernetes', 'WebGPU', 'Kubernetes'],
    });

    expect(pack.macros).toHaveLength(1);
    expect(pack.macros?.[0].trigger).toBe('/lgtm');
    expect(pack.dictionaryWords).toEqual(['Kubernetes', 'WebGPU']);
    expect(validateStyleCartridgeObject(pack).valid).toBe(true);

    const parsed = parseStyleCartridgeJson(JSON.stringify(pack));
    expect(parsed.macros).toHaveLength(1);
    const pluginSnippets = getCartridgeSnippets([parsed]);
    expect(pluginSnippets).toHaveLength(1);

    const text = 'Ship it /lgtm';
    const match = findSnippetExpansion(text, text.length, pluginSnippets);
    expect(match?.expandedText).toBe('Looks good to me — ready to merge!');
  });

  it('strictly strips sentences, hostnames, timestamps, proper nouns, numbers, emails, and personal dictionary words from anonymous contributions', () => {
    const contrib = buildAnonymousTypoContribution(
      {
        personalDictionary: ['joshua', 'acme'],
        personalReplacements: {
          shoudl: 'should',
          teh: 'the',
          BrianV: 'Brian',
          'user@example.com': 'email',
          order123: 'order',
          joshua: 'josh',
        },
        missLog: [
          {
            problemText: 'shoudl',
            suggestedTop: 'shod',
            userFix: 'should',
            action: 'custom_fix',
            contextSnippet: 'Secret private draft about my bank account on mail.google.com',
            timestamp: 1700000000000,
          },
          {
            problemText: 'AcmeCorp',
            suggestedTop: 'Acme',
            userFix: 'Acme',
            action: 'custom_fix',
            contextSnippet: 'Confidential client deal',
            timestamp: 1700000000001,
          },
        ],
      },
      {
        entries: {
          SpellCheck: {
            ruleId: 'SpellCheck',
            category: 'spelling',
            title: 'Spelling',
            count: 2,
            lastSeen: 1700000000002,
            samples: [
              {
                problemText: 'recieve',
                fixedText: 'receive',
                contextSnippet: 'Private message to Sarah at 555-0199',
                timestamp: 1700000000002,
              },
            ],
          },
        },
      },
    );

    expect(contrib.schema).toBe('aim-grammar-anonymous-typos-v1');
    expect(contrib.pairs).toEqual([
      { typo: 'shoudl', fix: 'should', count: 2 },
      { typo: 'recieve', fix: 'receive', count: 1 },
      { typo: 'teh', fix: 'the', count: 1 },
    ]);

    const serialized = JSON.stringify(contrib);
    expect(serialized).not.toContain('Secret private draft');
    expect(serialized).not.toContain('mail.google.com');
    expect(serialized).not.toContain('Sarah');
    expect(serialized).not.toContain('555-0199');
    expect(serialized).not.toContain('Brian');
    expect(serialized).not.toContain('joshua');
    expect(serialized).not.toContain('order123');
    expect(serialized).not.toContain('1700000000000');

    const md = formatAnonymousContributionMarkdown(contrib);
    expect(md).toContain('| `shoudl` | `should` | 2 |');
    expect(md).toContain('Zero-PII voluntary export');
  });

  it('GRAM-033: validates README.md Scenario 3 .aim-pack.json example and real curated preset names', () => {
    const readme = readFileSync(resolve(process.cwd(), '../../README.md'), 'utf8');
    const scenarioStart = readme.indexOf('Scenario 3 — Lightweight Custom Macro');
    expect(scenarioStart).toBeGreaterThan(-1);
    const jsonMatch = readme.slice(scenarioStart).match(/```json\n([\s\S]*?)\n```/);
    expect(jsonMatch?.[1]).toBeTruthy();

    const raw = jsonMatch![1];
    const obj = JSON.parse(raw);
    const validation = validateStyleCartridgeObject(obj);
    expect(validation.errors).toEqual([]);
    expect(validation.valid).toBe(true);

    const parsed = parseStyleCartridgeJson(raw);
    expect(parsed.dictionaryWords.length).toBeGreaterThan(0);
    expect(parsed.exactCasingTerms.length).toBeGreaterThan(0);
    expect(parsed.termReplacements.length).toBeGreaterThan(0);
    expect(parsed.macros?.length).toBeGreaterThan(0);

    for (const preset of CURATED_STYLE_CARTRIDGES) {
      expect(readme, `README missing curated cartridge "${preset.name}"`).toContain(preset.name);
    }
  });

  it('GRAM-033: enforces schemas/aim-pack.schema.json macros validation and 40/2000/180 string length caps', () => {
    const base = {
      version: 1,
      id: 'macro-guard-pack',
      name: 'Macro Guard Pack',
      author: 'QA',
      description: 'Validates macro schema bounds.',
      enabled: true,
      dictionaryWords: [],
      exactCasingTerms: [],
      termReplacements: [],
    };

    expect(validateStyleCartridgeObject({ ...base, macros: 'evil-string' }).valid).toBe(false);
    expect(
      validateStyleCartridgeObject({
        ...base,
        macros: Array.from({ length: 205 }, (_, i) => ({ trigger: `/m${i}`, body: 'ok' })),
      }).valid,
    ).toBe(false);
    expect(
      validateStyleCartridgeObject({
        ...base,
        macros: [{ trigger: 123, body: null }],
      }).valid,
    ).toBe(false);
    expect(
      validateStyleCartridgeObject({
        ...base,
        macros: [{ trigger: '/ok', body: 'hello', expansion: 'unexpected-extra-key' }],
      }).valid,
    ).toBe(false);
    expect(
      validateStyleCartridgeObject({
        ...base,
        macros: [{ trigger: `/${'a'.repeat(50)}`, body: 'x'.repeat(2500), description: 'd'.repeat(250) }],
      }).valid,
    ).toBe(false);

    const oversizedMacro = {
      ...base,
      macros: [
        {
          trigger: `/${'a'.repeat(60)}`,
          body: 'x'.repeat(50_000),
          description: 'd'.repeat(400),
        },
      ],
    };
    const parsed = parseStyleCartridgeJson(JSON.stringify(oversizedMacro));
    expect(parsed.macros?.[0].trigger.length).toBe(40);
    expect(parsed.macros?.[0].body.length).toBe(2000);
    expect(parsed.macros?.[0].description?.length).toBe(180);
    expect(validateStyleCartridgeObject(parsed).valid).toBe(true);

    const merged = mergeSettings({ styleCartridges: [oversizedMacro] });
    expect(merged.styleCartridges[0].macros?.[0].trigger.length).toBe(40);
    expect(merged.styleCartridges[0].macros?.[0].body.length).toBe(2000);
    expect(merged.styleCartridges[0].macros?.[0].description?.length).toBe(180);
  });
});
