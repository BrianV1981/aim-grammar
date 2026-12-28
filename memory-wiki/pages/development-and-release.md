# Build, Test & Release Workflow (`aim-grammar`)

## Commands (Run from Repository Root)
- `npm test` — Builds `@aim-grammar/core`, runs Vitest across `packages/core` (48 tests, 13 files) and `apps/extension` (34 tests, 10 files) — **82/82 tests** (including async `execFile` `package:all` ZIP/SHA-256/CJS smoke test, 11/11 manifest version sync, 1:1 `STORE_LISTING.md` parity, Desktop HUD tests, and Track 5 Zero-Ollama tests).
- `cargo test --manifest-path apps/desktop/src-tauri/hud-core/Cargo.toml` — Runs 6 pure-Rust unit tests for Desktop HUD clipboard session guard, `UndoRing`, and loopback WAN firewall (no GUI headers needed).
- `npm run typecheck` — Builds `@aim-grammar/core` declarations, runs `tsc --noEmit` across all 5 workspaces (`packages/core`, `apps/extension`, `apps/vscode`, `apps/obsidian`, `apps/desktop`).
- `npm run build` — Compiles `@aim-grammar/core` and bundles minified Chromium MV3 extension to `apps/extension/dist` (stamping version from `apps/extension/package.json` into `dist/manifest.json`).
- `npm run build:firefox` — Produces Firefox MV3 extension bundle in `apps/extension/dist-firefox/` (gitignored via `.gitignore`).
- `npm run package:all` — Pure-Node deterministic packager (`scripts/package-all.mjs`) producing `release/aim-grammar-chrome-v<ver>.zip`, `aim-grammar-firefox-v<ver>.xpi`, `aim-grammar-vscode-v<ver>.vsix`, `aim-grammar-obsidian-v<ver>.zip` + `release/obsidian/{main.js,manifest.json,styles.css}`, and `release/SHA256SUMS.txt`.
- `npm run test:e2e` — Runs Playwright live Chromium MV3 smoke test (`e2e-smoke.py`) AND the 5-engine + IME rich-text editor battle-hardening matrix (`e2e-editor-matrix.py`); `python3 apps/desktop/scripts/e2e-hud.py` runs the live Desktop HUD E2E (`0 B` WAN).
- `npm run benchmark` — Runs Tracks 1–4 (`run-core-benchmarks.mjs`, `run-browser-telemetry.py`, `render-charts.py`); `npm run benchmark:inbrowser` runs Track 5 Zero-Ollama In-Browser AI benchmarks (`run-inbrowser-ai-benchmarks.py` + `score-inbrowser-results.mjs` + `chart-06`).
- `npm run sync:win` — Builds and mirrors `apps/extension/dist` to `/mnt/c/Users/<user>/aim-grammar-ext` (`C:\Users\<user>\aim-grammar-ext`) for Windows 11 Chrome/Brave/Edge (override via `AIM_WIN_USER` or `AIM_WIN_EXT_DIR`).
- `npm run bump:win` — Auto-increments patch version across all 11 manifests (5 workspaces + extension/Obsidian manifests + Tauri `tauri.conf.json`, `Cargo.toml`, and `hud-core/Cargo.toml`), then runs `npm run sync:win` (remember to run `npm install --package-lock-only` + `cargo test` afterward so lockfiles stay synced).
- **GitHub Actions CI (`.github/workflows/ci.yml`), Desktop HUD (`.github/workflows/desktop.yml`) & Release (`.github/workflows/release.yml`):** Public repo runs `npm ci`, 5-workspace `typecheck`, `82` Vitest tests, `6` Rust `hud-core` tests, Chrome/Firefox/Desktop builds, and all 3 live Playwright E2E suites (`52368676385` GREEN); `desktop.yml` compiles 3/3 OS native Tauri v2 installers (`ubuntu-22.04` `.deb`, `windows-latest` `.exe`/`.msi`, `macos-latest` `.dmg` — `52365350671` GREEN); `release.yml` + `desktop.yml` attach all artifacts to GitHub Releases on `v*` tags.

## Browser Testing Locations (Operator Machine: WSL2 + Windows 11)
- **Windows 11 Chrome / Brave / Edge:** Load unpacked from `C:\Users\<user>\aim-grammar-ext` (avoids WSL UNC disconnects). After clicking Reload, refresh already-open tabs (`Ctrl+R`) so new content scripts attach.
- **WSL Linux Chrome / Chromium:** Load unpacked from `apps/extension/dist`.
- **Firefox (`about:debugging` → Load Temporary Add-on):** Load `manifest.json` from `apps/extension/dist-firefox/`.
- **Grammarly Extension ID:** `kbfnbcaeplbcioakkpcpgfkobkghlhen` (found in Windows Chrome Default + Profile 22, Windows Brave Default, WSL Chrome Default).

