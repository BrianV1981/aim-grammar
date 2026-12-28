import { matchLeadingCapitalization } from './reranker.js';
import type { GrammarIssue } from './types.js';

interface AiSlopRule {
  id: string;
  pattern: RegExp;
  replacements: readonly string[];
  reason: string;
}

const AI_SLOP_RULES: readonly AiSlopRule[] = [
  {
    id: 'AiSlopDelve',
    pattern: /\bdelve(?:s|d)?\s+into\b/gi,
    replacements: ['explore', 'dig into', 'examine'],
    reason: '"Delve into" is one of the most overused AI-generated clichés.',
  },
  {
    id: 'AiSlopTapestry',
    pattern: /\b(?:a\s+)?rich\s+tapestry\b/gi,
    replacements: ['a mix', 'a blend', 'a range'],
    reason: '"Rich tapestry" reads like boilerplate LLM prose.',
  },
  {
    id: 'AiSlopSeamlessly',
    pattern: /\bseamlessly\s+integrate(?:s|d)?\b/gi,
    replacements: ['connect cleanly', 'work smoothly', 'fit'],
    reason: '"Seamlessly integrate" is generic SaaS/AI filler.',
  },
  {
    id: 'AiSlopFastPaced',
    pattern: /\bin\s+today'?s\s+fast-paced\s+(?:world|landscape|digital\s+landscape)\b/gi,
    replacements: ['today', 'right now'],
    reason: 'Classic throat-clearing AI intro cliché that adds zero meaning.',
  },
  {
    id: 'AiSlopTestament',
    pattern: /\b(?:is\s+)?a\s+testament\s+to\b/gi,
    replacements: ['proves', 'shows', 'reflects'],
    reason: '"A testament to" sounds inflated and robotic.',
  },
  {
    id: 'AiSlopMultifaceted',
    pattern: /\bmultifaceted\b/gi,
    replacements: ['complex', 'layered', 'varied'],
    reason: '"Multifaceted" is a high-frequency LLM buzzword.',
  },
  {
    id: 'AiSlopUnlockPower',
    pattern: /\bunlock\s+the\s+(?:full\s+)?power\s+of\b/gi,
    replacements: ['get more from', 'use', 'tap into'],
    reason: 'Overused marketing/LLM filler phrase.',
  },
  {
    id: 'AiSlopEmbarkJourney',
    pattern: /\bembark\s+on\s+(?:a|this)\s+journey\b/gi,
    replacements: ['start', 'begin', 'get started'],
    reason: '"Embark on a journey" is an iconic AI-slop phrase.',
  },
  {
    id: 'AiSlopNavigateComplexities',
    pattern: /\bnavigate\s+the\s+complexities\s+of\b/gi,
    replacements: ['handle', 'work through', 'manage'],
    reason: 'Wordy AI filler — direct verbs hit harder.',
  },
  {
    id: 'AiSlopFosterCulture',
    pattern: /\bfoster\s+a\s+culture\s+of\b/gi,
    replacements: ['encourage', 'build', 'support'],
    reason: 'Corporate cliché that slows down clear writing.',
  },
  {
    id: 'AiSlopGameChanger',
    pattern: /\bgame[- ]changer\b/gi,
    replacements: ['breakthrough', 'big shift', 'major upgrade'],
    reason: 'Overused hype cliché — name the concrete benefit instead.',
  },
  {
    id: 'AiSlopParadigmShift',
    pattern: /\bparadigm\s+shift\b/gi,
    replacements: ['major shift', 'big change', 'new approach'],
    reason: 'Tired corporate buzzword.',
  },
  {
    id: 'AiSlopLeverage',
    pattern: /\bleverage\s+synergies\b/gi,
    replacements: ['work together', 'combine strengths'],
    reason: 'Peak corporate jargon.',
  },
  {
    id: 'AiSlopUtilize',
    pattern: /\butilize\b/gi,
    replacements: ['use'],
    reason: '"Use" is cleaner, shorter, and more human than "utilize."',
  },
  {
    id: 'AiSlopCommence',
    pattern: /\bcommence\b/gi,
    replacements: ['start', 'begin'],
    reason: 'Unnecessarily stiff when "start" or "begin" works.',
  },
  {
    id: 'AiSlopImportantToNote',
    pattern: /\bit\s+is\s+important\s+to\s+note\s+that\b/gi,
    replacements: ['note that', 'notably,'],
    reason: 'Verbose AI throat-clearing filler.',
  },
  {
    id: 'AiSlopCuttingEdge',
    pattern: /\bcutting[- ]edge\b/gi,
    replacements: ['modern', 'latest', 'new'],
    reason: 'Overused buzzword cliché.',
  },
  {
    id: 'AiSlopHolistic',
    pattern: /\bholistic\s+approach\b/gi,
    replacements: ['complete approach', 'full view', 'end-to-end plan'],
    reason: 'Overused consultant/LLM cliché.',
  },
  {
    id: 'AiSlopRealmOf',
    pattern: /\bin\s+the\s+realm\s+of\b/gi,
    replacements: ['in', 'for', 'within'],
    reason: 'Flowery LLM filler ("in the realm of software" -> "in software").',
  },
  {
    id: 'AiSlopRobustSolution',
    pattern: /\brobust\s+solution\b/gi,
    replacements: ['reliable tool', 'solid fix', 'dependable system'],
    reason: '"Robust solution" is classic generic AI copy.',
  },
];

/**
 * Detects robotic LLM / corporate AI-slop clichés offline and offers punchy human replacements.
 * Always emits non-destructive `style` suggestions (never auto-changed in spelling bulk fix).
 */
export function runAiSlopRules(
  originalText: string,
  maskedText: string,
  disabledRules: ReadonlySet<string>,
): GrammarIssue[] {
  if (disabledRules.has('AntiAiSlop')) return [];

  const issues: GrammarIssue[] = [];
  for (const rule of AI_SLOP_RULES) {
    if (disabledRules.has(rule.id)) continue;
    rule.pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = rule.pattern.exec(maskedText)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      const problemText = originalText.slice(start, end);
      const suggestions = rule.replacements.map((rep) => {
        const matched = matchLeadingCapitalization(problemText, rep);
        return {
          kind: 'replace' as const,
          replacementText: matched,
          label: matched,
        };
      });

      issues.push({
        id: `${rule.id}:${start}:${end}`,
        ruleId: rule.id,
        lintKind: 'Style',
        category: 'style',
        severity: 'suggestion',
        span: { start, end },
        problemText,
        message: `Anti-AI-Slop Shield: ${rule.reason}`,
        suggestions,
        safeForSpellingFix: false,
        safeForBulkFix: false,
        lesson: {
          ruleId: rule.id,
          title: 'Anti-AI-Slop Shield',
          summary: rule.reason,
          whyItMatters:
            'Overused AI clichés flatten your authentic voice and make readers suspect automated copy.',
          tip: 'Pick a concrete, everyday verb or phrase that sounds like how you actually talk.',
          examples: [
            {
              wrong: `Let's ${problemText.toLowerCase()} the architecture.`,
              right: `Let's ${rule.replacements[0]} the architecture.`,
            },
          ],
        },
      });
    }
  }

  return issues;
}
