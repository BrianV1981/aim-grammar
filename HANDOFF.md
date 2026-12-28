# aim-grammar — Engineering Handoff

> **Updated:** 2026-12-28 15:29 EST
> **Updated by:** Antigravity (`d15c5c3b-487b-4e4c-aed6-cfd1f1aa2297`)
> **Priority Mission:** Complete **`aim-auditor` Pass 8** delta audit remediation (if any) on `v1.3.0`, tag & publish **`v1.3.0`** GitHub Release, and execute Operator interactive capture + blind rating for **`#52`** (40-draft Blind Human A/B Study) to close master tracker **`#55`**
> **Operator:** Brian Vasquez (`@BrianV1981`)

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
| `9dcb897e` | **Phase G (`v1.2.0`, `S-Tier` `A+` Certified — `9b3cec4` → `d9c38dc`, `#50`–`#51`, `#62`–`#63`):** Published `v1.1.0` GitHub Release (`52326720024`, 8 assets) & tagged/pushed **`v1.2.0`**; shipped **`#50`** Compiled Tauri v2 System-Wide Desktop Hotkey HUD (`aim-grammar-hud-core` pure-Rust crate 6/6 tests, strict zero-WAN CSP + `capabilities/default.json`, deterministic PNG/ICO/ICNS icons, bundled offline Harper WASM HUD + 6 themes + diff/Undo, live `e2e-hud.py` `19–39ms`/`0 B` WAN, and **3/3 OS GREEN** `.github/workflows/desktop.yml` run `52365350671` producing Linux `.deb`, Windows `.exe`/`.msi`, macOS `.dmg`); shipped **`#51`** Zero-Ollama In-Browser AI Benchmarks (`CoEdIT-Small` `52.61` GLEU+ / `50.12` F₀.₅ / `265.83ms` / `30.60 MB` heap / `0 B` post-cache CDP WAN — beating LT Cloud Free with zero Ollama; honest `SmolLM2-360M`, `Qwen2.5-0.5B` & Tier 1 Gemini Nano live probe; `chart-06-zero-ollama-tiers.png`; fixed real offscreen SwiftShader WebGPU trap, `SmolLM2` `q8` WASM pin & `stripCausalPreamble()`); resolved `GRAM-011`–`013` (`#62`–`#63`: async `promisify(execFile)` in `packaging.test.ts`, `v1.2.0` docs parity, preamble regex) with `82/82` Vitest + `6/6` Rust + GREEN CI `52368676385`; re-certified **`A+` (`13/13` `GRAM-001`–`013` closed, `0` open findings)** by `aim-auditor` Pass 7; filed next-wave UX/moat issues `#57`–`#61` | ✅ RESOLVED |
| `d15c5c3b` | **UX/Core Priority + 2026 Moats + Phase H (`v1.3.0` — `8a40ef9` → `19afc68`, `#61`, `#57`–`#60`, `#53`–`#54`, `#52` harness):** Personalized Operator Name in `AGENTS.md`; shipped **`#61`** (`a857690`, `v1.2.1`) Stealth/Minimalist HUD (`Standard`/`Compact`/`Stealth`), UI Scale (`75%`–`110%`), Idle Opacity (`15%`–`100%`), Transparent Ghost BG, Quiet Mode, Smart Compact-Form Auto-Skip (`<120px`), and Eyeball (`👁` / `Alt+Shift+H`) Quick-Hide Toggle + corner restore pip (`stealthHud.test.ts` + live `e2e-smoke.py`); shipped **`#57`** (`33f42a6`, `v1.2.2`) Gboard-Grade On-Device Contextual Spelling Reranker (`contextualLm.ts` 3-tier Zipf + 4-token bigram/trigram LM `~0.025ms/call` `0 B` WAN, dropped-double `0.42` physics, exact dropped-apostrophe contraction recovery, LM-based `SplitWords` vs. `SpellCheck` disambiguation); shipped **`#58`** (`ebe1f70`) Academic Exam-Safe Lock (Tier 0 hard-lock) + SHA-256 signed JSON/Markdown Zero-AI Edit Receipt (`examReceipt.ts`); shipped **`#59`** (`2451a39`) Offline Burstiness & Humanity Cadence Meter across core/overlay/Cockpit/Desktop HUD; shipped **`#60`** (`676234d`) Git-committed `.aim-grammar.pack.json` auto-discovery in VS Code, Obsidian & Desktop HUD; shipped **`#54`** (`66f7fcc`) 5 curated ReDoS-safe `.aim-pack.json` cartridges, `schemas/aim-pack.schema.json`, and 1-click offline Cockpit Preset Gallery; shipped **`#53`** (`8bad399`) opt-in lazy-loaded offline Spanish/French/German packs (`assets/lang/*.json`, `<1%` English bundle delta) + auto-detect + pill language switcher; prepared **`#52`** (`19afc68`, `v1.3.0`) 40-draft reproducible Blind Human A/B Study harness & Wilson 95% CI scorer (kept open with zero fabricated vendor data); verified **`104/104` Vitest + `6/6` Rust + 5-workspace `typecheck` + live smoke/5-engine/Desktop HUD E2E PASS**; synced Windows & Firefox; dispatched `aim-auditor` Pass 8 delta audit via A-Mail | ✅ RESOLVED |

