# aim-grammar — Engineering Handoff

> **Updated:** 2026-12-28 10:25 EST
> **Updated by:** Antigravity (`aebb80c6-3bac-4392-b8b4-3c27973b5eac`)
> **Priority Mission:** Execute **Phase G (`A+` → `S-Tier`)** roadmap (`#50` Compiled Tauri v2 Desktop Hotkey HUD tray binary, `#51` Zero-Ollama In-Browser AI Benchmarks for Gemini Nano & WebGPU SLMs) per master tracker `#55`, plus optional `v1.1.0` GitHub Release tag publication, running `aim-auditor` delta audit and `/aim-handoff` after every phase
> **Operator:** `@BrianV1981` (Operator Name in `AGENTS.md` still needs to be confirmed/filled in if requested)

---

## 0. COMPLETED WORK (DO NOT REVISIT)
| Session | Work | Status |
|---------|------|--------|
| `723e1f7e` | Phase 1: `@aim-grammar/core` (Harper WASM, syntax masking, 1-click bulk fix, Grammar Tutor, Mistake Ledger, local/cloud AI) + Chromium MV3 extension (`5142089`) | ✅ RESOLVED |
| `723e1f7e` | Windows 11 native unpacked mirror (`npm run sync:win` → `C:\Users\<user>\aim-grammar-ext`) & clean-checkout typecheck (`91ff5ec`) | ✅ RESOLVED |
| `723e1f7e` | Context-aware grammar overhaul: QWERTY/Damerau reranker, offline context rules, stray-semicolon healer, `Smart Fix` (`Alt+Shift+A`) (`b05e3f2`) | ✅ RESOLVED |
| `723e1f7e` | Phase 2: MV3 Offscreen WebGPU/WASM neural GEC (`Transformers.js`), word-level diff-to-issues, advisory 1-click split/fix, `⚙` quick-settings button (`90fc7a7`, `9c2e442`) | ✅ RESOLVED |
| `723e1f7e` | `v0.2.0` UX/Editor upgrades: `insertText` rich-editor compat, selection-scoped AI, Fast Mode hover-to-fix, red/green diff receipts, readability stats, auto-versioning, reload notice, `ⓘ` info bubbles on all settings (`57a75c2`, `#1`–`#6`) | ✅ RESOLVED |
| `723e1f7e` | 5-Persona EGM Goldfish Audit + `v0.3.0` full remediation: strict Offline-Only gate, secret-stripped tab state, sender privilege checks, removed `web_accessible_resources`, Gemini header auth, stale-span & `\s+` offset fixes, O(misspelled) merged-word fix, single-reflow batched mirror + `rAF`, non-destructive inverse-span Undo, 6px bottom underline rail, Shadow DOM `composedPath`, `coedit-small` default + VRAM `.dispose()` + idle close + FIFO queue, JSON Import, 39/39 tests passing (`57a0701`, `#7`–`#12`) | ✅ RESOLVED |
| `e60ef046` | `v0.3.1`–`v0.3.5` UI & Live-Site Fixes: AIM-Connect V4 cockpit + 6 live color themes (`170dbcc`), fixed `dashboard.html` tab sender auth + Sovereign Hero + Buy Me a Coffee (`35e889f`, `#13`), instant `<50ms` floating pill + eager Harper warmup (`40cb882`), configurable `floatingBarPosition` defaulting to `'bottom'` + `q8` T5 SIMD WASM fix & self-test (`ecbdfd0`), Matrix scramble hover flicker + MV3 `options_ui` (`fb3dbe8`, `#29`) | ✅ RESOLVED |
| `e60ef046` | `v0.4.0`–`v0.5.0` Phases A & B: 5 Living Language packs, Code-Switching Shield, `Alt+Click` Slang/Urban Dictionary Decoder Lens (`a58cd0c`, `#14`–`#16`); Offline Micro-Thesaurus, Anti-AI-Slop Shield + Voice DNA, Local Tone & Craft Radar (`f6f4e9f`, `#17`–`#19`) | ✅ RESOLVED |
| `e60ef046` | `v0.6.0`–`v0.7.0` Phases C & D: Chrome Built-In AI (`chrome_builtin` Gemini Nano) + WebGPU Causal SLMs (`SmolLM2-360M`, `Qwen2.5-0.5B`) (`6de8299`, `#20`–`#21`); Slash Snippets, `.aim-pack.json` Style Cartridges, Verifiable `0 B` Privacy Firewall, Spaced-Repetition Rule Graduation & Weekly Writing Wrapped (`aacc584`, `#22`–`#25`) | ✅ RESOLVED |
| `e60ef046` | `v1.0.0` Phase E: Overlay modularization (`overlayStyles.ts`, `overlayPosition.ts`), Firefox MV3 (`dist-firefox/`), automated Playwright live Chromium E2E (`npm run test:e2e`), VS Code / Obsidian / Tauri Desktop HUD scaffolds, 65/65 unit tests + 5-workspace typecheck (`f3fe84c`, `69787f5`, `#26`–`#28`) | ✅ RESOLVED |
| `1adb58a2` | Empirical Benchmark Suite & Publication Article (`5bd1b8f`, `#30`): official JFLEG test set (747 full + 50 uniform stride), 60-prompt Hostile Real-World Corpus, live Chromium MV3 CDP privacy/scaling/airplane-mode harness, 5 live proof screenshots, 5 `@2x` data charts, `benchmarks/STUDY_REPORT.md`, `docs/BENCHMARK_ARTICLE.md` | ✅ RESOLVED |
| `1adb58a2` | `v1.0.1` Core Precision, Licensing & Docs (`5eea514`, `#31`–`#33`, `#35`–`#36`): 3-branch stray-semicolon healer (`the;morning`, `it;s`), edit-distance-guarded merged-word splitter (`100%` JFLEG split precision + `Thankyou`), lexicon precedence (`CodeSwitchingShield` priority 65), MIT `LICENSE`, GitHub About + 10 topics, `docs/USER_GUIDE.md`, 5-workspace root `typecheck`, `chart-05-deep-competitor-matrix.png` | ✅ RESOLVED |
| `1adb58a2` | `v1.0.2` `aim-auditor` Remediation & Pass 2 `A−` Verdict (`dabd9af`, `#34`, `#37`–`#45`): 7/7 UTF-8 Privacy Firewall paths + removed unused `api.dictionaryapi.dev`, zero estimated chart cells + cited vendor URLs, `offlineOnly` allowing `chrome_builtin` & loopback Ollama/LM Studio, full `SMART_FIX_CONTEXT` options + cartridge filter, unconfounded Cat E voice ablation + LT Free vs. Paid disclosure + combined Tier 0+3 latency, Firefox `chrome.offscreen` guard, `.github/workflows/ci.yml`, 5-workspace `1.0.2` sync, `69/69` tests + live `v1.0.2` E2E PASS; upgraded audit grade `C+` → `A−` and opened Phase F–H roadmap (`#46`–`#55`) | ✅ RESOLVED |
| `aebb80c6` | **Phase F (`v1.1.0`, `A+` Certified — `60025c6` → `7a6b8b4`, `#46`–`#49`, `#56`):** Flipped `BrianV1981/aim-grammar` `PUBLIC` (`0` host-path leaks, all `archive-fix/*` pruned, 10/10 manifests incl. `tauri.conf.json` & `Cargo.toml` synced in `bump-version.mjs`, 4 consecutive green public GitHub Actions CI runs culminating in `52324597705`); shipped `npm run package:all` (Chrome `.zip`, Firefox `.xpi`, VS Code `.vsix` + `binaryInlined`, Obsidian bundle + `SHA256SUMS.txt` + `release.yml` + 1:1 `docs/STORE_LISTING.md`); shipped `applyMinimalEditGuard` + 7 deterministic Tier 0 ESL agreement/article/tense rules pushing JFLEG Stride 50 to **`61.56` GLEU+ / `63.06` F₀.₅** (beating LT Cloud `50.57`/`51.42` on BOTH metrics), Full 747 Tier 0 to **`49.26`/`40.32`** (beating Vanilla Harper), Voice Jaccard to **`95.2%`**, and Cat C to **`10/10`**; shipped live 5-engine Playwright editor matrix (`e2e-editor-matrix.py`: ProseMirror/TipTap, Lexical, Slate, scrollable `contenteditable` `Δ=1.0px`, Shadow DOM `.isConnected` fix + IME safety) wired into `npm run test:e2e` & CI (`75/75` Vitest PASS); certified **`A+` (`0` open findings, `10/10` `GRAM-001`–`010` closed)** by `aim-auditor` Pass 4 | ✅ RESOLVED |

