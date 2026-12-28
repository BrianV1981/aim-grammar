import {
  AimLinter,
  computeBulkFix,
  type BulkFixResult,
  type BulkFixScope,
  type EnglishDialect,
  type GrammarIssue,
  type LexiconPackId,
} from '@aim-grammar/core';
import { binary } from 'harper.js/binary';
import { filterObsidianIssues } from './maskObsidian.js';

export interface ObsidianPluginConfig {
  dialect: EnglishDialect;
  antiAiSlop: boolean;
  enabledLexiconPacks: LexiconPackId[];
  personalDictionary: string[];
}

export class AimGrammarObsidianEngine {
  private readonly linter: AimLinter;

  constructor(private config: ObsidianPluginConfig) {
    this.linter = new AimLinter({ binary, dialect: config.dialect });
  }

  async init(): Promise<void> {
    await this.linter.setup();
  }

  async lintNote(markdown: string): Promise<GrammarIssue[]> {
    const raw = await this.linter.lint(markdown, {
      language: 'markdown',
      syntaxMasking: true,
      antiAiSlop: this.config.antiAiSlop,
      enabledLexiconPacks: this.config.enabledLexiconPacks,
      personalDictionary: this.config.personalDictionary,
    });
    return filterObsidianIssues(markdown, raw);
  }

  async bulkFixNote(markdown: string, scope: BulkFixScope = 'safe'): Promise<BulkFixResult> {
    const issues = await this.lintNote(markdown);
    return computeBulkFix(markdown, issues, scope);
  }

  async dispose(): Promise<void> {
    await this.linter.dispose();
  }
}

export { filterObsidianIssues, findObsidianMaskedRanges } from './maskObsidian.js';