---

## 1. PROJECT IDENTITY
`aim-grammar` (`v1.3.0`, MIT licensed, **`PUBLIC`**, `aim-auditor` Pass 7 `A+` / Pass 8 dispatched for `v1.3.0`) is a free, zero-paywall, local-first replacement for Grammarly built as a 5-workspace TypeScript + Rust monorepo (`packages/core`, `apps/extension`, `apps/vscode`, `apps/obsidian`, `apps/desktop`). It combines a 4-tier local-first stack (instant offline Harper WASM + Gboard-grade 4-token contextual spelling reranker + 21 deterministic context/agreement/article rules + opt-in lazy-loaded `es`/`fr`/`de` packs + Living Language packs + Anti-AI-Slop + Offline Burstiness/Humanity Cadence Meter + Git-committed `.aim-grammar.pack.json` & 5-preset Style Cartridge Gallery + Academic Exam-Safe Lock & SHA-256 Zero-AI Proof Receipt, Chrome Built-In Gemini Nano, built-in Zero-Ollama `CoEdIT-Small` SIMD WASM & WebGPU/WASM Causal SLMs, and local Ollama / opt-in BYOK cloud AI with Voice DNA & `applyMinimalEditGuard`) with the AIM-Connect V4 6-theme UI, Stealth/Minimalist HUD + Eyeball (`👁`/`Alt+Shift+H`) Quick-Hide Toggle, verifiable `0 B` UTF-8 Privacy Firewall, compiled 3-OS Tauri v2 System-Wide Desktop Hotkey HUD (`Alt+Shift+G`), Slang/Micro-Thesaurus lenses, Slash Snippets, Dual-Mode UX (**Fast Mode** + **Tutor Mode**), 1-click store packaging (`npm run package:all`), a 5-engine Playwright rich-text editor matrix (`npm run test:e2e`), and a 5-track reproducible empirical benchmark suite (`npm run benchmark` + `npm run benchmark:inbrowser`).

- **Repo:** `https://github.com/BrianV1981/aim-grammar` (**`PUBLIC`**; `main` at `19afc68`, sole branch, clean; `v1.1.0` & `v1.2.0` tagged; `#1`–`#51`, `#53`–`#54`, `#56`–`#63` closed; `#52` & `#55` open)
- **Host:** WSL2 Ubuntu on Windows 11 (`Node v22.22.0`, `npm 10.9.4`, `rustc 1.93.0`, `cargo 1.93.0`, `gh` authenticated as `BrianV1981`, `ollama` with `qwen2.5vl:3b`)
- **Built Extension & Packaged Release Paths (`v1.3.0`):**
  - WSL Linux Chromium/Chrome: `apps/extension/dist`
  - Windows 11 Chrome/Brave/Edge: `C:\Users\<user>\aim-grammar-ext` (`/mnt/c/Users/<user>/aim-grammar-ext`)
  - Firefox MV3 (`about:debugging`): `apps/extension/dist-firefox`
  - Packaged Release Bundles (`npm run package:all`, gitignored): `release/aim-grammar-chrome-v1.3.0.zip`, `release/aim-grammar-firefox-v1.3.0.xpi`, `release/aim-grammar-vscode-v1.3.0.vsix`, `release/aim-grammar-obsidian-v1.3.0.zip`, `release/obsidian/`, `release/SHA256SUMS.txt`
  - Native 3-OS Desktop HUD Installers (`.github/workflows/desktop.yml` / GitHub Releases): Linux `.deb`, Windows `.exe` (NSIS) & `.msi`, macOS `.dmg`

