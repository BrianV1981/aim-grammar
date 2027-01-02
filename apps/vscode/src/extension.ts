import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  AimLinter,
  REPO_STYLE_CARTRIDGE_FILENAMES,
  VALID_ENGLISH_ERAS,
  VALID_ENGLISH_PRESETS,
  applyEnglishProfilePreset,
  computeBulkFix,
  inferEnglishProfilePreset,
  mergeStyleCartridges,
  normalizeEnglishGenres,
  parseEnglishProfileLayerJson,
  parseStyleCartridgeJson,
  resolveRequiredProfileLayerIds,
  type AimStyleCartridge,
  type BulkFixScope,
  type EnglishDialect,
  type EnglishEra,
  type EnglishGenre,
  type EnglishProfileLayer,
  type EnglishProfilePresetId,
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
    workspaceFolders?: ReadonlyArray<{ uri: { fsPath?: string; toString(): string } }>;
    getConfiguration: (section: string) => {
      get: <T>(key: string, fallback: T) => T;
      update?: (key: string, value: unknown, global?: boolean) => Promise<void>;
    };
    onDidChangeTextDocument: (cb: (e: { document: VsTextDocument }) => void) => { dispose: () => void };
    onDidOpenTextDocument: (cb: (doc: VsTextDocument) => void) => { dispose: () => void };
    applyEdit: (edit: unknown) => Promise<boolean>;
  };
  window: {
    activeTextEditor?: {
      document: VsTextDocument;
      selection?: { isEmpty?: boolean };
    };
    showInformationMessage: (msg: string) => void;
    showInputBox?: (options: {
      prompt?: string;
      placeHolder?: string;
      value?: string;
    }) => Promise<string | undefined>;
  };
  commands: {
    registerCommand: (id: string, cb: () => Promise<void> | void) => { dispose: () => void };
  };
}

export interface VsTextDocument {
  uri: { fsPath?: string; toString(): string };
  languageId: string;
  getText: (range?: unknown) => string;
  positionAt: (offset: number) => unknown;
}

const SUPPORTED_LANGUAGES = new Set(['markdown', 'plaintext', 'git-commit']);
const vsCodeProfileLayerCache = new Map<string, EnglishProfileLayer | null>();

/**
 * Lazily loads built-in tolerance-only English Profile layers for VS Code (`Guardrail 5`).
 * Performs ZERO filesystem reads or `JSON.parse` calls on default `Modern US`.
 */
export function loadVsCodeProfileLayers(
  profile: {
    dialect: EnglishDialect;
    era?: EnglishEra;
    genres?: readonly EnglishGenre[];
    styleCartridges?: readonly AimStyleCartridge[];
  },
  knownRuleIds?: ReadonlySet<string>,
): EnglishProfileLayer[] {
  const requiredIds = resolveRequiredProfileLayerIds({
    dialect: profile.dialect,
    era: profile.era ?? 'modern',
    genres: profile.genres ?? [],
    styleCartridges: profile.styleCartridges,
  });
  if (requiredIds.length === 0) return [];

  const layers: EnglishProfileLayer[] = [];
  for (const id of requiredIds) {
    if (vsCodeProfileLayerCache.has(id)) {
      const cached = vsCodeProfileLayerCache.get(id);
      if (cached) layers.push(cached);
      continue;
    }
    const baseDirs = typeof __dirname === 'string' ? [__dirname] : [];
    const candidates = [
      ...baseDirs.flatMap((d) => [
        join(d, 'assets/profiles', `${id}.json`),
        join(d, '../assets/profiles', `${id}.json`),
        join(d, '../../../packages/core/profiles', `${id}.json`),
      ]),
      join(process.cwd(), 'packages/core/profiles', `${id}.json`),
      join(process.cwd(), '../../packages/core/profiles', `${id}.json`),
    ];
    let parsed: EnglishProfileLayer | null = null;
    for (const candidate of candidates) {
      if (!existsSync(candidate)) continue;
      try {
        parsed = parseEnglishProfileLayerJson(readFileSync(candidate, 'utf8'), { knownRuleIds });
        break;
      } catch {
        parsed = null;
      }
    }
    vsCodeProfileLayerCache.set(id, parsed);
    if (parsed) layers.push(parsed);
  }
  return layers;
}

/**
 * Zero-server team governance (#60): auto-discovers Git-committed `.aim-grammar.pack.json`
 * style cartridges across workspace root folders or parent directories of the open document.
 */
export function discoverRepoStyleCartridges(roots: readonly string[]): AimStyleCartridge[] {
  const discovered: AimStyleCartridge[] = [];
  const visitedFiles = new Set<string>();

  for (const root of roots) {
    if (!root) continue;
    for (const filename of REPO_STYLE_CARTRIDGE_FILENAMES) {
      const candidate = join(root, filename);
      if (visitedFiles.has(candidate) || !existsSync(candidate)) continue;
      visitedFiles.add(candidate);
      try {
        const raw = readFileSync(candidate, 'utf8');
        discovered.push(parseStyleCartridgeJson(raw));
      } catch {
        // Ignore malformed local files without breaking document linting
      }
    }
  }
  return mergeStyleCartridges(discovered);
}

