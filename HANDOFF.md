# aim-grammar — Engineering Handoff

> **Updated:** 2026-12-28 18:12 EST
> **Updated by:** Antigravity (`46007edb-288e-4f9b-a808-df6b1020d5fd`)
> **Priority Mission:** **`v1.4.0` SHIPPED & `A+` CERTIFIED (Pass 11, `18/18` closed, `0` open)** — await Operator's next roadmap priority (`#52` remains **on-hold** per Operator)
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
| `8b7bcb0f` | **`v1.3.0` Pass 9 `A+` Release, `v1.3.1` In-App User Guide & Playground, & `v1.4.0` System-One Decision Layer (`afa97f6` → `2042829`, `#64`–`#66`):** Received `aim-auditor` Pass 8 (`A−`, `GRAM-014..016`), closed **`#64`** (`afa97f6`: `v1.3.0` docs sync, post-success `REWRITE_TEXT` & `FIX_ADVISORY_ISSUE`/`SMART_FIX_CONTEXT`/generative single+bulk Exam-Safe receipt integrity + `overlay.ts` `canSimplify` gate, shared `runOfflineLint()` wiring `#53` `es`/`fr`/`de` into `SMART_FIX_CONTEXT`), re-certified **`A+` (`16/16` closed, `0` open)** in Pass 9, and published **`v1.3.0`** GitHub Release (`52383319522`); shipped **`#65`** (`1b2917e`, `v1.3.1`): searchable in-app **User Guide & Docs** Settings tab + offline Quick-Try Sandbox + Popup book button, standalone zero-CDN **Interactive Browser Playground** (`docs/demo/index.html`, 6 themes, 6 scenarios), 5 live `@2x` screenshots + `docs/assets/aim-grammar-demo.gif` (`scripts/capture-showcase-media.py`), full `README.md` overhaul with Mermaid diagram & `<details>` mock walkthroughs, and `#52` 40-draft `captures-template.json` baseline (`CI` `52386248500` GREEN + 3/3 OS Desktop HUD GREEN); empirically benchmarked Liquid AI `d1-omni:600m` & `d1:3b` on local Ollama `0.40.14` `/v1/systemone` and shipped **`#66`** (`2042829`, **`v1.4.0`**): Tier 0 Do-No-Harm Shield (`0%` corruption across 40 drafts; `51.21` GLEU+ / `52.33` F₀.₅ beating LT Cloud Free on both metrics at `5.05 ms`), universal `SystemOneDecisionClient` (Local Ollama `d1:3b` `0 B` WAN + BYOK OpenRouter `cloudflare/clef-flash`/`typesafe/jev-1.14` + Custom Decisions) + Selective System-2 Escalation Router (`75.76%` S1 precision / `54.11` F₀.₅ with `0` output tokens; **`63.86` Hybrid F₀.₅** escalating only `30%` of sentences at `109.4 ms` avg and `-52%` fewer FPs!), Cockpit Settings UI, secret stripping, Privacy Firewall UTF-8 logging, Track 6 benchmark (`npm run benchmark:systemone`), refreshed `#52` `v1.4.0` baseline, **`114/114` Vitest + `6/6` Rust + live E2E + GREEN CI `52394498867`**, synced Windows & Firefox | ✅ RESOLVED |
| `46007edb` | **`v1.4.0` Pass 10 → Pass 11 `A+` Certification & GitHub Release (`aa45073`, `#67`):** Dispatched `aim-auditor` Pass 10 (`A`, `GRAM-017` MED + `GRAM-018` LOW); closed **`#67`** (`aa45073`: shallow-merged `systemOne` in `UPDATE_SETTINGS`, wired `readSystemOneForm()` + `ensureCustomOriginPermission` + `UPDATE_SETTINGS` into `btn-test-s1`, synced `docs/demo/index.html` to `v1.4.0` locked in `userGuide.test.ts` & automated in `bump-version.mjs`, set `usedAI`/`usedSystemOne` in `SMART_FIX_CONTEXT` with `System-1 AI` toast, **`115/115` Vitest + `6/6` Rust + live E2E + GREEN CI `52403278763`**); pruned `archive-fix/*` locally & on `origin`; synced Windows/Firefox/`release/`; received **`aim-auditor` Pass 11 `A+` (`18/18` `GRAM-001`..`018` closed, `0` open)**; tagged & pushed **`v1.4.0`** publishing `Release Packages` (`52404310175`, 8 store/editor bundles) + `Desktop Hotkey HUD` (`52404309918` Linux `.deb` + Windows `.exe`/`.msi`; macOS `.dmg` queued on `macos-latest` runner pool) live at `releases/tag/v1.4.0` | ✅ RESOLVED |

