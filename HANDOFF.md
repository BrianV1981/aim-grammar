# aim-grammar — Engineering Handoff

> **Updated:** 2026-12-28 07:10 EST
> **Updated by:** Antigravity (`e60ef046-31ce-4d5b-8bea-cd0994863be1`)
> **Priority Mission:** Operator live daily-driving verification of `v1.0.0` (Windows Chrome/Brave + Firefox `dist-firefox/`) and packaging/release hardening (Chrome Web Store / Firefox AMO, VS Code `.vsix`, Obsidian plugin release, and Tauri Desktop native build) per Operator direction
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

---

## 1. PROJECT IDENTITY
`aim-grammar` (`v1.0.0`) is a free, zero-paywall, local-first replacement for Grammarly built as a 5-workspace TypeScript monorepo (`packages/core`, `apps/extension`, `apps/vscode`, `apps/obsidian`, `apps/desktop`). It combines a 4-tier local-first stack (instant offline Harper WASM + Living Language packs + Anti-AI-Slop + Style Cartridges, Chrome Built-In Gemini Nano, built-in WebGPU/WASM neural GEC & Causal SLMs, and Ollama/BYOK cloud AI with Voice DNA) with the AIM-Connect V4 6-theme UI, verifiable `0 B` Privacy Firewall, Slang/Micro-Thesaurus lenses, Slash Snippets, and Dual-Mode UX (**Fast Mode** + **Tutor Mode** with Rule Graduation & Weekly Wrapped).

- **Repo:** `https://github.com/BrianV1981/aim-grammar` (`main` at `69787f5`, clean, 0 open issues — `#1`–`#29` all closed)
- **Host:** WSL2 Ubuntu on Windows 11 (`Node v22.22.0`, `npm 10.9.4`, `gh` authenticated as `BrianV1981`)
- **Built Extension Paths (`v1.0.0`):**
  - WSL Linux Chromium/Chrome: `/home/kingb/aim-grammar/apps/extension/dist`
  - Windows 11 Chrome/Brave/Edge: `C:\Users\kingb\aim-grammar-ext` (`/mnt/c/Users/kingb/aim-grammar-ext`)
  - Firefox MV3 (`about:debugging`): `/home/kingb/aim-grammar/apps/extension/dist-firefox`

### Your Knowledge Base
- `/home/kingb/aim-grammar/memory-wiki/index.md`
- `/home/kingb/aim-grammar/memory-wiki/pages/architecture.md`
- `/home/kingb/aim-grammar/memory-wiki/pages/security-and-lifecycle.md`
- `/home/kingb/aim-grammar/memory-wiki/pages/development-and-release.md`
- `/home/kingb/.gemini/antigravity-cli/brain/e60ef046-31ce-4d5b-8bea-cd0994863be1/MOAT_STRATEGY_AIM_GRAMMAR.md`
- `/home/kingb/.gemini/antigravity-cli/brain/e60ef046-31ce-4d5b-8bea-cd0994863be1/PHASED_IMPLEMENTATION_PLAN.md`
- `/home/kingb/.gemini/antigravity-cli/brain/723e1f7e-612b-4c7a-8ed6-c363953d0f86/EGM_END_TO_END_AUDIT_AIM_GRAMMAR.md`

---

## 2. YOUR MISSION: LIVE `v1.0.0` VERIFICATION, POLISH & DISTRIBUTION PACKAGING
Wait for the Operator's live test feedback on `v1.0.0` in Windows Chrome/Brave (already synced to `C:\Users\kingb\aim-grammar-ext`) and Firefox (`dist-firefox/`), fix any live-site quirks, and then execute whichever shipping/packaging track the Operator selects.