### Your Knowledge Base
- `memory-wiki/index.md`
- `memory-wiki/pages/architecture.md`
- `memory-wiki/pages/security-and-lifecycle.md`
- `memory-wiki/pages/development-and-release.md`
- `memory-wiki/pages/benchmarks-and-audit.md`
- `../aim-agents/aim-auditor/artifacts/AUDIT_AIM_GRAMMAR.md` (external auditor workspace — Pass 7 `A+`)
- `benchmarks/STUDY_REPORT.md`
- `docs/BENCHMARK_ARTICLE.md`
- `docs/USER_GUIDE.md`
- `docs/STORE_LISTING.md`
- `apps/desktop/README.md`

---

## 2. YOUR MISSION: `aim-auditor` PASS 8 CLOSEOUT, `v1.3.0` RELEASE & `#52` BLIND HUMAN STUDY
All code/UX/moat tickets (`#61`, `#57`, `#58`, `#59`, `#60`, `#54`, `#53`) are shipped on `main` (`19afc68`, `v1.3.0`) with `104/104` Vitest + `6/6` Rust + full E2E green, and `aim-auditor` Pass 8 has been dispatched via A-Mail.

### Execution Queue
#### 1️⃣ Receive & Remediate `aim-auditor` Pass 8 Delta Audit (`v1.3.0`)
**Problem:** Pass 8 delta audit is in-flight via A-Mail for `v1.3.0` (`19afc68`). Docs (`README.md`, `docs/USER_GUIDE.md`) should also be refreshed to `v1.3.0` if flagged or before tagging `v1.3.0`.
**Fix:** Check `amail inbox aim-grammar --state active`, open tracked issues for any Pass 8 findings, remediate in worktrees, re-verify `A+`, and tag/push `v1.3.0` GitHub Release once `A+` certified and public CI is green.

#### 2️⃣ `#52` — Interactive Human Capture & Blind Rating (40-Draft Study)
**Problem:** `#52` requires interactive human capture from licensed Grammarly Pro, LanguageTool Premium, and QuillBot Premium accounts (respecting vendor ToS — zero scraping and zero fabricated numbers).
**Fix:** Coordinate with Brian to run `node benchmarks/blind-study/run-blind-study.mjs --generate-aim`, capture competitor outputs interactively into `captures-template.json`, generate `blind-sheet.json` (`--blind-pack`), score blind, run `--score` to populate Wilson 95% CIs into `benchmarks/BLIND_HUMAN_STUDY.md`, and close `#52` & master tracker `#55`.
**Key files:**
- `benchmarks/BLIND_HUMAN_STUDY.md`
- `benchmarks/blind-study/drafts.json`
- `benchmarks/blind-study/run-blind-study.mjs`

---

## 3. DETAILED ANALYSIS / BREAKDOWN
- **`packages/core` (48 tests, 13 test files):**
  - `linter.ts`: Async-mutexed `AimLinter` wrapping `harper.js@3.2.0` + `TECH_ACRONYM_SAFELIST`, expanded `SAFE_BULK_FIX_KINDS`/`SAFE_BULK_FIX_RULES`, 500-entry `wordCache`, `try/finally` WASM freeing, Living Language pack sync, lexicon-aware `OrthographicConsistency`/`ExpandConfiguration` suppression, `CodeSwitchingShield` priority `65`, `filterIssuesByContext()`, and `resolveOverlappingIssues()`.
  - `contextRules.ts`: 21 offline context/agreement/article/irregular-tense/redundant-preposition patterns + 3-branch `detectStrayPunctuationWords()` + edit-distance-guarded O(misspelled) `detectMergedWords()` (`100%` JFLEG split precision).
  - `diffToIssues.ts` & `ai.ts`: Unicode LCS neural diff + `isDegenerateNeuralOutput()` + deterministic `applyMinimalEditGuard()` (rejecting contraction churn, valid-word synonym swaps, filler insertions, and broad paraphrases while keeping spelling/agreement/article/irregular-tense fixes), wired into `AimAIClient.rewriteText(..., 'minimal_voice_lock')` and extension offscreen Tier 1/2 paths; `isLoopbackUrl()`/`isLocalOnlyAIProvider()`.
  - `lexicons.ts`, `registerShield.ts`, `dictionary.ts`, `aiSlopRules.ts`, `voiceDna.ts`, `readability.ts`, `snippets.ts`, `cartridges.ts`, `tutor.ts`, `storage.ts`, `types.ts`: All 5 Living Language packs, Code-Switching Shield (`17/17`), Micro-Thesaurus, Anti-AI-Slop (`27/27`), Voice DNA, Tone/Craft Radar, Slash Snippets, Style Cartridges, Spaced-Repetition Graduation, Weekly Wrapped, 6 live themes, and JSON backup import/export.
