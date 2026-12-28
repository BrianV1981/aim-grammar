# aim-grammar — Engineering Handoff

> **Updated:** 2026-12-28 08:56 EST
> **Updated by:** Antigravity (`1adb58a2-9b6f-4978-9684-69f857b06a36`)
> **Priority Mission:** Execute **Phase F (`A−` → `A+`)** roadmap (`#46` Pre-public release & green CI, `#47` Store/release packaging, `#48` Minimal-edit neural diff guard & Tier 0 rules, `#49` Rich-text editor matrix) per master tracker `#55`, running `/aim-handoff` after every phase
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
| `e60ef046` | `v0.3.1`–`v0.3.5` UI & Live-Site Fixes: AIM-Connect V4 cockpit + 6 live color themes (`170dbcc`), fixed `dashboard.html` tab sender auth + Sovereign Hero + Buy Me a Coffee (`35e889f`, `#13`), instant `<50ms` floating pill + eager Harper warmup (`40cb882`), configurable `floatingBarPosition` defaulting to `'bottom'` + `q8` T5 SIMD WASM fix & self-test (`ecbdfd0`), Matrix scramble hover flicker + MV3 `options_ui` (`fb3dbe8`, `#29`) | ✅ RESOLVED |
| `e60ef046` | `v0.4.0`–`v0.5.0` Phases A & B: 5 Living Language packs, Code-Switching Shield, `Alt+Click` Slang/Urban Dictionary Decoder Lens (`a58cd0c`, `#14`–`#16`); Offline Micro-Thesaurus, Anti-AI-Slop Shield + Voice DNA, Local Tone & Craft Radar (`f6f4e9f`, `#17`–`#19`) | ✅ RESOLVED |
| `e60ef046` | `v0.6.0`–`v0.7.0` Phases C & D: Chrome Built-In AI (`chrome_builtin` Gemini Nano) + WebGPU Causal SLMs (`SmolLM2-360M`, `Qwen2.5-0.5B`) (`6de8299`, `#20`–`#21`); Slash Snippets, `.aim-pack.json` Style Cartridges, Verifiable `0 B` Privacy Firewall, Spaced-Repetition Rule Graduation & Weekly Writing Wrapped (`aacc584`, `#22`–`#25`) | ✅ RESOLVED |
| `e60ef046` | `v1.0.0` Phase E: Overlay modularization (`overlayStyles.ts`, `overlayPosition.ts`), Firefox MV3 (`dist-firefox/`), automated Playwright live Chromium E2E (`npm run test:e2e`), VS Code / Obsidian / Tauri Desktop HUD scaffolds, 65/65 unit tests + 5-workspace typecheck (`f3fe84c`, `69787f5`, `#26`–`#28`) | ✅ RESOLVED |
| `1adb58a2` | Empirical Benchmark Suite & Publication Article (`5bd1b8f`, `#30`): official JFLEG test set (747 full + 50 uniform stride), 60-prompt Hostile Real-World Corpus, live Chromium MV3 CDP privacy/scaling/airplane-mode harness, 5 live proof screenshots, 5 `@2x` data charts, `benchmarks/STUDY_REPORT.md`, `docs/BENCHMARK_ARTICLE.md` | ✅ RESOLVED |
| `1adb58a2` | `v1.0.1` Core Precision, Licensing & Docs (`5eea514`, `#31`–`#33`, `#35`–`#36`): 3-branch stray-semicolon healer (`the;morning`, `it;s`), edit-distance-guarded merged-word splitter (`100%` JFLEG split precision + `Thankyou`), lexicon precedence (`CodeSwitchingShield` priority 65), MIT `LICENSE`, GitHub About + 10 topics, `docs/USER_GUIDE.md`, 5-workspace root `typecheck`, `chart-05-deep-competitor-matrix.png` | ✅ RESOLVED |
| `1adb58a2` | `v1.0.2` `aim-auditor` Remediation & Pass 2 `A−` Verdict (`dabd9af`, `#34`, `#37`–`#45`): 7/7 UTF-8 Privacy Firewall paths + removed unused `api.dictionaryapi.dev`, zero estimated chart cells + cited vendor URLs, `offlineOnly` allowing `chrome_builtin` & loopback Ollama/LM Studio, full `SMART_FIX_CONTEXT` options + cartridge filter, unconfounded Cat E voice ablation + LT Free vs. Paid disclosure + combined Tier 0+3 latency, Firefox `chrome.offscreen` guard, `.github/workflows/ci.yml`, 5-workspace `1.0.2` sync, `69/69` tests + live `v1.0.2` E2E PASS; upgraded audit grade `C+` → `A−` and opened Phase F–H roadmap (`#46`–`#55`) | ✅ RESOLVED |