---

## 1. PROJECT IDENTITY
`aim-grammar` (`v1.1.0`, MIT licensed, **`PUBLIC`**, `aim-auditor` Pass 4 Grade **`A+`**, `0` open findings) is a free, zero-paywall, local-first replacement for Grammarly built as a 5-workspace TypeScript monorepo (`packages/core`, `apps/extension`, `apps/vscode`, `apps/obsidian`, `apps/desktop`). It combines a 4-tier local-first stack (instant offline Harper WASM + 21 deterministic context/agreement/article rules + Living Language packs + Anti-AI-Slop + Style Cartridges, Chrome Built-In Gemini Nano, built-in WebGPU/WASM neural GEC & Causal SLMs, and local Ollama / opt-in BYOK cloud AI with Voice DNA & `applyMinimalEditGuard`) with the AIM-Connect V4 6-theme UI, verifiable `0 B` UTF-8 Privacy Firewall, Slang/Micro-Thesaurus lenses, Slash Snippets, Dual-Mode UX (**Fast Mode** + **Tutor Mode** with Rule Graduation & Weekly Wrapped), 1-click store packaging (`npm run package:all`), a 5-engine Playwright rich-text editor matrix (`npm run test:e2e`), and a reproducible empirical benchmark suite (`npm run benchmark`).

