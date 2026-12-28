# AIM Grammar

Free, local-first grammar checker, **1-click bulk typo fixer**, voice-preserving AI writing assistant, and **Grammar Tutor**. Zero paywalls, zero upsells, zero cloud keylogging.

## Architecture (Shared Core + Platform Adapters)
- **`packages/core` (`@aim-grammar/core`)** — Platform-agnostic TypeScript engine:
  - Offline **Harper (`harper.js`)** Rust → WebAssembly grammar & spellcheck engine
  - **Syntax-Aware Masking** (automatically skips fenced code blocks, inline `` `code` ``, URLs, emails, `@handles`, and `camelCase`/`snake_case` identifiers)
  - **One-Click Bulk Fix Engine** (`spelling` or `safe` scope, applied atomically back-to-front)
  - **Grammar Tutor & Local Mistake Ledger** (plain-English rule lessons + personalized 60-second practice drills)
  - **Unified Local + Cloud AI Client** (Ollama, LM Studio / OpenAI-compatible, Gemini, Anthropic) with **Voice-Lock Minimal Edit** and hard **Offline-Only** kill switch
- **`apps/extension` (`@aim-grammar/extension`)** — Chromium Manifest V3 extension (Chrome, Edge, Brave, Arc):
  - Shared off-thread Harper WASM service worker (low memory, bypasses host-page CSP)
  - Isolated Shadow DOM underlines, floating action bar (`Fix Typos`, `Fix All`, `Fast/Tutor` toggle, `AI ▾`), Undo + "See why" receipt toast
  - Popup + full Grammar Tutor Dashboard (60-second drills, mistake ledger, AI connection tester, personal dictionary, blocklist/allowlist site controls, JSON export)

## Quick Start
```bash
npm install
npm test
npm run build
```

### Load Unpacked in Chrome / Edge / Brave / Arc
- **WSL Linux browsers:** Open `chrome://extensions` → enable **Developer mode** → click **Load unpacked** → select `apps/extension/dist`.
- **Windows 11 browsers (from WSL):** Run `npm run sync:win` to mirror the build to `C:\Users\<user>\aim-grammar-ext`, then open `chrome://extensions` / `brave://extensions` / `edge://extensions` → enable **Developer mode** → click **Load unpacked** → select `C:\Users\<user>\aim-grammar-ext`.
- **Deactivate Grammarly:** Open `chrome://extensions/?id=kbfnbcaeplbcioakkpcpgfkobkghlhen` (or `brave://extensions/?id=kbfnbcaeplbcioakkpcpgfkobkghlhen`) and toggle it **Off**.

### Keyboard Shortcuts
- `Alt+Shift+S` — Fix all misspellings in the active field in one shot
- `Alt+Shift+F` — Fix all safe spelling + offline context grammar errors in the active field
- `Alt+Shift+A` — Run **✨ Smart Fix** (Built-In Local WebGPU/WASM Neural Grammar or Ollama/Cloud AI + offline rules)
- `Alt+Shift+M` — Toggle between **Fast Mode** ("Just Get It Done") and **Tutor Mode** ("Learn Grammar")
