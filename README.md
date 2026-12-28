# AIM Grammar (`v1.3.0`)

Free, MIT-licensed, local-first replacement for Grammarly — **1-click bulk typo fixer**, Gboard-grade on-device contextual spelling reranker, voice-preserving AI writing assistant, **Academic Exam-Safe Lock + SHA-256 Zero-AI Proof Receipt**, **Grammar Tutor**, **Stealth/Minimalist HUD**, and **compiled system-wide Desktop Hotkey HUD (`Alt+Shift+G`)**. Zero paywalls, zero upsells, zero cloud keylogging (`0 B` verified external egress via Chrome DevTools Protocol).

![AIM Grammar v1.3.0 — 10-Axis Deep Competitive Breakdown](./benchmarks/assets/chart-05-deep-competitor-matrix.png)

> **Documentation:** [Complete User Guide](./docs/USER_GUIDE.md) · [Empirical Benchmark Study](./benchmarks/STUDY_REPORT.md) · [Full Benchmark Article](./docs/BENCHMARK_ARTICLE.md) · [Blind Human A/B Study Protocol](./benchmarks/BLIND_HUMAN_STUDY.md) · [Store Listing & Privacy Policy](./docs/STORE_LISTING.md) · [Desktop HUD Guide](./apps/desktop/README.md) · [License (MIT)](./LICENSE)

---

## Empirical Highlights (`v1.3.0` — Measured Live, Reproducible via `npm run benchmark` & `npm run benchmark:inbrowser`)

| Benchmark Track | Vanilla Harper WASM | LanguageTool Cloud (Free API, `$0/yr`) | AIM Grammar Tier 0 (WASM) | AIM Tier 0+2 (`CoEdIT-Small`, **Zero Ollama**) | AIM Tier 0+3 (Local Ollama `qwen2.5vl:3b` + Minimal-Edit Guard) |
|---|---|---|---|---|---|
| **Official JFLEG Academic GLEU+ (50-sent stride)** | `49.49` | `50.57` | **`50.71`** (`49.26` full 747) | **`52.61`** (+2.04 vs. LT Free) | **`61.56`** (+10.99 vs. LT Free API) |
| **Official JFLEG Token Edit F₀.₅ (50-sent stride)** | `48.45` | `51.42` | `50.39` (`40.32` full 747) | `50.12` | **`63.06`** (+11.64 vs. LT Free API) |
| **Core Median Latency / Sentence** | `5.03 ms` | `221.05 ms` | **`5.20 ms`** (42× faster than cloud) | **`265.83 ms`** (`30.6 MB` heap) | **`218.19 ms`** combined (`209.07 ms` Ollama) |
| **Clean Code/CLI False Positives (10 dev prompts)** | `17 FPs` (`9/10` corrupt) | `11 FPs` (`5/10` corrupt) | **`0 FPs` (`0/10` corrupt)** | N/A (masked by Tier 0) | N/A (masked by Tier 0) |
| **Mixed Code + Typos Clean Pass (Fixed + 0% Corrupt)** | `0/10` (`9/10` corrupt) | `0/10` (`9/10` corrupt) | **`10/10` (`0/10` corrupt)** | N/A | N/A |
| **Living Language Slang & Code-Switching (10 prompts)** | `7` Casual FPs | `8` Casual FPs | **`0` Casual FPs · `17/17` Pro Shield** | N/A | N/A |
| **Messy Typing 1-Click Fix Rate (10 prompts)** | `70%` (`7/10`) | `60%` (`6/10`) | **`100%` (`10/10`)** | `90%` (`9/10`) | **`100%` (`10/10`)** |
| **Anti-AI-Slop Cliché Detection (27 clichés)** | `0/27` (`0%`) | `0/27` (`0%`) | **`27/27` (`100%`)** | N/A | N/A |
| **Unconfounded Voice Retention (10 flawed drafts)** | N/A | N/A | N/A | N/A *(grammar-only seq2seq)* | **`95.2%` Jaccard** (`100%` typos) vs. `83.2%` standard polish |
| **External WAN Egress (CDP Audit + 100 API calls)** | `0 B` | `10,851 B` (`100/100` upsells) | **`0 B`** (`0` canary leaks) | **`0 B`** *(post-cache CDP)* | **`0 B`** (`127.0.0.1` loopback) |
| **Airplane-Mode Survival (`offline=true`)** | Core only | `0.0%` Cloud (Self-host JVM OK) | **`100.0%` (`5/5` core features)** | **`100.0%`** *(cached)* | **`100.0%`** (local Ollama) |

> *Note on LanguageTool comparison:* Automated live HTTP tests used LanguageTool's official Free public API (`v6.9-SNAPSHOT`, `$0/yr`); LanguageTool Premium (`$69.90/yr`) adds extra style rules and AI paraphrasing not evaluated via the public endpoint. A reproducible 40-draft Blind Human A/B Preference Study (`#52`, [`benchmarks/BLIND_HUMAN_STUDY.md`](./benchmarks/BLIND_HUMAN_STUDY.md)) is ready for interactive human capture against licensed Grammarly Pro, LanguageTool Premium, and QuillBot Premium accounts (zero scraping, zero fabricated data).

