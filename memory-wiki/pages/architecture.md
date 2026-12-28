# Architecture — `aim-grammar` (v0.3.0)

## Monorepo Layout (Shared Core + Platform Adapters)
- **`packages/core` (`@aim-grammar/core`)** — Platform-agnostic TypeScript engine designed to power the Chromium extension first and future VS Code, Obsidian, and desktop companions without duplicating grammar, AI, or tutoring logic.
- **`apps/extension` (`@aim-grammar/extension`)** — Chromium Manifest V3 extension targeting Chrome, Edge, Brave, and Arc (built via `esbuild` in `apps/extension/scripts/build.mjs`).

## 3-Tier Local-First Checking Stack
1. **Tier 1 — Instant Offline Engine (`packages/core/src/linter.ts`, `reranker.ts`, `contextRules.ts`, `masking.ts`):**
   - `harper.js@3.2.0` (`harper.wasm`, Apache-2.0) running inside the MV3 background service worker (one shared instance across all tabs, bypassing host-page CSP).
   - **Syntax-Aware Masking (`masking.ts`):** Replaces fenced code blocks, inline `` `code` ``, URLs, emails, `@handles`, Unix & relative file paths, and `camelCase`/`snake_case` identifiers with exact-length spaces (1:1 UTF-16 offset alignment). Shared across offline, neural, and cloud AI passes.
   - **QWERTY + Damerau-Levenshtein Reranker (`reranker.ts`):** Reranks Harper spelling suggestions using keyboard adjacency, adjacent transposition cost (`leraning` → `learning`), neighbor-word context, and apostrophe penalties (`oideas` → `ideas` over `ode's`).
   - **Offline Context Rules (`contextRules.ts`):** High-signal real-word and structural patterns (`its works`, `Im wondering`, `works decent`, `comp;laints`, `completlyin`), with `detectMergedWords()` restricted strictly to Harper-flagged spelling tokens (O(misspelled) instead of O(words)) and memoized in a bounded 500-entry LRU cache.
2. **Tier 2 — Built-In Browser Neural Grammar (`apps/extension/src/offscreen/index.ts`, `packages/core/src/diffToIssues.ts`):**
   - `@huggingface/transformers` v3 + single bundled `ort-wasm-simd-threaded.jsep.{mjs,wasm}` running in an MV3 Offscreen Document (`offscreen.html`) on WebGPU with SIMD WASM fallback (`numThreads = 1`).
   - Default model: `vikasghodke/quietchip-grammar-coedit-small-onnx` (~90 MB cached once; supports both grammar and simplify/split). Optional upgrades: `Xenova/t5-base-grammar-correction` (~238 MB) and `Xenova/grammar-synthesis-small` (~91 MB).
   - Word-level Unicode LCS diff (`diffToIssues.ts`) converts neural corrections into surgical inline `GrammarIssue[]` spans while preserving abbreviations (`Dr.`, `v0.3.0`), decimals (`3.14`), accented words (`café`), and smart apostrophes (`I’m`).
3. **Tier 3 — Local LLM & Bring-Your-Own-Key Cloud AI (`packages/core/src/ai.ts`):**
   - Unified `AimAIClient` supporting Ollama (`localhost:11434`), OpenAI-compatible (LM Studio / OpenRouter / vLLM / OpenAI), Gemini (`x-goog-api-key` header), and Anthropic (dynamic `max_tokens`), all with 30s `AbortSignal.timeout`.
   - Explicit `EngineCapabilities` (`{ grammar, simplify, toneRewrite, explain }`) ensure UI disables unsupported tone/explanation actions honestly on `local_browser` instead of faking them.

## Dual-Mode Product Philosophy & Moats
- **Fast Mode ("Just Get It Done") vs. Tutor Mode ("Learn Grammar"):** Fast Mode enables 160ms hover-to-fix popovers and 1-click bulk spelling (`Alt+Shift+S`) / safe (`Alt+Shift+F`) / Smart Fix (`Alt+Shift+A`) cleanup; Tutor Mode expands plain-English rule cards and examples. Both log recurring fixes privately into the local **Mistake Ledger** (`packages/core/src/tutor.ts`) for 5-question practice drills with mastery streaks.
- **Rich-Editor Compatibility (`apps/extension/src/content/editorAdapter.ts`):** Uses native Selection + `execCommand('insertText')` with `Text.replaceData` fallback, inverse-span non-destructive Undo patches, Shadow DOM `composedPath()` detection, batched single-reflow textarea mirror measurement, `rAF` throttling, and a 6px bottom underline hit rail so native caret placement and drag-selection are never blocked.
