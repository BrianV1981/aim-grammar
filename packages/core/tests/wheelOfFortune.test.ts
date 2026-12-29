import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { binary } from 'harper.js/binary';
import { composeStagedBulkFix, computeBulkFix } from '../src/bulkFix.js';
import { detectAccidentalSplitWords } from '../src/contextRules.js';
import { AimLinter } from '../src/linter.js';
import {
  augmentSpellingCandidates,
  matchLeadingCapitalization,
  solveSpellingIssuesIteratively,
} from '../src/reranker.js';
import { buildGrammarLesson } from '../src/tutor.js';
import type { GrammarIssue } from '../src/types.js';

describe('#73: Wheel-of-Fortune Multi-Pass Solver (Iterative Anchor Propagation, Augmentation & Structural Healing)', () => {
  let linter: AimLinter;

  beforeAll(async () => {
    linter = new AimLinter({ binary, dialect: 'American' });
    await linter.setup();
  }, 20_000);

  afterAll(async () => {
    await linter.dispose();
  });

  it('Wave 0 heals mid-word stray commas ("com,parisons") without merging real comma lists ("red,blue")', async () => {
    const messy = 'Did you run legitimate test and com,parisons?';
    const issues = await linter.lint(messy);
    const fixed = computeBulkFix(messy, issues, 'safe').fixedText;
    expect(fixed).toBe('Did you run legitimate test and comparisons?');

    const list = 'red,blue and yes,no should stay separate.';
    const listIssues = await linter.lint(list);
    const listFixed = computeBulkFix(list, listIssues, 'safe').fixedText;
    expect(listFixed).toContain('red, blue');
    expect(listFixed).toContain('yes, no');
  });

  it('Wave 0 heals accidental mid-word spaces ("cancel ling", "work ing", "method ically") without touching valid phrases', async () => {
    const draft = 'Instead of method ically cancel ling out the easy fixes, we are work ing cleanly.';
    const issues = await linter.lint(draft);
    const fixed = computeBulkFix(draft, issues, 'safe').fixedText;
    expect(fixed).toBe('Instead of methodically canceling out the easy fixes, we are working cleanly.');
  });

  it('Wave 1 augments dropped-vowel candidates so "it trned out" solves to "turned" instead of "trend"', async () => {
    const augmented = augmentSpellingCandidates('trned', [
      { kind: 'replace', replacementText: 'trend', label: 'trend' },
      { kind: 'replace', replacementText: 'toned', label: 'toned' },
    ]);
    expect(augmented.some((s) => s.replacementText === 'turned')).toBe(true);

    const sentence = 'I used autocorrect right above and look how bad it trned out.';
    const issues = await linter.lint(sentence);
    const trned = issues.find((i) => i.problemText === 'trned');
    expect(trned?.suggestions[0]?.replacementText).toBe('turned');
    expect(computeBulkFix(sentence, issues, 'safe').fixedText).toBe(
      'I used autocorrect right above and look how bad it turned out.',
    );
  });

  it('Waves 2–3 iteratively lock easy anchors first and solve 5 consecutive broken words on first guess', async () => {
    const sentence = 'I dnt thnk taht it trned out wel.';
    const issues = await linter.lint(sentence);
    const fixed = computeBulkFix(sentence, issues, 'safe').fixedText;
    expect(fixed).toBe("I don't think that it turned out well.");
  });

  it('prevents bidirectional CompoundNouns churn ("web store" -> "webstore") and gates weak coin-flip bulk guesses', async () => {
    const sentence = 'Proceed, lets get a web store/release packkage put together.';
    const issues = await linter.lint(sentence);
    const fixed = computeBulkFix(sentence, issues, 'safe').fixedText;
    expect(fixed).toContain('web store');
    expect(fixed).toContain("let's");
    expect(fixed).toContain('package');

    // Weak uncontextualized coin flip (two distant unrelated candidates tied) must stay underlined
    // for hover multi-select but NOT auto-overwrite during bulk fix.
    const [weak] = solveSpellingIssuesIteratively('Inspect xqzplm now.', [
      {
        span: { start: 8, end: 14 },
        problemText: 'xqzplm',
        suggestions: [
          { kind: 'replace', replacementText: 'zombies', label: 'zombies' },
          { kind: 'replace', replacementText: 'zephyrs', label: 'zephyrs' },
        ],
      },
    ]);
    expect(weak.suggestions.length).toBe(2);
    expect(weak.safeForBulk).toBe(false);
  });

  it('GRAM-024: preserves all 10 clean-prose two-word phrases while still healing true accidental-space splits & preserving ALL-CAPS', async () => {
    const cleanProseCases = [
      'Please use less memory on startup.',
      'That old module is worth less now.',
      'We could care less about vanity metrics.',
      'They need less boilerplate in configs.',
      'Budget time less aggressively next sprint.',
      'Drivers should rest less during pit stops.',
      'Doctors visit patients in ward four.',
      'Move supplies out ward two immediately.',
      'The treaty bound each nation ally closely.',
      'Wait until the port able crew arrives.',
    ];
    for (const sentence of cleanProseCases) {
      const issues = await linter.lint(sentence);
      const splitIssues = issues.filter((i) => i.ruleId === 'AccidentalWordSplit');
      expect(splitIssues, `Unexpected AccidentalWordSplit on: "${sentence}"`).toHaveLength(0);
    }

    // True accidental-space splits still heal cleanly
    const broken = 'We are walk ing toward better govern ment and quick ly cancel ling bad hel lo splits.';
    const brokenIssues = await linter.lint(broken);
    const brokenFixed = computeBulkFix(broken, brokenIssues, 'safe').fixedText;
    expect(brokenFixed).toContain('walking');
    expect(brokenFixed).toContain('government');
    expect(brokenFixed).toContain('quickly');
    expect(brokenFixed).toContain('canceling');
    expect(brokenFixed).toContain('hello');

    // ALL-CAPS preservation polish
    expect(matchLeadingCapitalization('SHOUDL', 'should')).toBe('SHOULD');
    expect(matchLeadingCapitalization('IM', "I'm")).toBe("I'm");
  });

  it('GRAM-023: composeStagedBulkFix rebases non-overlapping & coalesces overlapping Stage-1/Stage-2 spans into originalText coordinates with byte-exact DOM splice & Undo', () => {
    const original = 'I dnt thing it works.';
    // Stage 1: "dnt" (2..5, len 3) -> "don't" (len 5, delta +2) => stage1Text = "I don't thing it works."
    const s1Issue: GrammarIssue = {
      id: 'SpellCheck:2:5',
      ruleId: 'SpellCheck',
      lintKind: 'Spelling',
      category: 'spelling',
      severity: 'error',
      span: { start: 2, end: 5 },
      problemText: 'dnt',
      message: 'Fix typo.',
      suggestions: [{ kind: 'replace', replacementText: "don't", label: "don't" }],
      safeForSpellingFix: true,
      safeForBulkFix: true,
      lesson: buildGrammarLesson('SpellCheck', 'Spelling', 'Fix typo.'),
    };
    const stage1 = computeBulkFix(original, [s1Issue], 'safe');
    expect(stage1.fixedText).toBe("I don't thing it works.");

    // Stage 2: "thing" (8..13 in stage1Text) -> "think"
    const s2Issue: GrammarIssue = {
      id: 'NeuralGEC:8:13',
      ruleId: 'NeuralGEC',
      lintKind: 'Grammar',
      category: 'grammar',
      severity: 'warning',
      span: { start: 8, end: 13 },
      problemText: 'thing',
      message: 'Use verb "think".',
      suggestions: [{ kind: 'replace', replacementText: 'think', label: 'think' }],
      safeForSpellingFix: false,
      safeForBulkFix: true,
      lesson: buildGrammarLesson('NeuralGEC', 'Grammar', 'Use verb think.'),
    };
    const stage2 = computeBulkFix(stage1.fixedText, [s2Issue], 'safe');
    const composed = composeStagedBulkFix(stage1, stage2);

    expect(composed.summary).toBe('Fixed 2 issues');
    expect(Array.isArray(composed.skipped)).toBe(true);
    expect(composed.fixedText).toBe("I don't think it works.");

    // Simulate applyBulkFixesToEditor descending DOM splice on `original`
    let spliced = original;
    for (const fix of [...composed.applied].sort((a, b) => b.originalSpan.start - a.originalSpan.start)) {
      expect(spliced.slice(fix.originalSpan.start, fix.originalSpan.end)).toBe(fix.problemText);
      spliced =
        spliced.slice(0, fix.originalSpan.start) +
        fix.replacementText +
        spliced.slice(fix.originalSpan.end);
    }
    expect(spliced).toBe("I don't think it works.");

    // Simulate inverse-span Undo back to original byte-for-byte
    let delta = 0;
    const inversePatches = composed.applied.map((fix) => {
      const postStart = fix.originalSpan.start + delta;
      const postEnd = postStart + fix.replacementText.length;
      delta += fix.replacementText.length - (fix.originalSpan.end - fix.originalSpan.start);
      return { start: postStart, end: postEnd, restoreText: fix.problemText };
    });
    let undone = spliced;
    for (const p of [...inversePatches].sort((a, b) => b.start - a.start)) {
      undone = undone.slice(0, p.start) + p.restoreText + undone.slice(p.end);
    }
    expect(undone).toBe(original);

    // Also test overlapping Stage-1 + Stage-2 edits coalesce cleanly into 1 original span
    const overlapS2Issue: GrammarIssue = {
      id: 'NeuralGEC:2:13',
      ruleId: 'NeuralGEC',
      lintKind: 'Grammar',
      category: 'grammar',
      severity: 'warning',
      span: { start: 2, end: 13 }, // "don't thing" in stage1Text overlaps S1's "don't"
      problemText: "don't thing",
      message: 'Clarify verb.',
      suggestions: [{ kind: 'replace', replacementText: 'do not think', label: 'do not think' }],
      safeForSpellingFix: false,
      safeForBulkFix: true,
      lesson: buildGrammarLesson('NeuralGEC', 'Grammar', 'Clarify verb.'),
    };
    const overlapStage2 = computeBulkFix(stage1.fixedText, [overlapS2Issue], 'safe');
    const coalesced = composeStagedBulkFix(stage1, overlapStage2);
    expect(coalesced.applied).toHaveLength(1);
    expect(coalesced.applied[0].originalSpan).toEqual({ start: 2, end: 11 });
    expect(coalesced.applied[0].problemText).toBe('dnt thing');
    expect(coalesced.applied[0].replacementText).toBe('do not think');
    expect(coalesced.summary).toBe('Fixed 1 issue');
  });

  it('#75 GRAM-025 uses O(1) in-document validity for AccidentalWordSplit (0 WASM calls on clean prose, 1 on fallback)', async () => {
    const queriedWithDoc: string[] = [];
    const cleanText = 'We ship telemetry diagnostics cleanly across every desktop browser.';
    const issuesWithDoc = await detectAccidentalSplitWords(
      cleanText,
      cleanText,
      async (candidate) => {
        queriedWithDoc.push(candidate);
        return false;
      },
      new Set(),
      () => true,
    );
    expect(issuesWithDoc).toHaveLength(0);
    // Zero synthetic WASM calls when all words are already valid in-document and none are bound suffixes
    expect(queriedWithDoc).toHaveLength(0);

    // Standalone fallback without isSpanValidInDoc still short-circuits to 1 lookup per pair (never left+right+joined)
    const queriedFallback: string[] = [];
    const shortText = 'We ship telemetry diagnostics cleanly.';
    const issuesFallback = await detectAccidentalSplitWords(
      shortText,
      shortText,
      async (candidate) => {
        queriedFallback.push(candidate);
        return false;
      },
      new Set(),
    );
    expect(issuesFallback).toHaveLength(0);
    expect(queriedFallback.length).toBeGreaterThan(0);
    for (const q of queriedFallback) {
      expect(['Weship', 'shiptelemetry', 'telemetrydiagnostics', 'diagnosticscleanly']).toContain(q);
    }

    // End-to-end AimLinter cold-doc check: verify README-scale clean text makes <= 5 inspectWordLocked calls
    const spyLinter = new AimLinter({ binary, dialect: 'American' });
    await spyLinter.setup();
    let inspectCalls = 0;
    const origInspect = (spyLinter as unknown as { inspectWordLocked: (w: string) => Promise<{ valid: boolean; topSuggestion?: string }> }).inspectWordLocked.bind(spyLinter);
    (spyLinter as unknown as { inspectWordLocked: (w: string) => Promise<{ valid: boolean; topSuggestion?: string }> }).inspectWordLocked = async (w: string) => {
      inspectCalls += 1;
      return origInspect(w);
    };
    const multiParaClean = [
      'AIM Grammar runs deterministic offline spelling and grammar checks inside Chromium, Firefox, VS Code, Obsidian, and a native desktop overlay.',
      'Telemetry stays strictly zero bytes outside local loopback providers while incremental paragraph caching keeps long manuscripts responsive.',
      'Writers review every suggestion transparently without cloud subscriptions or surprise rewrites.',
    ].join('\n\n');
    await spyLinter.lint(multiParaClean);
    expect(inspectCalls).toBeLessThanOrEqual(3);
    spyLinter.dispose();
  });
});