- **Repo:** `https://github.com/BrianV1981/aim-grammar` (**`PUBLIC`**; `main` at `7a6b8b4`, sole branch, clean; `#1`–`#49` & `#56` closed; `#50`–`#55` open for Phases G–H)
- **Host:** WSL2 Ubuntu on Windows 11 (`Node v22.22.0`, `npm 10.9.4`, `gh` authenticated as `BrianV1981`, `ollama` with `qwen2.5vl:3b`)
- **Built Extension & Packaged Release Paths (`v1.1.0`):**
  - WSL Linux Chromium/Chrome: `apps/extension/dist`
  - Windows 11 Chrome/Brave/Edge: `C:\Users\<user>\aim-grammar-ext` (`/mnt/c/Users/<user>/aim-grammar-ext`)
  - Firefox MV3 (`about:debugging`): `apps/extension/dist-firefox`
  - Packaged Release Bundles (`npm run package:all`, gitignored): `release/aim-grammar-chrome-v1.1.0.zip`, `release/aim-grammar-firefox-v1.1.0.xpi`, `release/aim-grammar-vscode-v1.1.0.vsix`, `release/aim-grammar-obsidian-v1.1.0.zip`, `release/obsidian/`, `release/SHA256SUMS.txt`

### Your Knowledge Base
- `memory-wiki/index.md`
- `memory-wiki/pages/architecture.md`
- `memory-wiki/pages/security-and-lifecycle.md`
- `memory-wiki/pages/development-and-release.md`
- `memory-wiki/pages/benchmarks-and-audit.md`
- `../aim-agents/aim-auditor/artifacts/AUDIT_AIM_GRAMMAR.md` (external auditor workspace — Pass 4 `A+`)
- `benchmarks/STUDY_REPORT.md`
- `docs/BENCHMARK_ARTICLE.md`
- `docs/USER_GUIDE.md`
- `docs/STORE_LISTING.md`