### Execution Queue (in order)
#### 1️⃣ Live Daily-Driving Verification of `v1.0.0` (Operator-Driven)
**Problem:** `v1.0.0` passed 65/65 unit tests + live Playwright Chromium E2E (`npm run test:e2e`), but real-world interactions across Gmail, X, Reddit, Slack, Notion, and `aim-connect` — specifically `Alt+Click` Slang Decoder, double-click Micro-Thesaurus, `/today` Slash Snippets, `SmolLM2`/`Qwen2.5` WebGPU Causal SLMs, and Code-Switching Shield — should be validated by the Operator after clicking Reload.
**Fix:** Track any reported UI/editor/model edge cases in a GitHub issue, fix inside `./aim fix <slug>`, verify with `npm run typecheck && npm test && npm run test:e2e && npm run bump:win`, promote with `../../aim promote`, and re-sync Windows with `npm run sync:win`.
**Key files:**
- `/home/kingb/aim-grammar/apps/extension/src/content/overlay.ts`
- `/home/kingb/aim-grammar/apps/extension/src/content/editorAdapter.ts`
- `/home/kingb/aim-grammar/apps/extension/src/offscreen/index.ts`

#### 2️⃣ Browser Store & Companion Build Packaging (Per Operator Priority)
**Problem:** Chromium (`dist/`) and Firefox (`dist-firefox/`) build cleanly, and `apps/vscode`, `apps/obsidian`, and `apps/desktop` are typechecked scaffolds, but none have store release zips (`.zip` / `.xpi` / `.vsix` / Obsidian `main.js` bundle / compiled Tauri binary + Cargo workspace) yet.
**Fix:** Confirm which release artifact(s) the Operator wants packaged first:
- Chrome Web Store & Firefox AMO release `.zip` + store listing assets/icons
- VS Code `.vsix` build + Marketplace packaging (`apps/vscode`)
- Obsidian `esbuild` bundle (`main.js` + `manifest.json`, `apps/obsidian`)
- Tauri v2 Rust `src-tauri/` initialization + native tray/hotkey binary (`apps/desktop`)
**Key files:**
- `/home/kingb/aim-grammar/apps/extension/scripts/build.mjs`
- `/home/kingb/aim-grammar/apps/extension/scripts/build-firefox.mjs`
- `/home/kingb/aim-grammar/apps/vscode/src/extension.ts`
- `/home/kingb/aim-grammar/apps/obsidian/src/main.ts`
- `/home/kingb/aim-grammar/apps/desktop/src/hud.ts`

#### 3️⃣ Optional Deepening of Companion & Dictionary Data
**Problem:** Offline slang (`lexicons.ts`), Micro-Thesaurus (`dictionary.ts`), and Style Cartridges (`cartridges.ts`) currently ship curated zero-bloat seed sets; the Operator may want larger curated wordlists, community `.aim-pack.json` presets, or Chrome Web Store telemetry-free release automation (GitHub Actions CI).
**Fix:** Expand only on Operator confirmation (respecting YOLO Restraint).
**Key files:**
- `/home/kingb/aim-grammar/packages/core/src/lexicons.ts`
- `/home/kingb/aim-grammar/packages/core/src/dictionary.ts`
- `/home/kingb/aim-grammar/packages/core/src/cartridges.ts`

---

## 3. DETAILED ANALYSIS / BREAKDOWN
- **`packages/core` (43 tests, 13 test files):**
  - `linter.ts`: Async-mutexed `AimLinter` wrapping `harper.js@3.2.0` + `TECH_ACRONYM_SAFELIST`, 500-entry `wordCache`, `try/finally` WASM freeing, Living Language pack sync, `filterIssuesByContext()`, and `resolveOverlappingIssues()`.
  - `contextRules.ts`: 14 offline context patterns + `detectStrayPunctuationWords()` + O(misspelled) `detectMergedWords()`.
  - `lexicons.ts` & `registerShield.ts`: 5 Living Language packs (`internet_slang`, `gaming`, `dev_ai`, `finance_crypto`, `trades_ops`), offline slang glossary, and per-site Code-Switching Shield (`professional`/`casual`/`technical`).
  - `dictionary.ts`, `aiSlopRules.ts`, `voiceDna.ts`, `readability.ts`: Offline WordNet-aligned Micro-Thesaurus, 20+ Anti-AI-Slop cliché detectors, local Voice DNA stylometrics, and Tone / 25-word Echo / Glue Index radar.
  - `snippets.ts`, `cartridges.ts`, `tutor.ts`: Local Slash Snippets (`/today`, `/sig`, `{{date}}`/`{{iso_date}}`/`{{time}}`/`{{domain}}`), ReDoS-proof `.aim-pack.json` Style Cartridges, Mistake Ledger, Spaced-Repetition Rule Graduation (5-drill streak or 14 quiet days), and Local Weekly Writing Wrapped.
  - `diffToIssues.ts`, `ai.ts`, `storage.ts`, `types.ts`: Unicode LCS neural diff + `isDegenerateNeuralOutput()`, `AimAIClient` (Ollama, OpenAI-compat, Gemini, Anthropic, `chrome_builtin`, `local_browser`), 6 validated `ColorTheme` schemes, `floatingBarPosition`, secret-stripping `toContentScriptSettings()`, and JSON backup export/import.
