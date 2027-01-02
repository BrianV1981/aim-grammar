import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  AimLinterDialectPool,
  BUILTIN_READING_COMPANION_PACK_ID,
  ENGLISH_PROFILE_PRESETS,
  REPO_STYLE_CARTRIDGE_FILENAMES,
  VALID_ENGLISH_ERAS,
  VALID_ENGLISH_GENRES,
  VALID_ENGLISH_PRESETS,
  VALID_READING_COMPANION_DENSITIES,
  applyEnglishProfilePreset,
  compileReadingCompanionGlossary,
  computeBulkFix,
  dialectToBcp47,
  formatVocabularyBankMarkdown,
  inferEnglishProfilePreset,
  mergeStyleCartridges,
  normalizeEnglishGenres,
  parseEnglishDialectOrBcp47,
  parseEnglishProfileLayerJson,
  parseReadingCompanionGlossaryJson,
  parseStyleCartridgeJson,
  resolveRequiredProfileLayerIds,
  scanTextForReadingCompanion,
  upsertVocabularyBankEntry,
  type AimLinterCacheStats,
  type AimLinterDialectPoolStats,
  type AimStyleCartridge,
  type BulkFixResult,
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
  type SavedVocabularyEntry,
} from '@aim-grammar/core';
import { binaryInlined as binary } from 'harper.js/binaryInlined';
import { filterObsidianIssues, findObsidianMaskedRanges } from './maskObsidian.js';

declare const __OBSIDIAN_BUILTIN_PROFILE_JSONS__: Record<string, string> | undefined;
declare const __OBSIDIAN_BUILTIN_GLOSSARY_JSON__: string | undefined;

const obsidianProfileCache = new Map<string, EnglishProfileLayer | null>();
let obsidianReadingGlossaryCache: CompiledReadingCompanionGlossary | null | undefined;
let obsidianReadingGlossaryParseCalls = 0;

export function getObsidianReadingGlossaryParseCalls(): number {
  return obsidianReadingGlossaryParseCalls;
}

/**
 * Lazily parses the built-in Historical Reading Companion glossary for Obsidian (`Guardrail 5`).
 * Performs ZERO `JSON.parse` or filesystem reads when `density === 'off'` or `examSafeMode === true`.
 */
