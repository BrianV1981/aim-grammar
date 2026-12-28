# AIM Grammar

Free, local-first grammar checker, **1-click bulk typo fixer**, voice-preserving AI writing assistant, and **Grammar Tutor**. Zero paywalls, zero upsells, zero cloud keylogging.

## Prerequisites
- **Node.js 20+** and **npm 10+** (no Rust/Cargo required—precompiled Harper WebAssembly is installed via npm)
- Chromium-based browser (**Chrome**, **Edge**, **Brave**, or **Arc**)

## Architecture (3-Tier Local-First Stack)
- **Tier 1 — Instant Offline Core (`packages/core`):**
  - **Harper (`harper.js`)** Rust → WebAssembly grammar & spellcheck engine running in the extension background service worker
  - **QWERTY + Transposition Reranker** and **Offline Context Rules** (catches real-word slips like `its works`, `Im wondering`, `comp;laints`, `completlyin`)
  - **Syntax-Aware Masking** (skips fenced code blocks, inline `` `code` ``, URLs, emails, `@handles`, file paths, and `camelCase`/`snake_case` identifiers across both offline and AI passes)
  - **Grammar Tutor, Mistake Ledger & Practice Drills** + **Offline Flesch-Kincaid Readability Stats**
- **Tier 2 — Built-In Browser Neural Grammar (`apps/extension/src/offscreen/`):**
  - Optional quantized ONNX grammar models (`CoEdIT Small ~90 MB`, `T5-Base Grammar ~238 MB`, `Grammar Synthesis Small ~91 MB`) running locally via `@huggingface/transformers` on **WebGPU** (with SIMD WASM fallback) inside an idle-reaped MV3 Offscreen Document
  - Downloaded once from Hugging Face and cached in browser storage; blocked strictly when **Offline-Only** is enabled and uncached
- **Tier 3 — Local LLM or Bring-Your-Own-Key Cloud AI (`packages/core/src/ai.ts`):**
  - Connects to **Ollama** (`http://localhost:11434`), **LM Studio / vLLM / OpenRouter / OpenAI**, **Google Gemini** (`x-goog-api-key` header), or **Anthropic Claude** for tone rewrites (`Minimal Fix`, `Concise`, `Direct`, `Professional`, `Casual`) and sentence-specific AI tutoring

## Quick Start
```bash
npm install
npm test
npm run build
```

### Load Unpacked in Chrome / Edge / Brave / Arc
- **macOS / Native Linux / Native Windows:** Open `chrome://extensions` (or `brave://extensions` / `edge://extensions`) → enable **Developer mode** → click **Load unpacked** → select `apps/extension/dist`.
- **Windows 11 browser from WSL2:** Run `npm run sync:win` (set `AIM_WIN_USER=<windows-user>` if your Windows username differs from WSL) to mirror the build to `C:\Users\<user>\aim-grammar-ext`, then load unpacked from that folder.
- **Note on existing Grammarly installations:** If Grammarly is installed, disable it at `chrome://extensions/?id=kbfnbcaeplbcioakkpcpgfkobkghlhen` so both overlays do not overlap on the same text fields.

### Post-Install Configuration
1. Click the **AIM Grammar** toolbar icon (or click **`⚙`** on the floating bar next to any text box) to open the **Dashboard**.
2. In **🤖 Local & Cloud AI**:
   - **Zero-API-Key Local Neural:** Select **Built-In Browser Neural Grammar** → click **Download & Cache Model** (one-time ~90 MB download for CoEdIT Small).
   - **Local Ollama:** Start Ollama with `OLLAMA_ORIGINS="chrome-extension://*" ollama serve`, select **Ollama**, enter your model (e.g., `llama3.2`), and click **Test Engine**.
   - **Cloud BYOK:** Select **Gemini**, **Anthropic**, or **OpenAI-Compatible**, paste your API key (stored locally, never sent to webpage scripts), and click **Test Engine**.

### Keyboard Shortcuts
- `Alt+Shift+S` — Fix all misspellings in the active text field
- `Alt+Shift+F` — Fix all safe spelling + offline context grammar errors
- `Alt+Shift+A` — Run **✨ Smart Fix** (context-aware neural/AI + offline rules; targets selection when text is highlighted)
- `Alt+Shift+M` — Toggle between **Fast Mode** (hover-to-fix) and **Tutor Mode** (grammar lessons)
