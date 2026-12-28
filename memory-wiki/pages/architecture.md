# Architecture — `aim-grammar` (v1.0.0)

## Monorepo Layout (5-Package Shared Core + Platform Adapters)
- **`packages/core` (`@aim-grammar/core`)** — Platform-agnostic TypeScript engine powering all targets without duplicating grammar, lexicon, slang, thesaurus, anti-AI-slop, Voice DNA, snippet, cartridge, AI, or tutoring logic.
- **`apps/extension` (`@aim-grammar/extension`)** — Chromium Manifest V3 extension (`dist/`, Chrome/Edge/Brave/Arc) + Firefox Manifest V3 build (`dist-firefox/`), bundled via `esbuild` in `apps/extension/scripts/build.mjs` and `build-firefox.mjs`.
- **`apps/vscode`** — VS Code extension scaffold (`DiagnosticCollection` + `CodeActionProvider` + Bulk Fix command on `@aim-grammar/core`).
- **`apps/obsidian`** — Obsidian plugin scaffold (`maskObsidian.ts` masking YAML frontmatter, `[[wikilinks]]`, `![[embeds]]`, `#tags` + `AimGrammarObsidianEngine`).
- **`apps/desktop`** — Tauri v2 System-Wide Hotkey HUD tray app scaffold (`Alt+Shift+G` global hotkey across Linux/Windows/macOS sharing `@aim-grammar/core`).

## 4-Tier Local-First Checking Stack
1. **Tier 1 — Instant Offline Engine (`packages/core/src/linter.ts`, `reranker.ts`, `contextRules.ts`, `masking.ts`, `lexicons.ts`, `registerShield.ts`, `aiSlopRules.ts`, `cartridges.ts`):**
   - `harper.js@3.2.0` (`harper.wasm`, Apache-2.0) running inside the MV3 background service worker (one shared instance across all tabs, pre-warmed eagerly on `GET_CONTENT_STATE`, bypassing host-page CSP).
   - **Syntax-Aware Masking (`masking.ts`):** Replaces fenced code blocks, inline `` `code` ``, URLs, emails, `@handles`, Unix & relative file paths, and `camelCase`/`snake_case` identifiers with exact-length spaces (1:1 UTF-16 offset alignment). Shared across offline, neural, snippet, and cloud AI passes.
   - **QWERTY + Damerau-Levenshtein Reranker (`reranker.ts`):** Reranks Harper spelling suggestions using keyboard adjacency, adjacent transposition cost (`leraning` → `learning`), neighbor-word context, and apostrophe penalties (`oideas` → `ideas` over `ode's`).
   - **Offline Context Rules (`contextRules.ts`):** High-signal real-word and structural patterns (`its works`, `Im wondering`, `works decent`, `comp;laints`, `completlyin`), with `detectMergedWords()` restricted strictly to Harper-flagged spelling tokens (O(misspelled)) and memoized in a bounded 500-entry LRU cache.
   - **Living Language Packs (`lexicons.ts`) & Code-Switching Shield (`registerShield.ts`):** 5 toggleable offline packs (`internet_slang`, `gaming`, `dev_ai`, `finance_crypto`, `trades_ops`) synced into Harper WASM, paired with per-site register defaults (`professional` on Gmail/LinkedIn/Docs, `casual` on X/Reddit/Discord/Twitch, `technical` on GitHub/Linear) that emit soft non-destructive `clarity` formal swap advisories on formal domains.
   - **Anti-AI-Slop Shield (`aiSlopRules.ts`) & Style Cartridges (`cartridges.ts`):** 20+ offline LLM/corporate cliché detectors (`delve into`, `tapestry`, `utilize`, etc.) plus portable ReDoS-proof `.aim-pack.json` exact-casing & preferred-term cartridges.
2. **Tier 2 — Chrome Built-In AI (`apps/extension/src/offscreen/chromeBuiltin.ts`):**
   - Native Gemini Nano `Proofreader`, `Rewriter`, and `LanguageModel` API adapter (`chrome_builtin` provider) with strict `offlineOnly` guard.
