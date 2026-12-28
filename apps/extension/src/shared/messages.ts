import type {
  BulkFixResult,
  BulkFixScope,
  GrammarIssue,
  LocalModelStatus,
  MistakeLedger,
  PracticeDrillQuestion,
  RewritePreset,
  RewriteResult,
  TutorExplanationResult,
  UserSettings,
} from '@aim-grammar/core';

export type ExtensionRequest =
  | { type: 'GET_STATE' }
  | { type: 'UPDATE_SETTINGS'; settings: Partial<UserSettings> }
  | { type: 'TOGGLE_SITE'; hostname: string }
  | { type: 'LINT_TEXT'; text: string; language?: 'plaintext' | 'markdown' }
  | { type: 'ANALYZE_CONTEXT_AI'; text: string }
  | { type: 'SMART_FIX_CONTEXT'; text: string }
  | { type: 'APPLY_BULK_FIX'; text: string; issues: GrammarIssue[]; scope: BulkFixScope }
  | {
      type: 'RECORD_SINGLE_FIX';
      issue: GrammarIssue;
      replacementText: string;
      sourceText: string;
    }
  | { type: 'ADD_TO_DICTIONARY'; word: string }
  | { type: 'REMOVE_FROM_DICTIONARY'; word: string }
  | { type: 'DISABLE_RULE'; ruleId: string }
  | { type: 'REWRITE_TEXT'; text: string; preset: RewritePreset }
  | { type: 'FIX_ADVISORY_ISSUE'; sentence: string; issue: GrammarIssue }
  | { type: 'EXPLAIN_ISSUE_AI'; sentence: string; issue: GrammarIssue }
  | { type: 'PRELOAD_LOCAL_MODEL'; modelId?: string }
  | { type: 'GET_LOCAL_MODEL_STATUS' }
  | { type: 'OPEN_DASHBOARD'; tab?: 'tutor' | 'ai' | 'prefs' }
  | { type: 'GET_DRILLS'; limit?: number }
  | { type: 'RESET_LEDGER' }
  | { type: 'TEST_AI_CONNECTION' };

export type TabCommandMessage =
  | { type: 'CMD_FIX_ALL_SPELLING' }
  | { type: 'CMD_FIX_ALL_SAFE' }
  | { type: 'CMD_SMART_FIX' }
  | { type: 'CMD_TOGGLE_MODE' }
  | { type: 'SETTINGS_UPDATED'; settings: UserSettings };

export interface StateResponse {
  settings: UserSettings;
  ledger: MistakeLedger;
}

export interface LintResponse {
  issues: GrammarIssue[];
  elapsedMs: number;
}

export interface BulkFixResponse {
  result: BulkFixResult;
  ledger: MistakeLedger;
}

export interface ExtensionResponseMap {
  GET_STATE: StateResponse;
  UPDATE_SETTINGS: StateResponse;
  TOGGLE_SITE: StateResponse;
  LINT_TEXT: LintResponse;
  ANALYZE_CONTEXT_AI: { issues: GrammarIssue[] };
  SMART_FIX_CONTEXT: {
    result: BulkFixResult;
    usedAI: boolean;
    aiError?: string;
    ledger: MistakeLedger;
  };
  APPLY_BULK_FIX: BulkFixResponse;
  RECORD_SINGLE_FIX: { ledger: MistakeLedger };
  ADD_TO_DICTIONARY: StateResponse;
  REMOVE_FROM_DICTIONARY: StateResponse;
  DISABLE_RULE: StateResponse;
  REWRITE_TEXT: { result: RewriteResult };
  FIX_ADVISORY_ISSUE: { replacementText: string; engineLabel: string };
  EXPLAIN_ISSUE_AI: { result: TutorExplanationResult };
  PRELOAD_LOCAL_MODEL: { status: LocalModelStatus };
  GET_LOCAL_MODEL_STATUS: { status: LocalModelStatus };
  OPEN_DASHBOARD: { opened: boolean };
  GET_DRILLS: { drills: PracticeDrillQuestion[] };
  RESET_LEDGER: { ledger: MistakeLedger };
  TEST_AI_CONNECTION: { ok: boolean; reply: string };
}

export type MessageEnvelope<T> = { ok: true; data: T } | { ok: false; error: string };

export async function sendRuntimeMessage<K extends ExtensionRequest['type']>(
  message: Extract<ExtensionRequest, { type: K }>,
): Promise<ExtensionResponseMap[K]> {
  const response = (await chrome.runtime.sendMessage(message)) as MessageEnvelope<
    ExtensionResponseMap[K]
  >;
  if (!response) {
    throw new Error('Background engine did not respond.');
  }
  if (!response.ok) {
    throw new Error(response.error);
  }
  return response.data;
}
