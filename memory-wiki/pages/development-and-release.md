# Build, Test & Release Workflow (`aim-grammar`)

## Commands (Run from `/home/kingb/aim-grammar`)
- `npm test` — Builds `@aim-grammar/core`, runs Vitest across `packages/core` (46 tests, 13 files) and `apps/extension` (23 tests, 7 files) — **69/69 tests**.
- `npm run typecheck` — Builds `@aim-grammar/core` declarations, runs `tsc --noEmit` across all 5 workspaces (`packages/core`, `apps/extension`, `apps/vscode`, `apps/obsidian`, `apps/desktop`).
- `npm run build` — Compiles `@aim-grammar/core` and bundles minified Chromium MV3 extension to `apps/extension/dist` (stamping version from `apps/extension/package.json` into `dist/manifest.json`).
- `npm run build:firefox` — Produces Firefox MV3 extension bundle in `apps/extension/dist-firefox/` (gitignored via `.gitignore`).
- `npm run test:e2e` — Runs Playwright live Chromium MV3 smoke test (`apps/extension/scripts/e2e-smoke.py`) using Playwright's bundled Chromium with `--headless=new` + `--load-extension`, verifying service worker boot, Shadow DOM pill, Harper WASM checking, bulk fix, and zero page errors.
- `npm run benchmark` — Runs the full reproducible empirical benchmark suite (`run-core-benchmarks.mjs`, `run-browser-telemetry.py`, `render-charts.py`) producing `benchmarks/results/*.json`, 5 live proof screenshots, and 5 `@2x` data charts.
- `npm run sync:win` — Builds and mirrors `apps/extension/dist` to `/mnt/c/Users/<user>/aim-grammar-ext` (`C:\Users\<user>\aim-grammar-ext`) for Windows 11 Chrome/Brave/Edge (override via `AIM_WIN_USER` or `AIM_WIN_EXT_DIR`).
- `npm run bump:win` — Auto-increments patch version across all 5 workspaces (`package.json`, `packages/core`, `apps/extension` + manifest, `apps/vscode`, `apps/obsidian` + manifest, `apps/desktop`), then runs `npm run sync:win` (remember to run `npm install --package-lock-only` afterward so `npm ci` lockfile stays synced, and add `apps/desktop/src-tauri/tauri.conf.json` in `#46`).
- **GitHub Actions CI (`.github/workflows/ci.yml`):** Runs `npm ci`, 5-workspace `typecheck`, `npm test`, `npm run build && npm run build:firefox`, and live Playwright Chromium E2E on push/PR to `main` (currently blocked on private repo by GitHub account billing limit; auto-greens on `PUBLIC` flip or billing update — tracked in `#46`).

## Browser Testing Locations (Operator Machine: WSL2 + Windows 11)
- **Windows 11 Chrome / Brave / Edge:** Load unpacked from `C:\Users\kingb\aim-grammar-ext` (avoids WSL UNC disconnects). After clicking Reload, refresh already-open tabs (`Ctrl+R`) so new content scripts attach.
- **WSL Linux Chrome / Chromium:** Load unpacked from `/home/kingb/aim-grammar/apps/extension/dist`.
- **Firefox (`about:debugging` → Load Temporary Add-on):** Load `manifest.json` from `/home/kingb/aim-grammar/apps/extension/dist-firefox/`.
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

## GitOps Workflow
- Never edit application code directly on `main`. Always use `./aim fix <slug>`, test inside `workspace/issue-<slug>`, commit explicit files, and promote with `../../aim promote`.
- Pure `memory-wiki/**` and `HANDOFF.md` updates are exempt and push directly to `origin/main`.