export function loadObsidianReadingCompanionGlossary(
  density: ReadingCompanionDensity,
  examSafeMode = false,
): CompiledReadingCompanionGlossary | null {
  if (examSafeMode || density === 'off' || !VALID_READING_COMPANION_DENSITIES.has(density)) {
    return null;
  }
  if (obsidianReadingGlossaryCache !== undefined) {
    return obsidianReadingGlossaryCache;
  }
  obsidianReadingGlossaryParseCalls++;
  let rawJson: string | undefined =
    typeof __OBSIDIAN_BUILTIN_GLOSSARY_JSON__ === 'string' && __OBSIDIAN_BUILTIN_GLOSSARY_JSON__
      ? __OBSIDIAN_BUILTIN_GLOSSARY_JSON__
      : undefined;
  if (!rawJson) {
    try {
      const fileName = `${BUILTIN_READING_COMPANION_PACK_ID}.json`;
      const candidates = [
        ...(typeof __filename === 'string'
          ? [resolve(dirname(__filename), '../../../packages/core/reading-companion', fileName)]
          : []),
        resolve(process.cwd(), 'packages/core/reading-companion', fileName),
        resolve(process.cwd(), '../../packages/core/reading-companion', fileName),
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
  if (rawJson) {
    try {
      obsidianReadingGlossaryCache = compileReadingCompanionGlossary(
        parseReadingCompanionGlossaryJson(rawJson),
      );
      return obsidianReadingGlossaryCache;
    } catch {
      obsidianReadingGlossaryCache = null;
      return null;
    }
  }
  obsidianReadingGlossaryCache = null;
  return null;
}

/**
 * Lazily parses built-in English Profile layers for Obsidian (`Guardrail 5`).
 * Performs ZERO `JSON.parse` or validation calls on default `Modern US`.
 */
export function loadObsidianProfileLayers(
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
  englishPreset?: EnglishProfilePresetId;
  englishEra?: EnglishEra;
  englishGenres?: EnglishGenre[];
  readingCompanionDensity?: ReadingCompanionDensity;
  examSafeMode?: boolean;
  vocabularyBank?: SavedVocabularyEntry[];
  antiAiSlop: boolean;
  enabledLexiconPacks: LexiconPackId[];
  personalDictionary: string[];
  styleCartridges?: AimStyleCartridge[];
  profileLayers?: EnglishProfileLayer[];
}

function stripYamlScalarValue(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1).trim();
  }
  const hashIdx = trimmed.indexOf(' #');
  return (hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed).trim();
}

function parseFrontmatterGenres(items: readonly string[]): EnglishGenre[] {
  const out: EnglishGenre[] = [];
  for (const rawItem of items) {
    const cleaned = stripYamlScalarValue(rawItem).toLowerCase().replace(/-/g, '_');
    if (!cleaned || cleaned === 'none' || cleaned === '[]') continue;
    if (VALID_ENGLISH_GENRES.has(cleaned as EnglishGenre)) {
      out.push(cleaned as EnglishGenre);
    }
  }
  return normalizeEnglishGenres(out);
}

/**
 * ReDoS-free YAML frontmatter profile resolver for Obsidian Markdown notes (`#132` Phase I.4b).
 *
 * Supported frontmatter keys:
 * - `aim-grammar-profile` (`modern_us`, `uk_writer`, `classic_texts`, `fiction`, `technical`, or BCP-47/dialect)
 * - `aim-grammar-dialect` (`American`, `British`, `Canadian`, `Australian`, `Indian`, or `en-US`..`en-IN`)
 * - `lang` / `language` (English BCP-47 or dialect name; non-English tags are ignored)
 * - `aim-grammar-era` (`modern`, `19th`, `18th`, `early_modern`)
 * - `aim-grammar-genres` (`[verse, dialect_fiction]`, comma-separated scalar, or YAML `- item` list)
 */
export function resolveObsidianNoteProfile(
  markdown: string,
  baseProfile: {
    dialect: EnglishDialect;
    englishEra: EnglishEra;
    englishGenres: readonly EnglishGenre[];
    readingCompanionDensity?: ReadingCompanionDensity;
  },
): {
  dialect: EnglishDialect;
  englishEra: EnglishEra;
  englishGenres: EnglishGenre[];
  englishPreset: EnglishProfilePresetId;
  readingCompanionDensity?: ReadingCompanionDensity;
  hasFrontmatterOverride: boolean;
} {
  let dialect = baseProfile.dialect;
  let englishEra = baseProfile.englishEra;
  let englishGenres = normalizeEnglishGenres(baseProfile.englishGenres);
  let readingCompanionDensity = baseProfile.readingCompanionDensity;
  let hasFrontmatterOverride = false;

  if (!markdown.startsWith('---\n') && !markdown.startsWith('---\r\n')) {
    return {
      dialect,
      englishEra,
      englishGenres,
      englishPreset: inferEnglishProfilePreset(dialect, englishEra, englishGenres),
      ...(readingCompanionDensity !== undefined ? { readingCompanionDensity } : {}),
      hasFrontmatterOverride: false,
    };
  }

  const head = markdown.slice(0, 8192);
  const lines = head.split(/\r?\n/);
  let closeLineIdx = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---' || lines[i].trim() === '...') {
      closeLineIdx = i;
      break;
    }
  }
  if (closeLineIdx === -1) {
    return {
      dialect,
      englishEra,
      englishGenres,
      englishPreset: inferEnglishProfilePreset(dialect, englishEra, englishGenres),
      ...(readingCompanionDensity !== undefined ? { readingCompanionDensity } : {}),
      hasFrontmatterOverride: false,
    };
  }

  const scalars: Record<string, string> = Object.create(null);
  const lists: Record<string, string[]> = Object.create(null);
  let activeListKey: string | null = null;

  for (let i = 1; i < closeLineIdx; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    if (activeListKey && /^\s*-\s+/.test(line)) {
      const itemVal = line.replace(/^\s*-\s+/, '');
      lists[activeListKey].push(itemVal);
      continue;
    }
    activeListKey = null;

    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0 || /^\s/.test(line)) continue;
    const rawKey = line.slice(0, colonIdx).trim().toLowerCase().replace(/_/g, '-');
    const rest = line.slice(colonIdx + 1).trim();

    if (!rest) {
      lists[rawKey] = [];
      activeListKey = rawKey;
    } else if (rest.startsWith('[') && rest.endsWith(']')) {
      const inner = rest.slice(1, -1).trim();
      lists[rawKey] = inner ? inner.split(',') : [];
    } else {
      scalars[rawKey] = stripYamlScalarValue(rest);
    }
  }

  const rawLang = scalars.lang ?? scalars.language;
  if (rawLang) {
    const parsedLang = parseEnglishDialectOrBcp47(rawLang);
    if (parsedLang) {
      dialect = parsedLang;
      hasFrontmatterOverride = true;
    }
  }

  const rawPreset = scalars['aim-grammar-profile'];
  if (rawPreset) {
    const normPreset = rawPreset.trim().toLowerCase().replace(/-/g, '_');
    if (VALID_ENGLISH_PRESETS.has(normPreset as EnglishProfilePresetId) && normPreset !== 'custom') {
      const applied = applyEnglishProfilePreset(
        {
          dialect,
          englishEra,
          englishGenres,
          englishPreset: 'modern_us',
        },
        normPreset as Exclude<EnglishProfilePresetId, 'custom'>,
      );
      dialect = applied.dialect;
      englishEra = applied.englishEra;
      englishGenres = applied.englishGenres;
      hasFrontmatterOverride = true;
    } else {
      const parsedDialect = parseEnglishDialectOrBcp47(rawPreset);
      if (parsedDialect) {
        dialect = parsedDialect;
        hasFrontmatterOverride = true;
      }
    }
  }

  const rawDialect = scalars['aim-grammar-dialect'];
  if (rawDialect) {
    const parsedDialect = parseEnglishDialectOrBcp47(rawDialect);
    if (parsedDialect) {
      dialect = parsedDialect;
      hasFrontmatterOverride = true;
    }
  }

  const rawEra = scalars['aim-grammar-era'];
  if (rawEra) {
    const normEra = rawEra.trim().toLowerCase().replace(/-/g, '_');
    if (VALID_ENGLISH_ERAS.has(normEra as EnglishEra)) {
      englishEra = normEra as EnglishEra;
      hasFrontmatterOverride = true;
    }
  }

  if ('aim-grammar-genres' in lists) {
    englishGenres = parseFrontmatterGenres(lists['aim-grammar-genres']);
    hasFrontmatterOverride = true;
  } else if ('aim-grammar-genres' in scalars) {
    const rawGenres = scalars['aim-grammar-genres'];
    englishGenres = parseFrontmatterGenres(rawGenres.split(','));
    hasFrontmatterOverride = true;
  }

  const rawCompanion = scalars['aim-grammar-companion'];
  if (rawCompanion) {
    const normComp = rawCompanion.trim().toLowerCase();
    if (VALID_READING_COMPANION_DENSITIES.has(normComp as ReadingCompanionDensity)) {
      readingCompanionDensity = normComp as ReadingCompanionDensity;
      hasFrontmatterOverride = true;
    }
  }

  return {
    dialect,
    englishEra,
    englishGenres,
    englishPreset: inferEnglishProfilePreset(dialect, englishEra, englishGenres),
    ...(readingCompanionDensity !== undefined ? { readingCompanionDensity } : {}),
    hasFrontmatterOverride,
  };
}

