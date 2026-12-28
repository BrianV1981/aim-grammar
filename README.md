# AIM Grammar (`v1.0.2`)

Free, MIT-licensed, local-first replacement for Grammarly — **1-click bulk typo fixer**, voice-preserving AI writing assistant, and **Grammar Tutor**. Zero paywalls, zero upsells, zero cloud keylogging (`0 B` verified external egress via Chrome DevTools Protocol).

![AIM Grammar v1.0.2 — 10-Axis Deep Competitive Breakdown](./benchmarks/assets/chart-05-deep-competitor-matrix.png)

> **Documentation:** [Complete User Guide](./docs/USER_GUIDE.md) · [Empirical Benchmark Study](./benchmarks/STUDY_REPORT.md) · [Full Benchmark Article](./docs/BENCHMARK_ARTICLE.md) · [License (MIT)](./LICENSE)

---

## Empirical Highlights (`v1.0.2` — Measured Live, Reproducible via `npm run benchmark`)

| Benchmark Track | Vanilla Harper WASM | LanguageTool Cloud (Free API, `$0/yr`) | AIM Grammar Tier 0 (WASM) | AIM Grammar Tier 0+3 (Local Ollama `qwen2.5vl:3b`) |
|---|---|---|---|---|
| **Official JFLEG Academic GLEU+ (50-sent stride)** | `49.49` | `50.57` | `48.49` (`48.55` full 747) | **`52.73`** (+2.16 vs. LT Free API) |
| **Core Median Latency / Sentence** | `3.70 ms` | `231.66 ms` | **`4.14 ms`** (56× faster than cloud) | **`187.48 ms`** combined (1.2× faster than cloud HTTP) |
| **Clean Code/CLI False Positives (10 dev prompts)** | `17 FPs` (`9/10` corrupt) | `11 FPs` (`5/10` corrupt) | **`0 FPs` (`0/10` corrupt)** | N/A (masked by Tier 0) |
| **Mixed Code + Typos Clean Pass (Fixed + 0% Corrupt)** | `0/10` (`9/10` corrupt) | `0/10` (`9/10` corrupt) | **`10/10` (`0/10` corrupt)** | N/A |
| **Living Language Slang & Code-Switching (10 prompts)** | `7` Casual FPs | `8` Casual FPs | **`0` Casual FPs · `17/17` Pro Shield** | N/A |
| **Messy Typing 1-Click Fix Rate (10 prompts)** | `70%` (`7/10`) | `60%` (`6/10`) | **`100%` (`10/10`)** | `90%` (`9/10`) |
| **Anti-AI-Slop Cliché Detection (27 clichés)** | `0/27` (`0%`) | `0/27` (`0%`) | **`27/27` (`100%`)** | N/A |
| **Unconfounded Voice Retention (10 flawed drafts)** | N/A | N/A | N/A | **`87.3%` Jaccard** (`100%` typos) vs. `83.2%` standard polish |
| **External WAN Egress (CDP Audit + 100 API calls)** | `0 B` | `10,851 B` (`100/100` upsells) | **`0 B`** (`0` canary leaks) | **`0 B`** (`127.0.0.1` loopback) |
| **Airplane-Mode Survival (`offline=true`)** | Core only | `0.0%` Cloud (Self-host JVM OK) | **`100.0%` (`5/5` core features)** | **`100.0%`** (local Ollama) |

> *Note on LanguageTool comparison:* Automated live HTTP tests used LanguageTool's official Free public API (`v6.9-SNAPSHOT`, `$0/yr`); LanguageTool Premium (`$69.90/yr`) adds extra style rules and AI paraphrasing not evaluated via the public endpoint.

![Hostile Real-World Writing Corpus Breakdown](./benchmarks/assets/chart-02-hostile-corpus.png)

![AIM-Connect V4 Cockpit & Verifiable 0 B Privacy Firewall](./benchmarks/assets/05-cockpit-privacy-firewall.png)

---

## Architecture (4-Tier Local-First Stack)
- **Tier 0 — Instant Offline Core (`packages/core`):**
  - **Harper (`harper.js`)** Rust → WebAssembly grammar & spellcheck engine running locally (5 English dialects)
  - **QWERTY + Transposition Reranker**, **Offline Context Rules**, **Stray-Semicolon Healer** (`comp;laints`, `it;s`, `the;morning`), and **Guarded Merged-Word Splitter** (`Thankyou`, `chanceof`, `doesnot`, `completlyin`)
  - **Syntax-Aware Masking** (protects fenced code blocks, inline `` `code` ``, URLs, emails, CLI flags, file paths, and `camelCase`/`snake_case` identifiers across both offline and AI passes)
  - **Living Language Packs & Code-Switching Shield:** 5 toggleable packs (`internet_slang`, `gaming`, `dev_ai`, `finance_crypto`, `trades_ops`), per-site register awareness (`casual` / `professional` / `technical`), and `Alt+Click` offline Slang Decoder lens
  - **Offline Micro-Thesaurus & Anti-AI-Slop Shield:** Double-click WordNet-aligned register-labeled synonyms, 20+ offline AI-cliché detectors, local Voice DNA stylometric fingerprinting, and Tone/Craft radar
  - **Productivity & Mastery:** Local Slash Snippets (`/today`, `/sig`), portable `.aim-pack.json` Style Cartridges, Grammar Tutor with Mistake Ledger, Spaced-Repetition Rule Graduation, and Local Weekly Writing Wrapped
