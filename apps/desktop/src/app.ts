import {
  analyzeDesktopDraft,
  analyzeDesktopDraftAsync,
  applyDesktopBulkFix,
  computeDesktopDiffPreview,
  DesktopUndoStack,
  prewarmDesktopLinter,
  runDesktopLocalOllamaPolish,
  scanDesktopReadingCompanion,
  type DesktopHudAnalysis,
} from './hud.js';
import {
  VALID_ENGLISH_ERAS,
  VALID_READING_COMPANION_DENSITIES,
  applyEnglishProfilePreset,
  applySingleSuggestion,
  inferEnglishProfilePreset,
  mergeStyleCartridges,
  normalizeEnglishGenres,
  parseStyleCartridgeJson,
  type AimStyleCartridge,
  type BulkFixScope,
  type EnglishDialect,
  type EnglishEra,
  type EnglishGenre,
  type EnglishProfilePresetId,
  type GrammarIssue,
  type IssueSuggestion,
  type ReadingCompanionDensity,
} from '@aim-grammar/core';

interface TauriCoreApi {
  invoke<T = unknown>(cmd: string, args?: Record<string, unknown>): Promise<T>;
}

interface TauriEventApi {
  listen<T = unknown>(
    event: string,
    handler: (ev: { payload: T }) => void,
  ): Promise<() => void>;
}

interface TauriGlobal {
  core?: TauriCoreApi;
  event?: TauriEventApi;
}

interface HudCapturePayload {
  text: string;
  captured_from_clipboard: boolean;
  had_prior_clipboard: boolean;
  hotkey: string;
}

const THEMES = ['emerald', 'oled', 'light', 'navy', 'cyber', 'amber'] as const;
type ThemeId = (typeof THEMES)[number];