---

## 1. PROJECT IDENTITY
`aim-grammar` (`v1.4.0`, MIT licensed, **`PUBLIC`**, **`aim-auditor` Pass 11 `A+`**, `18/18` closed, `0` open) is a free, zero-paywall, local-first replacement for Grammarly built as a 5-workspace TypeScript + Rust monorepo (`packages/core`, `apps/extension`, `apps/vscode`, `apps/obsidian`, `apps/desktop`). It combines a 4-tier local-first stack + **System-One Calibrated Decision Router** (instant offline Harper WASM + Tier 0 Do-No-Harm Tech Shield + Gboard-grade 4-token contextual spelling reranker + 25 deterministic context/contraction/comparison/agreement rules + opt-in lazy-loaded `es`/`fr`/`de` packs + Living Language packs + Anti-AI-Slop + Offline Burstiness/Humanity Cadence Meter + Git-committed `.aim-grammar.pack.json` & 5-preset Style Cartridge Gallery + Academic Exam-Safe Lock & SHA-256 Zero-AI Proof Receipt; single-pass `0`-output-token **System-One Router** supporting Local Ollama `d1:3b` `0 B` WAN + BYOK OpenRouter `Clef`/`Jev` + Custom Decisions; Chrome Built-In Gemini Nano; Zero-Ollama `CoEdIT-Small` SIMD WASM & WebGPU/WASM Causal SLMs; and local Ollama / opt-in BYOK cloud AI with Voice DNA & `applyMinimalEditGuard`) with the AIM-Connect V4 6-theme UI, built-in **User Guide & Docs** Settings tab + standalone offline **Interactive Playground** (`docs/demo/index.html`), Stealth/Minimalist HUD + Eyeball (`👁`/`Alt+Shift+H`), verifiable `0 B` UTF-8 Privacy Firewall, compiled 3-OS Tauri v2 System-Wide Desktop Hotkey HUD (`Alt+Shift+G`), 1-click store packaging (`npm run package:all`), 5-engine Playwright rich-text matrix (`npm run test:e2e`), and 6-track reproducible empirical benchmark suite (`benchmark`, `benchmark:inbrowser`, `benchmark:systemone`).

- **Repo:** `https://github.com/BrianV1981/aim-grammar` (**`PUBLIC`**; `main` at `aa45073`, sole branch, clean; `v1.1.0`, `v1.2.0`, `v1.3.0`, **`v1.4.0`** GitHub Releases live; `#1`–`#51`, `#53`–`#54`, `#56`–`#67` closed; `#52` `on-hold` & `#55` open)
- **Host:** WSL2 Ubuntu on Windows 11 (`Node v22.22.0`, `npm 10.9.4`, `rustc 1.93.0`, `cargo 1.93.0`, `gh` authenticated as `BrianV1981`, `ollama 0.40.14` with `qwen2.5vl:3b`, `d1:3b`, `d1-omni:600m`)
- **Built Extension & Packaged Release Paths (`v1.4.0`):**
  - WSL Linux Chromium/Chrome: `apps/extension/dist`
  - Windows 11 Chrome/Brave/Edge: `C:\Users\<user>\aim-grammar-ext` (`/mnt/c/Users/<user>/aim-grammar-ext`)
  - Firefox MV3 (`about:debugging`): `apps/extension/dist-firefox`
  - Packaged Release Bundles (`npm run package:all`, gitignored): `release/aim-grammar-chrome-v1.4.0.zip`, `release/aim-grammar-firefox-v1.4.0.xpi`, `release/aim-grammar-vscode-v1.4.0.vsix`, `release/aim-grammar-obsidian-v1.4.0.zip`, `release/obsidian/`, `release/SHA256SUMS.txt`
  - Native 3-OS Desktop HUD Installers (`.github/workflows/desktop.yml` / GitHub Releases): Linux `.deb`, Windows `.exe` (NSIS) & `.msi`, macOS `.dmg`