- **Tier 1 — Chrome Built-In AI (`apps/extension/src/offscreen/chromeBuiltin.ts`):**
  - Auto-detects native on-device **Gemini Nano** (`Proofreader` / `Rewriter` / `LanguageModel` APIs on Chrome 138+) — works even with **Strict Offline-Only Mode** enabled
- **Tier 2 — Built-In Browser Neural Grammar & Causal SLMs (`apps/extension/src/offscreen/index.ts`):**
  - Compact seq2seq grammar models (`CoEdIT Small ~90 MB`, `T5-Base Grammar ~238 MB`, `Grammar Synthesis Small ~91 MB`) pinned to deterministic **SIMD WASM** (`q8`) with greedy decoding and warmup self-test
  - Modern WebGPU (`q4f16`, WASM `q4` fallback) causal SLMs (`SmolLM2-360M-Instruct`, `Qwen2.5-0.5B-Instruct`) unlocking 100% offline tone rewrites and sentence tutoring
  - Downloaded once from Hugging Face and cached locally (logged in the Privacy Firewall); strictly blocked when **Offline-Only** is enabled and uncached
- **Tier 3 — Local LLM or Bring-Your-Own-Key Cloud AI (`packages/core/src/ai.ts`):**
  - Connects to loopback local **Ollama** (`http://localhost:11434`) or **LM Studio** (permitted under **Offline-Only Mode**, `0 B` external WAN egress), or opt-in BYOK cloud (**OpenAI**, **OpenRouter**, **Google Gemini**, **Anthropic Claude**) with Voice-Lock + local Voice DNA constraints

## Workspaces
| Workspace | Path | Status |
|---|---|---|
| Core Engine | `packages/core` | Production (`v1.0.2`, 46 unit tests) |
| Chromium & Firefox MV3 Extension | `apps/extension` | Production (`v1.0.2`, `dist/` & `dist-firefox/`, 23 unit tests + live Playwright E2E) |
| VS Code Extension | `apps/vscode` | Typechecked scaffold (`v1.0.2`) sharing `@aim-grammar/core` |
| Obsidian Plugin | `apps/obsidian` | Typechecked scaffold (`v1.0.2`) sharing `@aim-grammar/core` |
| Tauri v2 Desktop Hotkey HUD | `apps/desktop` | Typechecked scaffold (`v1.0.2`) sharing `@aim-grammar/core` |

## Quick Start
```bash
npm install
npm run typecheck       # Typechecks all 5 workspaces
npm test                # Runs all 69 unit tests (core + extension)
npm run build           # Builds core + Chromium MV3 extension (apps/extension/dist)
npm run build:firefox   # Builds Firefox MV3 extension (apps/extension/dist-firefox)
npm run test:e2e        # Live Playwright Chromium MV3 smoke test (requires Python + Playwright)
npm run benchmark       # Reproduces full JFLEG + Hostile Corpus + CDP telemetry + 5 charts
```

### Load Unpacked in Chrome / Brave / Edge / Firefox
- **Chrome / Brave / Edge / Arc:** Open `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select `apps/extension/dist` (or on Windows 11 + WSL2, run `npm run sync:win` and load `C:\Users\<user>\aim-grammar-ext`).
- **Firefox:** Run `npm run build:firefox` → open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → select `apps/extension/dist-firefox/manifest.json` (Tier 0 Harper WASM + Tier 3 Ollama/BYOK supported; Chromium `chrome.offscreen` Tier 1/2 fails gracefully with a clear notice).
- See [docs/USER_GUIDE.md](./docs/USER_GUIDE.md) for full setup, keyboard shortcuts, Ollama/BYOK configuration, Style Cartridges, and troubleshooting.

## Honest Limitations (Where Incumbents Still Lead)
- **Non-English languages:** LanguageTool supports 30+ languages and Grammarly Pro supports 20+ languages; AIM Grammar currently focuses on English (5 dialects).
- **Mobile keyboards & native Microsoft Word:** Grammarly, LanguageTool, and ProWritingAid have mature mobile keyboards and Office/Scrivener add-ins; AIM Grammar's VS Code, Obsidian, and Tauri Desktop apps are currently typechecked scaffolds awaiting store packaging.

## License
[MIT](./LICENSE)