---

## 2. YOUR MISSION: EXECUTE PHASE G (`A+` → `S-Tier`) ROADMAP (`#50`–`#51`, MASTER TRACKER `#55`)
Execute the Operator-approved **Phase G** roadmap (`S-Tier` Native Ubiquity & Zero-Ollama In-Browser AI Proof) — plus tag & publish `v1.1.0` GitHub Release if approved by the Operator — verifying each issue in an isolated worktree, pruning `archive-fix/*` after promote, requesting `aim-auditor` delta audit at Phase G closeout, and executing `/aim-handoff` after EVERY completed phase.

### Execution Queue (in order — Phase G: `#50`–`#51`)
#### 1️⃣ `#50` — Compiled System-Wide Desktop Hotkey HUD (`apps/desktop` Tauri v2 Tray Binary)
**Problem:** Browser extensions cannot protect native desktop apps (Slack desktop, Discord desktop, Mail, Word, Terminal/Notes). `apps/desktop` currently has a typechecked Tauri v2 TypeScript + Rust scaffold (`src-tauri/Cargo.toml`, `tauri.conf.json`), but no compiled native tray binary or cross-platform release CI.
**Fix:** Wire real Rust/Tauri v2 system-tray + global hotkey (`Alt+Shift+G`) + clipboard/selection round-trip + bundled `@aim-grammar/core` offline UI in `apps/desktop`, compile & verify locally, and add multi-OS build matrix (`.github/workflows/release.yml` or `desktop.yml` for Linux/Windows/macOS).
**Key files:**
- `apps/desktop/package.json`
- `apps/desktop/src/hud.ts`
- `apps/desktop/src-tauri/Cargo.toml`
- `apps/desktop/src-tauri/tauri.conf.json`
- `apps/desktop/src-tauri/src/main.rs`

#### 2️⃣ `#51` — Zero-Ollama In-Browser AI Benchmarks (Chrome Built-In Gemini Nano + WebGPU SLMs)
**Problem:** Track 1B currently benchmarks Tier 3 via local Ollama (`qwen2.5vl:3b`); users without Ollama need empirical latency, memory, GLEU+, and Edit F₀.₅ proof for zero-install in-browser Tier 1 (`chrome_builtin` Gemini Nano) and Tier 2 (`@huggingface/transformers` `CoEdIT-Small` SIMD WASM, `SmolLM2-360M-Instruct`, `Qwen2.5-0.5B-Instruct`) running inside Chromium MV3 offscreen.
**Fix:** Add a reproducible Playwright/Chromium offscreen benchmark runner measuring Tier 2 (`CoEdIT-Small`, `SmolLM2-360M`, `Qwen2.5-0.5B`) and Tier 1 (`chrome_builtin` when available) with `applyMinimalEditGuard` on JFLEG Stride 50 + Hostile Cat C/E, persisting raw JSON under `benchmarks/results/` and updating `STUDY_REPORT.md` & charts.
**Key files:**
- `apps/extension/src/offscreen/index.ts`
- `apps/extension/src/offscreen/chromeBuiltin.ts`
- `benchmarks/run-core-benchmarks.mjs`
- `benchmarks/STUDY_REPORT.md`

*(Upon Phase G completion: request `aim-auditor` delta audit via A-Mail, then run `/aim-handoff` before starting Phase H `#52`–`#54`.)*

---

