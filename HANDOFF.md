# aim-grammar — Engineering Handoff

> **Updated:** 2026-12-28 05:02 EST
> **Updated by:** Antigravity (`723e1f7e-612b-4c7a-8ed6-c363953d0f86`)
> **Priority Mission:** Live browser E2E verification of `v0.3.0` across real sites (Gmail, X, Reddit, GitHub, Slack) + begin Phase 3 expansion (Firefox / VS Code / Obsidian / System-Wide Hotkey HUD) per Operator direction
> **Operator:** `@BrianV1981` (Operator Name in `AGENTS.md` still needs to be confirmed/filled in if requested)

---

## 0. COMPLETED WORK (DO NOT REVISIT)
| Session | Work | Status |
|---------|------|--------|
| `723e1f7e` | Phase 1: `@aim-grammar/core` (Harper WASM, syntax masking, 1-click bulk fix, Grammar Tutor, Mistake Ledger, local/cloud AI) + Chromium MV3 extension (`5142089`) | ✅ RESOLVED |
| `723e1f7e` | Windows 11 native unpacked mirror (`npm run sync:win` → `C:\Users\kingb\aim-grammar-ext`) & clean-checkout typecheck (`91ff5ec`) | ✅ RESOLVED |
| `723e1f7e` | Context-aware grammar overhaul: QWERTY/Damerau reranker, offline context rules, stray-semicolon healer, `Smart Fix` (`Alt+Shift+A`) (`b05e3f2`) | ✅ RESOLVED |
| `723e1f7e` | Phase 2: MV3 Offscreen WebGPU/WASM neural GEC (`Transformers.js`), word-level diff-to-issues, advisory 1-click split/fix, `⚙` quick-settings button (`90fc7a7`, `9c2e442`) | ✅ RESOLVED |
| `723e1f7e` | `v0.2.0` UX/Editor upgrades: `insertText` rich-editor compat, selection-scoped AI, Fast Mode hover-to-fix, red/green diff receipts, readability stats, auto-versioning, reload notice, `ⓘ` info bubbles on all settings (`57a75c2`, `#1`–`#6`) | ✅ RESOLVED |
| `723e1f7e` | 5-Persona EGM Goldfish Audit + `v0.3.0` full remediation: strict Offline-Only gate, secret-stripped tab state, sender privilege checks, removed `web_accessible_resources`, Gemini header auth, stale-span & `\s+` offset fixes, O(misspelled) merged-word fix, single-reflow batched mirror + `rAF`, non-destructive inverse-span Undo, 6px bottom underline rail, Shadow DOM `composedPath`, `coedit-small` default + VRAM `.dispose()` + idle close + FIFO queue, JSON Import, 39/39 tests passing (`57a0701`, `#7`–`#12`) | ✅ RESOLVED |

---

## 1. PROJECT IDENTITY
`aim-grammar` is a free, zero-paywall, local-first replacement for Grammarly built as a TypeScript npm-workspaces monorepo (`packages/core` + `apps/extension`). It combines instant offline Harper WASM checking, an optional built-in WebGPU/WASM neural grammar engine (`CoEdIT Small` / `T5-Base`), and local Ollama / Bring-Your-Own-Key cloud AI with a Dual-Mode UX (**Fast Mode** for 1-click bulk cleanup + **Tutor Mode** for plain-English grammar lessons and practice drills).

- **Repo:** `https://github.com/BrianV1981/aim-grammar` (`main` at `57a0701`, clean, 0 open issues)
- **Host:** WSL2 Ubuntu on Windows 11 (`Node v22.22.0`, `npm 10.9.4`, `gh` authenticated as `BrianV1981`)
- **Unpacked Extension Paths:**
  - WSL Linux browsers: `/home/kingb/aim-grammar/apps/extension/dist`
  - Windows 11 Chrome/Brave/Edge: `C:\Users\kingb\aim-grammar-ext` (`/mnt/c/Users/kingb/aim-grammar-ext`)

