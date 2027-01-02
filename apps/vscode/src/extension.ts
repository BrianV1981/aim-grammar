import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import {
  AimLinterDialectPool,
  BUILTIN_READING_COMPANION_PACK_ID,
  REPO_STYLE_CARTRIDGE_FILENAMES,
  VALID_ENGLISH_ERAS,
  VALID_ENGLISH_PRESETS,
  VALID_READING_COMPANION_DENSITIES,
  applyEnglishProfilePreset,
  compileReadingCompanionGlossary,
  computeBulkFix,
  inferEnglishProfilePreset,
  isUnsafePrototypeKey,
  mergeStyleCartridges,
  normalizeEnglishGenres,
  parseEnglishDialectOrBcp47,
  parseEnglishProfileLayerJson,
  parseReadingCompanionGlossaryJson,
  parseStyleCartridgeJson,
  resolveRequiredProfileLayerIds,
  scanTextForReadingCompanion,
  type AimLinterCacheStats,
  type AimLinterDialectPoolStats,
  type AimStyleCartridge,
  type BulkFixScope,
  type CompiledReadingCompanionGlossary,
  type EnglishDialect,
  type EnglishEra,
  type EnglishGenre,
  type EnglishProfileLayer,
  type EnglishProfilePresetId,
  type GrammarIssue,
  type LexiconPackId,
  type ReadingCompanionDensity,
  type ReadingCompanionMatch,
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
    getConfiguration: (
      section: string,
      scope?: unknown,
    ) => {
      get: <T>(key: string, fallback: T) => T;
      inspect?: (key: string) => unknown;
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
let vsCodeReadingGlossaryCache: CompiledReadingCompanionGlossary | null | undefined;
let vsCodeReadingGlossaryLoadCalls = 0;

export function getVsCodeReadingGlossaryLoadCalls(): number {
  return vsCodeReadingGlossaryLoadCalls;
}

/**
 * Lazily loads the offline Historical Literature Reading Companion glossary for VS Code (`Guardrail 5`).
 * Performs ZERO filesystem reads or `JSON.parse` calls when `density === 'off'` or `examSafeMode === true`.
 */
export function loadVsCodeReadingCompanionGlossary(
  density: ReadingCompanionDensity,
  examSafeMode = false,
): CompiledReadingCompanionGlossary | null {
  if (examSafeMode || density === 'off' || !VALID_READING_COMPANION_DENSITIES.has(density)) {
    return null;
  }
  if (vsCodeReadingGlossaryCache !== undefined) {
    return vsCodeReadingGlossaryCache;
  }
  vsCodeReadingGlossaryLoadCalls++;
  const fileName = `${BUILTIN_READING_COMPANION_PACK_ID}.json`;
  const baseDirs = typeof __dirname === 'string' ? [__dirname] : [];
  const candidates = [
    ...baseDirs.flatMap((d) => [
      join(d, 'assets/reading-companion', fileName),
      join(d, '../assets/reading-companion', fileName),
      join(d, '../../../packages/core/reading-companion', fileName),
    ]),
    join(process.cwd(), 'packages/core/reading-companion', fileName),
    join(process.cwd(), '../../packages/core/reading-companion', fileName),
  ];
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue;
    try {
      const pack = parseReadingCompanionGlossaryJson(readFileSync(candidate, 'utf8'));
      vsCodeReadingGlossaryCache = compileReadingCompanionGlossary(pack);
      return vsCodeReadingGlossaryCache;
    } catch {
      // continue to next candidate
    }
  }
  vsCodeReadingGlossaryCache = null;
  return null;
}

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

/**
 * ReDoS-free character scanner parsing JSONC (`.vscode/settings.json` with `//`, `/* ... *\/`,
 * and trailing commas) into a plain object. Returns `null` if invalid or non-object.
 */
export function parseJsoncObject(raw: string): Record<string, unknown> | null {
  if (!raw || raw.length > 512_000) return null;
  let noComments = '';
  let inString = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inString) {
      noComments += ch;
      if (ch === '\\' && i + 1 < raw.length) {
        noComments += raw[i + 1];
        i++;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      noComments += ch;
    } else if (ch === '/' && raw[i + 1] === '/') {
      i += 2;
      while (i < raw.length && raw[i] !== '\n') i++;
      if (i < raw.length) noComments += '\n';
    } else if (ch === '/' && raw[i + 1] === '*') {
      i += 2;
      while (i + 1 < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) i++;
      i++;
    } else {
      noComments += ch;
    }
  }

  let cleaned = '';
  inString = false;
  for (let i = 0; i < noComments.length; i++) {
    const ch = noComments[i];
    if (inString) {
      cleaned += ch;
      if (ch === '\\' && i + 1 < noComments.length) {
        cleaned += noComments[i + 1];
        i++;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      cleaned += ch;
      continue;
    }
    if (ch === ',') {
      let j = i + 1;
      while (j < noComments.length && /\s/.test(noComments[j])) j++;
      if (noComments[j] === '}' || noComments[j] === ']') {
        continue;
      }
    }
    cleaned += ch;
  }

  try {
    const parsed: unknown = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Reads `aimGrammar.*` overrides from `<root>/.vscode/settings.json` files ordered from
 * outermost workspace root to innermost folder (`#132` Phase I.4b).
 */
export function discoverVsCodeWorkspaceSettings(
  rootsOuterToInner: readonly string[],
): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  const visited = new Set<string>();
  for (const root of rootsOuterToInner) {
    if (!root) continue;
    const settingsPath = join(root, '.vscode', 'settings.json');
    if (visited.has(settingsPath) || !existsSync(settingsPath)) continue;
    visited.add(settingsPath);
    try {
      const obj = parseJsoncObject(readFileSync(settingsPath, 'utf8'));
      if (!obj) continue;
      const nested = obj.aimGrammar;
      if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
        for (const [k, v] of Object.entries(nested as Record<string, unknown>)) {
          if (!isUnsafePrototypeKey(k)) merged[k] = v;
        }
      }
      for (const [k, v] of Object.entries(obj)) {
        if (k.startsWith('aimGrammar.')) {
          const subKey = k.slice('aimGrammar.'.length);
          if (subKey && !isUnsafePrototypeKey(subKey)) {
            merged[subKey] = v;
          }
        }
      }
    } catch {
      // Ignore unreadable or malformed workspace settings.json
    }
  }
  return merged;
}

export function resolveVsCodeEffectiveProfile(cfg: {
  get: <T>(key: string, fallback: T) => T;
}): {
  dialect: EnglishDialect;
  era: EnglishEra;
  genres: EnglishGenre[];
  preset: EnglishProfilePresetId;
} {
  const rawDialect =
    parseEnglishDialectOrBcp47(cfg.get<unknown>('dialect', 'American')) ?? 'American';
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
  const initialDialect = resolveVsCodeEffectiveProfile(cfg).dialect;
  const linterPool = new AimLinterDialectPool({ binary, maxDialects: 3 });
  await linterPool.getLinter(initialDialect);

  const diagnostics = vscode.languages.createDiagnosticCollection('aim-grammar');
  const issueCache = new Map<string, GrammarIssue[]>();

  function isPathWithinRoot(targetPath: string, rootPath: string): boolean {
    const normTarget = resolve(targetPath);
    const normRoot = resolve(rootPath);
    if (normTarget === normRoot) return true;
    const prefix = normRoot.endsWith(sep) ? normRoot : `${normRoot}${sep}`;
    return normTarget.startsWith(prefix);
  }

  function collectRootsForDoc(doc: VsTextDocument): {
    cartridgeRoots: string[];
    settingsRootsOuterToInner: string[];
  } {
    const allFolders: string[] = [];
    for (const folder of vscode.workspace.workspaceFolders ?? []) {
      if (folder.uri.fsPath) allFolders.push(folder.uri.fsPath);
    }

    if (!doc.uri.fsPath) {
      return {
        cartridgeRoots: allFolders,
        settingsRootsOuterToInner: allFolders,
      };
    }

    const matchingFolders = allFolders.filter((root) => isPathWithinRoot(doc.uri.fsPath!, root));
    const docAncestorsInnerToOuter: string[] = [];
    let cur = dirname(doc.uri.fsPath);
    for (let depth = 0; depth < 6; depth++) {
      docAncestorsInnerToOuter.push(cur);
      if (matchingFolders.some((root) => resolve(cur) === resolve(root))) {
        break;
      }
      const parent = dirname(cur);
      if (parent === cur) break;
      cur = parent;
    }

    return {
      cartridgeRoots: [...matchingFolders, ...docAncestorsInnerToOuter],
      settingsRootsOuterToInner: [...matchingFolders, ...[...docAncestorsInnerToOuter].reverse()],
    };
  }

  function resolveScopedConfig(doc: VsTextDocument, settingsRootsOuterToInner: readonly string[]) {
    const scopedCfg = vscode.workspace.getConfiguration('aimGrammar', doc.uri);
    if (typeof scopedCfg.inspect === 'function') {
      return scopedCfg;
    }
    const diskOverrides = discoverVsCodeWorkspaceSettings(settingsRootsOuterToInner);
    if (Object.keys(diskOverrides).length === 0) {
      return scopedCfg;
    }
    return {
      get: <T>(key: string, fallback: T): T =>
        Object.hasOwn(diskOverrides, key)
          ? (diskOverrides[key] as T)
          : scopedCfg.get<T>(key, fallback),
    };
  }

  function resolveWorkspaceCartridges(
    cartridgeRoots: readonly string[],
    liveCfg: { get: <T>(key: string, fallback: T) => T },
  ): AimStyleCartridge[] {
    const configured = liveCfg.get<AimStyleCartridge[]>('styleCartridges', []);
    return mergeStyleCartridges(configured, discoverRepoStyleCartridges(cartridgeRoots));
  }

  async function lintDocument(doc: VsTextDocument): Promise<GrammarIssue[]> {
    if (!SUPPORTED_LANGUAGES.has(doc.languageId)) return [];
    const { cartridgeRoots, settingsRootsOuterToInner } = collectRootsForDoc(doc);
    const liveCfg = resolveScopedConfig(doc, settingsRootsOuterToInner);
    const resolvedProf = resolveVsCodeEffectiveProfile(liveCfg);
    const linter = await linterPool.getLinter(resolvedProf.dialect);
    const styleCartridges = resolveWorkspaceCartridges(cartridgeRoots, liveCfg);
    const profileLayers = loadVsCodeProfileLayers(
      {
        dialect: resolvedProf.dialect,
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

  function scanDocumentVocabulary(doc: VsTextDocument): ReadingCompanionMatch[] {
    if (!SUPPORTED_LANGUAGES.has(doc.languageId)) return [];
    const { settingsRootsOuterToInner } = collectRootsForDoc(doc);
    const liveCfg = resolveScopedConfig(doc, settingsRootsOuterToInner);
    const examSafeMode = Boolean(liveCfg.get<boolean>('examSafeMode', false));
    const rawDensity = liveCfg.get<ReadingCompanionDensity>('readingCompanionDensity', 'off');
    const density: ReadingCompanionDensity = VALID_READING_COMPANION_DENSITIES.has(rawDensity)
      ? rawDensity
      : 'off';
    const glossary = loadVsCodeReadingCompanionGlossary(density, examSafeMode);
    if (!glossary) return [];
    const resolvedProf = resolveVsCodeEffectiveProfile(liveCfg);
    const cachedIssues = issueCache.get(doc.uri.toString()) ?? [];
    return scanTextForReadingCompanion(doc.getText(), glossary, {
      density,
      era: resolvedProf.era,
      examSafeMode,
      syntaxMasking: true,
      excludeSpans: cachedIssues.map((i) => i.span),
    });
  }

  return {
    lintDocument,
    scanDocumentVocabulary,
    runBulk,
    getCachedIssues: (uri: string) => issueCache.get(uri) ?? [],
    getDialectPoolStats: (): AimLinterDialectPoolStats => linterPool.getStats(),
    getDialectCacheStats: (dialect: EnglishDialect): AimLinterCacheStats | undefined =>
      linterPool.peekLoadedLinter(dialect)?.getCacheStats(),
    dispose: async () => {
      diagnostics.dispose();
      await linterPool.dispose();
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
    vscode.commands.registerCommand('aimGrammar.scanHistoricalVocabulary', () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;
      const matches = controller.scanDocumentVocabulary(editor.document);
      if (matches.length === 0) {
        vscode.window.showInformationMessage(
          'AIM Grammar Reading Companion: 0 unfamiliar historical words found (enable aimGrammar.readingCompanionDensity: few/medium/many).',
        );
        return;
      }
      const preview = matches
        .slice(0, 5)
        .map((m) => `${m.surfaceText} (${m.entry.pos}: ${m.entry.gloss})`)
        .join(' · ');
      vscode.window.showInformationMessage(
        `AIM Grammar Reading Companion (${matches.length} period word${matches.length === 1 ? '' : 's'}): ${preview}`,
      );
    }),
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