![Track 5 — Zero-Ollama In-Browser Neural Benchmarks](./benchmarks/assets/chart-06-zero-ollama-tiers.png)

![Hostile Real-World Writing Corpus Breakdown](./benchmarks/assets/chart-02-hostile-corpus.png)

![AIM-Connect V4 Cockpit & Verifiable 0 B Privacy Firewall](./benchmarks/assets/05-cockpit-privacy-firewall.png)

---

## Architecture (4-Tier Local-First Stack)
- **Tier 0 — Instant Offline Core (`packages/core`):**
  - **Harper (`harper.js`)** Rust → WebAssembly grammar & spellcheck engine running locally (5 English dialects)
  - **Gboard-Grade On-Device Contextual Spelling Reranker (`contextualLm.ts`):** 3-tier Zipf unigram + 4-token bigram/trigram contextual LM (`~0.025 ms/call`, `0 B` WAN), dropped-double keyboard physics, exact dropped-apostrophe contraction recovery (`cant` → `can't`), and LM-based `SplitWords` vs. `SpellCheck` disambiguation
  - **21 Offline Context Rules**, **Stray-Semicolon Healer** (`comp;laints`, `it;s`, `the;morning`), and **Guarded Merged-Word Splitter** (`Thankyou`, `chanceof`, `doesnot`, `completlyin`)
  - **Opt-In Lazy-Loaded Offline Multilingual Packs (`#53`):** Spanish (`es`), French (`fr`), and German (`de`) packs shipped as lazy `assets/lang/*.json` payloads (`<1%` overhead for English-only users) with offline auto-detect and per-site pill language switcher (also honored by `Alt+Shift+A` Smart Fix)
  - **Syntax-Aware Masking** (protects fenced code blocks, inline `` `code` ``, URLs, emails, CLI flags, file paths, and `camelCase`/`snake_case` identifiers across both offline and AI passes)
  - **Living Language Packs & Code-Switching Shield:** 5 toggleable packs (`internet_slang`, `gaming`, `dev_ai`, `finance_crypto`, `trades_ops`), per-site register awareness (`casual` / `professional` / `technical`), and `Alt+Click` offline Slang Decoder lens
  - **Offline Micro-Thesaurus, Anti-AI-Slop Shield & Humanity Cadence Meter:** Double-click WordNet-aligned register-labeled synonyms, 27 offline AI-cliché detectors, local Voice DNA stylometric fingerprinting, Tone/Craft radar, and **Offline Burstiness & Humanity Cadence Meter (`#59`)** across browser overlay, Cockpit, and Desktop HUD
  - **Academic Exam-Safe Lock & Zero-AI Proof Receipt (`#58`):** 1-click Tier 0 hard-lock that blocks all generative AI endpoints (while auditing every local or cloud generative edit across `REWRITE_TEXT`, `FIX_ADVISORY_ISSUE`, and `SMART_FIX_CONTEXT`) and exports a **SHA-256 signed JSON/Markdown Human-Authorship Receipt** (`VERIFIED_ZERO_AI` vs. `GENERATIVE_EDITS_RECORDED`)
  - **Stealth / Minimalist HUD & Eyeball Quick-Hide (`#61`):** `Standard` / `Compact` / `Stealth` density modes, UI Scale (`75%–110%`), Idle Opacity (`15%–100%`), Transparent Ghost BG, Quiet Mode, Smart Compact-Form Auto-Skip (`<120px`), and instant **Eyeball (`👁` / `Alt+Shift+H`)** quick-hide toggle with corner restore pip
  - **Productivity, Mastery & Sovereign Style Cartridges (`#54`, `#60`):** Local Slash Snippets (`/today`, `/sig`), **5 curated offline `.aim-pack.json` presets** + JSON Schema (`schemas/aim-pack.schema.json`) in a 1-click Cockpit Gallery, **Git-committed `.aim-grammar.pack.json` auto-discovery** in VS Code, Obsidian & Desktop HUD, Grammar Tutor with Mistake Ledger, Spaced-Repetition Rule Graduation, and Local Weekly Writing Wrapped
- **Tier 1 — Chrome Built-In AI (`apps/extension/src/offscreen/chromeBuiltin.ts`):**
  - Auto-detects native on-device **Gemini Nano** (`Proofreader` / `Rewriter` / `LanguageModel` APIs on Chrome 138+) — works even with **Strict Offline-Only Mode** enabled
- **Tier 2 — Built-In Browser Neural Grammar & Causal SLMs (`apps/extension/src/offscreen/index.ts`):**
  - Compact seq2seq grammar models (`CoEdIT Small ~90 MB`, `T5-Base Grammar ~238 MB`, `Grammar Synthesis Small ~91 MB`) pinned to deterministic **SIMD WASM** (`q8`) with greedy decoding and warmup self-test (`52.61` GLEU+, `0 B` post-cache WAN)
  - Modern WebGPU (`q4f16`, rejecting software SwiftShader/llvmpipe adapters in favor of native SIMD WASM `q8`/`q4`) causal SLMs (`SmolLM2-360M-Instruct`, `Qwen2.5-0.5B-Instruct`) unlocking 100% offline tone rewrites and sentence tutoring
  - Downloaded once from Hugging Face and cached locally (logged in the Privacy Firewall); strictly blocked when **Offline-Only** is enabled and uncached