- **`apps/extension` (22 tests, 7 test files + Playwright live Chromium E2E):**
  - `background/index.ts`: Privilege-checked router (`isPrivilegedExtensionSender()` authorizes `chrome-extension://<id>/` tabs while rejecting web tabs & foreign extensions), `withStorageLock()`, strict `offlineOnly` enforcement across `local_browser`, `chrome_builtin`, and `liveSlangLookup`, eager Harper warmup (`typeof process === 'undefined'`), 4-attempt offscreen cold-start retry, 4-minute idle reaping, and `privacyLog.ts` `0 B` firewall ledger.
  - `offscreen/index.ts` & `offscreen/chromeBuiltin.ts`: FIFO-queued `@huggingface/transformers` worker (`q8` T5 models pinned to SIMD `wasm` with greedy decoding + repetition penalties + warmup self-test; causal `SmolLM2-360M` / `Qwen2.5-0.5B` on WebGPU `q4f16` with WASM `q4` fallback) + Chrome Built-In Gemini Nano adapter.
  - `content/`: `editorAdapter.ts`, `overlay.ts`, `overlayStyles.ts`, `overlayPosition.ts` (instant `<50ms` floating pill, configurable `'bottom' | 'above' | 'auto'` anchor, 6 live themes, double-click Micro-Thesaurus, `Alt+Click` Slang Decoder, Space/Tab Slash Snippets, Shadow DOM `composedPath()`, non-destructive Undo).
  - `dashboard/` & `popup/` & `shared/scramble.ts`: AIM-Connect V4 2-column Settings Cockpit, live keyword search + flash highlight, Sovereign Hero + Buy Me a Coffee support card, signature Matrix scramble hover flicker, live Privacy Firewall badge, and MV3 `options_ui`.
  - `scripts/build-firefox.mjs` & `scripts/e2e-smoke.py`: Firefox MV3 build (`dist-firefox/`, gitignored) and automated Playwright Chromium smoke suite.
- **Companion Scaffolds (`apps/vscode`, `apps/obsidian`, `apps/desktop`):**
  - All 3 share `@aim-grammar/core` and pass `tsc --noEmit` + `packages/core/tests/phaseE.test.ts` coverage (`maskObsidian.ts`, `AimGrammarObsidianEngine`, `DesktopHudController`).

---

## 4. IMPLEMENTATION STRATEGY
1. Always branch via `./aim fix <slug>` and run `npm run typecheck && npm test && npm run test:e2e && npm run bump:win` inside the worktree before promoting with `../../aim promote`.
2. After promoting to `main`, run `npm run sync:win` (and `npm run build:firefox` if extension code changed) from `/home/kingb/aim-grammar` so `C:\Users\kingb\aim-grammar-ext` and `dist-firefox/` immediately mirror `main`.
3. Maintain all security, privacy, and neural invariants verified by `apps/extension/tests/` and `packages/core/tests/` — never leak `apiKey`/`baseUrl`/`ledger` to content scripts, never weaken `offlineOnly`, and never regress `q8` T5 back to WebGPU.

---