export function resolveVsCodeEffectiveProfile(cfg: {
  get: <T>(key: string, fallback: T) => T;
}): {
  dialect: EnglishDialect;
  era: EnglishEra;
  genres: EnglishGenre[];
  preset: EnglishProfilePresetId;
} {
  const rawDialect = cfg.get<EnglishDialect>('dialect', 'American');
  const rawEra = cfg.get<EnglishEra>('englishEra', 'modern');
  const rawGenres = normalizeEnglishGenres(cfg.get<EnglishGenre[]>('englishGenres', []));
  const rawPreset = cfg.get<EnglishProfilePresetId>('englishPreset', 'modern_us');

  const era: EnglishEra = VALID_ENGLISH_ERAS.has(rawEra) ? rawEra : 'modern';
  if (
    VALID_ENGLISH_PRESETS.has(rawPreset) &&
    rawPreset !== 'modern_us' &&
    rawPreset !== 'custom' &&
    era === 'modern' &&
    rawGenres.length === 0
  ) {
    const applied = applyEnglishProfilePreset(
      {
        dialect: rawDialect,
        englishEra: era,
        englishGenres: rawGenres,
        englishPreset: 'modern_us',
      },
      rawPreset,
    );
    return {
      dialect: applied.dialect,
      era: applied.englishEra,
      genres: applied.englishGenres,
      preset: applied.englishPreset,
    };
  }

  return {
    dialect: rawDialect,
    era,
    genres: rawGenres,
    preset: inferEnglishProfilePreset(rawDialect, era, rawGenres),
  };
}

export async function createVsCodeGrammarController(vscode: VsCodeLike) {
  const cfg = vscode.workspace.getConfiguration('aimGrammar');
  let activeDialect = resolveVsCodeEffectiveProfile(cfg).dialect;
  const linter = new AimLinter({ binary, dialect: activeDialect });
  await linter.setup();

  const diagnostics = vscode.languages.createDiagnosticCollection('aim-grammar');
  const issueCache = new Map<string, GrammarIssue[]>();

  function resolveWorkspaceCartridges(doc: VsTextDocument): AimStyleCartridge[] {
    const roots: string[] = [];
    for (const folder of vscode.workspace.workspaceFolders ?? []) {
      if (folder.uri.fsPath) roots.push(folder.uri.fsPath);
    }
    if (doc.uri.fsPath) {
      let cur = dirname(doc.uri.fsPath);
      for (let depth = 0; depth < 6; depth++) {
        roots.push(cur);
        const parent = dirname(cur);
        if (parent === cur) break;
        cur = parent;
      }
    }
    const configured = vscode.workspace
      .getConfiguration('aimGrammar')
      .get<AimStyleCartridge[]>('styleCartridges', []);
    return mergeStyleCartridges(configured, discoverRepoStyleCartridges(roots));
  }

  async function lintDocument(doc: VsTextDocument): Promise<GrammarIssue[]> {
    if (!SUPPORTED_LANGUAGES.has(doc.languageId)) return [];
    const liveCfg = vscode.workspace.getConfiguration('aimGrammar');
    const resolvedProf = resolveVsCodeEffectiveProfile(liveCfg);
    if (resolvedProf.dialect !== activeDialect) {
      await linter.setDialect(resolvedProf.dialect);
      activeDialect = resolvedProf.dialect;
    }
    const styleCartridges = resolveWorkspaceCartridges(doc);
    const profileLayers = loadVsCodeProfileLayers(
      {
        dialect: activeDialect,
        era: resolvedProf.era,
        genres: resolvedProf.genres,
        styleCartridges,
      },
      linter.getKnownRuleIds(),
    );
    const issues = await linter.lint(doc.getText(), {
      language: doc.languageId === 'markdown' ? 'markdown' : 'plaintext',
      syntaxMasking: true,
      antiAiSlop: liveCfg.get<boolean>('antiAiSlop', true),
      enabledLexiconPacks: liveCfg.get<LexiconPackId[]>('enabledLexiconPacks', [
        'internet_slang',
        'dev_ai',
      ]),
      personalDictionary: liveCfg.get<string[]>('personalDictionary', []),
      styleCartridges,
      profileLayers,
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
export async function activate(
  context: { subscriptions: Array<{ dispose: () => unknown }> },
  vscodeOverride?: VsCodeLike,
): Promise<void> {
  const vscode =
    vscodeOverride ?? (Function('return require')() as (id: string) => VsCodeLike)('vscode');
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
    vscode.commands.registerCommand('aimGrammar.addWord', async () => {
      const editor = vscode.window.activeTextEditor;
      const selected =
        editor && editor.selection && !editor.selection.isEmpty
          ? editor.document.getText(editor.selection).trim()
          : '';
      const cfg = vscode.workspace.getConfiguration('aimGrammar');
      if (typeof vscode.window.showInputBox !== 'function' || typeof cfg.update !== 'function') {
        vscode.window.showInformationMessage(
          'AIM Grammar: Add custom words under Settings → aimGrammar.personalDictionary.',
        );
        return;
      }
      const input = await vscode.window.showInputBox({
        prompt: 'Add a word to your AIM Grammar personal dictionary',
        placeHolder: 'e.g. Kubernetes, LanceDB, worktree',
        value: selected && !/\s/.test(selected) ? selected : undefined,
      });
      const word = input?.trim();
      if (!word) return;
      const existing = cfg.get<string[]>('personalDictionary', []);
      if (existing.some((w) => w.toLowerCase() === word.toLowerCase())) {
        vscode.window.showInformationMessage(
          `AIM Grammar: "${word}" is already in your personal dictionary.`,
        );
        return;
      }
      await cfg.update('personalDictionary', [...existing, word], true);
      vscode.window.showInformationMessage(
        `AIM Grammar: Added "${word}" to your personal dictionary.`,
      );
      if (editor) {
        await controller.lintDocument(editor.document);
      }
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