## 3. DETAILED ANALYSIS / BREAKDOWN
- **`packages/core` (48 tests, 13 test files):**
  - `linter.ts`: Async-mutexed `AimLinter` wrapping `harper.js@3.2.0` + `TECH_ACRONYM_SAFELIST`, expanded `SAFE_BULK_FIX_KINDS`/`SAFE_BULK_FIX_RULES`, 500-entry `wordCache`, `try/finally` WASM freeing, Living Language pack sync, lexicon-aware `OrthographicConsistency`/`ExpandConfiguration` suppression, `CodeSwitchingShield` priority `65`, `filterIssuesByContext()`, and `resolveOverlappingIssues()`.
  - `contextRules.ts`: 21 offline context/agreement/article/irregular-tense/redundant-preposition patterns + 3-branch `detectStrayPunctuationWords()` + edit-distance-guarded O(misspelled) `detectMergedWords()` (`100%` JFLEG split precision).
  - `diffToIssues.ts` & `ai.ts`: Unicode LCS neural diff + `isDegenerateNeuralOutput()` + deterministic `applyMinimalEditGuard()` (rejecting contraction churn, valid-word synonym swaps, filler insertions, and broad paraphrases while keeping spelling/agreement/article/irregular-tense fixes), wired into `AimAIClient.rewriteText(..., 'minimal_voice_lock')` and extension offscreen Tier 1/2 paths; `isLoopbackUrl()`/`isLocalOnlyAIProvider()`.
  - `lexicons.ts`, `registerShield.ts`, `dictionary.ts`, `aiSlopRules.ts`, `voiceDna.ts`, `readability.ts`, `snippets.ts`, `cartridges.ts`, `tutor.ts`, `storage.ts`, `types.ts`: All 5 Living Language packs, Code-Switching Shield (`17/17`), Micro-Thesaurus, Anti-AI-Slop (`27/27`), Voice DNA, Tone/Craft Radar, Slash Snippets, Style Cartridges, Spaced-Repetition Graduation, Weekly Wrapped, 6 live themes, and JSON backup import/export.
- **`apps/extension` (27 tests, 8 test files + Playwright smoke & 5-engine editor matrix E2E):**
  - `background/index.ts`, `offscreen/index.ts`, `offscreen/chromeBuiltin.ts`: Privilege-checked router, `withStorageLock()`, `offlineOnly` loopback/on-device allowlist, `applyMinimalEditGuard` on Tier 1/2 grammar & `minimal_voice_lock`, Firefox `chrome.offscreen` guard, 7/7 UTF-8 `privacyLog.ts` logging (`0 B` CDP verified).
  - `content/editorAdapter.ts`, `content/index.ts`, `content/overlay.ts`: Shadow DOM `.isConnected` lifecycle (zero `document.contains`), ShadowRoot `getSelection()`/`activeElement`, `<textarea>` native `Ctrl+Z` `execCommand('insertText')`, collapsed `contenteditable` caret offsets for Slash Snippets, capture-phase IME `compositionstart`/`compositionend` guards, and `e2e-editor-matrix.py` verifying ProseMirror/TipTap, Lexical, Slate, scrollable `contenteditable` (`Δ=1.0px`), Shadow DOM, and IME.
- **Packaging, CI & Benchmarks (`scripts/package-all.mjs`, `.github/workflows/`, `benchmarks/`, `docs/`):**
  - `scripts/package-all.mjs`: Deterministic pure-Node packager (`npm run package:all`) building Chrome `.zip`, Firefox `.xpi`, VS Code `.vsix` (`binaryInlined`), Obsidian bundle (`main.js`, `manifest.json`, `styles.css`, `.zip`), and `release/SHA256SUMS.txt`.
  - `.github/workflows/ci.yml` (4 consecutive green public runs, tip `52324597705` in `2m5s`) + `.github/workflows/release.yml` (automated `v*` tag releases) + `docs/STORE_LISTING.md` (15/15 1:1 `manifest.json` permission coverage + 5/5 verified screenshots).
  - `benchmarks/`: Reproducible `v1.1.0` results (`61.56` GLEU+ / `63.06` Edit F₀.₅ on JFLEG Stride 50; `49.26` / `40.32` Full 747; `95.2%` Voice Jaccard; `10/10` Cat C & F; `0 B` CDP; `100%` offline survival).