- **Tier 3 — Local LLM or Bring-Your-Own-Key Cloud AI (`packages/core/src/ai.ts`):**
  - Connects to loopback local **Ollama** (`http://localhost:11434`) or **LM Studio** (permitted under **Offline-Only Mode**, `0 B` external WAN egress), or opt-in BYOK cloud (**OpenAI**, **OpenRouter**, **Google Gemini**, **Anthropic Claude**) with Voice-Lock + local Voice DNA constraints and `applyMinimalEditGuard`

## Workspaces
| Workspace | Path | Status |
|---|---|---|
| Core Engine | `packages/core` | Production (`v1.3.0`, 62 unit tests) |
| Chromium & Firefox MV3 Extension | `apps/extension` | Production (`v1.3.0`, `dist/`, `dist-firefox/`, `.zip` & `.xpi` store bundles, 45 unit tests + live Playwright smoke & 5-engine editor matrix E2E) |
| VS Code Extension | `apps/vscode` | Packagable `.vsix` (`v1.3.0`, self-contained `esbuild` + `harper.js/binaryInlined` + `.aim-grammar.pack.json` auto-discovery) |
| Obsidian Plugin | `apps/obsidian` | Packagable production bundle (`v1.3.0`, `main.js` + `manifest.json` + `styles.css` + `.zip` + `.aim-grammar.pack.json` auto-discovery) |
| Tauri v2 Desktop Hotkey HUD | `apps/desktop` | Compiled native tray app (`v1.3.0`, Linux `.deb`, Windows `.exe`/`.msi`, macOS `.dmg` via `.github/workflows/desktop.yml`; 6 Rust `hud-core` unit tests + live HUD E2E `0 B` WAN) |

## Quick Start
```bash
npm install
npm run typecheck             # Typechecks all 5 workspaces
npm test                      # Runs all 107 Vitest unit tests (62 core + 45 extension/desktop)
cargo test --manifest-path apps/desktop/src-tauri/hud-core/Cargo.toml  # Runs 6 Rust HUD core tests
npm run build                 # Builds core + Chromium MV3 extension (apps/extension/dist)
npm run build:firefox         # Builds Firefox MV3 extension (apps/extension/dist-firefox)
npm run package:all           # Builds Chrome .zip, Firefox .xpi, VS Code .vsix, Obsidian bundle & SHA256SUMS.txt
npm run test:e2e              # Live Playwright Chromium MV3 smoke + 5-engine rich-text editor matrix E2E
npm run benchmark             # Reproduces Tracks 1-4 (JFLEG + Hostile Corpus + CDP telemetry + charts)
npm run benchmark:inbrowser   # Reproduces Track 5 Zero-Ollama In-Browser AI benchmarks + chart-06
```

### Load Unpacked in Chrome / Brave / Edge / Firefox
- **Chrome / Brave / Edge / Arc:** Open `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select `apps/extension/dist` (or on Windows 11 + WSL2, run `npm run sync:win` and load `C:\Users\<user>\aim-grammar-ext`).
- **Firefox:** Run `npm run build:firefox` → open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → select `apps/extension/dist-firefox/manifest.json` (Tier 0 Harper WASM + lazy `es`/`fr`/`de` packs + Tier 3 Ollama/BYOK supported; Chromium `chrome.offscreen` Tier 1/2 fails gracefully with a clear notice).
- **System-Wide Desktop Hotkey HUD:** Download native `.exe`/`.msi` (Windows), `.deb` (Linux), or `.dmg` (macOS) from GitHub Releases / `.github/workflows/desktop.yml`, or build locally via `apps/desktop/README.md`.
- See [docs/USER_GUIDE.md](./docs/USER_GUIDE.md) for full setup, keyboard shortcuts, Stealth HUD, Exam-Safe Lock, Ollama/BYOK configuration, Style Cartridges, Multilingual packs, and troubleshooting.

## Honest Limitations (Where Incumbents Still Lead)
- **Broad non-English grammar coverage:** AIM Grammar (`v1.3.0`) ships English (5 dialects) plus opt-in lazy-loaded offline **Spanish (`es`), French (`fr`), and German (`de`)** packs (`#53`) covering accents, contractions, common typos, and core grammar rules with `0 B` network egress; LanguageTool (30+ languages) and Grammarly Pro (20+ languages) still offer deeper morphology and wider language coverage.
- **Mobile keyboards & native Office add-ins:** Grammarly, LanguageTool, and ProWritingAid offer mature mobile keyboards and deep MS Word/Scrivener plugins; AIM Grammar provides cross-platform browser extensions, VS Code/Obsidian plugins, and our compiled Tauri v2 Desktop Hotkey HUD (`Alt+Shift+G`) for native desktop apps.

## License
[MIT](./LICENSE)