### Your Knowledge Base
- `memory-wiki/index.md`
- `memory-wiki/pages/architecture.md`
- `memory-wiki/pages/security-and-lifecycle.md`
- `memory-wiki/pages/development-and-release.md`
- `memory-wiki/pages/benchmarks-and-audit.md`
- `../aim-agents/aim-auditor/artifacts/AUDIT_AIM_GRAMMAR.md` (external auditor workspace — Pass 11 `A+`, `18/18` closed, `0` open)
- `benchmarks/STUDY_REPORT.md`
- `benchmarks/results/system-one-results.json`
- `docs/BENCHMARK_ARTICLE.md`
- `docs/USER_GUIDE.md`
- `docs/demo/index.html`
- `docs/STORE_LISTING.md`
- `apps/desktop/README.md`

---

## 2. YOUR MISSION: `v1.4.0` SHIPPED (`A+` CERTIFIED) — NEXT ROADMAP PICK
`v1.4.0` (`aa45073`, `#65`–`#67`) is **`A+` certified** by `aim-auditor` Pass 11 (`18/18` findings closed, `0` open), **`115/115` Vitest + `6/6` Rust + live E2E + green `CI` `52403278763`**, Windows/Firefox mirrors synced, and **`v1.4.0` GitHub Release live** (`52404310175` + `52404309918`).

### Execution Queue
#### 1️⃣ Confirm macOS `.dmg` Attached & Choose Next Priority (Optional)
- Verify `gh release view v1.4.0 --json assets` shows `12/12` assets once GitHub's `macos-latest` runner finishes run `52404309918` (11/12 assets already live: Chrome `.zip`, Firefox `.xpi`, VS Code `.vsix`, Obsidian `.zip` + 3 files, `SHA256SUMS.txt`, Linux `.deb`, Windows `.exe` & `.msi`).
- Tiny cosmetic nit noted in Pass 11 (non-blocking): `README.md:228` Workspaces row says `48` vs `49` ext tests (line 238 already says `115` = `66 core + 49 ext`); bundle with next PR.

#### 2️⃣ `#52` — On Hold (Do Not Push)
**Status:** Explicitly labeled `on-hold` per Operator directive. The reproducible 40-draft protocol (`benchmarks/BLIND_HUMAN_STUDY.md`) and `v1.4.0` zero-corruption baseline (`benchmarks/blind-study/captures-template.json`) remain ready in-repo if Brian or contributors ever choose to run it later.

#### 3️⃣ Future Moat Candidates (Post-`v1.4.0`, When Operator Directs)
- **Tier 2 In-Browser ONNX System-1 (`convaiinnovations/laya` & `laya-multilingual`):** Quantize Apache-2.0 ModernBERT/mmBERT Laya (`322M–421M`, `~33 ms`, 512–1,024 tok, 100+ languages) to ONNX for Zero-Ollama single-pass in-browser System-1 decisions + 100-language coverage.
- **Incremental Paragraph-Level Linting & Desktop HUD Pre-Warm:** Cache lints per paragraph hash (`465 ms → <25 ms` on 5,000-word docs) and pre-warm Harper WASM on Desktop HUD boot (`1,050 ms → ~22 ms` first press).

---