---

## 1. PROJECT IDENTITY
`aim-grammar` (`v1.0.2`, MIT licensed, `aim-auditor` Pass 2 Grade **`A−`**) is a free, zero-paywall, local-first replacement for Grammarly built as a 5-workspace TypeScript monorepo (`packages/core`, `apps/extension`, `apps/vscode`, `apps/obsidian`, `apps/desktop`). It combines a 4-tier local-first stack (instant offline Harper WASM + Living Language packs + Anti-AI-Slop + Style Cartridges, Chrome Built-In Gemini Nano, built-in WebGPU/WASM neural GEC & Causal SLMs, and local Ollama / opt-in BYOK cloud AI with Voice DNA) with the AIM-Connect V4 6-theme UI, verifiable `0 B` UTF-8 Privacy Firewall, Slang/Micro-Thesaurus lenses, Slash Snippets, Dual-Mode UX (**Fast Mode** + **Tutor Mode** with Rule Graduation & Weekly Wrapped), and a reproducible empirical benchmark suite (`npm run benchmark`).

- **Repo:** `https://github.com/BrianV1981/aim-grammar` (currently `PRIVATE`; `main` at `dabd9af`, clean; `#1`–`#45` closed; `#46`–`#55` open for Phases F–H)
- **Host:** WSL2 Ubuntu on Windows 11 (`Node v22.22.0`, `npm 10.9.4`, `gh` authenticated as `BrianV1981`, `ollama` with `qwen2.5vl:3b`)
- **Built Extension Paths (`v1.0.2`):**
  - WSL Linux Chromium/Chrome: `/home/kingb/aim-grammar/apps/extension/dist`
  - Windows 11 Chrome/Brave/Edge: `C:\Users\kingb\aim-grammar-ext` (`/mnt/c/Users/kingb/aim-grammar-ext`)
  - Firefox MV3 (`about:debugging`): `/home/kingb/aim-grammar/apps/extension/dist-firefox`

### Your Knowledge Base
- `/home/kingb/aim-grammar/memory-wiki/index.md`
- `/home/kingb/aim-grammar/memory-wiki/pages/architecture.md`
- `/home/kingb/aim-grammar/memory-wiki/pages/security-and-lifecycle.md`
- `/home/kingb/aim-grammar/memory-wiki/pages/development-and-release.md`
- `/home/kingb/aim-grammar/memory-wiki/pages/benchmarks-and-audit.md`
- `/home/kingb/aim-agents/aim-auditor/artifacts/AUDIT_AIM_GRAMMAR.md`
- `/home/kingb/aim-grammar/benchmarks/STUDY_REPORT.md`
- `/home/kingb/aim-grammar/docs/BENCHMARK_ARTICLE.md`
- `/home/kingb/aim-grammar/docs/USER_GUIDE.md`

---

## 2. YOUR MISSION: EXECUTE PHASE F (`A−` → `A+`) ROADMAP (`#46`–`#49`, MASTER TRACKER `#55`)
Execute the Operator-approved phased roadmap starting with **Phase F** (`A+` Public OSS, Distribution & Precision), verifying each issue in an isolated worktree, running `aim-auditor` Pass 3 delta audit at Phase F closeout, and executing `/aim-handoff` after EVERY completed phase.