## Release History (`v0.3.1` → `v1.0.0`)
- `v0.3.1` (`170dbcc`): AIM-Connect V4 graphical overhaul & 6 live color themes.
- `v0.3.2` (`35e889f`, `#13`): Fixed `dashboard.html` tab sender privilege check, cold-start offscreen retry, Sovereign hero & Buy Me a Coffee card.
- `v0.3.3` (`40cb882`): Instant floating pill on focus/input (`<50ms`) + eager Harper WASM pre-warm.
- `v0.3.4` (`ecbdfd0`): Configurable `floatingBarPosition` (default `'bottom'`) + `q8` T5 SIMD WASM fix & degeneration self-test.
- `v0.3.5` (`fb3dbe8`, `#29`): Signature Matrix scramble hover flicker + MV3 `options_ui` Details link.
- `v0.4.0` (`a58cd0c`, `#14`–`#16`): Phase A — Living Language packs, Code-Switching Shield, `Alt+Click` Slang/Urban Dictionary Decoder Lens.
- `v0.5.0` (`f6f4e9f`, `#17`–`#19`): Phase B — Offline Micro-Thesaurus, Anti-AI-Slop Shield, Voice DNA, Local Tone & Craft Radar.
- `v0.6.0` (`6de8299`, `#20`–`#21`): Phase C — Chrome Built-In AI (Gemini Nano) & WebGPU Causal SLMs (`SmolLM2-360M`, `Qwen2.5-0.5B`).
- `v0.7.0` (`aacc584`, `#22`–`#25`): Phase D — Local Slash Snippets, `.aim-pack.json` Style Cartridges, Verifiable `0 B` Privacy Firewall, Spaced-Repetition Rule Graduation & Weekly Writing Wrapped.
- `v1.0.0` (`f3fe84c`, `69787f5`, `#26`–`#28`): Phase E — Overlay modularization, Firefox MV3 build, Playwright live Chromium E2E smoke test, plus VS Code, Obsidian & Tauri Desktop HUD scaffolds.
- `v1.0.1` (`5bd1b8f`, `5eea514`, `#30`–`#33`, `#35`–`#36`): Reproducible JFLEG + Hostile Corpus + CDP benchmark suite, 3-branch stray-semicolon healer, edit-distance-guarded merged-word splitter, lexicon precedence, MIT `LICENSE`, GitHub About/10 topics, `USER_GUIDE.md`, 5-workspace root `typecheck`, and 10-axis `chart-05-deep-competitor-matrix.png`.
- `v1.0.2` (`dabd9af`, `#34`, `#37`–`#45`): Full `aim-auditor` Pass 1 (`C+`) → Pass 2 (`A−`) remediation — 7/7 UTF-8 Privacy Firewall logging, zero unmeasured chart cells + cited vendor URLs, `offlineOnly` loopback/Gemini Nano fix, full `SMART_FIX_CONTEXT` options, unconfounded Cat E voice ablation, Firefox `chrome.offscreen` guard, `.github/workflows/ci.yml`, and 5-workspace `1.0.2` sync (`69/69` tests + live E2E).
- `v1.1.0` (`60025c6` → `7a6b8b4`, `#46`–`#49`, `#56`, GitHub Release `52326720024`): Phase F `A+` Public OSS Release — `PUBLIC` flip with `0` host-path leaks, `npm run package:all` + `release.yml` + `docs/STORE_LISTING.md`, `applyMinimalEditGuard` (`61.56` GLEU+ / `63.06` F₀.₅, `95.2%` voice Jaccard, `10/10` Cat C), 5-engine Playwright editor matrix + Shadow DOM/IME hardening (`75/75` tests), and `aim-auditor` Pass 4 `A+`.
- `v1.2.0` (`9b3cec4` → `d9c38dc`, `#50`–`#51`, `#62`–`#63`): Phase G `S-Tier` `A+` Release — Compiled 3-OS Tauri v2 Desktop Hotkey HUD (`aim-grammar-hud-core` 6/6 Rust tests + live `e2e-hud.py` `19–39ms`/`0 B` WAN + 3/3 OS GREEN `desktop.yml` `52365350671`), Track 5 Zero-Ollama In-Browser AI Benchmarks (`CoEdIT-Small` `52.61` GLEU+ / `0 B` post-cache CDP + `chart-06` + offscreen SwiftShader WebGPU & `SmolLM2` `q8` fixes), async `execFile` in `packaging.test.ts` (`82/82` Vitest PASS, GREEN CI `52368676385`), and `aim-auditor` Pass 7 **`A+` (`13/13` `GRAM-001`..`013` closed, `0` open findings)**.

## GitOps Workflow
- Never edit application code directly on `main`. Always use `./aim fix <slug>`, test inside `workspace/issue-<slug>`, commit explicit files, and promote with `../../aim promote`.
- Pure `memory-wiki/**` and `HANDOFF.md` updates are exempt and push directly to `origin/main`.
