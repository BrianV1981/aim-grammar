import {
  AimLinter,
  computeBulkFix,
  type BulkFixScope,
  type EnglishDialect,
  type GrammarIssue,
  type LexiconPackId,
} from '@aim-grammar/core';
import { binaryInlined as binary } from 'harper.js/binaryInlined';

/**
 * Minimal typed bridge for the VS Code Extension Host API so `@aim-grammar/vscode`
 * compiles cleanly in the monorepo without requiring VS Code runtime binaries in CI.
 */
export interface VsCodeLike {
  DiagnosticSeverity: { Error: number; Warning: number; Information: number };
  CodeActionKind: { QuickFix: unknown };
  Range: new (start: unknown, end: unknown) => unknown;
  Diagnostic: new (range: unknown, message: string, severity: number) => {
    source?: string;
    code?: string;
  };
  CodeAction: new (title: string, kind: unknown) => {
    edit?: unknown;
    diagnostics?: unknown[];
    isPreferred?: boolean;
  };
  WorkspaceEdit: new () => { replace: (uri: unknown, range: unknown, text: string) => void };
  languages: {
    createDiagnosticCollection: (name: string) => {
      set: (uri: unknown, diagnostics: unknown[]) => void;
      delete: (uri: unknown) => void;
      dispose: () => void;
    };
    registerCodeActionsProvider: (selector: unknown, provider: unknown) => { dispose: () => void };
  };
  workspace: {
    getConfiguration: (section: string) => { get: <T>(key: string, fallback: T) => T };
    onDidChangeTextDocument: (cb: (e: { document: VsTextDocument }) => void) => { dispose: () => void };
    onDidOpenTextDocument: (cb: (doc: VsTextDocument) => void) => { dispose: () => void };
    applyEdit: (edit: unknown) => Promise<boolean>;
  };
  window: {
    activeTextEditor?: { document: VsTextDocument };
    showInformationMessage: (msg: string) => void;
  };
  commands: {
    registerCommand: (id: string, cb: () => Promise<void> | void) => { dispose: () => void };
  };
}

export interface VsTextDocument {
  uri: { toString(): string };
  languageId: string;
  getText: () => string;
  positionAt: (offset: number) => unknown;
}

const SUPPORTED_LANGUAGES = new Set(['markdown', 'plaintext', 'git-commit']);

export async function createVsCodeGrammarController(vscode: VsCodeLike) {
  const cfg = vscode.workspace.getConfiguration('aimGrammar');
  const dialect = cfg.get<EnglishDialect>('dialect', 'American');
  const linter = new AimLinter({ binary, dialect });
  await linter.setup();

  const diagnostics = vscode.languages.createDiagnosticCollection('aim-grammar');
  const issueCache = new Map<string, GrammarIssue[]>();

  async function lintDocument(doc: VsTextDocument): Promise<GrammarIssue[]> {
    if (!SUPPORTED_LANGUAGES.has(doc.languageId)) return [];
    const liveCfg = vscode.workspace.getConfiguration('aimGrammar');
    const issues = await linter.lint(doc.getText(), {
      language: doc.languageId === 'markdown' ? 'markdown' : 'plaintext',
      syntaxMasking: true,
      antiAiSlop: liveCfg.get<boolean>('antiAiSlop', true),
      enabledLexiconPacks: liveCfg.get<LexiconPackId[]>('enabledLexiconPacks', [
        'internet_slang',
        'dev_ai',
      ]),
      personalDictionary: liveCfg.get<string[]>('personalDictionary', []),
    });

    issueCache.set(doc.uri.toString(), issues);
    const vsDiags = issues.map((issue) => {
      const range = new vscode.Range(
        doc.positionAt(issue.span.start),
        doc.positionAt(issue.span.end),
      );
      const sev =
        issue.severity === 'error'
          ? vscode.DiagnosticSeverity.Error
          : issue.severity === 'warning'
            ? vscode.DiagnosticSeverity.Warning
            : vscode.DiagnosticSeverity.Information;
      const d = new vscode.Diagnostic(range, `${issue.message} (${issue.lesson.title})`, sev);
      d.source = 'AIM Grammar';
      d.code = issue.ruleId;
      return d;
    });
    diagnostics.set(doc.uri, vsDiags);
    return issues;
  }

  async function runBulk(scope: BulkFixScope): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;
    const doc = editor.document;
    const issues = await lintDocument(doc);
    const res = computeBulkFix(doc.getText(), issues, scope);
    if (res.applied.length === 0) {
      vscode.window.showInformationMessage('AIM Grammar: Document looks clean.');
      return;
    }
    const edit = new vscode.WorkspaceEdit();
    const fullRange = new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length));
    edit.replace(doc.uri, fullRange, res.fixedText);
    await vscode.workspace.applyEdit(edit);
    vscode.window.showInformationMessage(`AIM Grammar: ${res.summary}`);
  }

  return {
    lintDocument,
    runBulk,
    getCachedIssues: (uri: string) => issueCache.get(uri) ?? [],
    dispose: async () => {
      diagnostics.dispose();
      await linter.dispose();
    },
  };
}

let activeController: Awaited<ReturnType<typeof createVsCodeGrammarController>> | null = null;

/**
 * Standard VS Code Extension Host activation entrypoint.
 * Dynamically resolves the `vscode` runtime module so tests and Node builds stay decoupled.
 */
export async function activate(context: { subscriptions: Array<{ dispose: () => unknown }> }): Promise<void> {
  const dynamicRequire = Function('return require')() as (id: string) => VsCodeLike;
  const vscode = dynamicRequire('vscode');
  const controller = await createVsCodeGrammarController(vscode);
  activeController = controller;

  const docTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const scheduleLint = (doc: VsTextDocument) => {
    const key = doc.uri.toString();
    const prev = docTimers.get(key);
    if (prev) clearTimeout(prev);
    docTimers.set(
      key,
      setTimeout(() => {
        docTimers.delete(key);
        void controller.lintDocument(doc);
      }, 220),
    );
  };

  context.subscriptions.push(
    vscode.workspace.onDidOpenTextDocument((doc) => void controller.lintDocument(doc)),
    vscode.workspace.onDidChangeTextDocument((e) => scheduleLint(e.document)),
    vscode.commands.registerCommand('aimGrammar.fixTypos', () => controller.runBulk('spelling')),
    vscode.commands.registerCommand('aimGrammar.fixAllSafe', () => controller.runBulk('safe')),
    vscode.commands.registerCommand('aimGrammar.addWord', () => {
      vscode.window.showInformationMessage(
        'AIM Grammar: Add custom words under Settings → aimGrammar.personalDictionary.',
      );
    }),
    {
      dispose: () => {
        for (const t of docTimers.values()) clearTimeout(t);
        docTimers.clear();
        void controller.dispose();
      },
    },
  );

  if (vscode.window.activeTextEditor) {
    void controller.lintDocument(vscode.window.activeTextEditor.document);
  }
}

export async function deactivate(): Promise<void> {
  if (activeController) {
    await activeController.dispose();
    activeController = null;
  }
}