### Execution Queue (in order — Phase F: `#46`–`#49`)
#### 1️⃣ `#46` — Pre-Public Release Checklist & Green Public CI (`GRAM-007` / `GRAM-009`)
**Problem:** Two non-blocking partial audit items hold `aim-grammar` at `A−` instead of `A`: `apps/desktop/src-tauri/tauri.conf.json` is still `1.0.0` (not in `bump-version.mjs`), `HANDOFF.md`/`memory-wiki/` still contain `/home/kingb` & brain paths + 19 remote `archive-fix/*` branches exist before public flip, and `.github/workflows/ci.yml` runner (`run 52305728796`) was held by GitHub's private-repo account billing limit.
**Fix:** Add `apps/desktop/src-tauri/tauri.conf.json` to `bump-version.mjs`, confirm with Operator before flipping `PRIVATE → PUBLIC` (scrubbing host paths / pruning `archive-fix/*`), and confirm `.github/workflows/ci.yml` turns green.
**Key files:**
- `/home/kingb/aim-grammar/apps/extension/scripts/bump-version.mjs`
- `/home/kingb/aim-grammar/apps/desktop/src-tauri/tauri.conf.json`
- `/home/kingb/aim-grammar/.github/workflows/ci.yml`

#### 2️⃣ `#47` — Store & Release Packaging (CWS `.zip`, Firefox AMO `.xpi`, VS Code `.vsix`, Obsidian Bundle)
**Problem:** Unpacked developer installs cap real-world adoption; companion workspaces (`apps/vscode`, `apps/obsidian`) need reproducible production bundles + GitHub Release automation.
**Fix:** Implement `npm run package:all` producing Chrome Web Store `.zip`, Firefox AMO `.xpi`, VS Code `.vsix`, and Obsidian `main.js` + `manifest.json` + `styles.css`, plus `.github/workflows/release.yml` on `v*` tags with SHA-256 checksums.
**Key files:**
- `/home/kingb/aim-grammar/apps/extension/scripts/build.mjs`
- `/home/kingb/aim-grammar/apps/extension/scripts/build-firefox.mjs`
- `/home/kingb/aim-grammar/apps/vscode/package.json`
- `/home/kingb/aim-grammar/apps/obsidian/package.json`

#### 3️⃣ `#48` — Minimal-Edit Neural Diff Guard & Tier 0 Agreement/Article Rules
**Problem:** On JFLEG Stride 50, AIM Tier 0+3 beats LanguageTool Free API on GLEU+ (`52.73` vs `50.57`) and recall (`52.85%` vs `29.59%`), but trails on narrow Edit F₀.₅ (`47.58` vs `51.42`) because generative SLMs occasionally swap valid words (e.g. `recieve → get`).
**Fix:** Add a deterministic minimal-edit diff guard on `minimal_voice_lock` Tier 2/3 outputs rejecting synonym swaps on already-valid words, expand Tier 0 deterministic agreement/article/tense rules with TDD tests, and re-run `npm run benchmark` targeting Edit F₀.₅ `>52.0` and GLEU+ `>=53.0`.
**Key files:**
- `/home/kingb/aim-grammar/packages/core/src/diffToIssues.ts`
- `/home/kingb/aim-grammar/packages/core/src/contextRules.ts`
- `/home/kingb/aim-grammar/packages/core/src/ai.ts`

#### 4️⃣ `#49` — Rich-Text Editor Battle-Hardening Matrix
**Problem:** Real-world daily driving relies on zero caret drift and intact native `Ctrl+Z` across ProseMirror/TipTap, Lexical, Slate, multi-line `contenteditable`, and Shadow DOM composers.
**Fix:** Add an automated Playwright editor-engine test harness verifying single-fix, bulk-fix, inverse-span Undo, and scroll underline alignment across all 5 editor engines, wired into `npm run test:e2e` and CI.
**Key files:**
- `/home/kingb/aim-grammar/apps/extension/src/content/editorAdapter.ts`
- `/home/kingb/aim-grammar/apps/extension/src/content/overlay.ts`
- `/home/kingb/aim-grammar/apps/extension/scripts/e2e-smoke.py`

