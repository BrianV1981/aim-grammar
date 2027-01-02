import type {
  BulkFixResult,
  BulkFixScope,
  CheckMode,
  ContentScriptSettings,
  ExamSafeSessionLog,
  FloatingBarPosition,
  GrammarIssue,
  HistoricalGlossaryPack,
  HumanAuthorshipReceipt,
  IssueReportEntry,
  LocalModelStatus,
  MistakeLedger,
  PersonalTypoProfile,
  PracticeDrillQuestion,
  RewritePreset,
  RewriteResult,
  SavedVocabularyEntry,
  SiteEnglishProfileOverride,
  SiteLanguagePreference,
  SlangLookupResult,
  TutorExplanationResult,
  UserSettings,
  WritingRegister,
} from '@aim-grammar/core';
import type { PrivacyAuditState } from './privacyLog.js';

export type ExtensionRequest =
  | { type: 'GET_STATE' }
  | { type: 'GET_CONTENT_STATE' }
  | {
      type: 'UPDATE_SETTINGS';
      settings: Partial<Omit<UserSettings, 'ai' | 'systemOne'>> & {
        ai?: Partial<UserSettings['ai']>;
        systemOne?: Partial<UserSettings['systemOne']>;
      };
    }
  | { type: 'SET_MODE'; mode: CheckMode }
  | { type: 'TOGGLE_SITE'; hostname: string }
  | { type: 'DISABLE_CURRENT_SITE'; hostname?: string }
  | { type: 'SET_SITE_REGISTER'; hostname: string; register: WritingRegister | 'auto' }
  | { type: 'SET_SITE_PROFILE'; hostname: string; profile: SiteEnglishProfileOverride | 'default' }
  | { type: 'SET_READING_COMPANION_SITE'; hostname: string; enabled: boolean | 'default' }
  | { type: 'GET_READING_COMPANION_GLOSSARY' }
  | {
      type: 'SAVE_VOCABULARY_WORD';
      entry: Omit<SavedVocabularyEntry, 'savedAt' | 'reviewCount'>;
    }
  | { type: 'REMOVE_VOCABULARY_WORD'; word: string }
  | { type: 'CLEAR_VOCABULARY_BANK' }
  | { type: 'FETCH_EXTERNAL_GLOSSARY_PACK'; url: string }
  | { type: 'SET_SITE_LANGUAGE'; hostname: string; language: SiteLanguagePreference }
  | { type: 'SET_SITE_BAR_POSITION'; hostname: string; position: FloatingBarPosition | 'default' }
  | {
      type: 'SAVE_ISSUE_REPORT';
      issue: GrammarIssue;
      contextSentence: string;
      hostname?: string;
      expectedFix?: string;
      note?: string;
    }
  | { type: 'DELETE_ISSUE_REPORT'; id: string }
  | { type: 'CLEAR_ISSUE_REPORTS' }
  | {
      type: 'LINT_TEXT';
      text: string;
      language?: 'plaintext' | 'markdown';
      hostname?: string;
      languageOverride?: SiteLanguagePreference;
    }
  | { type: 'LOOKUP_SLANG'; term: string }
  | {
      type: 'ANALYZE_CONTEXT_AI';
      text: string;
      hostname?: string;
      language?: 'plaintext' | 'markdown';
      languageOverride?: SiteLanguagePreference;
    }
  | {
      type: 'SMART_FIX_CONTEXT';
      text: string;
      hostname?: string;
      language?: 'plaintext' | 'markdown';
      languageOverride?: SiteLanguagePreference;
    }
  | { type: 'APPLY_BULK_FIX'; text: string; issues: GrammarIssue[]; scope: BulkFixScope; hostname?: string }
  | {
      type: 'RECORD_SINGLE_FIX';
      issue: GrammarIssue;
      replacementText: string;
      sourceText: string;
      hostname?: string;
      suggestionIndex?: number;
    }
  | {
      type: 'SAVE_PERSONAL_FIX';
      problemText: string;
      replacementText: string;
      suggestedTop?: string;
      contextSnippet?: string;
    }
  | { type: 'REMOVE_PERSONAL_REPLACEMENT'; problemText: string }
  | { type: 'IMPORT_PERSONAL_PROFILE'; json: string }
  | { type: 'EXPORT_PERSONAL_PROFILE' }
  | { type: 'RECORD_DRILL_OUTCOME'; ruleId: string; correct: boolean }
  | { type: 'ADD_TO_DICTIONARY'; word: string; suggestedTop?: string; contextSnippet?: string }
  | { type: 'REMOVE_FROM_DICTIONARY'; word: string }
  | { type: 'DISABLE_RULE'; ruleId: string }
  | { type: 'REWRITE_TEXT'; text: string; preset: RewritePreset }
  | { type: 'FIX_ADVISORY_ISSUE'; sentence: string; issue: GrammarIssue }
  | { type: 'EXPLAIN_ISSUE_AI'; sentence: string; issue: GrammarIssue }
  | { type: 'PRELOAD_LOCAL_MODEL'; modelId?: string }
  | { type: 'GET_LOCAL_MODEL_STATUS' }
  | { type: 'OPEN_DASHBOARD'; tab?: 'appearance' | 'tutor' | 'ai' | 'prefs' | 'guide' }
  | { type: 'GET_DRILLS'; limit?: number }
  | { type: 'RESET_LEDGER' }
  | { type: 'IMPORT_BACKUP'; json: string }
  | { type: 'TEST_AI_CONNECTION' }
  | { type: 'TEST_SYSTEM_ONE_CONNECTION' }
  | { type: 'GET_PRIVACY_AUDIT' }
  | { type: 'CLEAR_PRIVACY_AUDIT' }
  | { type: 'GET_EXAM_RECEIPT' }
  | { type: 'RESET_EXAM_SESSION' }
  | { type: 'CHECK_FOR_UPDATES' };