### Your Knowledge Base
- `/home/kingb/aim-grammar/memory-wiki/index.md`
- `/home/kingb/aim-grammar/memory-wiki/pages/architecture.md`
- `/home/kingb/aim-grammar/memory-wiki/pages/security-and-lifecycle.md`
- `/home/kingb/aim-grammar/memory-wiki/pages/development-and-release.md`
- `/home/kingb/.gemini/antigravity-cli/brain/723e1f7e-612b-4c7a-8ed6-c363953d0f86/EGM_END_TO_END_AUDIT_AIM_GRAMMAR.md`

---

## 2. YOUR MISSION: LIVE `v0.3.0` VERIFICATION & NEXT PHASE EXPANSION
Wait for the Operator's live test feedback on `v0.3.0` in Chrome/Brave (Windows 11 + WSL), fix any real-site edge cases uncovered during daily driving, and then proceed to the next expansion target chosen by the Operator.

### Execution Queue (in order)
#### 1️⃣ Live Site Verification & Tuning (Operator-Driven)
**Problem:** `v0.3.0` passed 39/39 automated unit/regression tests, but real-world Chromium sites (Gmail, X/Draft.js, Reddit `<shreddit-composer>`, Slack, Notion) and first-time WebGPU `coedit-small` download/inference should be verified live after the Operator reloads `v0.3.0`.
**Fix:** Address any site-specific caret/scroll/overlay quirks or neural model latency/output tuning reported by the Operator (using `./aim fix <slug>` + `npm run bump:win` so Chrome visibly confirms every reload).
**Key files:**
- `/home/kingb/aim-grammar/apps/extension/src/content/editorAdapter.ts`
- `/home/kingb/aim-grammar/apps/extension/src/content/overlay.ts`
- `/home/kingb/aim-grammar/apps/extension/src/offscreen/index.ts`

#### 2️⃣ Optional Modularization & Automated Browser Smoke Tests
**Problem:** `overlay.ts` is ~1,100 LOC in a single file and there is not yet a Playwright/CDP live-browser smoke test loading `apps/extension/dist`.
**Fix:** Split `overlay.ts` into focused components (`underlines.ts`, `floatingBar.ts`, `popover.ts`, `toast.ts`) and add an optional headless/headed Chromium smoke test verifying `manifest.json` load, Harper WASM check, and 1-click bulk fix on a real test page.
**Key files:**
- `/home/kingb/aim-grammar/apps/extension/src/content/overlay.ts`
- `/home/kingb/aim-grammar/apps/extension/tests/`

#### 3️⃣ Multi-Platform Expansion (Per Operator Priority)
**Problem:** Earlier in the session, the Operator expressed interest in expanding `packages/core` into editor plugins (**VS Code**, **Obsidian**) and a **System-Wide Desktop Hotkey HUD** (Tauri) once the Chromium extension is solid.
**Fix:** Confirm which target the Operator wants next (`apps/vscode`, `apps/obsidian`, `apps/desktop`, or Firefox MV3) and scaffold it directly on top of `@aim-grammar/core`.
**Key files:**
- `/home/kingb/aim-grammar/packages/core/src/index.ts`

---

## 3. DETAILED ANALYSIS / BREAKDOWN
- **`packages/core` (30 tests, 9 test files):**
  - `linter.ts`: Async-mutexed `AimLinter` wrapping `harper.js@3.2.0` + `TECH_ACRONYM_SAFELIST`, 500-entry `wordCache`, `try/finally` WASM freeing, `filterIssuesByContext()`, and `resolveOverlappingIssues()`.
  - `contextRules.ts`: 14 offline context patterns (multi-space/newline-safe) + `detectStrayPunctuationWords()` + O(misspelled) `detectMergedWords()`.
  - `diffToIssues.ts`: Abbreviation/decimal-safe `splitIntoSentences()` (360-char chunk cap), Unicode + smart-quote tokenizer, bounded LCS matrix (250k cells), space-absorbing removals.
  - `ai.ts`: `AimAIClient` (Ollama, OpenAI-compatible, Gemini via `x-goog-api-key`, Anthropic dynamic `max_tokens`, 30s timeout, syntax placeholder masking, word-boundary alignment) + `getEngineCapabilities()` + `LOCAL_BROWSER_MODELS` (default `vikasghodke/quietchip-grammar-coedit-small-onnx`).
  - `storage.ts`: Strict enum validation in `mergeSettings()`, secret-stripping `toContentScriptSettings()`, `exportUserData()`, and `importUserData()`.
