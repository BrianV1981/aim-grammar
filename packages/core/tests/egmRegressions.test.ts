import { describe, expect, it, vi } from 'vitest';
import {
  AimAIClient,
  COLOR_THEMES,
  DEFAULT_SETTINGS,
  applySingleSuggestion,
  buildGrammarLesson,
  computeBulkFix,
  createEmptyLedger,
  diffCorrectedTextToIssues,
  exportUserData,
  filterIssuesByContext,
  generatePracticeDrills,
  getDefaultProviderConfig,
  getEngineCapabilities,
  importUserData,
  isDegenerateNeuralOutput,
  mergeSettings,
  recordDrillOutcome,
  recordFixInLedger,
  runContextGrammarRules,
  splitIntoSentences,
  toContentScriptSettings,
  type GrammarIssue,
} from '../src/index.js';

describe('EGM Audit Regressions (@aim-grammar/core)', () => {
  it('B3: refuses to splice stale spans whose text no longer matches problemText', () => {
    const staleIssue: GrammarIssue = {
      id: 'SpellCheck:2:8',
      ruleId: 'SpellCheck',
      lintKind: 'Spelling',
      category: 'spelling',
      severity: 'error',
      span: { start: 2, end: 8 },
      problemText: 'shoudl',
      message: 'typo',
      suggestions: [{ kind: 'replace', replacementText: 'should', label: 'should' }],
      safeForSpellingFix: true,
      safeForBulkFix: true,
      lesson: buildGrammarLesson('SpellCheck', 'Spelling', 'typo'),
    };

    const editedText = 'I already rewrote this whole sentence.';
    expect(applySingleSuggestion(editedText, staleIssue, staleIssue.suggestions[0])).toBe(editedText);
    const bulk = computeBulkFix(editedText, [staleIssue], 'spelling');
    expect(bulk.fixedText).toBe(editedText);
    expect(bulk.applied).toHaveLength(0);
  });

  it('B3: computes exact second-word spans across multiple spaces and newlines in contextRules', () => {
    const text =
      "We should  of seen it's faster\nthen before, it works   decent on  it's  own, can   yo confirm it doesn't   works?";
    const issues = runContextGrammarRules(text, text, new Set());
    const bulk = computeBulkFix(text, issues, 'safe');

    expect(bulk.fixedText).toBe(
      "We should  have seen it's faster\nthan before, it works   decently on  its  own, can   you confirm it doesn't   work?",
    );
  });

  it('respects negative guards ("its works of art", non-writing "wort\'s")', () => {
    const art = 'The museum displays its works of art daily.';
    expect(runContextGrammarRules(art, art, new Set())).toHaveLength(0);

    const beer = "The brewer checked the wort's gravity before fermentation.";
    expect(runContextGrammarRules(beer, beer, new Set())).toHaveLength(0);
  });

  it('M7: preserves abbreviations, decimals, Unicode words, curly apostrophes, and clean space removals in diffToIssues', () => {
    const abbrevText = 'Dr. Smith released v0.3.0 with a 3.14 speedup. Next sentence works.';
    const chunks = splitIntoSentences(abbrevText);
    expect(chunks).toHaveLength(2);
    expect(chunks[0].text).toBe('Dr. Smith released v0.3.0 with a 3.14 speedup.');

    const uniOrig = 'We went to the café and I’m really really tired.';
    const uniFixed = 'We went to the café and I’m really tired.';
    const issues = diffCorrectedTextToIssues(uniOrig, uniFixed);
    expect(issues).toHaveLength(1);
    const bulk = computeBulkFix(uniOrig, issues, 'safe');
    expect(bulk.fixedText).toBe('We went to the café and I’m really tired.');
    expect(bulk.fixedText).not.toContain('  ');
  });

  it('B2/B6/M6: sends Gemini key via header (not URL), masks code on AI calls, and checks word boundaries', async () => {
    const geminiFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify([
                      { problemText: 'a', replacementText: 'an', category: 'grammar' },
                      { problemText: 'const a', replacementText: 'let a', category: 'grammar' },
                    ]),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const client = new AimAIClient(geminiFetch as unknown as typeof fetch);
    const input = 'My cat ate a apple near `const a = 1;`.';
    const issues = await client.analyzeWithContext(input, {
      provider: 'gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      apiKey: 'secret-gemini-key',
      model: 'gemini-2.5-flash',
    });

    const [url, init] = geminiFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain('secret-gemini-key');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('secret-gemini-key');

    // Must NOT match the letter "a" inside "cat" and MUST reject `const a` inside masked inline code
    expect(issues).toHaveLength(1);
    expect(issues[0].span.start).toBe(input.indexOf('a apple'));
    expect(issues[0].problemText).toBe('a');

    // Filter also honors personal dictionary & disabled rules
    const filtered = filterIssuesByContext(issues, input, { disabledRules: ['ContextAI'] });
    expect(filtered).toHaveLength(0);
  });

  it('M4/M9/B2: enforces honest capabilities, deduplicates capitalization drills, sanitizes content-script settings, and supports JSON backup import', () => {
    const coeditCaps = getEngineCapabilities(getDefaultProviderConfig('local_browser'));
    expect(coeditCaps).toEqual({
      grammar: true,
      simplify: true,
      toneRewrite: false,
      explain: false,
    });

    // Capitalization drill must not create duplicate "should" options
    let ledger = createEmptyLedger();
    ledger = recordFixInLedger(
      ledger,
      {
        ruleId: 'SentenceCapitalization',
        category: 'grammar',
        problemText: 'should',
        replacementText: 'Should',
        originalSpan: { start: 0, end: 6 },
        lesson: buildGrammarLesson('SentenceCapitalization', 'Capitalization', 'Capitalize'),
      },
      'should work fine.',
      1000,
    );
    const drills = generatePracticeDrills(ledger, 2);
    expect(new Set(drills[0].options).size).toBe(drills[0].options.length);

    ledger = recordDrillOutcome(ledger, 'SentenceCapitalization', true);
    expect(ledger.entries.SentenceCapitalization.correctStreak).toBe(1);

    // Content-script settings must never leak apiKey or baseUrl
    const full = mergeSettings({
      ...DEFAULT_SETTINGS,
      siteFilterMode: 'bogus' as unknown as 'blocklist',
      ai: { provider: 'gemini', baseUrl: 'https://example.com', apiKey: 'top-secret', model: 'gemini-2.5-flash' },
    });
    expect(full.siteFilterMode).toBe('blocklist');
    const safeForTab = toContentScriptSettings(full);
    expect('apiKey' in safeForTab.ai).toBe(false);
    expect('baseUrl' in safeForTab.ai).toBe(false);

    // JSON export -> import restores settings/ledger while keeping existing local apiKey
    const exported = JSON.stringify(exportUserData(full, ledger));
    const restored = importUserData(exported, full);
    expect(restored.settings.ai.apiKey).toBe('top-secret');
    expect(restored.ledger.totalFixes).toBe(1);
  });

  it('validates all 6 AIM-Connect color themes, propagates theme to content scripts, and round-trips via JSON backup', () => {
    expect(DEFAULT_SETTINGS.theme).toBe('emerald');
    expect(COLOR_THEMES.map((t) => t.id)).toEqual([
      'emerald',
      'oled',
      'light',
      'navy',
      'cyber',
      'amber',
    ]);

    const invalidMerged = mergeSettings({
      theme: 'rainbow-invalid' as unknown as 'emerald',
    });
    expect(invalidMerged.theme).toBe('emerald');

    const navySettings = mergeSettings({ theme: 'navy' });
    expect(navySettings.theme).toBe('navy');

    const tabSettings = toContentScriptSettings(navySettings);
    expect(tabSettings.theme).toBe('navy');
    expect('apiKey' in tabSettings.ai).toBe(false);

    const backupJson = JSON.stringify(exportUserData(navySettings, createEmptyLedger()));
    const restored = importUserData(backupJson, DEFAULT_SETTINGS);
    expect(restored.settings.theme).toBe('navy');
  });

  it('rejects degenerate neural repetition loops ("this this this...") and validates floatingBarPosition', () => {
    expect(
      isDegenerateNeuralOutput(
        "She don't like paywalls.",
        'this this this this this this this this this this',
      ),
    ).toBe(true);
    expect(isDegenerateNeuralOutput("She don't like paywalls.", '')).toBe(true);
    expect(
      isDegenerateNeuralOutput(
        "She don't like paywalls.",
        "She doesn't like paywalls.",
      ),
    ).toBe(false);

    expect(DEFAULT_SETTINGS.floatingBarPosition).toBe('inside_br');
    expect(
      mergeSettings({ floatingBarPosition: 'bogus' as unknown as 'inside_br' }).floatingBarPosition,
    ).toBe('inside_br');
    const above = mergeSettings({ floatingBarPosition: 'above' });
    expect(above.floatingBarPosition).toBe('above');
    expect(toContentScriptSettings(above).floatingBarPosition).toBe('above');
    const corner = mergeSettings({ floatingBarPosition: 'corner_br' });
    expect(corner.floatingBarPosition).toBe('corner_br');
    expect(toContentScriptSettings(corner).floatingBarPosition).toBe('corner_br');
  });

  it('#61: validates, clamps, propagates, and round-trips Badge/Stealth HUD, scale, opacity, Quiet Mode, and compact auto-skip settings', () => {
    expect(DEFAULT_SETTINGS.hudDensity).toBe('badge');
    expect(DEFAULT_SETTINGS.hudScale).toBe(100);
    expect(DEFAULT_SETTINGS.hudIdleOpacity).toBe(100);
    expect(DEFAULT_SETTINGS.hudTransparentBg).toBe(false);
    expect(DEFAULT_SETTINGS.quietMode).toBe(false);
    expect(DEFAULT_SETTINGS.autoSkipCompactInputs).toBe(true);

    const clamped = mergeSettings({
      hudDensity: 'invalid-mode' as unknown as 'stealth',
      hudScale: 40,
      hudIdleOpacity: 200,
      hudTransparentBg: true,
      quietMode: true,
      autoSkipCompactInputs: false,
    });
    expect(clamped.hudDensity).toBe('badge');
    expect(clamped.hudScale).toBe(75);
    expect(clamped.hudIdleOpacity).toBe(100);
    expect(clamped.hudTransparentBg).toBe(true);
    expect(clamped.quietMode).toBe(true);
    expect(clamped.autoSkipCompactInputs).toBe(false);

    const stealth = mergeSettings({
      hudDensity: 'stealth',
      hudScale: 85,
      hudIdleOpacity: 25,
      hudTransparentBg: true,
      quietMode: true,
      autoSkipCompactInputs: true,
    });
    expect(stealth.hudDensity).toBe('stealth');
    expect(stealth.hudScale).toBe(85);
    expect(stealth.hudIdleOpacity).toBe(25);

    const safeTab = toContentScriptSettings(stealth);
    expect(safeTab.hudDensity).toBe('stealth');
    expect(safeTab.hudScale).toBe(85);
    expect(safeTab.hudIdleOpacity).toBe(25);
    expect(safeTab.hudTransparentBg).toBe(true);
    expect(safeTab.quietMode).toBe(true);
    expect(safeTab.autoSkipCompactInputs).toBe(true);

    const backupJson = JSON.stringify(exportUserData(stealth, createEmptyLedger()));
    const restored = importUserData(backupJson, DEFAULT_SETTINGS);
    expect(restored.settings.hudDensity).toBe('stealth');
    expect(restored.settings.hudScale).toBe(85);
    expect(restored.settings.hudIdleOpacity).toBe(25);
    expect(restored.settings.hudTransparentBg).toBe(true);
    expect(restored.settings.quietMode).toBe(true);
    expect(restored.settings.autoSkipCompactInputs).toBe(true);
  });
});
