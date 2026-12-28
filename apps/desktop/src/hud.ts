import {
  computeBulkFix,
  computeReadabilityStats,
  runAiSlopRules,
  runContextGrammarRules,
  type BulkFixResult,
  type BulkFixScope,
  type GrammarIssue,
  type ReadabilityStats,
} from '@aim-grammar/core';

export interface DesktopHudAnalysis {
  issues: GrammarIssue[];
  stats: ReadabilityStats;
}

/**
 * Pure local desktop HUD analyzer sharing `@aim-grammar/core` offline rules,
 * Anti-AI-Slop shield, readability, and Tone Radar (zero external network calls).
 */
export function analyzeDesktopDraft(text: string): DesktopHudAnalysis {
  const disabled = new Set<string>();
  const contextIssues = runContextGrammarRules(text, text, disabled);
  const slopIssues = runAiSlopRules(text, text, disabled);
  return {
    issues: [...contextIssues, ...slopIssues],
    stats: computeReadabilityStats(text),
  };
}

export function applyDesktopBulkFix(text: string, scope: BulkFixScope = 'safe'): BulkFixResult {
  const { issues } = analyzeDesktopDraft(text);
  return computeBulkFix(text, issues, scope);
}