*(Upon Phase F completion: request `aim-auditor` Pass 3 delta audit via A-Mail targeting **`A+`**, then run `/aim-handoff` before starting Phase G `#50`–`#51`.)*

---

## 3. DETAILED ANALYSIS / BREAKDOWN
- **`packages/core` (46 tests, 13 test files):**
  - `linter.ts`: Async-mutexed `AimLinter` wrapping `harper.js@3.2.0` + `TECH_ACRONYM_SAFELIST`, 500-entry `wordCache`, `try/finally` WASM freeing, Living Language pack sync, lexicon-aware `OrthographicConsistency`/`ExpandConfiguration` suppression, `CodeSwitchingShield` priority `65`, `filterIssuesByContext()` (honoring Style Cartridge dictionaries), and `resolveOverlappingIssues()`.
  - `contextRules.ts`: 14 offline context patterns + 3-branch `detectStrayPunctuationWords()` (`comp;laints`, `it;s`, `the;morning`, skipping HTML entities) + edit-distance-guarded O(misspelled) `detectMergedWords()` (`keyboardWeightedDistance <= 1.25`, `100%` precision across 747 JFLEG sentences).
  - `lexicons.ts` & `registerShield.ts`: 5 Living Language packs (`internet_slang`, `gaming`, `dev_ai`, `finance_crypto`, `trades_ops`), offline slang glossary, and per-site Code-Switching Shield (`17/17` Pro clashes caught).
  - `dictionary.ts`, `aiSlopRules.ts`, `voiceDna.ts`, `readability.ts`: Offline WordNet-aligned Micro-Thesaurus, 20+ Anti-AI-Slop cliché detectors (`27/27`), local Voice DNA stylometrics, and Tone / 25-word Echo / Glue Index radar.
  - `snippets.ts`, `cartridges.ts`, `tutor.ts`: Local Slash Snippets (`/today`, `/sig`), ReDoS-proof `.aim-pack.json` Style Cartridges, Mistake Ledger, Spaced-Repetition Rule Graduation, and Local Weekly Writing Wrapped.
  - `diffToIssues.ts`, `ai.ts`, `storage.ts`, `types.ts`: Unicode LCS neural diff + `isDegenerateNeuralOutput()`, `AimAIClient` with `isLoopbackUrl()`/`isLocalOnlyAIProvider()` (allowing on-device `chrome_builtin` and loopback Ollama/LM Studio under `offlineOnly`), 6 validated `ColorTheme` schemes, secret-stripping `toContentScriptSettings()`, and JSON backup export/import.
- **`apps/extension` (23 tests, 7 test files + Playwright live Chromium E2E):**
  - `background/index.ts`: Privilege-checked router, `withStorageLock()`, `offlineOnly` allowing loopback/on-device while blocking WAN, full options wired into `SMART_FIX_CONTEXT`, Firefox `chrome.offscreen` guard, and `privacyLog.ts` UTF-8 logging across all 7 outbound paths (`0 B` external verified by CDP).
  - `offscreen/index.ts` & `offscreen/chromeBuiltin.ts`: FIFO-queued `@huggingface/transformers` worker + Chrome Built-In Gemini Nano adapter.
  - `content/`, `dashboard/`, `popup/`, `shared/scramble.ts`: AIM-Connect V4 2-column Settings Cockpit, 6 live themes, Shadow DOM overlays, Slang/Micro-Thesaurus lenses, Slash Snippets, Matrix scramble hover flicker, and MV3 `options_ui`.
- **Empirical Benchmark & CI (`benchmarks/`, `docs/`, `.github/workflows/ci.yml`):**
  - `benchmarks/`: Reproducible `npm run benchmark` suite (JFLEG 747 + 50 stride, 60-prompt `hostile-corpus.json`, live Chromium CDP telemetry/privacy/offline harness, 5 live proof PNGs, 5 `@2x` data charts including zero-estimate `chart-05-deep-competitor-matrix.png`, and `STUDY_REPORT.md`).
  - `docs/`: `USER_GUIDE.md` + publication-ready `BENCHMARK_ARTICLE.md` (cleared by `aim-auditor` Pass 2 `A−`).
  - `.github/workflows/ci.yml`: Full 5-workspace typecheck, 69 unit tests, Chrome+Firefox builds, and Playwright E2E workflow.