- **Companion Workspaces (`apps/vscode`, `apps/obsidian`, `apps/desktop`):**
  - All 10 manifests (including `tauri.conf.json` & `Cargo.toml`) synced at `1.1.0` via `bump-version.mjs` and verified by `phaseE.test.ts`; VS Code & Obsidian build self-contained CJS bundles via `package:all`; Tauri Desktop HUD ready for Phase G `#50`.

---

## 4. IMPLEMENTATION STRATEGY
1. Always branch via `./aim fix <issue_id>`, run `npm install --prefer-offline` (never blindly symlink root `node_modules` when editing `packages/core` or bumping versions, so isolated workspace resolution and `package-lock.json` stay `npm ci`-clean!), and verify with `npm ci --prefer-offline && npm run typecheck && npm test && npm run build:firefox && npm run test:e2e`.
2. After promoting to `main` with `../../aim promote`, run `npm ci --prefer-offline && npm run sync:win && npm run build:firefox` from repo root so Windows (`C:\Users\<user>\aim-grammar-ext`) and Firefox (`dist-firefox/`) mirror `main`.
3. Maintain all `aim-auditor` Pass 4 `A+` invariants: `0` host-path leaks (repo is `PUBLIC` — never write workstation paths into tracked files!), prune `archive-fix/*` after promote, 10/10 manifest version sync, 15/15 `STORE_LISTING.md` permission parity, 7/7 UTF-8 privacy audit paths, zero unmeasured benchmark cells, `isLocalOnlyAIProvider` offline boundary, Firefox `chrome.offscreen` guard, and `75+` passing tests + 5-engine Playwright E2E.
4. **Mandatory Phase Closeout Rule (Operator Directive):** After finishing EVERY roadmap phase (Phase F, Phase G, Phase H), request a delta audit from `aim-auditor` via A-Mail (`amail send --from aim-grammar --to aim-auditor ... --operator-approved --wake`) and execute **`/aim-handoff`** (auto-wiki + `HANDOFF.md` + blackbox seal + push to `origin/main`).

---

## 5. THE CRITICAL TRAPS & WARNINGS
> **⚠️ EPISTEMIC / OPERATIONAL WARNINGS**
- **Worktree `node_modules` Symlink Trap:** Never symlink root `node_modules` into `workspace/issue-*` when changing `packages/core` exports or bumping versions — npm's hoisted `@aim-grammar/core` symlink points back to root `packages/core/dist`! Always run `npm install --prefer-offline` inside the worktree and verify `npm ci --prefer-offline` passes before committing so `package-lock.json` stays green for GitHub Actions CI.
- **Never edit Chrome/Brave `Secure Preferences` on disk:** Chromium HMAC-signs extension state; external edits corrupt profiles. Always instruct the Operator to reload inside `chrome://extensions` or `brave://extensions` and refresh open tabs (`Ctrl+R`).
- **Chrome MV3 `dashboard.html` populates `sender.tab`:** Authorize by verifying `sender.id === chrome.runtime.id` AND `sender.url.startsWith(extensionOrigin)` (`#13`).
- **ONNX Runtime WebGPU INT8 T5 Collapse:** Keep `q8` T5 models pinned to `device: 'wasm'` with `num_beams: 1`, `repetition_penalty: 1.15`, `no_repeat_ngram_size: 3`, and mandatory warmup self-test. Use WebGPU `q4f16` only for causal SLMs (`SmolLM2-360M`, `Qwen2.5-0.5B`) with WASM fallback.
- **Playwright Extension E2E on Linux/WSL2:** Use Playwright's bundled Chromium with `headless=False` + `args=["--headless=new", "--load-extension=..."]`. Scope floating-bar clicks strictly to `.ag-bar .ag-btn.primary` so hidden toast `Undo` buttons (`.ag-btn.primary`) are never matched.
- **JFLEG PTB Tokenization Pitfall:** Always detokenize `test.src` and `test.ref0..3` into natural English before inference (raw PTB spacing `"society ."` unfairly penalizes real punctuation-fixing engines).
- **Public Repo Redaction Discipline:** `BrianV1981/aim-grammar` is **`PUBLIC`**. Never introduce workstation paths (`/home/<user>`, `C:\Users\<realuser>`, `.gemini`) into `HANDOFF.md`, `memory-wiki/`, or benchmark JSONs, and prune `archive-fix/*` branches after `aim promote`.
- **Shadow DOM Lifecycle (`isConnected`):** Never use `document.contains(el)` in `apps/extension/src/content/` — it returns `false` inside ShadowRoots; always use `el.isConnected`.
- **Eager Harper Warmup & ORT Threading:** Keep `typeof process === 'undefined'` around eager `getLinter()` in `background/index.ts`, keep `assets/harper.wasm`, and keep `env.backends.onnx.wasm.numThreads = 1`.

