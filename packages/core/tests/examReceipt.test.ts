import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  buildHumanAuthorshipReceipt,
  createDefaultVoiceDna,
  createEmptyExamSession,
  exportUserData,
  formatHumanAuthorshipReceiptMarkdown,
  importUserData,
  mergeSettings,
  recordExamSafeEdit,
  recordGenerativeRewriteEvent,
  signHumanAuthorshipReceipt,
  toContentScriptSettings,
} from '../src/index.js';

describe('#58: Academic Exam-Safe Mode & Verifiable Zero-AI Edit Receipt', () => {
  it('defaults examSafeMode to false, propagates to content scripts, and round-trips via JSON backup', () => {
    expect(DEFAULT_SETTINGS.examSafeMode).toBe(false);
    const locked = mergeSettings({ examSafeMode: true });
    expect(locked.examSafeMode).toBe(true);
    expect(toContentScriptSettings(locked).examSafeMode).toBe(true);

    const backup = JSON.stringify(
      exportUserData(locked, {
        totalFixes: 0,
        totalSpellingFixes: 0,
        totalGrammarFixes: 0,
        entries: {},
      }),
    );
    const restored = importUserData(backup, DEFAULT_SETTINGS);
    expect(restored.settings.examSafeMode).toBe(true);
  });

  it('builds and SHA-256 signs a VERIFIED_ZERO_AI receipt with deterministic diffs and 0 B WAN', async () => {
    let session = createEmptyExamSession(1_700_000_000_000);
    session = recordExamSafeEdit(
      session,
      {
        hostname: 'canvas.instructure.com',
        ruleId: 'SpellCheck',
        category: 'spelling',
        problemText: 'definately',
        replacementText: 'definitely',
      },
      1_700_000_005_000,
    );
    session = recordExamSafeEdit(
      session,
      {
        hostname: 'canvas.instructure.com',
        ruleId: 'ContextPossessiveIts',
        category: 'punctuation',
        problemText: "it's",
        replacementText: 'its',
      },
      1_700_000_010_000,
    );

    const unsigned = buildHumanAuthorshipReceipt(session, {
      examSafeModeActive: true,
      voiceDna: createDefaultVoiceDna(),
      externalNetworkBytes: 0,
      now: 1_700_000_020_000,
    });
    const signed = await signHumanAuthorshipReceipt(unsigned);

    expect(signed.verdict).toBe('VERIFIED_ZERO_AI');
    expect(signed.summary.totalDeterministicFixes).toBe(2);
    expect(signed.summary.spellingFixes).toBe(1);
    expect(signed.summary.punctuationFixes).toBe(1);
    expect(signed.summary.generativeRewritesCount).toBe(0);
    expect(signed.summary.externalNetworkBytes).toBe(0);
    expect(signed.integrityHashSha256Hex).toMatch(/^[a-f0-9]{64}$/);

    const md = formatHumanAuthorshipReceiptMarkdown(signed);
    expect(md).toContain('VERIFIED_ZERO_AI');
    expect(md).toContain('**0**');
    expect(md).toContain('**0 B**');
    expect(md).toContain('definately');
    expect(md).toContain('definitely');
    expect(md).toContain(signed.integrityHashSha256Hex as string);
  });

  it('honestly marks verdict GENERATIVE_EDITS_RECORDED if a generative rewrite or external egress occurred', () => {
    let session = createEmptyExamSession(1_700_000_000_000);
    session = recordGenerativeRewriteEvent(session, 1_700_000_001_000);

    const receipt = buildHumanAuthorshipReceipt(session, {
      examSafeModeActive: false,
      voiceDna: createDefaultVoiceDna(),
      externalNetworkBytes: 0,
    });
    expect(receipt.verdict).toBe('GENERATIVE_EDITS_RECORDED');
    expect(receipt.summary.generativeRewritesCount).toBe(1);
  });
});