- **Companion Scaffolds (`apps/vscode`, `apps/obsidian`, `apps/desktop`):**
  - All 3 version-aligned at `1.0.2` (except `apps/desktop/src-tauri/tauri.conf.json` tracked in `#46`), sharing `@aim-grammar/core`, passing root `npm run typecheck`.

---

## 4. IMPLEMENTATION STRATEGY
1. Always branch via `./aim fix <issue_id>`, run `npm install --prefer-offline` (never blindly symlink root `node_modules` when editing `packages/core` or bumping versions, so isolated workspace resolution and `package-lock.json` stay `npm ci`-clean!), and verify with `npm ci --prefer-offline && npm run typecheck && npm test && npm run build:firefox && npm run test:e2e`.
2. After promoting to `main` with `../../aim promote`, run `npm ci --prefer-offline && npm run sync:win && npm run build:firefox` from `/home/kingb/aim-grammar` so Windows (`C:\Users\kingb\aim-grammar-ext`) and Firefox (`dist-firefox/`) mirror `main`.
3. Maintain all `aim-auditor` Pass 2 `A−` invariants: 7/7 UTF-8 privacy audit paths, zero unmeasured benchmark cells, `isLocalOnlyAIProvider` offline boundary, Firefox `chrome.offscreen` guard, and `69+` passing tests.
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
- **Private-Repo GitHub Actions Billing Limit:** `.github/workflows/ci.yml` is valid and triggers on push, but GitHub blocks private-repo hosted runners until Billing is updated or the repo is flipped `PUBLIC` (`#46`).
- **Eager Harper Warmup & ORT Threading:** Keep `typeof process === 'undefined'` around eager `getLinter()` in `background/index.ts`, keep `assets/harper.wasm`, and keep `env.backends.onnx.wasm.numThreads = 1`.

---

## 6. KEY PATHS
- `/home/kingb/aim-grammar/package.json` — Root workspace scripts (`test`, `typecheck`, `build`, `build:firefox`, `test:e2e`, `benchmark`, `sync:win`, `bump:win`)
- `/home/kingb/aim-grammar/.github/workflows/ci.yml` — GitHub Actions CI (5-workspace typecheck, 69 tests, Chrome/Firefox builds, live Chromium E2E)
- `/home/kingb/aim-grammar/LICENSE` & `/home/kingb/aim-grammar/README.md` — MIT license & v1.0.2 repo showcase
- `/home/kingb/aim-grammar/docs/USER_GUIDE.md` & `/home/kingb/aim-grammar/docs/BENCHMARK_ARTICLE.md` — Complete User Guide & publication-ready benchmark article
- `/home/kingb/aim-grammar/benchmarks/STUDY_REPORT.md` — Technical study, methodology, cited vendor URLs & raw JSON runners (`run-core-benchmarks.mjs`, `run-browser-telemetry.py`, `render-charts.py`, `hostile-corpus.json`)
- `/home/kingb/aim-grammar/packages/core/src/linter.ts` — Harper WASM engine, mutex, word cache, lexicon precedence, cartridge-aware filter
- `/home/kingb/aim-grammar/packages/core/src/contextRules.ts` — 14 context rules, 3-branch stray-semicolon healer, edit-distance-guarded merged-word splitter
- `/home/kingb/aim-grammar/packages/core/src/ai.ts` — 4-tier AI client with `isLoopbackUrl()` / `isLocalOnlyAIProvider()`
- `/home/kingb/aim-grammar/apps/extension/public/manifest.json` — MV3 manifest (`v1.0.2`, `options_ui`, unused `api.dictionaryapi.dev` removed)
- `/home/kingb/aim-grammar/apps/extension/src/background/index.ts` — Privileged router, 7/7 UTF-8 Privacy Firewall logging, `SMART_FIX_CONTEXT` full options, Firefox `chrome.offscreen` guard
- `/home/kingb/aim-grammar/apps/extension/src/shared/privacyLog.ts` — UTF-8 Privacy Firewall ring buffer
- `/home/kingb/aim-grammar/apps/extension/scripts/bump-version.mjs` — 5-workspace version bumper (add `tauri.conf.json` in `#46`)
- `/home/kingb/aim-grammar/apps/extension/scripts/e2e-smoke.py` — Automated Playwright live Chromium MV3 smoke test
- `/home/kingb/aim-agents/aim-auditor/artifacts/AUDIT_AIM_GRAMMAR.md` — Living `aim-auditor` audit (`A−` Pass 2)