3. **Tier 3 — Built-In Browser Neural Grammar & Local WebGPU SLMs (`apps/extension/src/offscreen/index.ts`, `packages/core/src/diffToIssues.ts`):**
   - `@huggingface/transformers` v3 + single bundled `ort-wasm-simd-threaded.jsep.{mjs,wasm}` running in an MV3 Offscreen Document (`offscreen.html`, `numThreads = 1`).
   - **Seq2Seq GEC Models (SIMD WASM):** `vikasghodke/quietchip-grammar-coedit-small-onnx` (default, ~90 MB, grammar + simplify/split), `Xenova/t5-base-grammar-correction` (~238 MB), and `Xenova/grammar-synthesis-small` (~91 MB). All `q8` T5 models explicitly execute on `device: 'wasm'` with `num_beams: 1`, `repetition_penalty: 1.15`, `no_repeat_ngram_size: 3`, mandatory 1-sentence warmup self-test, and `isDegenerateNeuralOutput()` guard (avoiding Windows WebGPU INT8 KV-cache repetition collapse).
   - **Causal Local SLMs (WebGPU `q4f16` with WASM `q4` fallback):** `onnx-community/SmolLM2-360M-Instruct-ONNX` and `onnx-community/Qwen2.5-0.5B-Instruct-ONNX` via `text-generation`, unlocking 100% offline Tone Rewrites and AI Grammar Tutor explanations.
   - Word-level Unicode LCS diff (`diffToIssues.ts`) converts neural corrections into surgical inline `GrammarIssue[]` spans while preserving abbreviations (`Dr.`, `v1.0.0`), decimals (`3.14`), accented words (`café`), and smart apostrophes (`I’m`).
4. **Tier 4 — Local LLM & Bring-Your-Own-Key Cloud AI (`packages/core/src/ai.ts`, `voiceDna.ts`):**
   - Unified `AimAIClient` supporting Ollama (`localhost:11434`), OpenAI-compatible (LM Studio / OpenRouter / vLLM / OpenAI), Gemini (`x-goog-api-key` header), and Anthropic (dynamic `max_tokens`), all with 30s `AbortSignal.timeout`.
   - Local **Voice DNA (`voiceDna.ts`)** stylometric fingerprinting injects the user's natural cadence/contraction profile into `rewriteText()` to prevent robotic rewrites.
   - Explicit `EngineCapabilities` (`{ grammar, simplify, toneRewrite, explain }`) ensure UI honestly reflects what the selected provider/model supports.

## UI System, Moats & Rich-Editor Layer
- **AIM-Connect V4 Cockpit & 6 Live Color Schemes (`types.ts`, `styles.css`, `dashboard/`, `popup/`, `overlayStyles.ts`):**
  - 6 validated `ColorTheme` palettes (`emerald`, `oled`, `light`, `navy`, `cyber`, `amber`) synced live across Dashboard, Popup, and Shadow DOM overlays.
  - 2-column left-rail Settings Cockpit with live keyword search + flash highlight, Sovereign Hero (`"Own your stack. Don't rent a seat."`), Buy Me a Coffee / GitHub / A.I.M. Ecosystem support card, MV3 `options_ui` Details link, and AIM-Connect signature Matrix scramble hover flicker (`apps/extension/src/shared/scramble.ts`, `prefers-reduced-motion`-safe).
- **Dual-Mode UX + Learning Moats (`tutor.ts`, `dictionary.ts`, `readability.ts`, `snippets.ts`):**
  - **Fast Mode vs. Tutor Mode:** 160ms hover-to-fix + 1-click bulk spelling (`Alt+Shift+S`) / safe (`Alt+Shift+F`) / Smart Fix (`Alt+Shift+A`) alongside plain-English rule cards, 5-question Mistake Ledger drills, **Spaced-Repetition Rule Graduation** (5-drill streak or 14 quiet days), and **Local Weekly Writing Wrapped**.
  - **Slang & Micro-Thesaurus Lenses:** `Alt+Click` Slang/Urban Dictionary Decoder Lens (offline glossary first + opt-in live `api.urbandictionary.com` SFW fallback, hard-blocked in `offlineOnly`) and double-click WordNet-aligned Micro-Thesaurus with casing-preserving 1-click swap & Undo.
  - **Local Tone & Craft Radar (`readability.ts`) & Slash Snippets (`snippets.ts`):** Real-time tone detection, 25-word echo radar, glue-word index in the floating pill, plus `/today`, `/sig`, and dynamic template (`{{iso_date}}`/`{{date}}`/`{{time}}`/`{{domain}}`) Space/Tab expansion skipping masked code blocks.
- **Rich-Editor Compatibility (`editorAdapter.ts`, `overlay.ts`, `overlayPosition.ts`, `overlayStyles.ts`):**
  - Instant floating pill rendering on `focusin`/`input` (`<50ms`) with configurable `floatingBarPosition: 'bottom' | 'above' | 'auto'` (default `'bottom'` to prevent vertical jumping on auto-growing chat composers).
  - Native Selection + `execCommand('insertText')` with `Text.replaceData` fallback, inverse-span non-destructive Undo patches, Shadow DOM `composedPath()` detection, batched single-reflow textarea mirror measurement, `rAF` throttling, and a 6px bottom underline hit rail.