export type TabCommandMessage =
  | { type: 'CMD_FIX_ALL_SPELLING' }
  | { type: 'CMD_FIX_ALL_SAFE' }
  | { type: 'CMD_SMART_FIX' }
  | {
      type: 'SETTINGS_UPDATED';
      settings: ContentScriptSettings;
      localStatus: LocalModelStatus;
    };

export interface StateResponse {
  settings: UserSettings;
  ledger: MistakeLedger;
}

export interface ContentStateResponse {
  settings: ContentScriptSettings;
  localStatus: LocalModelStatus;
}

export interface LintResponse {
  issues: GrammarIssue[];
  elapsedMs: number;
}

export interface BulkFixResponse {
  result: BulkFixResult;
}

export interface ExtensionResponseMap {
  GET_STATE: StateResponse;
  GET_CONTENT_STATE: ContentStateResponse;
  UPDATE_SETTINGS: StateResponse;
  SET_MODE: ContentStateResponse;
  TOGGLE_SITE: StateResponse;
  DISABLE_CURRENT_SITE: ContentStateResponse;
  SET_SITE_REGISTER: StateResponse;
  SET_SITE_PROFILE: StateResponse;
  SET_READING_COMPANION_SITE: StateResponse;
  GET_READING_COMPANION_GLOSSARY: { pack: HistoricalGlossaryPack | null };
  SAVE_VOCABULARY_WORD: ContentStateResponse;
  REMOVE_VOCABULARY_WORD: StateResponse;
  CLEAR_VOCABULARY_BANK: StateResponse;
  FETCH_EXTERNAL_GLOSSARY_PACK: { packId: string; entryCount: number; bytesFetched: number };
  SET_SITE_LANGUAGE: ContentStateResponse;
  SET_SITE_BAR_POSITION: ContentStateResponse;
  SAVE_ISSUE_REPORT: { report: IssueReportEntry; totalReports: number };
  DELETE_ISSUE_REPORT: StateResponse;
  CLEAR_ISSUE_REPORTS: StateResponse;
  LINT_TEXT: LintResponse;
  LOOKUP_SLANG: {
    result: SlangLookupResult | null;
    liveUsed: boolean;
    offlineBlocked?: boolean;
  };
  ANALYZE_CONTEXT_AI: { issues: GrammarIssue[] };
  SMART_FIX_CONTEXT: {
    result: BulkFixResult;
    usedAI: boolean;
    usedSystemOne?: boolean;
    aiError?: string;
  };
  APPLY_BULK_FIX: BulkFixResponse;
  RECORD_SINGLE_FIX: { recorded: boolean };
  SAVE_PERSONAL_FIX: ContentStateResponse;
  REMOVE_PERSONAL_REPLACEMENT: StateResponse;
  IMPORT_PERSONAL_PROFILE: {
    settings: UserSettings;
    addedWords: number;
    addedReplacements: number;
    addedBoosts: number;
  };
  EXPORT_PERSONAL_PROFILE: { profile: PersonalTypoProfile };
  RECORD_DRILL_OUTCOME: { ledger: MistakeLedger };
  ADD_TO_DICTIONARY: ContentStateResponse;
  REMOVE_FROM_DICTIONARY: StateResponse;
  DISABLE_RULE: ContentStateResponse;
  REWRITE_TEXT: { result: RewriteResult };
  FIX_ADVISORY_ISSUE: { replacementText: string; engineLabel: string };
  EXPLAIN_ISSUE_AI: { result: TutorExplanationResult };
  PRELOAD_LOCAL_MODEL: { status: LocalModelStatus };
  GET_LOCAL_MODEL_STATUS: { status: LocalModelStatus };
  OPEN_DASHBOARD: { opened: boolean };
  GET_DRILLS: { drills: PracticeDrillQuestion[] };
  RESET_LEDGER: { ledger: MistakeLedger };
  IMPORT_BACKUP: StateResponse;
  TEST_AI_CONNECTION: { ok: boolean; reply: string };
  TEST_SYSTEM_ONE_CONNECTION: { ok: boolean; reply: string; elapsedMs: number };
  GET_PRIVACY_AUDIT: { audit: PrivacyAuditState };
  CLEAR_PRIVACY_AUDIT: { audit: PrivacyAuditState };
  GET_EXAM_RECEIPT: { receipt: HumanAuthorshipReceipt; markdown: string };
  RESET_EXAM_SESSION: { session: ExamSafeSessionLog };
  CHECK_FOR_UPDATES: {
    currentVersion: string;
    latestVersion: string;
    updateAvailable: boolean;
    releaseUrl: string;
    checkedAt: number;
    publishedAt?: string;
    offlineBlocked?: boolean;
    message: string;
  };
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
