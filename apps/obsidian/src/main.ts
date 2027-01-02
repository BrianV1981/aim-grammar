import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  AimLinter,
  REPO_STYLE_CARTRIDGE_FILENAMES,
  computeBulkFix,
  mergeStyleCartridges,
  parseEnglishProfileLayerJson,
  parseStyleCartridgeJson,
  resolveRequiredProfileLayerIds,
  type AimStyleCartridge,
  type BulkFixResult,
  type BulkFixScope,
  type EnglishDialect,
  type EnglishEra,
  type EnglishGenre,
  type EnglishProfileLayer,
  type GrammarIssue,
  type LexiconPackId,
} from '@aim-grammar/core';
import { binaryInlined as binary } from 'harper.js/binaryInlined';
import { filterObsidianIssues } from './maskObsidian.js';

declare const __OBSIDIAN_BUILTIN_PROFILE_JSONS__: Record<string, string> | undefined;

const obsidianProfileCache = new Map<string, EnglishProfileLayer | null>();

/**
 * Lazily parses built-in English Profile layers for Obsidian (`Guardrail 5`).
 * Performs ZERO `JSON.parse` or validation calls on default `Modern US`.
 */
export function loadObsidianProfileLayers(
  profile: { dialect: EnglishDialect; era?: EnglishEra; genres?: readonly EnglishGenre[] },
  knownRuleIds?: ReadonlySet<string>,
): EnglishProfileLayer[] {
  const requiredIds = resolveRequiredProfileLayerIds({
    dialect: profile.dialect,
    era: profile.era ?? 'modern',
    genres: profile.genres ?? [],
  });
  if (requiredIds.length === 0) return [];

  const embedded =
    typeof __OBSIDIAN_BUILTIN_PROFILE_JSONS__ !== 'undefined'
      ? __OBSIDIAN_BUILTIN_PROFILE_JSONS__
      : undefined;

  const layers: EnglishProfileLayer[] = [];
  for (const id of requiredIds) {
    if (obsidianProfileCache.has(id)) {
      const cached = obsidianProfileCache.get(id);
      if (cached) layers.push(cached);
      continue;
    }
    let rawJson: string | undefined =
      embedded && Object.hasOwn(embedded, id) ? embedded[id] : undefined;
    if (!rawJson) {
      try {
        const candidates = [
          ...(typeof __filename === 'string'
            ? [resolve(dirname(__filename), '../../../packages/core/profiles', `${id}.json`)]
            : []),
          resolve(process.cwd(), 'packages/core/profiles', `${id}.json`),
          resolve(process.cwd(), '../../packages/core/profiles', `${id}.json`),
        ];
        for (const candidate of candidates) {
          if (existsSync(candidate)) {
            rawJson = readFileSync(candidate, 'utf8');
            break;
          }
        }
      } catch {
        rawJson = undefined;
      }
    }
    let parsed: EnglishProfileLayer | null = null;
    if (rawJson) {
      try {
        parsed = parseEnglishProfileLayerJson(rawJson, { knownRuleIds });
      } catch {
        parsed = null;
      }
    }
    obsidianProfileCache.set(id, parsed);
    if (parsed) layers.push(parsed);
  }
  return layers;
}