export class AimGrammarObsidianEngine {
  private readonly linterPool: AimLinterDialectPool;

  constructor(private config: ObsidianPluginConfig) {
    this.linterPool = new AimLinterDialectPool({ binary, maxDialects: 3 });
  }

  async init(): Promise<void> {
    await this.linterPool.getLinter(this.config.dialect);
  }

  getDialectPoolStats(): AimLinterDialectPoolStats {
    return this.linterPool.getStats();
  }

  getDialectCacheStats(dialect: EnglishDialect): AimLinterCacheStats | undefined {
    return this.linterPool.peekLoadedLinter(dialect)?.getCacheStats();
  }

  getProfileState(): {
    dialect: EnglishDialect;
    englishEra: EnglishEra;
    englishGenres: EnglishGenre[];
    englishPreset: EnglishProfilePresetId;
  } {
    const englishEra =
      this.config.englishEra && VALID_ENGLISH_ERAS.has(this.config.englishEra)
        ? this.config.englishEra
        : 'modern';
    const englishGenres = normalizeEnglishGenres(this.config.englishGenres);
    return {
      dialect: this.config.dialect,
      englishEra,
      englishGenres,
      englishPreset: inferEnglishProfilePreset(this.config.dialect, englishEra, englishGenres),
    };
  }

  async setPreset(presetId: Exclude<EnglishProfilePresetId, 'custom'>): Promise<void> {
    const current = this.getProfileState();
    const next = applyEnglishProfilePreset(current, presetId);
    await this.updateProfile({
      dialect: next.dialect,
      englishEra: next.englishEra,
      englishGenres: next.englishGenres,
    });
  }

  async updateProfile(patch: {
    dialect?: EnglishDialect;
    englishEra?: EnglishEra;
    englishGenres?: EnglishGenre[];
  }): Promise<void> {
    const nextDialect = patch.dialect ?? this.config.dialect;
    const nextEra =
      patch.englishEra && VALID_ENGLISH_ERAS.has(patch.englishEra)
        ? patch.englishEra
        : (this.config.englishEra ?? 'modern');
    const nextGenres =
      patch.englishGenres !== undefined
        ? normalizeEnglishGenres(patch.englishGenres)
        : normalizeEnglishGenres(this.config.englishGenres);
    this.config = {
      ...this.config,
      dialect: nextDialect,
      englishEra: nextEra,
      englishGenres: nextGenres,
      englishPreset: inferEnglishProfilePreset(nextDialect, nextEra, nextGenres),
    };
    await this.linterPool.getLinter(nextDialect);
  }