- **`apps/extension` (9 tests, 2 test files):**
  - `background/index.ts`: Privilege-checked router (`ADMIN_ONLY_REQUEST_TYPES`), `withStorageLock()`, strict `offlineOnly` enforcement on `local_browser`, 4-minute idle offscreen reaping, session+local cached-model rehydration.
  - `offscreen/index.ts`: FIFO-queued `@huggingface/transformers` pipeline, `env.allowRemoteModels = !offlineOnly`, `dispose()` on model switch, 128-sentence LRU cache, 15-sentence/call cap, syntax-masked chunks.
  - `content/editorAdapter.ts` & `content/overlay.ts`: Batched single-reflow mirror measurement, `rAF` scroll/resize throttle, 6px bottom underline hit rail, Shadow DOM `composedPath()`, non-destructive inverse-span Undo, SPA unmount cleanup, honest capability labels.
  - Build outputs (`dist/`): `background.js` 208 KB, `offscreen.js` 866 KB, `content.js` 48 KB, `popup.js` 3.6 KB, `dashboard.js` 20 KB, `assets/harper.wasm` 20 MB, `assets/ort/ort-wasm-simd-threaded.jsep.{mjs,wasm}` 21 MB.

---

## 4. IMPLEMENTATION STRATEGY
1. Always branch via `./aim fix <slug>` and run `npm run typecheck && npm test && npm run bump:win` inside the worktree before promoting with `../../aim promote`.
2. After promoting to `main`, run `npm run sync:win` from `/home/kingb/aim-grammar` so `C:\Users\kingb\aim-grammar-ext` immediately mirrors `main` for Windows 11 Chrome/Brave.
3. Maintain the security and privacy invariants verified by `apps/extension/tests/background.test.ts` and `packages/core/tests/egmRegressions.test.ts` — never send `apiKey`, `baseUrl`, or `ledger` to content scripts, and never weaken `offlineOnly`.

---

## 5. THE CRITICAL TRAPS & WARNINGS
> **⚠️ EPISTEMIC / OPERATIONAL WARNINGS**
- **Never edit Chrome/Brave `Secure Preferences` on disk:** Chromium HMAC-signs extension state; external edits corrupt or reset profiles. Always instruct the Operator to reload/toggle inside `chrome://extensions` or `brave://extensions`.
- **WSL2 Windows Interop:** `tasklist.exe` / Windows `.exe` calls from WSL can occasionally hang. Avoid blocking on Windows executables; file copies to `/mnt/c/Users/kingb/aim-grammar-ext` via Node `cpSync` are fast and reliable.
- **Bump version on every visible extension change:** Always use `npm run bump:win` (or update version across `package.json`, `packages/core/package.json`, `apps/extension/package.json`, `apps/extension/public/manifest.json`) so the Operator sees the version tick up in `chrome://extensions` on Reload.
- **Harper `harper.wasm` rename trick:** Keep the copied WASM named `assets/harper.wasm` (not `harper_wasm_bg.wasm`) so `harper.js`'s `getDefaultGlueBinary()` does not trigger a spurious 404 fetch for `harper_wasm_slim_bg.wasm`.
- **ORT single-thread MV3 constraint:** Keep `env.backends.onnx.wasm.numThreads = 1` in `offscreen/index.ts` so Chrome MV3 never fails on `SharedArrayBuffer` / COOP/COEP headers.

---

