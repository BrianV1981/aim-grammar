import { describe, expect, it } from 'vitest';
import { binaryInlined } from 'harper.js/binaryInlined';
import {
  AimLinter,
  DEFAULT_SETTINGS,
  computeBulkFix,
  formatIssueReportsMarkdown,
  mergeSettings,
  toContentScriptSettings,
  type FloatingBarPosition,
} from '../src/index.js';

describe('#84 v1.8.1 core fixes: contraction apostrophe+semicolon healing, HUD anchors & issue reports', () => {
  it('heals it\';s, it;\'s, it\'\'s, don\';t, can;\'t, i\';m, i;m, they\';re without flagging lone trailing letters', async () => {
    const linter = new AimLinter({ binary: binaryInlined, dialect: 'American' });
    await linter.setup();
    try {
      const cases: Array<[string, string]> = [
        ["He has the data on paper, it';s true.", "He has the data on paper, it's true."],
        ["I think it;'s ready to ship.", "I think it's ready to ship."],
        ["Honestly it''s much faster now.", "Honestly it's much faster now."],
        ["We don';t want any paywalls.", "We don't want any paywalls."],
        ["You can;'t beat local speed.", "You can't beat local speed."],
        ["I think i';m ready for release.", "I think I'm ready for release."],
        ["Wait, i;m almost done.", "Wait, I'm almost done."],
        ["They';re testing the build right now.", "They're testing the build right now."],
        ["Check the user';s profile settings.", "Check the user's profile settings."],
      ];

      for (const [input, expected] of cases) {
        const issues = await linter.lint(input);
        const punctIssue = issues.find((i) => i.ruleId === 'StrayInWordPunctuation');
        expect(punctIssue, `expected StrayInWordPunctuation for "${input}"`).toBeDefined();
        expect(punctIssue?.safeForSpellingFix).toBe(true);
        expect(issues.some((i) => i.ruleId === 'SpellCheck' && i.problemText.length === 1)).toBe(false);
        const bulk = computeBulkFix(input, issues, 'spelling');
        expect(bulk.fixedText).toBe(expected);
      }
    } finally {
      await linter.dispose();
    }
  });

  it('does not corrupt quoted code literals or inline code containing \';\'', async () => {
    const linter = new AimLinter({ binary: binaryInlined, dialect: 'American' });
    await linter.setup();
    try {
      const codeText = "Use `it';s` in tests and keep 'foo';s untouched.";
      const issues = await linter.lint(codeText);
      expect(issues.some((i) => i.ruleId === 'StrayInWordPunctuation')).toBe(false);
    } finally {
      await linter.dispose();
    }
  });

  it('validates all 8 FloatingBarPosition modes, per-site bar positions, and issueReports sanitization', () => {
    const allModes: FloatingBarPosition[] = [
      'inside_br',
      'auto',
      'bottom',
      'bottom_left',
      'above',
      'above_left',
      'corner_br',
      'corner_bl',
    ];
    expect(DEFAULT_SETTINGS.floatingBarPosition).toBe('inside_br');
    for (const mode of allModes) {
      const merged = mergeSettings({ floatingBarPosition: mode });
      expect(merged.floatingBarPosition).toBe(mode);
      expect(toContentScriptSettings(merged).floatingBarPosition).toBe(mode);
    }

    const withSites = mergeSettings({
      siteBarPositions: {
        'www.X.com': 'above',
        'slack.com': 'corner_br',
        '__proto__': 'bottom',
        'evil.com': 'bogus' as unknown as FloatingBarPosition,
      },
      issueReports: [
        {
          id: 'rep-1',
          timestamp: 1700000000000,
          version: '1.8.1',
          hostname: 'www.x.com',
          ruleId: 'SpellCheck',
          lintKind: 'Spelling',
          category: 'spelling',
          problemText: 's',
          span: { start: 29, end: 30 },
          suggestionsShown: ['so', 'is', 'as'],
          contextSentence: "He has the data on paper, it';s true.",
          expectedFix: "it's",
          note: "Typed it';s and it only flagged s",
        },
      ],
    });

    expect(withSites.siteBarPositions).toEqual({
      'x.com': 'above',
      'slack.com': 'corner_br',
    });
    expect(Object.hasOwn(withSites.siteBarPositions, '__proto__')).toBe(false);
    expect(withSites.issueReports).toHaveLength(1);
    expect(withSites.issueReports[0].hostname).toBe('x.com');

    const contentSettings = toContentScriptSettings(withSites);
    expect(contentSettings.siteBarPositions).toEqual({
      'x.com': 'above',
      'slack.com': 'corner_br',
    });
    expect('issueReports' in contentSettings).toBe(false);

    const md = formatIssueReportsMarkdown(withSites.issueReports);
    expect(md).toContain('# AIM Grammar Issue Reports (1)');
    expect(md).toContain("He has the data on paper, it';s true.");
    expect(md).toContain("Expected Fix:** `it's`");
    expect(md).toContain("Typed it';s and it only flagged s");
  });
});