export interface ObsidianPluginConfig {
  dialect: EnglishDialect;
  englishEra?: EnglishEra;
  englishGenres?: EnglishGenre[];
  antiAiSlop: boolean;
  enabledLexiconPacks: LexiconPackId[];
  personalDictionary: string[];
  styleCartridges?: AimStyleCartridge[];
  profileLayers?: EnglishProfileLayer[];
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
    const profileLayers =
      this.config.profileLayers ??
      loadObsidianProfileLayers(
        {
          dialect: this.config.dialect,
          era: this.config.englishEra,
          genres: this.config.englishGenres,
        },
        this.linter.getKnownRuleIds(),
      );
    const raw = await this.linter.lint(markdown, {
      language: 'markdown',
      syntaxMasking: true,
      antiAiSlop: this.config.antiAiSlop,
      enabledLexiconPacks: this.config.enabledLexiconPacks,
      personalDictionary: this.config.personalDictionary,
      styleCartridges: this.config.styleCartridges,
      profileLayers,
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

export interface ObsidianEditorLike {
  getValue: () => string;
  setValue: (text: string) => void;
}

export interface ObsidianVaultAdapterLike {
  exists?: (normalizedPath: string) => Promise<boolean>;
  read: (normalizedPath: string) => Promise<string>;
}

export interface ObsidianPluginHost {
  app?: {
    vault?: {
      adapter?: ObsidianVaultAdapterLike;
    };
  };
  addCommand: (cmd: {
    id: string;
    name: string;
    editorCallback: (editor: ObsidianEditorLike) => Promise<void> | void;
  }) => void;
  addStatusBarItem: () => HTMLElement;
  loadData?: () => Promise<Partial<ObsidianPluginConfig> | null>;
}

const DEFAULT_OBSIDIAN_CONFIG: ObsidianPluginConfig = {
  dialect: 'American',
  antiAiSlop: true,
  enabledLexiconPacks: ['internet_slang', 'dev_ai'],
  personalDictionary: [],
  styleCartridges: [],
};

/**
 * Discovers vault-root `.aim-grammar.pack.json` style cartridges via Obsidian's vault adapter
 * with zero network egress (#60).
 */
export async function discoverObsidianVaultCartridges(
  adapter?: ObsidianVaultAdapterLike,
): Promise<AimStyleCartridge[]> {
  if (!adapter || typeof adapter.read !== 'function') return [];
  const packs: AimStyleCartridge[] = [];
  for (const filename of REPO_STYLE_CARTRIDGE_FILENAMES) {
    try {
      if (typeof adapter.exists === 'function' && !(await adapter.exists(filename))) {
        continue;
      }
      const raw = await adapter.read(filename);
      if (raw && raw.trim()) {
        packs.push(parseStyleCartridgeJson(raw));
      }
    } catch {
      // Missing or malformed vault cartridge is safely ignored
    }
  }
  return mergeStyleCartridges(packs);
}

/**
 * Attaches AIM Grammar commands and status bar indicator to an Obsidian Plugin instance.
 */
export async function registerObsidianGrammarPlugin(
  plugin: ObsidianPluginHost,
  notify: (message: string) => void,
): Promise<AimGrammarObsidianEngine> {
  const saved = (await plugin.loadData?.()) ?? {};
  const vaultCartridges = await discoverObsidianVaultCartridges(plugin.app?.vault?.adapter);
  const engine = new AimGrammarObsidianEngine({
    ...DEFAULT_OBSIDIAN_CONFIG,
    ...saved,
    styleCartridges: mergeStyleCartridges(saved.styleCartridges, vaultCartridges),
  });
  await engine.init();

  const statusEl = plugin.addStatusBarItem();
  statusEl.className = 'aim-grammar-status-bar';
  statusEl.textContent = 'AIM Grammar: Offline Ready';

  const runBulkOnEditor = async (editor: ObsidianEditorLike, scope: BulkFixScope) => {
    const res = await engine.bulkFixNote(editor.getValue(), scope);
    if (res.applied.length === 0) {
      statusEl.textContent = 'AIM Grammar: Clean';
      statusEl.classList.remove('has-issues');
      notify('AIM Grammar: Note looks clean.');
      return;
    }
    editor.setValue(res.fixedText);
    statusEl.textContent = `AIM Grammar: Fixed ${res.applied.length}`;
    statusEl.classList.remove('has-issues');
    notify(`AIM Grammar: ${res.summary}`);
  };

  plugin.addCommand({
    id: 'aim-grammar-fix-typos',
    name: 'Fix All Typos in Current Note',
    editorCallback: (editor) => runBulkOnEditor(editor, 'spelling'),
  });

  plugin.addCommand({
    id: 'aim-grammar-fix-safe',
    name: 'Fix All Safe Grammar & Spelling in Current Note',
    editorCallback: (editor) => runBulkOnEditor(editor, 'safe'),
  });

  plugin.addCommand({
    id: 'aim-grammar-check-note',
    name: 'Check Current Note (Offline Harper WASM)',
    editorCallback: async (editor) => {
      const issues = await engine.lintNote(editor.getValue());
      statusEl.textContent = `AIM Grammar: ${issues.length} issue${issues.length === 1 ? '' : 's'}`;
      statusEl.classList.toggle('has-issues', issues.length > 0);
      notify(`AIM Grammar found ${issues.length} issue${issues.length === 1 ? '' : 's'} (100% offline).`);
    },
  });

  return engine;
}

type ObsidianModuleLike = {
  Plugin: new (...args: unknown[]) => ObsidianPluginHost;
  Notice: new (message: string) => unknown;
};

let obsidianRuntime: ObsidianModuleLike | null = null;
try {
  const dynamicRequire = Function('return require')() as (id: string) => ObsidianModuleLike;
  obsidianRuntime = dynamicRequire('obsidian');
} catch {
  obsidianRuntime = null;
}

const BasePlugin =
  obsidianRuntime?.Plugin ??
  class FallbackObsidianPlugin {
    addCommand() {}
    addStatusBarItem() {
      return { className: '', textContent: '', classList: { add() {}, remove() {}, toggle() {} } } as unknown as HTMLElement;
    }
  };

export default class AimGrammarObsidianPlugin extends BasePlugin {
  private engine: AimGrammarObsidianEngine | null = null;

  async onload(): Promise<void> {
    const notify = (msg: string) => {
      if (obsidianRuntime?.Notice) {
        new obsidianRuntime.Notice(msg);
      }
    };
    this.engine = await registerObsidianGrammarPlugin(this as unknown as ObsidianPluginHost, notify);
  }

  async onunload(): Promise<void> {
    if (this.engine) {
      await this.engine.dispose();
      this.engine = null;
    }
  }
}