---

## 6. KEY PATHS
- `package.json` — Root workspace scripts (`test`, `typecheck`, `build`, `build:firefox`, `package:all`, `test:e2e`, `benchmark`, `sync:win`, `bump:win`)
- `scripts/package-all.mjs` — Pure-Node deterministic packager (Chrome `.zip`, Firefox `.xpi`, VS Code `.vsix`, Obsidian bundle + `SHA256SUMS.txt`)
- `.github/workflows/ci.yml` & `.github/workflows/release.yml` — Public CI (4 consecutive green runs) & automated `v*` GitHub Releases
- `LICENSE`, `README.md`, `docs/USER_GUIDE.md`, `docs/BENCHMARK_ARTICLE.md`, `docs/STORE_LISTING.md` — MIT license, v1.1.0 showcase, User Guide, Benchmark Article & 1:1 Store Listing
- `benchmarks/STUDY_REPORT.md` — v1.1.0 technical study, methodology, cited vendor URLs & raw JSON runners
- `packages/core/src/diffToIssues.ts`, `contextRules.ts`, `linter.ts`, `ai.ts` — `applyMinimalEditGuard`, 21 deterministic context rules, Harper WASM mutex, 4-tier AI client
- `apps/extension/src/content/editorAdapter.ts`, `index.ts`, `overlay.ts` — Shadow DOM/IME-hardened rich-text editor layer
- `apps/extension/scripts/e2e-smoke.py` & `e2e-editor-matrix.py` — Live Chromium MV3 smoke + 5-engine rich-text editor matrix
- `apps/desktop/src-tauri/` — Tauri v2 Desktop Hotkey HUD (`Cargo.toml`, `tauri.conf.json`, `src/main.rs`) — Phase G `#50` target
- `../aim-agents/aim-auditor/artifacts/AUDIT_AIM_GRAMMAR.md` — Living `aim-auditor` audit (Pass 4 **`A+`**)

---