## 5. THE CRITICAL TRAPS & WARNINGS
> **⚠️ EPISTEMIC / OPERATIONAL WARNINGS**
- **Never edit Chrome/Brave `Secure Preferences` on disk:** Chromium HMAC-signs extension state; external edits corrupt or reset profiles. Always instruct the Operator to reload inside `chrome://extensions` or `brave://extensions`, and remind them to refresh open tabs (`Ctrl+R`) once after reloading so new content scripts attach.
- **Chrome MV3 `dashboard.html` populates `sender.tab`:** Never reject `if (sender.tab)` blindly in `isPrivilegedExtensionSender()`; authorize by verifying `sender.id === chrome.runtime.id` AND `sender.url.startsWith(extensionOrigin)` (`#13`).
- **ONNX Runtime WebGPU INT8 T5 Collapse:** Quantized `q8` T5 merged decoders (`CoEdIT Small`, `T5-Base`, `Grammar Synthesis`) collapse into `"this this this..."` on Windows Dawn/D3D12 WebGPU EP. Keep them pinned to `device: 'wasm'` with `num_beams: 1`, `repetition_penalty: 1.15`, `no_repeat_ngram_size: 3`, and the mandatory warmup self-test. Use WebGPU `q4f16` only for causal SLMs (`SmolLM2-360M`, `Qwen2.5-0.5B`) with automatic WASM fallback.
- **Playwright Extension E2E on Linux/WSL2:** Branded Chrome 137+ disables `--load-extension`. Always use Playwright's bundled Chromium with `headless=False` + `args=["--headless=new", "--load-extension=..."]` (as in `apps/extension/scripts/e2e-smoke.py`).
- **Eager Harper Warmup in Node Vitest:** Keep `typeof process === 'undefined'` guard around eager `getLinter()` calls in `background/index.ts` so Vitest does not throw `TypeError: fetch failed` on `chrome-extension://` URLs.
- **Harper `harper.wasm` rename trick & ORT single-thread constraint:** Keep the copied WASM named `assets/harper.wasm` and `env.backends.onnx.wasm.numThreads = 1` in `offscreen/index.ts`.
- **WSL2 Windows Interop & Version Bumps:** Avoid blocking on Windows `.exe` calls; use `npm run bump:win` on every visible extension change so the Operator sees the version tick up in `chrome://extensions`.

---

## 6. KEY PATHS
- `/home/kingb/aim-grammar/package.json` — Root workspace scripts (`test`, `typecheck`, `build`, `build:firefox`, `test:e2e`, `sync:win`, `bump:win`)
- `/home/kingb/aim-grammar/packages/core/src/linter.ts` — Harper WASM engine, mutex, word cache, Living Language sync, overlap resolver
- `/home/kingb/aim-grammar/packages/core/src/lexicons.ts` — 5 Living Language packs & offline slang glossary
- `/home/kingb/aim-grammar/packages/core/src/registerShield.ts` — Per-site Code-Switching Shield
- `/home/kingb/aim-grammar/packages/core/src/dictionary.ts` — Offline WordNet-aligned Micro-Thesaurus
- `/home/kingb/aim-grammar/packages/core/src/aiSlopRules.ts` — Anti-AI-Slop cliché detector
- `/home/kingb/aim-grammar/packages/core/src/voiceDna.ts` — Local Voice DNA stylometrics
- `/home/kingb/aim-grammar/packages/core/src/snippets.ts` — Local Slash Snippets engine
- `/home/kingb/aim-grammar/packages/core/src/cartridges.ts` — Portable `.aim-pack.json` Style Cartridges
- `/home/kingb/aim-grammar/packages/core/src/ai.ts` — 4-tier AI client (`chrome_builtin`, `local_browser`, Ollama, OpenAI, Gemini, Anthropic)
- `/home/kingb/aim-grammar/apps/extension/public/manifest.json` — MV3 manifest (`v1.0.0`, `options_ui`)
- `/home/kingb/aim-grammar/apps/extension/src/background/index.ts` — Privileged message router, Privacy Firewall, offscreen lifecycle
- `/home/kingb/aim-grammar/apps/extension/src/offscreen/index.ts` — SIMD WASM T5 GEC + WebGPU Causal SLMs (`SmolLM2`/`Qwen2.5`) + `chromeBuiltin.ts`
- `/home/kingb/aim-grammar/apps/extension/src/content/overlay.ts` — Shadow DOM UI (`overlayStyles.ts`, `overlayPosition.ts`, `editorAdapter.ts`)
- `/home/kingb/aim-grammar/apps/extension/src/shared/scramble.ts` — Signature AIM-Connect Matrix scramble hover flicker
- `/home/kingb/aim-grammar/apps/extension/scripts/e2e-smoke.py` — Automated Playwright live Chromium MV3 smoke test
- `/home/kingb/aim-grammar/apps/vscode/`, `/home/kingb/aim-grammar/apps/obsidian/`, `/home/kingb/aim-grammar/apps/desktop/` — Phase E companion scaffolds