- **`apps/extension` (34 tests, 10 test files + Playwright smoke & 5-engine editor matrix E2E):**
  - `background/index.ts`, `offscreen/index.ts`, `offscreen/chromeBuiltin.ts`: Privilege-checked router, `withStorageLock()`, `offlineOnly` loopback/on-device allowlist, `applyMinimalEditGuard` on Tier 1/2 grammar & `minimal_voice_lock`, `isHardwareWebGpuAdapter()` rejecting software SwiftShader/llvmpipe/WARP adapters, `SmolLM2-360M` pinned to `q8` on WASM, `stripCausalPreamble()`, Firefox `chrome.offscreen` guard, 7/7 UTF-8 `privacyLog.ts` logging (`0 B` CDP verified).
  - `content/editorAdapter.ts`, `content/index.ts`, `content/overlay.ts`: Shadow DOM `.isConnected` lifecycle (zero `document.contains`), ShadowRoot `getSelection()`/`activeElement`, `<textarea>` native `Ctrl+Z` `execCommand('insertText')`, collapsed `contenteditable` caret offsets for Slash Snippets, capture-phase IME `compositionstart`/`compositionend` guards, and `e2e-editor-matrix.py` verifying ProseMirror/TipTap, Lexical, Slate, scrollable `contenteditable` (`Δ=1.0px`), Shadow DOM, and IME.
- **`apps/desktop` (Tauri v2 System-Wide Hotkey HUD — 6 Rust unit tests + 4 Vitest tests + live `e2e-hud.py`):**
  - `src-tauri/hud-core/`: Zero-dependency pure-Rust crate (`ClipboardSession` snapshot/restore guard, `is_loopback_endpoint` WAN firewall, `UndoRing`).
  - `src-tauri/src/main.rs`, `build.rs`, `capabilities/default.json`, `tauri.conf.json`, `icons/`: System tray icon + menu, `Alt+Shift+G` global hotkey, strict loopback-only CSP, deterministic PNG/ICO/ICNS icons.
  - `src/hud.ts`, `src/app.ts`, `src/index.html`, `scripts/build.mjs`, `scripts/e2e-hud.py`: Self-contained offline Harper WASM HUD (`dist/app.js`), 6 themes, red/green diff preview, non-destructive Undo, `19–39ms` warm & `0 B` WAN egress.
- **Packaging, CI & Benchmarks (`scripts/package-all.mjs`, `.github/workflows/`, `benchmarks/`, `docs/`):**
  - `scripts/package-all.mjs`: Deterministic pure-Node packager (`npm run package:all`) building Chrome `.zip`, Firefox `.xpi`, VS Code `.vsix` (`binaryInlined`), Obsidian bundle (`main.js`, `manifest.json`, `styles.css`, `.zip`), and `release/SHA256SUMS.txt` (tested via async `promisify(execFile)` in `packaging.test.ts`).
  - `.github/workflows/ci.yml` (`52368676385` GREEN), `.github/workflows/desktop.yml` (3/3 OS GREEN `52365350671`: Linux `.deb`, Windows `.exe`/`.msi`, macOS `.dmg`), `.github/workflows/release.yml` (`v1.1.0` published; `v1.2.0` tagged), and `docs/STORE_LISTING.md` (15/15 1:1 `manifest.json` permission coverage + 5/5 verified screenshots).
  - `benchmarks/`: Reproducible `v1.2.0` 5-track results (`61.56` GLEU+ / `63.06` F₀.₅ Tier 0+3; **`52.61` GLEU+ / `50.12` F₀.₅ / `265.83ms` / `30.60 MB` / `0 B` post-cache CDP** Zero-Ollama Tier 0+2 `CoEdIT-Small`; `49.26` / `40.32` Full 747 Tier 0; `95.2%` Voice Jaccard; `10/10` Cat C & F; `0 B` CDP; `100%` offline survival; 6 `@2x` charts).