---

## 7. THE FULL PICTURE / WHAT COMES AFTER
| Phase | Target | Reuses `@aim-grammar/core`? | Status |
|-------|--------|-----------------------------|--------|
| **Phase 1–2 + v0.3.0** | Chromium MV3 Extension + 3-Tier Local Neural + EGM Hardening | Yes | ✅ Shipped (`v0.3.0`) |
| **v0.3.1–v0.3.5** | AIM-Connect V4 UI Overhaul (6 themes, Sovereign Hero, Matrix scramble, `options_ui`) | Yes | ✅ Shipped (`v0.3.5`) |
| **Phases A–E (`v0.4.0`–`v1.0.0`)** | Living Language, Code-Switching, Slang/Micro-Thesaurus, Anti-AI-Slop + Voice DNA, Gemini Nano + WebGPU SLMs, Snippets, Cartridges, `0 B` Firewall, Firefox MV3, E2E, Companion Scaffolds | Yes | ✅ Shipped (`v1.0.0`) |
| **Benchmarks & Audit (`v1.0.1`–`v1.0.2`)** | Reproducible JFLEG/Hostile/CDP Suite, Study & Article, MIT `LICENSE`, `USER_GUIDE.md`, CI workflow, `aim-auditor` Pass 1 (`C+`) → Pass 2 (`A−`) | Yes | ✅ Shipped (`v1.0.2`) |
| **Phase F (`#46`–`#49`)** | **`A+`:** Pre-public flip & green CI, Store/Release Packaging (CWS/AMO/VS Code/Obsidian), Minimal-Edit Neural Diff Guard, Rich-Text Editor Matrix | Yes | 🔜 Active Next (Master `#55`) |
| **Phase G (`#50`–`#51`)** | **`S-Tier`:** Compiled Tauri v2 System-Wide Desktop Hotkey HUD + Zero-Ollama In-Browser AI Benchmarks (Gemini Nano & WebGPU SLMs) | Yes | Queued (`#55`) |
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
1. Run `cd /home/kingb/aim-grammar && git status -sb && npm run typecheck && npm test && gh issue list --state open` to confirm clean `v1.0.2` baseline (`main` @ `dabd9af`, `69/69` tests passing, 5 workspaces clean, `#46`–`#55` open).
2. Confirm with the Operator which **Phase F** ticket (`#46` Pre-public release & green CI, `#47` Store & Release Packaging, `#48` Minimal-Edit Neural Diff Guard, or `#49` Rich-Text Editor Matrix) to execute first — or execute Phase F end-to-end in order `#46 → #47 → #48 → #49` if approved.
3. For each ticket, branch via `./aim fix <id>`, install isolated worktree deps (`npm install --prefer-offline`), build with TDD tests, verify `npm ci --prefer-offline && npm run typecheck && npm test && npm run build:firefox && npm run test:e2e`, promote with `../../aim promote`, and re-sync Windows (`npm run sync:win`).
4. At the end of Phase F, dispatch `aim-auditor` via A-Mail (`amail send --from aim-grammar --to aim-auditor ... --operator-approved --wake`) for Pass 3 delta audit (targeting **`A+`**), then run **`/aim-handoff`** before beginning Phase G.