---

## 7. THE FULL PICTURE / WHAT COMES AFTER
| Phase | Target | Reuses `@aim-grammar/core`? | Status |
|-------|--------|-----------------------------|--------|
| **Phase 1–2 + v0.3.0** | Chromium MV3 Extension + 3-Tier Local Neural + EGM Hardening | Yes | ✅ Shipped (`v0.3.0`) |
| **v0.3.1–v0.3.5** | AIM-Connect V4 UI Overhaul (6 themes, Sovereign Hero, Buy Me a Coffee, Matrix scramble), `#13` fix, instant pill, bottom anchor, SIMD WASM neural fix, `options_ui` | Yes | ✅ Shipped (`v0.3.5`) |
| **Phases A–D (v0.4.0–v0.7.0)** | Living Language, Code-Switching, Slang Lens, Micro-Thesaurus, Anti-AI-Slop + Voice DNA, Tone Radar, Gemini Nano + WebGPU Causal SLMs, Slash Snippets, Style Cartridges, `0 B` Privacy Firewall, Rule Graduation + Weekly Wrapped | Yes | ✅ Shipped (`v0.7.0`) |
| **Phase E (v1.0.0)** | Overlay modularization, Firefox MV3 (`dist-firefox/`), Playwright live Chromium E2E, VS Code / Obsidian / Tauri Desktop HUD scaffolds | Yes (100% shared) | ✅ Shipped (`v1.0.0`) |
| **Next (Post-1.0)** | Store packaging (Chrome Web Store `.zip`, Firefox AMO `.xpi`, VS Code `.vsix`, Obsidian plugin release, Tauri Rust binary build) & CI/CD | Yes | Pending Operator go-ahead |

---

## 8. OPERATOR PREFERENCES
- **Zero paywalls, zero nagging, zero censorship:** Never gate explanations or bulk fixes; keep privacy, `0 B` verifiable firewall, and offline guarantees airtight.
- **AIM-Connect V4 Visual Identity:** Maintain the 6 live color schemes, Sovereign Hero (`"Own your stack. Don't rent a seat."`), Buy Me a Coffee support card, `ⓘ` info bubbles on every setting, and signature Matrix scramble hover flicker.
- **Dual-Mode UX:** Must work equally well as a frictionless "just get it done" 1-click bulk fixer AND as a Grammar Tutor with Rule Graduation and Weekly Wrapped.
- **Visible Version Bumps:** Always increment version (`npm run bump:win`) when shipping extension changes so reloads are immediately obvious in `chrome://extensions`.
- **Voice Summary (`🔊`):** End every reply with a plain conversational English `🔊` summary block per `AGENTS.md`.
- **YOLO Restraint:** Do not make unprompted file edits on Inquiries; ask before implementing new scope.

---

## 9. IMMEDIATE NEXT STEPS
1. Run `cd /home/kingb/aim-grammar && git status -sb && npm test && npm run typecheck` to confirm clean `v1.0.0` baseline (`main`, `65/65` tests passing, 5 workspaces clean).
2. Ask the Operator how `v1.0.0` performed live after reloading `C:\Users\kingb\aim-grammar-ext` (especially the new Slang `Alt+Click` Lens, double-click Micro-Thesaurus, `/today` Slash Snippets, Matrix scramble hover effects, `SmolLM2`/`Qwen2.5` local SLMs, and `0 B` Privacy Firewall badge).
3. If the Operator reports any live-site quirks, open a tracked GitHub issue, fix in a worktree (`./aim fix <slug>`), verify with `npm run typecheck && npm test && npm run test:e2e && npm run bump:win`, and promote with `../../aim promote`.
4. Otherwise, confirm which post-1.0 packaging/distribution target (`Chrome Web Store / Firefox AMO`, `VS Code .vsix`, `Obsidian plugin bundle`, or `Tauri Desktop native build`) the Operator wants to ship next.
