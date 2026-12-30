import { describe, expect, it } from 'vitest';
import {
  buildAnonymousTypoContribution,
  buildUserPluginCartridge,
  findSnippetExpansion,
  formatAnonymousContributionMarkdown,
  getCartridgeSnippets,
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
});