## 3. DETAILED ANALYSIS / BREAKDOWN
- **`packages/core` (66 tests, 17 test files):**
  - `masking.ts`, `linter.ts`, `contextRules.ts`, `contextualLm.ts`, `reranker.ts`: Tier 0 Do-No-Harm Precision Shield (`#66`: ALL-CAPS acronyms, `PascalCase`, semantic versions, hotkey chords, optional hyphen/compound bulk-fix guard), 25 offline deterministic rules (incl. `wont→won't`, `alot→a lot`, `clearer then→than`, `lets + verb→let's`), 4-token Zipf/bigram/trigram contextual LM (`#57`), 3-branch stray-semicolon healer, and guarded merged-word splitter (`10/10` Do-No-Harm preserved, `51.21` GLEU+ / `52.33` F₀.₅ beating LT Cloud Free at `5.05 ms`).
  - `systemOne.ts` (`#66`): Universal `SystemOneDecisionClient` supporting Local Ollama `/v1/systemone` (`d1:3b`, `0 B` WAN, allowed in `offlineOnly`), OpenRouter Decisions API (BYOK: `cloudflare/clef-flash`, `cloudflare/clef`, `typesafe/jev-1.14`), and Custom Decisions Endpoints (BYOK), with `proposeRealWordConfusions()`, `isRiskyOrAmbiguousIssue()`, parallel `noul`/`choice` scoring (`0` output tokens), and selective System-2 escalation (`63.86` F₀.₅ with 70% fewer S2 calls).
  - `examReceipt.ts`, `multilingual.ts`, `readability.ts`, `cartridges.ts`, `diffToIssues.ts`, `ai.ts`, `storage.ts`: Exam-Safe Lock & SHA-256 receipts, opt-in `es`/`fr`/`de` packs, Burstiness/Humanity Cadence, 5 curated cartridges + JSON Schema, `applyMinimalEditGuard`, Voice DNA, and secret-stripped `toContentScriptSettings()` / `exportUserData()` (redacting both `ai.apiKey` and `systemOne.apiKey`).
- **`apps/extension` (49 tests, 14 test files + Playwright smoke & 5-engine editor matrix E2E):**
  - `background/index.ts`: Shared `runOfflineLint()` (`#53` i18n honored by both `LINT_TEXT` & `SMART_FIX_CONTEXT`), full Exam-Safe receipt integrity (`GRAM-015`: post-success `REWRITE_TEXT` + `FIX_ADVISORY_ISSUE` + AI `SMART_FIX_CONTEXT` + generative single/bulk fixes), System-One router wired into `SMART_FIX_CONTEXT`, admin-only `TEST_SYSTEM_ONE_CONNECTION`, and Privacy Firewall UTF-8 byte logging across all outbound paths.
  - `public/dashboard.html`, `src/dashboard/index.ts`, `public/popup.html`, `src/popup/index.ts`: Built-in searchable **User Guide & Docs** tab (`#tab-guide` + offline Interactive Quick-Try Sandbox + Popup book button) and **System-One Decision Router** card (`#tab-ai`).
  - `content/editorAdapter.ts`, `content/index.ts`, `content/overlay.ts`: Stealth HUD + Eyeball (`👁`/`Alt+Shift+H`), Exam-Safe `canSimplify` gate, Shadow DOM `.isConnected`, native `Ctrl+Z`, IME safety, and 5-engine Playwright E2E PASS (`v1.4.0`).
- **`apps/desktop` (Tauri v2 System-Wide Hotkey HUD — 6 Rust unit tests + 4 Vitest tests + live `e2e-hud.py`):**
  - `src-tauri/hud-core/` (`6/6` Rust tests), strict zero-WAN CSP + `capabilities/default.json`, bundled offline Harper WASM HUD (`dist/app.js`, 6 themes, Burstiness Cadence badge, local `.aim-pack.json` loader, diff/Undo, `~29 ms` warm & `0 B` WAN).