- **Companion Workspaces (`apps/vscode`, `apps/obsidian`, `apps/desktop`):**
  - All 11 manifests (including `tauri.conf.json`, `Cargo.toml`, and `hud-core/Cargo.toml`) synced at `1.2.0` via `bump-version.mjs` and verified by `phaseE.test.ts`.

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
- **Vitest Synchronous Subprocess Trap:** Never use blocking `execFileSync` for >10s subprocesses inside Vitest tests (`GRAM-011`) — it freezes the Vitest worker event loop past the 60s RPC `onTaskUpdate` heartbeat! Always use async `promisify(execFile)`.
- **Software WebGPU Trap (SwiftShader/llvmpipe):** Always keep `isHardwareWebGpuAdapter()` in `offscreen/index.ts` rejecting software fallback WebGPU adapters (25× slower than native SIMD WASM), and keep `SmolLM2-360M-Instruct` pinned to `q8` on WASM (`q4` collapses instruction adherence).
- **Testing Harper `binaryInlined` in Extension Vitest:** `apps/extension` defaults to `jsdom`; add `// @vitest-environment node` to any test invoking `AimLinter({ binary: binaryInlined })`.
- **Playwright Extension E2E on Linux/WSL2:** Use Playwright's bundled Chromium with `headless=False` + `args=["--headless=new", "--load-extension=..."]`. Scope floating-bar clicks strictly to `.ag-bar .ag-btn.primary` so hidden toast `Undo` buttons (`.ag-btn.primary`) are never matched.
- **JFLEG PTB Tokenization Pitfall:** Always detokenize `test.src` and `test.ref0..3` into natural English before inference (raw PTB spacing `"society ."` unfairly penalizes real punctuation-fixing engines).
- **Public Repo Redaction Discipline:** `BrianV1981/aim-grammar` is **`PUBLIC`**. Never introduce workstation paths (`/home/<user>`, `C:\Users\<realuser>`, `.gemini`) into `HANDOFF.md`, `memory-wiki/`, or benchmark JSONs, and prune `archive-fix/*` branches after `aim promote`.
- **Shadow DOM Lifecycle (`isConnected`):** Never use `document.contains(el)` in `apps/extension/src/content/` — it returns `false` inside ShadowRoots; always use `el.isConnected`.
- **Eager Harper Warmup & ORT Threading:** Keep `typeof process === 'undefined'` around eager `getLinter()` in `background/index.ts`, keep `assets/harper.wasm`, and keep `env.backends.onnx.wasm.numThreads = 1`.

---

## 6. KEY PATHS
- `package.json` — Root workspace scripts (`test`, `typecheck`, `build`, `build:firefox`, `package:all`, `test:e2e`, `benchmark`, `benchmark:inbrowser`, `sync:win`, `bump:win`)
- `scripts/package-all.mjs` — Pure-Node deterministic packager (Chrome `.zip`, Firefox `.xpi`, VS Code `.vsix`, Obsidian bundle + `SHA256SUMS.txt`)
- `.github/workflows/ci.yml`, `.github/workflows/desktop.yml` & `.github/workflows/release.yml` — Public CI (`52368676385` GREEN), 3-OS Tauri v2 Desktop HUD matrix (`52365350671` GREEN), & automated `v*` GitHub Releases
- `LICENSE`, `README.md`, `docs/USER_GUIDE.md`, `docs/BENCHMARK_ARTICLE.md`, `docs/STORE_LISTING.md`, `apps/desktop/README.md` — MIT license, v1.2.0 showcase, User Guide, Benchmark Article, 1:1 Store Listing & Desktop HUD guide
- `benchmarks/STUDY_REPORT.md`, `benchmarks/run-inbrowser-ai-benchmarks.py`, `benchmarks/score-inbrowser-results.mjs` — v1.2.0 5-track study, raw JSON runners & 6 `@2x` charts
- `packages/core/src/reranker.ts`, `diffToIssues.ts`, `contextRules.ts`, `linter.ts`, `ai.ts` — `#57` reranker target, `applyMinimalEditGuard`, 21 deterministic context rules, Harper WASM mutex, 4-tier AI client
- `apps/extension/src/content/editorAdapter.ts`, `index.ts`, `overlay.ts`, `overlayStyles.ts` — Shadow DOM/IME-hardened rich-text editor layer (`#61` Stealth/Eyeball HUD target)
- `apps/desktop/src-tauri/` & `apps/desktop/scripts/e2e-hud.py` — Compiled 3-OS Tauri v2 Desktop Hotkey HUD (`hud-core` 6/6 Rust tests + live Chromium HUD E2E)
- `../aim-agents/aim-auditor/artifacts/AUDIT_AIM_GRAMMAR.md` — Living `aim-auditor` audit (Pass 7 **`A+`**, `0` open)