function getTauri(): TauriGlobal | null {
  const win = window as unknown as { __TAURI__?: TauriGlobal };
  return win.__TAURI__ ?? null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function initHudApp(): void {
  const input = document.getElementById('hud-input') as HTMLTextAreaElement | null;
  const statsEl = document.getElementById('hud-stats');
  const cadenceBadgeEl = document.getElementById('hud-cadence-badge');
  const statusEl = document.getElementById('hud-status');
  const issuesEl = document.getElementById('hud-issues');
  const diffEl = document.getElementById('hud-diff');
  const themeSelect = document.getElementById('hud-theme') as HTMLSelectElement | null;
  const presetSelect = document.getElementById('hud-preset') as HTMLSelectElement | null;
  const dialectSelect = document.getElementById('hud-dialect') as HTMLSelectElement | null;
  const eraSelect = document.getElementById('hud-era') as HTMLSelectElement | null;
  const genreVerseInput = document.getElementById('hud-genre-verse') as HTMLInputElement | null;
  const genreFictionInput = document.getElementById('hud-genre-fiction') as HTMLInputElement | null;
  const genreTechInput = document.getElementById('hud-genre-technical') as HTMLInputElement | null;
  const companionSelect = document.getElementById('hud-companion') as HTMLSelectElement | null;
  const companionMatchesEl = document.getElementById('hud-companion-matches');
  const restoreToggle = document.getElementById('chk-restore-clip') as HTMLInputElement | null;
  const btnFixSafe = document.getElementById('btn-fix-safe') as HTMLButtonElement | null;
  const btnFixTypos = document.getElementById('btn-fix-typos') as HTMLButtonElement | null;
  const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement | null;
  const btnAiPolish = document.getElementById('btn-ai-polish') as HTMLButtonElement | null;
  const btnLoadPack = document.getElementById('btn-load-pack') as HTMLButtonElement | null;
  const inputLoadPack = document.getElementById('input-load-pack') as HTMLInputElement | null;
  const btnApply = document.getElementById('btn-copy-back') as HTMLButtonElement | null;
  const btnDismiss = document.getElementById('btn-dismiss') as HTMLButtonElement | null;

  if (!input) return;

  const undoStack = new DesktopUndoStack(32);
  let baselineText = '';
  let styleCartridges: AimStyleCartridge[] = [];
  try {
    const rawPacks = localStorage.getItem('aim-grammar-hud-cartridges');
    if (rawPacks) {
      const parsed = JSON.parse(rawPacks);
      if (Array.isArray(parsed)) styleCartridges = parsed as AimStyleCartridge[];
    }
  } catch {
    styleCartridges = [];
  }
  let latestAnalysis: DesktopHudAnalysis = analyzeDesktopDraft('', styleCartridges);
  let analyzeSeq = 0;

  const VALID_DIALECTS_SET = new Set<EnglishDialect>([
    'American',
    'British',
    'Canadian',
    'Australian',
    'Indian',
  ]);
  let profileState: {
    dialect: EnglishDialect;
    englishEra: EnglishEra;
    englishGenres: EnglishGenre[];
    englishPreset: EnglishProfilePresetId;
    readingCompanionDensity: ReadingCompanionDensity;
  } = {
    dialect: 'American',
    englishEra: 'modern',
    englishGenres: [],
    englishPreset: 'modern_us',
    readingCompanionDensity: 'off',
  };
  try {
    const rawProf = localStorage.getItem('aim-grammar-hud-profile');
    if (rawProf) {
      const p = JSON.parse(rawProf) as Partial<typeof profileState>;
      const dialect: EnglishDialect =
        p.dialect && VALID_DIALECTS_SET.has(p.dialect) ? p.dialect : 'American';
      const englishEra: EnglishEra =
        p.englishEra && VALID_ENGLISH_ERAS.has(p.englishEra) ? p.englishEra : 'modern';
      const englishGenres = normalizeEnglishGenres(p.englishGenres);
      const readingCompanionDensity: ReadingCompanionDensity =
        p.readingCompanionDensity &&
        VALID_READING_COMPANION_DENSITIES.has(p.readingCompanionDensity)
          ? p.readingCompanionDensity
          : 'off';
      profileState = {
        dialect,
        englishEra,
        englishGenres,
        englishPreset: inferEnglishProfilePreset(dialect, englishEra, englishGenres),
        readingCompanionDensity,
      };
    }
  } catch {
    // keep Modern US default
  }

  function syncProfileControls(): void {
    profileState.englishPreset = inferEnglishProfilePreset(
      profileState.dialect,
      profileState.englishEra,
      profileState.englishGenres,
    );
    if (presetSelect) presetSelect.value = profileState.englishPreset;
    if (dialectSelect) dialectSelect.value = profileState.dialect;
    if (eraSelect) eraSelect.value = profileState.englishEra;
    if (companionSelect) companionSelect.value = profileState.readingCompanionDensity;
    const gSet = new Set(profileState.englishGenres);
    if (genreVerseInput) genreVerseInput.checked = gSet.has('verse');
    if (genreFictionInput) genreFictionInput.checked = gSet.has('dialect_fiction');
    if (genreTechInput) genreTechInput.checked = gSet.has('technical');
  }

  function persistProfileAndAnalyze(): void {
    syncProfileControls();
    try {
      localStorage.setItem('aim-grammar-hud-profile', JSON.stringify(profileState));
    } catch {
      // ignore storage errors
    }
    void runAnalysis();
  }

  syncProfileControls();

  presetSelect?.addEventListener('change', () => {
    const nextPreset = presetSelect.value as EnglishProfilePresetId;
    if (nextPreset === 'custom') return;
    profileState = {
      ...profileState,
      ...applyEnglishProfilePreset(profileState, nextPreset),
    };
    persistProfileAndAnalyze();
  });

  companionSelect?.addEventListener('change', () => {
    const nextDensity = companionSelect.value as ReadingCompanionDensity;
    if (VALID_READING_COMPANION_DENSITIES.has(nextDensity)) {
      profileState.readingCompanionDensity = nextDensity;
      persistProfileAndAnalyze();
    }
  });

  dialectSelect?.addEventListener('change', () => {
    const nextDialect = dialectSelect.value as EnglishDialect;
    if (VALID_DIALECTS_SET.has(nextDialect)) {
      profileState.dialect = nextDialect;
      persistProfileAndAnalyze();
    }
  });

  eraSelect?.addEventListener('change', () => {
    const nextEra = eraSelect.value as EnglishEra;
    if (VALID_ENGLISH_ERAS.has(nextEra)) {
      profileState.englishEra = nextEra;
      persistProfileAndAnalyze();
    }
  });

  const onGenreChange = () => {
    const genres: EnglishGenre[] = [];
    if (genreVerseInput?.checked) genres.push('verse');
    if (genreFictionInput?.checked) genres.push('dialect_fiction');
    if (genreTechInput?.checked) genres.push('technical');
    profileState.englishGenres = normalizeEnglishGenres(genres);
    persistProfileAndAnalyze();
  };
  genreVerseInput?.addEventListener('change', onGenreChange);
  genreFictionInput?.addEventListener('change', onGenreChange);
  genreTechInput?.addEventListener('change', onGenreChange);

  // Persist & apply AIM-Connect V4 6-theme selection locally
  const savedTheme = (localStorage.getItem('aim-grammar-hud-theme') || 'emerald') as ThemeId;
  if (THEMES.includes(savedTheme)) {
    document.documentElement.setAttribute('data-theme', savedTheme);
    if (themeSelect) themeSelect.value = savedTheme;
  }
  themeSelect?.addEventListener('change', () => {
    const next = themeSelect.value as ThemeId;
    if (THEMES.includes(next)) {
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('aim-grammar-hud-theme', next);
    }
  });

  function updateUndoButton(): void {
    if (btnUndo) {
      btnUndo.disabled = undoStack.size === 0;
      btnUndo.textContent = undoStack.size > 0 ? `UNDO (${undoStack.size})` : 'UNDO';
    }
  }

  function renderDiff(before: string, after: string): void {
    if (!diffEl) return;
    if (!before || before === after) {
      diffEl.style.display = 'none';
      diffEl.innerHTML = '';
      return;
    }
    const segs = computeDesktopDiffPreview(before, after);
    diffEl.style.display = 'block';
    diffEl.innerHTML = segs
      .map((seg) => {
        const safe = escapeHtml(seg.text);
        if (seg.type === 'del') return `<del class="diff-del">${safe}</del>`;
        if (seg.type === 'ins') return `<ins class="diff-ins">${safe}</ins>`;
        return safe;
      })
      .join('');
  }

  function renderAnalysis(analysis: DesktopHudAnalysis): void {
    latestAnalysis = analysis;
    const { stats, issues, elapsedMs, engine } = analysis;
    if (cadenceBadgeEl) {
      if (stats.sentences < 3) {
        cadenceBadgeEl.textContent = 'CADENCE · SHORT';
        cadenceBadgeEl.title = 'Write 3+ sentences to measure burstiness & human rhythm variance.';
      } else {
        const shortLbl =
          stats.cadenceLabel === 'Natural Human'
            ? 'HUMAN'
            : stats.cadenceLabel === 'Balanced'
              ? 'BALANCED'
              : 'UNIFORM';
        cadenceBadgeEl.textContent = `${shortLbl} ${stats.burstinessScore}`;
        cadenceBadgeEl.title = `Burstiness ${stats.burstinessScore}/100 · ${stats.cadenceLabel} · Sentence length σ=${stats.sentenceLengthStdDev}w`;
      }
    }
    if (statsEl) {
      const cadencePart =
        stats.sentences >= 3 ? ` · ${stats.cadenceLabel} (${stats.burstinessScore})` : '';
      statsEl.textContent = `${stats.words}w · ${stats.tone} · G${stats.gradeLevel}${cadencePart} · ${issues.length} issue${issues.length === 1 ? '' : 's'} · ${elapsedMs}ms (${engine === 'harper-wasm' ? 'Harper WASM' : 'Local'}) · 0 B WAN`;
    }
    if (!issuesEl) return;

    if (issues.length === 0) {
      issuesEl.innerHTML = '<div class="issue-empty">Clean — zero issues detected offline.</div>';
      return;
    }

    issuesEl.innerHTML = '';
    for (const issue of issues.slice(0, 8)) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `issue-chip cat-${issue.category}`;
      const suggestion = issue.suggestions[0];
      chip.title = issue.message;
      chip.innerHTML = suggestion
        ? `<span class="issue-bad">${escapeHtml(issue.problemText)}</span> → <span class="issue-good">${escapeHtml(suggestion.label || suggestion.replacementText)}</span>`
        : `<span class="issue-bad">${escapeHtml(issue.problemText)}</span> · ${escapeHtml(issue.category)}`;

      if (suggestion !== undefined) {
        chip.addEventListener('click', () => applySingleIssue(issue, suggestion));
      }
      issuesEl.appendChild(chip);
    }
  }

  async function runAnalysis(): Promise<void> {
    const text = input!.value;
    const seq = ++analyzeSeq;
    // Instant synchronous pass (<5ms) first so UI responds on the very next frame
    renderAnalysis(analyzeDesktopDraft(text, styleCartridges));
    // Full Harper WASM + context + Anti-AI-Slop + Style Cartridges pass (<50ms warm)
    const full = await analyzeDesktopDraftAsync(text, styleCartridges, {
      dialect: profileState.dialect,
      era: profileState.englishEra,
      genres: profileState.englishGenres,
    });
    if (seq === analyzeSeq) {
      renderAnalysis(full);
      if (companionMatchesEl) {
        if (profileState.readingCompanionDensity === 'off') {
          companionMatchesEl.style.display = 'none';
          companionMatchesEl.innerHTML = '';
        } else {
          const matches = await scanDesktopReadingCompanion(text, {
            density: profileState.readingCompanionDensity,
            era: profileState.englishEra,
            issues: full.issues,
          });
          if (seq === analyzeSeq) {
            if (matches.length === 0) {
              companionMatchesEl.style.display = 'none';
              companionMatchesEl.innerHTML = '';
            } else {
              companionMatchesEl.style.display = 'flex';
              companionMatchesEl.innerHTML = '';
              for (const match of matches.slice(0, 6)) {
                const chip = document.createElement('span');
                chip.className = 'issue-chip';
                chip.title = `${match.entry.gloss}\n${match.eraNote}`;
                const synTag =
                  match.entry.synonyms.length > 0 ? ` ≈ ${match.entry.synonyms[0]}` : '';
                chip.textContent = `📚 ${match.surfaceText} (${match.entry.pos}${synTag})`;
                companionMatchesEl.appendChild(chip);
              }
            }
          }
        }
      }
    }
  }

  function applySingleIssue(issue: GrammarIssue, suggestion: IssueSuggestion): void {
    const current = input!.value;
    const next = applySingleSuggestion(current, issue, suggestion);
    if (next === current) {
      void runAnalysis();
      return;
    }
    undoStack.push(current);
    input!.value = next;
    updateUndoButton();
    renderDiff(baselineText || current, next);
    if (statusEl) statusEl.textContent = `Fixed "${issue.problemText}" → "${suggestion.label || suggestion.replacementText}"`;
    void runAnalysis();
  }

  function applyBulk(scope: BulkFixScope): void {
    const current = input!.value;
    if (!current.trim()) return;
    if (!baselineText) baselineText = current;
    const result = applyDesktopBulkFix(current, scope, latestAnalysis.issues);
    if (result.applied.length === 0 || result.fixedText === current) {
      if (statusEl) statusEl.textContent = 'No safe automated fixes remaining.';
      return;
    }
    undoStack.push(current);
    input!.value = result.fixedText;
    updateUndoButton();
    renderDiff(baselineText, result.fixedText);
    if (statusEl) {
      statusEl.textContent = `Applied ${result.applied.length} ${scope} fix${result.applied.length === 1 ? '' : 'es'} offline.`;
    }
    void runAnalysis();
  }

  function performUndo(): void {
    const prev = undoStack.pop();
    if (prev === undefined) return;
    input!.value = prev;
    updateUndoButton();
    renderDiff(baselineText, prev);
    if (statusEl) statusEl.textContent = 'Reverted last edit.';
    void runAnalysis();
  }

  async function runLocalOllama(): Promise<void> {
    const current = input!.value.trim();
    if (!current) return;
    if (!baselineText) baselineText = input!.value;
    if (btnAiPolish) btnAiPolish.disabled = true;
    if (statusEl) statusEl.textContent = 'Polishing via local loopback Ollama…';
    try {
      const { rewritten, elapsedMs } = await runDesktopLocalOllamaPolish(input!.value, {
        baseUrl: localStorage.getItem('aim-grammar-hud-ollama-url') || 'http://127.0.0.1:11434',
        model: localStorage.getItem('aim-grammar-hud-ollama-model') || 'qwen2.5vl:3b',
        preset: 'minimal_voice_lock',
      });
      if (rewritten && rewritten !== input!.value) {
        undoStack.push(input!.value);
        input!.value = rewritten;
        updateUndoButton();
        renderDiff(baselineText, rewritten);
        if (statusEl) statusEl.textContent = `Local AI polished in ${elapsedMs}ms (0 B WAN).`;
        void runAnalysis();
      } else if (statusEl) {
        statusEl.textContent = `Already clean (${elapsedMs}ms, 0 B WAN).`;
      }
    } catch (err) {
      if (statusEl) {
        statusEl.textContent = `Local Ollama unavailable (${err instanceof Error ? err.message : 'offline'}). Offline rules remain active.`;
      }
    } finally {
      if (btnAiPolish) btnAiPolish.disabled = false;
    }
  }

  async function applyAndClose(): Promise<void> {
    const fixed = input!.value;
    const restorePrior = Boolean(restoreToggle?.checked);
    const tauri = getTauri();
    if (tauri?.core?.invoke) {
      try {
        const res = await tauri.core.invoke<{ applied: boolean; restored_prior_clipboard: boolean }>(
          'apply_and_restore_clipboard',
          { fixedText: fixed, restorePrior },
        );
        if (statusEl) {
          statusEl.textContent = res.restored_prior_clipboard
            ? 'Copied & restoring prior clipboard…'
            : 'Copied fixed text to clipboard.';
        }
        return;
      } catch (err) {
        if (statusEl) statusEl.textContent = `IPC error: ${String(err)}`;
      }
    }
    // Browser / standalone fallback
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(fixed).catch(() => {});
    }
    if (statusEl) statusEl.textContent = 'Copied to clipboard (0 B WAN).';
  }

  async function dismissHud(): Promise<void> {
    const tauri = getTauri();
    if (tauri?.core?.invoke) {
      await tauri.core.invoke('dismiss_hud').catch(() => {});
    }
    if (statusEl) statusEl.textContent = 'Dismissed (clipboard preserved).';
  }

  function loadCapturedDraft(text: string, sourceLabel: string): void {
    baselineText = text;
    undoStack.clear();
    updateUndoButton();
    input!.value = text;
    renderDiff(text, text);
    if (statusEl) statusEl.textContent = sourceLabel;
    input!.focus();
    input!.select();
    void runAnalysis();
  }

  input.addEventListener('input', () => {
    renderDiff(baselineText, input.value);
    void runAnalysis();
  });

  btnFixSafe?.addEventListener('click', () => applyBulk('safe'));
  btnFixTypos?.addEventListener('click', () => applyBulk('spelling'));
  btnUndo?.addEventListener('click', () => performUndo());
  btnAiPolish?.addEventListener('click', () => void runLocalOllama());
  btnLoadPack?.addEventListener('click', () => inputLoadPack?.click());
  inputLoadPack?.addEventListener('change', async () => {
    const file = inputLoadPack.files?.[0];
    if (!file) return;
    try {
      const pack = parseStyleCartridgeJson(await file.text());
      styleCartridges = mergeStyleCartridges(styleCartridges, [pack]);
      localStorage.setItem('aim-grammar-hud-cartridges', JSON.stringify(styleCartridges));
      if (statusEl) statusEl.textContent = `Loaded cartridge "${pack.name}" (0 B WAN).`;
      void runAnalysis();
    } catch (err) {
      if (statusEl) {
        statusEl.textContent = err instanceof Error ? err.message : 'Invalid style cartridge JSON.';
      }
    } finally {
      inputLoadPack.value = '';
    }
  });
  btnApply?.addEventListener('click', () => void applyAndClose());
  btnDismiss?.addEventListener('click', () => void dismissHud());

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      void dismissHud();
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      applyBulk('safe');
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && undoStack.size > 0) {
      e.preventDefault();
      performUndo();
    } else if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      void runLocalOllama();
    }
  });

  // Subscribe to native Tauri hotkey capture events
  const tauri = getTauri();
  if (tauri?.event?.listen) {
    void tauri.event.listen<HudCapturePayload>('hud-captured', (ev) => {
      const payload = ev.payload;
      loadCapturedDraft(
        payload.text,
        payload.captured_from_clipboard
          ? `Captured via ${payload.hotkey} · prior clipboard snapshotted`
          : `HUD ready (${payload.hotkey}) · paste or type draft`,
      );
    });
  }

  updateUndoButton();
  void runAnalysis();

  // Eagerly pre-warm Harper WASM on boot while the tray window sits hidden so the
  // very first Alt+Shift+G press runs at warm speed (~15-30ms) with 0 B WAN egress.
  document.documentElement.dataset.wasmReady = 'false';
  void prewarmDesktopLinter()
    .then((warmupMs) => {
      document.documentElement.dataset.wasmReady = 'true';
      document.documentElement.dataset.wasmWarmupMs = String(warmupMs);
      if (statusEl && (!input.value.trim() || statusEl.textContent?.startsWith('Ready'))) {
        statusEl.textContent = `Ready · Harper WASM pre-warmed (${warmupMs}ms) · Alt+Shift+G`;
      }
    })
    .catch(() => {
      document.documentElement.dataset.wasmReady = 'fallback';
    });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initHudApp);
  } else {
    initHudApp();
  }
}