- **Packaging, CI, Showcase & Benchmarks (`scripts/`, `.github/workflows/`, `benchmarks/`, `docs/`):**
  - `docs/demo/index.html` (zero-CDN offline Interactive Browser Playground), `scripts/capture-showcase-media.py` (5 live `@2x` screenshots + `docs/assets/aim-grammar-demo.gif`), `benchmarks/run-system-one-benchmarks.mjs` (`npm run benchmark:systemone`, `benchmarks/results/system-one-results.json`), `CI` (`52394498867` GREEN), `Desktop` (3/3 OS GREEN on `v1.3.1`), `Release` (`v1.1.0`, `v1.2.0`, `v1.3.0` live), and `11/11` manifests synced at `1.4.0`.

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
- `package.json` — Root workspace scripts (`test`, `typecheck`, `build`, `build:firefox`, `package:all`, `test:e2e`, `benchmark`, `benchmark:inbrowser`, `benchmark:systemone`, `sync:win`, `bump:win`)
- `scripts/package-all.mjs` & `scripts/capture-showcase-media.py` — Pure-Node deterministic packager + live Playwright `@2x` screenshot & animated GIF generator
- `.github/workflows/ci.yml`, `.github/workflows/desktop.yml` & `.github/workflows/release.yml` — Public CI (`52403278763` GREEN on `aa45073`), 3-OS Tauri v2 Desktop HUD matrix (`52404309918`), & automated `v*` GitHub Releases (`v1.1.0`, `v1.2.0`, `v1.3.0`, **`v1.4.0`** live)
- `LICENSE`, `README.md`, `docs/USER_GUIDE.md`, `docs/demo/index.html`, `docs/BENCHMARK_ARTICLE.md`, `docs/STORE_LISTING.md`, `apps/desktop/README.md` — MIT license, v1.4.0 showcase, User Guide, Interactive Playground, Benchmark Article, 1:1 Store Listing & Desktop HUD guide
- `benchmarks/STUDY_REPORT.md`, `benchmarks/run-system-one-benchmarks.mjs`, `benchmarks/results/system-one-results.json`, `benchmarks/BLIND_HUMAN_STUDY.md`, `benchmarks/blind-study/captures-template.json` — 6-track empirical suite & `#52` 40-draft capture template
- `packages/core/src/systemOne.ts`, `masking.ts`, `contextualLm.ts`, `reranker.ts`, `diffToIssues.ts`, `contextRules.ts`, `linter.ts`, `ai.ts`, `examReceipt.ts`, `multilingual.ts` — Tier 0 Do-No-Harm Shield, System-One Decision Router, 4-token LM, `applyMinimalEditGuard`, 25 rules, Exam-Safe receipt & `es`/`fr`/`de` packs
- `apps/extension/src/background/index.ts`, `apps/extension/public/dashboard.html`, `apps/extension/src/dashboard/index.ts`, `apps/extension/src/content/overlay.ts` — MV3 router, Privacy Firewall, In-App User Guide, System-One UI & Stealth HUD
- `apps/desktop/src-tauri/` & `apps/desktop/scripts/e2e-hud.py` — Compiled 3-OS Tauri v2 Desktop Hotkey HUD (`hud-core` 6/6 Rust tests + live Chromium HUD E2E)
- `../aim-agents/aim-auditor/artifacts/AUDIT_AIM_GRAMMAR.md` — Living `aim-auditor` audit (Pass 11 **`A+`**, `18/18` closed, `0` open)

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
| **UX, Moats & Phase H (`#53`–`#54`, `#57`–`#61`, `#64`)** | Stealth HUD + Eyeball (`#61`), Gboard 4-Token Reranker (`#57`), Exam-Safe + SHA-256 Receipt (`#58`), Burstiness Cadence (`#59`), Repo Cartridges (`#60`), 5-Cartridge Gallery (`#54`), `es`/`fr`/`de` Packs (`#53`), Pass 9 **`A+`** (`16/16` closed) | Yes | ✅ Shipped (`v1.3.0` Release Live) |
| **Docs & Playground (`#65`)** | Built-in Settings User Guide & Sandbox, Offline Interactive Browser Playground, Live `@2x` Screenshots & Animated GIF, `README.md` Overhaul & `#52` Baseline Template | Yes | ✅ Shipped (`v1.3.1`) |
| **System-One Precision Leap (`#66`–`#67`)** | Tier 0 Do-No-Harm Shield (`0%` corruption, `51.21`/`52.33` beating LT Free at `5ms`), Universal System-One Router (Local Ollama `d1:3b` + BYOK OpenRouter `Clef`/`Jev`, `75.76%` S1 prec, `63.86` Hybrid F₀.₅ w/ 70% fewer S2 calls), Track 6 Benchmark, & Pass 11 **`A+`** (`18/18` closed) | Yes | ✅ Shipped (`v1.4.0` Release Live) |
| **Blind Study (`#52`)** | 40-Draft Blind Human A/B Study harness & `v1.4.0` baseline template ready in-repo | Yes | ⏸ On Hold (Operator Directive) |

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
1. Run `git status -sb && gh release view v1.4.0 --json assets --jq '.assets | length' && amail check aim-grammar` to confirm `12/12` `v1.4.0` release assets once `macos-latest` finishes run `52404309918`.
2. Ask Brian which post-`v1.4.0` roadmap item to pursue next (e.g., Tier 2 in-browser ONNX System-1 `laya`, incremental paragraph-level linting + Desktop HUD pre-warm, or store submissions).
3. Leave `#52` on hold unless Brian explicitly asks to resume interactive captures.
