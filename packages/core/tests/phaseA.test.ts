import { describe, expect, it } from 'vitest';
import { binary } from 'harper.js/binary';
import {
  AimLinter,
  DEFAULT_SETTINGS,
  LEXICON_PACKS,
  computeBulkFix,
  getEnabledLexiconWords,
  lookupOfflineSlang,
  mergeSettings,
  resolveSiteRegister,
  runCodeSwitchingShield,
  toContentScriptSettings,
} from '../src/index.js';

describe('Phase A: Living Language Packs, Code-Switching Shield & Slang Glossary', () => {
  it('#14: suppresses slang & dev jargon false positives when packs are enabled', async () => {
    expect(LEXICON_PACKS.map((p) => p.id)).toEqual([
      'internet_slang',
      'gaming',
      'dev_ai',
      'finance_crypto',
      'trades_ops',
    ]);
    const slangWords = getEnabledLexiconWords(['internet_slang', 'dev_ai']);
    expect(slangWords).toContain('lowkey');
    expect(slangWords).toContain('monorepo');

    const linter = new AimLinter({ binary });
    const text = 'We lowkey shipped the monorepo worktree without griefing anyone.';

    const withPacks = await linter.lint(text, {
      enabledLexiconPacks: ['internet_slang', 'dev_ai', 'gaming'],
      siteRegister: 'casual',
      codeSwitchingShield: true,
    });
    const spellingIssues = withPacks.filter((i) => i.category === 'spelling');
    expect(spellingIssues).toHaveLength(0);
    await linter.dispose();
  });

  it('#15: Code-Switching Shield stays silent on casual sites and offers non-destructive formal swaps on professional sites', () => {
    expect(resolveSiteRegister('mail.google.com').register).toBe('professional');
    expect(resolveSiteRegister('x.com').register).toBe('casual');
    expect(resolveSiteRegister('github.com').register).toBe('technical');
    expect(resolveSiteRegister('mail.google.com', { 'mail.google.com': 'casual' }).register).toBe(
      'casual',
    );

    const draft = 'No cap, we are lowkey cooked before the Friday deadline.';
    expect(runCodeSwitchingShield(draft, draft, 'casual', new Set())).toHaveLength(0);

    const profIssues = runCodeSwitchingShield(draft, draft, 'professional', new Set());
    expect(profIssues.length).toBeGreaterThanOrEqual(3);
    expect(profIssues.every((i) => i.category === 'clarity')).toBe(true);
    expect(profIssues.every((i) => !i.safeForSpellingFix && !i.safeForBulkFix)).toBe(true);

    // Must NEVER be auto-modified by bulk fix
    const bulk = computeBulkFix(draft, profIssues, 'safe');
    expect(bulk.applied).toHaveLength(0);
    expect(bulk.fixedText).toBe(draft);

    // Preserves capitalization on first word ("No cap" -> "Honestly")
    const noCapIssue = profIssues.find((i) => i.problemText.toLowerCase() === 'no cap');
    expect(noCapIssue?.suggestions[0]?.replacementText).toBe('Honestly');
  });

  it('#16: Offline slang glossary decodes modern terms cleanly and settings sanitize Phase A fields', () => {
    const res = lookupOfflineSlang('  Lowkey! ');
    expect(res).not.toBeNull();
    expect(res?.source).toBe('offline_glossary');
    expect(res?.professionalSwaps).toContain('quietly');
    expect(lookupOfflineSlang('definitelynotintheglossaryxyz')).toBeNull();

    const merged = mergeSettings({
      enabledLexiconPacks: ['gaming', 'bogus' as unknown as 'gaming', 'gaming'],
      siteRegisters: { 'https://mail.google.com/mail': 'casual', 'bad.com': 'nope' as unknown as 'casual' },
      liveSlangLookup: true,
    });
    expect(merged.enabledLexiconPacks).toEqual(['gaming']);
    expect(merged.siteRegisters).toEqual({ 'mail.google.com': 'casual' });
    expect(merged.liveSlangLookup).toBe(true);
    expect(DEFAULT_SETTINGS.liveSlangLookup).toBe(false);

    const safe = toContentScriptSettings(merged);
    expect(safe.enabledLexiconPacks).toEqual(['gaming']);
    expect(safe.codeSwitchingShield).toBe(true);
  });
});