## 6. KEY PATHS
- `/home/kingb/aim-grammar/package.json` — Root workspace scripts (`test`, `typecheck`, `build`, `sync:win`, `bump:win`)
- `/home/kingb/aim-grammar/packages/core/src/linter.ts` — Harper WASM engine, mutex, word cache, overlap resolver
- `/home/kingb/aim-grammar/packages/core/src/contextRules.ts` — Offline context grammar rules & merged-word splitter
- `/home/kingb/aim-grammar/packages/core/src/ai.ts` — Multi-provider AI client & capability descriptors
- `/home/kingb/aim-grammar/packages/core/src/diffToIssues.ts` — Unicode LCS neural diff-to-issues engine
- `/home/kingb/aim-grammar/apps/extension/public/manifest.json` — MV3 manifest (`v0.3.0`)
- `/home/kingb/aim-grammar/apps/extension/src/background/index.ts` — Privileged message router & offscreen lifecycle
- `/home/kingb/aim-grammar/apps/extension/src/offscreen/index.ts` — Local WebGPU/WASM Transformers.js GEC worker
- `/home/kingb/aim-grammar/apps/extension/src/content/editorAdapter.ts` — Rich-editor DOM adapter & batched mirror
- `/home/kingb/aim-grammar/apps/extension/src/content/overlay.ts` — Shadow DOM underlines, floating bar, popover, toast
- `/home/kingb/aim-grammar/apps/extension/scripts/build.mjs` — Minified esbuild bundler + WASM/ORT asset copier
- `/home/kingb/aim-grammar/apps/extension/scripts/sync-win.mjs` — WSL → Windows 11 mirror script (`C:\Users\kingb\aim-grammar-ext`)

---

## 7. THE FULL PICTURE / WHAT COMES AFTER
| Phase | Target | Reuses `@aim-grammar/core`? | Status |
|-------|--------|-----------------------------|--------|
| **Phase 1–2 + v0.3.0** | Chromium MV3 Extension (Chrome, Edge, Brave, Arc) + 3-Tier Local Neural + EGM Hardening | Yes | ✅ Shipped (`v0.3.0`) |
| **Phase 3A** | Editor Plugins (`apps/vscode` Diagnostic/CodeAction + `apps/obsidian` CodeMirror 6) | Yes (100% shared) | Pending Operator go-ahead |
| **Phase 3B** | System-Wide Desktop Hotkey HUD (`apps/desktop`, Tauri tray app for Linux/Win/macOS) | Yes (100% shared) | Pending Operator go-ahead |
| **Phase 3C** | Firefox MV3 / WebExtension build + Chrome Web Store packaging | Yes | Pending Operator go-ahead |

---

## 8. OPERATOR PREFERENCES
- **Zero paywalls, zero nagging, zero censorship:** Never gate explanations or bulk fixes; keep privacy and offline guarantees airtight.
- **Dual-Mode UX:** Must work equally well as a frictionless "just get it done" 1-click bulk fixer AND as a Grammar Tutor that teaches real grammar rules.
- **Plain-English Clarity:** Every setting option must keep its `ⓘ` info bubble explaining what it does.
- **Visible Version Bumps:** Always increment version when shipping extension changes so reloads are immediately obvious in `chrome://extensions`.
- **Voice Summary (`🔊`):** End every reply with a plain conversational English `🔊` summary block per `AGENTS.md`.
- **YOLO Restraint:** Do not make unprompted file edits on Inquiries; ask before implementing new scope.

---

## 9. IMMEDIATE NEXT STEPS
1. Run `cd /home/kingb/aim-grammar && git status -sb && npm test` to confirm clean baseline (`main`, `39/39` tests passing).
2. Ask the Operator how `v0.3.0` performed live in Chrome/Brave (especially real-site editing, `CoEdIT Small` local neural warm-up, and `ⓘ` tooltips).
3. If the Operator reports any live-site quirks, open a tracked GitHub issue, fix in a worktree (`./aim fix <slug>`), and ship via `npm run bump:win` + `../../aim promote`.
4. Otherwise, confirm which Phase 3 expansion target (`VS Code`, `Obsidian`, `Desktop Hotkey HUD`, or `Chrome Web Store / Firefox`) the Operator wants to tackle next.