  getConfig(): ObsidianPluginConfig {
    return { ...this.config };
  }

  async lintNote(markdown: string): Promise<GrammarIssue[]> {
    const effective = resolveObsidianNoteProfile(markdown, this.getProfileState());
    const linter = await this.linterPool.getLinter(effective.dialect);
    const profileLayers =
      this.config.profileLayers ??
      loadObsidianProfileLayers(
        {
          dialect: effective.dialect,
          era: effective.englishEra,
          genres: effective.englishGenres,
          styleCartridges: this.config.styleCartridges,
        },
        linter.getKnownRuleIds(),
      );
    const raw = await linter.lint(markdown, {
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

  setReadingCompanionDensity(density: ReadingCompanionDensity): void {
    this.config = {
      ...this.config,
      readingCompanionDensity: VALID_READING_COMPANION_DENSITIES.has(density) ? density : 'off',
    };
  }

  scanNoteVocabulary(markdown: string): ReadingCompanionMatch[] {
    const examSafeMode = Boolean(this.config.examSafeMode);
    const effective = resolveObsidianNoteProfile(markdown, {
      ...this.getProfileState(),
      readingCompanionDensity: this.config.readingCompanionDensity ?? 'off',
    });
    const density = effective.readingCompanionDensity ?? 'off';
    const glossary = loadObsidianReadingCompanionGlossary(density, examSafeMode);
    if (!glossary) return [];
    const obsidianMasks = findObsidianMaskedRanges(markdown);
    return scanTextForReadingCompanion(markdown, glossary, {
      density,
      era: effective.englishEra,
      examSafeMode,
      syntaxMasking: true,
      excludeSpans: obsidianMasks,
    });
  }

  saveVocabularyWord(match: ReadingCompanionMatch, contextSnippet?: string): SavedVocabularyEntry[] {
    const updated = upsertVocabularyBankEntry(this.config.vocabularyBank ?? [], {
      word: match.entry.word,
      surfaceWord: match.surfaceText,
      pos: match.entry.pos,
      gloss: match.entry.gloss,
      synonyms: match.entry.synonyms,
      era: match.entry.era,
      eraNote: match.eraNote,
      contextSnippet,
    });
    this.config = { ...this.config, vocabularyBank: updated };
    return updated;
  }

  exportVocabularyMarkdown(): string {
    return formatVocabularyBankMarkdown(this.config.vocabularyBank ?? []);
  }

  async dispose(): Promise<void> {
    await this.linterPool.dispose();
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
    callback?: () => Promise<void> | void;
    editorCallback?: (editor: ObsidianEditorLike) => Promise<void> | void;
  }) => void;
  addStatusBarItem: () => HTMLElement;
  loadData?: () => Promise<Partial<ObsidianPluginConfig> | null>;
  saveData?: (data: ObsidianPluginConfig) => Promise<void>;
}

const DEFAULT_OBSIDIAN_CONFIG: ObsidianPluginConfig = {
  dialect: 'American',
  englishPreset: 'modern_us',
  englishEra: 'modern',
  englishGenres: [],
  readingCompanionDensity: 'off',
  examSafeMode: false,
  vocabularyBank: [],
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

  for (const preset of ENGLISH_PROFILE_PRESETS) {
    plugin.addCommand({
      id: `aim-grammar-preset-${preset.id.replace(/_/g, '-')}`,
      name: `English Profile Preset: ${preset.label}`,
      callback: async () => {
        await engine.setPreset(preset.id);
        await plugin.saveData?.(engine.getConfig());
        const prof = engine.getProfileState();
        statusEl.textContent = `AIM Grammar: ${dialectToBcp47(prof.dialect)} · ${prof.englishEra}`;
        notify(`AIM Grammar profile set to "${preset.label}" (${dialectToBcp47(prof.dialect)}).`);
      },
    });
  }

  plugin.addCommand({
    id: 'aim-grammar-reading-companion-scan',
    name: 'Reading Companion: Scan Current Note for Historical Vocabulary',
    editorCallback: async (editor) => {
      const matches = engine.scanNoteVocabulary(editor.getValue());
      notify(
        matches.length === 0
          ? 'AIM Grammar Reading Companion: 0 unfamiliar period words found.'
          : `AIM Grammar Reading Companion: ${matches.length} period word${matches.length === 1 ? '' : 's'} (${matches
              .slice(0, 4)
              .map((m) => m.surfaceText)
              .join(', ')}).`,
      );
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