---

## 7. THE FULL PICTURE / WHAT COMES AFTER
| Phase | Target | Reuses `@aim-grammar/core`? | Status |
|-------|--------|-----------------------------|--------|
| **Phase 1–2 + v0.3.0** | Chromium MV3 Extension + 3-Tier Local Neural + EGM Hardening | Yes | ✅ Shipped (`v0.3.0`) |
| **v0.3.1–v0.3.5** | AIM-Connect V4 UI Overhaul (6 themes, Sovereign Hero, Matrix scramble, `options_ui`) | Yes | ✅ Shipped (`v0.3.5`) |
| **Phases A–E (`v0.4.0`–`v1.0.0`)** | Living Language, Code-Switching, Slang/Micro-Thesaurus, Anti-AI-Slop + Voice DNA, Gemini Nano + WebGPU SLMs, Snippets, Cartridges, `0 B` Firewall, Firefox MV3, E2E, Companion Scaffolds | Yes | ✅ Shipped (`v1.0.0`) |
| **Benchmarks & Audit (`v1.0.1`–`v1.0.2`)** | Reproducible JFLEG/Hostile/CDP Suite, Study & Article, MIT `LICENSE`, `USER_GUIDE.md`, CI workflow, `aim-auditor` Pass 1 (`C+`) → Pass 2 (`A−`) | Yes | ✅ Shipped (`v1.0.2`) |
| **Phase F (`#46`–`#49`, `#56`)** | **`A+`:** Public OSS flip, Store/Release Packaging (CWS/AMO/VS Code/Obsidian), Minimal-Edit Guard (`61.56` GLEU+ / `63.06` F₀.₅), 5-Engine Rich-Text Matrix, Pass 4 **`A+`** (`0` open) | Yes | ✅ Shipped (`v1.1.0`) |
| **Phase G (`#50`–`#51`, `#62`–`#63`)** | **`S-Tier` `A+`:** Compiled 3-OS Tauri v2 System-Wide Desktop Hotkey HUD (`.deb`/`.exe`/`.msi`/`.dmg`) + Zero-Ollama In-Browser AI Benchmarks (`CoEdIT-Small` `52.61` GLEU+, `0 B` post-cache CDP) + Pass 7 **`A+`** (`13/13` closed) | Yes | ✅ Shipped (`v1.2.0`) |
| **UX & Core Priority (`#61`, `#57`)** | Stealth/Minimalist HUD + Scale/Opacity + Quiet Mode + Eyeball Hide Toggle (`#61`); Gboard-Grade Contextual Spelling Reranker (`#57`) | Yes | ✅ Shipped (`v1.2.1`–`v1.2.2`) |
| **2026 Moats (`#58`–`#60`)** | Academic Exam-Safe Lock & SHA-256 Zero-AI Receipt (`#58`), Offline Burstiness/Humanity Cadence Meter (`#59`), Git-Committed `.aim-grammar.pack.json` (`#60`) | Yes | ✅ Shipped (`v1.3.0`) |
| **Phase H (`#53`–`#54`, `#52`)** | Curated 5-Cartridge Gallery + JSON Schema (`#54` ✅), Opt-In `es`/`fr`/`de` Lazy Offline Packs (`#53` ✅), 40-Draft Blind Human A/B Study Harness (`#52` 🔜 awaiting human capture) | Yes | 🔜 Pass 8 Audit + `#52` Human Capture |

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
1. Run `amail check aim-grammar && amail inbox aim-grammar --state active` to read `aim-auditor` Pass 8 delta verdict for `v1.3.0` (`19afc68`).
2. Run `git status -sb && npm run typecheck && npm test && cargo test --manifest-path apps/desktop/src-tauri/hud-core/Cargo.toml` to verify the clean `v1.3.0` baseline (`104/104` Vitest + `6/6` Rust passing).
3. Remediate any Pass 8 findings (plus refresh `README.md` & `docs/USER_GUIDE.md` for `v1.3.0` features), confirm green GitHub Actions CI + `A+` verdict, and tag/push `v1.3.0` Release.
4. Coordinate with Brian for interactive human capture & blind rating on **`#52`** (`benchmarks/BLIND_HUMAN_STUDY.md`), close `#52` & `#55`, and execute `/aim-handoff`.