## 7. THE FULL PICTURE / WHAT COMES AFTER
| Phase | Target | Reuses `@aim-grammar/core`? | Status |
|-------|--------|-----------------------------|--------|
| **Phase 1–2 + v0.3.0** | Chromium MV3 Extension + 3-Tier Local Neural + EGM Hardening | Yes | ✅ Shipped (`v0.3.0`) |
| **v0.3.1–v0.3.5** | AIM-Connect V4 UI Overhaul (6 themes, Sovereign Hero, Matrix scramble, `options_ui`) | Yes | ✅ Shipped (`v0.3.5`) |
| **Phases A–E (`v0.4.0`–`v1.0.0`)** | Living Language, Code-Switching, Slang/Micro-Thesaurus, Anti-AI-Slop + Voice DNA, Gemini Nano + WebGPU SLMs, Snippets, Cartridges, `0 B` Firewall, Firefox MV3, E2E, Companion Scaffolds | Yes | ✅ Shipped (`v1.0.0`) |
| **Benchmarks & Audit (`v1.0.1`–`v1.0.2`)** | Reproducible JFLEG/Hostile/CDP Suite, Study & Article, MIT `LICENSE`, `USER_GUIDE.md`, CI workflow, `aim-auditor` Pass 1 (`C+`) → Pass 2 (`A−`) | Yes | ✅ Shipped (`v1.0.2`) |
| **Phase F (`#46`–`#49`, `#56`)** | **`A+`:** Public OSS flip & 4 green CI runs, Store/Release Packaging (CWS/AMO/VS Code/Obsidian), Minimal-Edit Guard (`61.56` GLEU+ / `63.06` F₀.₅), 5-Engine Rich-Text Matrix, Pass 4 **`A+`** (`0` open) | Yes | ✅ Shipped (`v1.1.0`) |
| **Phase G (`#50`–`#51`)** | **`S-Tier`:** Compiled Tauri v2 System-Wide Desktop Hotkey HUD + Zero-Ollama In-Browser AI Benchmarks (Gemini Nano & WebGPU SLMs) | Yes | 🔜 Active Next (Master `#55`) |
| **Phase H (`#52`–`#54`)** | **`S-Tier`:** Blind Human A/B Study vs. Paid Incumbents, Opt-In Multilingual Packs (es/fr/de), Curated `.aim-pack.json` Cartridge Gallery | Yes | Queued (`#55`) |

---

## 8. OPERATOR PREFERENCES
- **Zero paywalls, zero nagging, zero censorship, zero benchmark cheating:** Every published number must be empirically measured and reproducible; never fabricate competitor numbers or hide misses.
- **Mandatory `/aim-handoff` After Every Phase:** Always execute `/aim-handoff` (wiki delta + `HANDOFF.md` + blackbox seal + push to `origin/main`) upon completing every roadmap phase.
- **Open Tickets for Everything:** Create tracked GitHub issues for every bug, feature, and audit finding to maintain a complete paper trail, and run `aim-auditor` delta audits via A-Mail at major phase gates.
- **AIM-Connect V4 Visual Identity:** Maintain the 6 live color schemes, Sovereign Hero (`"Own your stack. Don't rent a seat."`), Buy Me a Coffee support card, `ⓘ` info bubbles, and signature Matrix scramble hover flicker.
- **Visible Version Bumps:** Always increment version (`npm run bump:win` + `npm install --package-lock-only`) when shipping extension changes so reloads are obvious in `chrome://extensions`.
- **Voice Summary (`🔊`):** End every reply with a plain conversational English `🔊` summary block per `AGENTS.md`.
- **YOLO Restraint:** Do not make unprompted file edits on Inquiries; ask before implementing new scope.

---

## 9. IMMEDIATE NEXT STEPS
1. Run `git status -sb && npm run typecheck && npm test && gh issue list --state open` to confirm clean `v1.1.0` `A+` baseline (`main` @ `7a6b8b4`, `75/75` tests passing, 5 workspaces clean, `#50`–`#55` open).
2. Confirm with the Operator whether to: (a) tag & push `v1.1.0` now to publish the automated GitHub Release (`.github/workflows/release.yml` attaching Chrome `.zip`, Firefox `.xpi`, VS Code `.vsix`, Obsidian bundle & `SHA256SUMS.txt`), and (b) proceed with **Phase G** (`#50` Compiled Tauri v2 Desktop Hotkey HUD → `#51` Zero-Ollama In-Browser AI Benchmarks).
3. For each ticket, branch via `./aim fix <id>`, install isolated worktree deps (`npm install --prefer-offline`), build with TDD tests, verify `npm ci --prefer-offline && npm run typecheck && npm test && npm run build:firefox && npm run test:e2e`, promote with `printf "yes\n" | ../../aim promote`, prune `archive-fix/*`, and re-sync Windows (`npm run sync:win`).
4. At the end of Phase G, dispatch `aim-auditor` via A-Mail (`amail send --from aim-grammar --to aim-auditor ... --operator-approved --wake`) for delta audit, then run **`/aim-handoff`** before beginning Phase H (`#52`–`#54`).
