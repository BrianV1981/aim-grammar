# AIM Grammar (`v1.8.0`)

> **Own your stack. Don't rent a seat.**
> Free, Apache-2.0 licensed, **Zero-Daemon-by-default**, 100% local-first replacement for Grammarly — runs completely in-browser out of the box (Tier 0 Harper WASM with **30,000-word + 50,000-bigram quantized offline LM**, **Wheel-of-Fortune multi-pass iterative spelling deduction**, **Proper-Noun Do-No-Harm Shield**, **mobile SMS precision fixes**, & **29× faster incremental paragraph linting** + Tier 1 Chrome Gemini Nano + Tier 2 `CoEdIT-Small` / `T5-Base` WASM, `0 B` post-cache WAN) with optional **Ollama-free local `llama.cpp` (`llama-server :8080/v1`) & LM Studio (`:1234/v1`)**, **1-Token `logprobs` & `d1:3b` System-One Decision Router** (live pause-checking + **staged Wheel-of-Fortune Smart Fix**, **`65.22` Live Hybrid F₀.₅**, `-55.8%` fewer false positives), **Academic Exam-Safe Lock + SHA-256 Zero-AI Proof Receipt**, **Offline Humanity Cadence Meter**, **Stealth/Minimalist HUD**, **In-App Settings User Guide**, and **compiled 3-OS Desktop Hotkey HUD (`Alt+Shift+G`, pre-warmed on boot)**. Zero paywalls, zero upsells, zero cloud keylogging (`0 B` verified external egress via Chrome DevTools Protocol).

![AIM Grammar v1.8.0 Live Interactive Walkthrough](./docs/assets/aim-grammar-demo.gif)

> **Try It Live (0 B Offline):** Open **[Interactive Browser Playground (`docs/demo/index.html`)](./docs/demo/index.html)** locally in any browser (zero CDN, zero network calls) — or click **Settings → User Guide & Docs** (or the book icon in the toolbar popup) inside the extension for the built-in Interactive Quick-Try Sandbox!
>
> **Documentation:** [Complete User Guide](./docs/USER_GUIDE.md) · [Interactive Playground](./docs/demo/index.html) · [Empirical Benchmark Study](./benchmarks/STUDY_REPORT.md) · [Full Benchmark Article](./docs/BENCHMARK_ARTICLE.md) · [Blind Human A/B Study (`#52`)](./benchmarks/BLIND_HUMAN_STUDY.md) · [Store Listing & Privacy Policy](./docs/STORE_LISTING.md) · [Desktop HUD Guide](./apps/desktop/README.md) · [License (Apache-2.0)](./LICENSE) · [Notice](./NOTICE)

---

## Interactive Mock Walkthrough (Click Any Scenario Below)

Test how AIM Grammar handles real-world writing directly inside GitHub Markdown — or launch the full clickable HTML playground at [`docs/demo/index.html`](./docs/demo/index.html).

<details open>
<summary><strong>Scenario 1 — Messy Typing, Stray Semicolons &amp; Merged Words (Tier 0 · 4.9 ms · 0 B WAN)</strong></summary>

**Input Draft (`mail.google.com`):**
> Hi Sarah, we received zero `comp;laints` after launch! `Thankyou` for jumping in — we `should of` shipped this `alot` earlier.

**Detected Underlines:**
- `comp;laints` → **`complaints`** *(StraySemicolon — deterministic mid-word `;` healer)*
- `Thankyou` → **`Thank you`** *(MergedWords — edit-distance-guarded splitter, 100% JFLEG precision)*
- `should of` → **`should have`** *(ContextGrammar — deterministic offline rule)*
- `alot` → **`a lot`** *(SpellCheck + 4-Token Contextual LM)*

**After 1-Click `Fix Safe (4)` (`Alt+Shift+F`) — Red/Green Undo Receipt:**
```diff
- Hi Sarah, we received zero comp;laints after launch! Thankyou for jumping in — we should of shipped this alot earlier.
+ Hi Sarah, we received zero complaints after launch! Thank you for jumping in — we should have shipped this a lot earlier.
```
*External network egress: **`0 B`** · Non-destructive `Undo` ready.*

</details>

<details>
<summary><strong>Scenario 2 — Developer PRs &amp; CLI Code Masking (0% Code Corruption)</strong></summary>

**Input Draft (`github.com`):**
> Before merging, run `` `kubectl apply -f deploy.yaml --dry-run=client` `` and check `teh` output of `fetchUserProfile()`. We `shoudl` also verify `--strict-offline` passes.

**Syntax-Aware Masking Result:**
- Protected untouched (`0` false positives): `` `kubectl apply -f deploy.yaml --dry-run=client` ``, `fetchUserProfile()`, `--strict-offline`
- Fixed in prose (`2` typos): `teh` → **`the`**, `shoudl` → **`should`**

</details>

<details>
<summary><strong>Scenario 3 — Anti-AI-Slop Shield &amp; Offline Humanity Cadence Meter</strong></summary>

**Input Draft (`docs.company.internal`):**
> In this memo, let us `delve into` how our local plugins `seamlessly integrate` across a `rich tapestry` of editors.

**Offline Detection (`27` Cliché Rules + Burstiness Meter):**
- `delve into` → **`examine`** · `seamlessly integrate` → **`work cleanly`** · `rich tapestry` → **`wide range`**
- **Humanity Cadence Score:** `38/100` *(Flat LLM phrasing)* → **`84/100`** *(Direct human rhythm)*

</details>

<details>
<summary><strong>Scenario 4 — Academic Exam-Safe Lock &amp; SHA-256 Zero-AI Proof Receipt</strong></summary>

When **Academic Exam-Safe Lock** is ON (`canvas.instructure.com`), every generative AI endpoint (`REWRITE_TEXT`, `FIX_ADVISORY_ISSUE`, `EXPLAIN_ISSUE_AI`, `ANALYZE_CONTEXT_AI`, and AI `SMART_FIX_CONTEXT`) is hard-locked off. Export a signed proof straight from Settings:

```text
verdict: VERIFIED_ZERO_AI
examSafeLock: ACTIVE (Tier 0 deterministic rules only)
generativeRewrites: 0
externalNetworkBytes: 0 B
deterministicFixes: 2 (demostrates -> demonstrates, improvse -> improves)
integrityHashSha256Hex: <64-char SHA-256 digest>
```

</details>

---

## Visual Tour & Live Screenshots (`v1.5.0`)

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>1. Interactive Playground &amp; Tutor Popover</strong><br />
      <a href="./docs/demo/index.html"><img src="./docs/assets/01-interactive-playground.png" alt="AIM Grammar Interactive Playground with Tutor Popover, Cadence Meter, and Exam-Safe Receipt" /></a><br />
      <sub>Live underlines, Fast/Tutor popover, Floating Action Pill, Humanity Cadence Meter, Exam-Safe Receipt &amp; <code>EXTERNAL SENT: 0 B</code>.</sub>
    </td>
    <td width="50%" valign="top">
      <strong>2. Built-In User Guide &amp; Sandbox Inside Settings</strong><br />
      <img src="./docs/assets/02-cockpit-user-guide.png" alt="AIM Grammar Settings Cockpit — Built-In User Guide and Interactive Sandbox" /><br />
      <sub>Searchable <strong>User Guide &amp; Docs</strong> tab inside the AIM-Connect V4 Cockpit with live quick-try scenarios, shortcut matrix, and 1-click tab jumps.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>3. Academic Exam-Safe Lock &amp; SHA-256 Receipt</strong><br />
      <img src="./docs/assets/03-cockpit-exam-safe.png" alt="AIM Grammar Academic Exam-Safe Lock and Zero-AI Proof Receipt" /><br />
      <sub>Tier 0 hard-lock with tamper-resistant session tracking and 1-click JSON/Markdown Zero-AI Proof export.</sub>
    </td>
    <td width="50%" valign="top">
      <strong>4. Opt-In Multilingual (<code>es</code>/<code>fr</code>/<code>de</code>) &amp; Cartridges</strong><br />
      <img src="./docs/assets/04-cockpit-cartridges-i18n.png" alt="AIM Grammar Opt-In Spanish, French, and German Offline Packs and Living Language Settings" /><br />
      <sub>Lazy-loaded offline Spanish, French, and German packs (<code>0%</code> English bloat), 5 Living Language packs, and 5 curated style cartridges.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>5. Compiled Tauri v2 Desktop Hotkey HUD (<code>Alt+Shift+G</code>)</strong><br />
      <img src="./docs/assets/05-desktop-hotkey-hud.png" alt="AIM Grammar Compiled System-Wide Desktop Hotkey HUD" /><br />
      <sub>Native Linux <code>.deb</code>, Windows <code>.exe</code>/<code>.msi</code>, and macOS <code>.dmg</code> tray HUD with offline Harper WASM, diff chips, Cadence badge, and <code>0 B</code> WAN CSP.</sub>
    </td>
    <td width="50%" valign="top">
      <strong>6. Verifiable <code>0 B</code> Privacy Firewall &amp; 6 Live Themes</strong><br />
      <img src="./benchmarks/assets/05-cockpit-privacy-firewall.png" alt="AIM-Connect V4 Cockpit and Verifiable 0 B Privacy Firewall" /><br />
      <sub>6 instant color themes (Emerald, OLED, Daylight, AIM Navy, Cyber Amethyst, Tactical Amber) synced across every tab and the Desktop HUD.</sub>
    </td>
  </tr>
</table>

---

## System Architecture (Zero-Daemon-First 4-Tier Stack)

```mermaid
flowchart LR
  subgraph Surfaces["Writing Surfaces (Zero Paywalls)"]
    Web["Browser Editors (Chrome / Brave / Edge / Firefox)\nProseMirror · Lexical · Slate · Shadow DOM · IME"]
    Desk["Tauri v2 Desktop HUD\nGlobal Alt+Shift+G Tray App"]
    IDE["VS Code (.vsix) & Obsidian\nAuto .aim-grammar.pack.json"]
  end

  subgraph Firewall["MV3 Service Worker & 0 B Privacy Firewall"]
    Gate["Privileged Sender Gate\nExam-Safe Hard-Lock · 7/7 UTF-8 Byte Audit"]
  end

  subgraph Tiers["Zero-Daemon Default + Optional Local / BYOK Engine (@aim-grammar/core)"]
    T0["Tier 0 — Zero-Daemon Offline Core (0 B)\nHarper WASM · Do-No-Harm Shield · 4-Token LM\n29 Rules · Masking · Slop · Cadence · es/fr/de"]
    T1["Tier 1 — Zero-Daemon Chrome Built-In AI (0 B)\nOn-Device Gemini Nano (Chrome 138+)"]
    T2["Tier 2 — Zero-Daemon Browser Neural (0 B post-cache)\nCoEdIT-Small & T5-Base WASM · SmolLM2 · Qwen2.5"]
    S1["Optional System-One Router (Pause-Check & Smart Fix)\nllama.cpp / LM Studio 1-Tok Logprobs · Ollama d1:3b · BYOK Clef/Jev"]
    T3["Optional Tier 3 — Local Daemon or Opt-In BYOK\nllama.cpp :8080 · LM Studio :1234 · Ollama · Minimal-Edit Guard"]
  end

  Web --> Gate
  Desk --> T0
  IDE --> T0
  Gate --> T0
  T0 --> T1
  T0 --> T2
  T0 --> S1
  S1 --> T3
```

---

## Detailed Feature Breakdown

### 1. Tier 0 — Zero-Daemon Instant Offline Core (`packages/core`, `0 B` WAN)
- **Harper Rust → WebAssembly (`harper.js`):** Sub-5 ms local grammar & spellcheck engine across 5 English dialects (American, British, Canadian, Australian, Indian) — zero daemon, zero install beyond the browser extension.
- **Gboard-Grade 4-Token Contextual Spelling Reranker (`contextualLm.ts`):** 3-tier Zipf unigram + 4-token bigram/trigram contextual LM (`0.05 ms/call`, **`10% → 95%` Top-1 accuracy** on messy/homophone ablation, `0 B` WAN), dropped-double keyboard physics, exact dropped-apostrophe contraction recovery (`cant` → `can't`), and LM-based `SplitWords` vs. `SpellCheck` disambiguation.
- **29 Deterministic Context Rules + Do-No-Harm Precision Shield (`#66`, `#68`):** Catches spoken/ESL agreement, article, tense, contraction (`wont → won't`, `lets → let's`), spacing (`alot → a lot`, `everyday → every day`), real-word (`fro → for`, `don't thing → think`, `can effect → affect`), and comparison (`clearer then → than`) slips, heals mid-word semicolons (`comp;laints`), splits merged words (`Thankyou`), and protects ALL-CAPS acronyms (`SSO`, `LGTM`, `BYOK`), `PascalCase` (`ShadowRoot`), version strings (`v1.3`), hotkey chords (`Ctrl+Z`), and optional hyphens (**`40/40` preserved = `0.0%` corruption & `17/17` = `100%` fixed** across all 40 real-world drafts).
- **Ollama-Free Local AI (`llama.cpp` `:8080/v1` & LM Studio `:1234/v1`) + System-One Calibrated Decision Router (`#66`, `#68`):** First-class loopback presets for **`llama.cpp` (`llama-server`)** and **LM Studio** (permitted under Strict Offline-Only Mode at `0 B` WAN), plus an **Ollama-free 1-token `logprobs` System-One adapter** over standard `/v1/chat/completions` (`max_tokens: 1, logprobs: true, top_logprobs: 5`) alongside local Ollama `/v1/systemone` (`d1:3b`, `0` output tokens) and BYOK OpenRouter Decisions (`cloudflare/clef-flash`, `typesafe/jev-1.14`). Wired into both **Smart Fix (`Alt+Shift+A`)** and **live auto pause-checking (`ANALYZE_CONTEXT_AI`)** — adjudicating risky spans & real-word confusions (`81.82%` prec / `6` FPs on `d1:3b`; `80.65%` prec / `6` FPs on Ollama-free 1-token `logprobs`) and escalating only ambiguous sentences (`30%` Stride-50 / `35.9%` Full-747) to System-2 AI (**`65.22` Live Hybrid F₀.₅** beating Always-On S2 `63.16` with **`-55.8%` fewer FPs** and **`18.5×` lower median latency**!).
- **Syntax-Aware Masking:** Protects fenced code blocks, inline `` `code` ``, URLs, emails, CLI flags (`--dry-run`), file paths, and `camelCase`/`snake_case` identifiers across both offline and AI passes (`0/10` code corruptions).
- **Opt-In Lazy-Loaded Offline Multilingual Packs (`#53`):** Spanish (`es`), French (`fr`), and German (`de`) shipped as lazy `assets/lang/*.json` payloads (**`0 B` English JS bundle delta**; `11.4 KB` total across all 3 packs; `100%` language auto-detection) with a per-site language pill switcher honored by live linting, pause-checking, and `Alt+Shift+A` Smart Fix.

### 2. UX, Stealth HUD, Mastery & In-App User Guide (`apps/extension`)
- **Dual-Mode Workflow:** **Fast Mode** (hover-to-fix, 1-click `Fix Typos` / `Fix Safe`, red/green diff receipts, non-destructive inverse-span Undo) + **Tutor Mode** (`Alt+Shift+M` plain-English lessons, private Mistake Ledger, 60-second drills, Spaced-Repetition Rule Graduation, and local Weekly Writing Wrapped).
- **Stealth / Minimalist HUD & Eyeball Quick-Hide (`#61`):** Switch between `Standard`, `Compact`, and `Stealth` density; tune UI Scale (`75%–110%`), Idle Opacity (`15%–100%`), Transparent Ghost BG, Quiet Mode, Smart Compact-Form Auto-Skip (`<120px`), and instant **Eyeball (`👁` / `Alt+Shift+H`)** hide/restore pip.
- **In-App Settings User Guide (`#65`):** Searchable **User Guide & Docs** tab right inside the Settings Cockpit (and 1-click book icon in the toolbar Popup) with an interactive offline quick-try sandbox, shortcut matrix, Ollama setup command, and troubleshooting.
- **5-Engine Rich-Text & Shadow DOM Hardening:** Live Playwright-verified across ProseMirror/TipTap, Lexical, Slate, scrollable `contenteditable` (`Δ=1.0px`), nested Shadow DOM composers, and CJK/dead-key IME composition.

### 3. Academic Integrity, Privacy & Brand Moats (`#54`, `#58`–`#60`)
- **Academic Exam-Safe Lock & SHA-256 Zero-AI Proof Receipt (`#58`):** Hard-locks all generative AI endpoints off while auditing every generative edit across `REWRITE_TEXT`, `FIX_ADVISORY_ISSUE`, `SMART_FIX_CONTEXT`, and single/bulk fixes (even if toggled off temporarily for local `0 B` AI and back on). Exports a SHA-256 signed JSON/Markdown Human-Authorship Receipt (`VERIFIED_ZERO_AI`).
- **Offline Burstiness & Humanity Cadence Meter (`#59`):** Computes sentence-length rhythm (`CoV`, burstiness, robotic uniformity) locally in the floating pill, Cockpit, and Desktop HUD.
- **Living Language Packs, Code-Switching Shield & Anti-AI-Slop:** 5 toggleable slang/jargon packs (`internet_slang`, `gaming`, `dev_ai`, `finance_crypto`, `trades_ops`), per-site register awareness (`casual` vs. `professional` vs. `technical`), `Alt+Click` Slang Decoder, double-click Offline Micro-Thesaurus, 27 offline AI-cliché detectors, and numerical-only Voice DNA.
- **Curated Style Cartridge Gallery & Repo `.aim-grammar.pack.json` (`#54`, `#60`):** 5 curated ReDoS-safe `.aim-pack.json` presets (RFC, Executive, Academic, Inclusive, Support) + JSON Schema (`schemas/aim-pack.schema.json`) + automatic `.aim-grammar.pack.json` discovery in VS Code, Obsidian, and Desktop HUD.
- **Verifiable `0 B` Privacy Firewall:** Logs exact UTF-8 bytes across all 7 outbound paths; **Strict Offline-Only Mode** hard-blocks external WAN while allowing Tier 0, Chrome Gemini Nano, cached Tier 2 models, and localhost Ollama/LM Studio.

### 4. Keyboard Shortcuts & Inline Lenses

| Action | Trigger | Offline? |
|---|---|---|
| Fix all unambiguous spelling typos | `Alt+Shift+S` | Yes (`0 B`) |
| Fix all safe spelling, punctuation & deterministic grammar | `Alt+Shift+F` | Yes (`0 B`) |
| **Smart Fix** (sentence context + rules; selection-scoped; honors `es`/`fr`/`de`) | `Alt+Shift+A` | Yes (Tier 0/1/2/Ollama) |
| Toggle **Fast Mode** ↔ **Tutor Mode** | `Alt+Shift+M` | Yes (`0 B`) |
| **Eyeball Quick-Hide Toggle** (hide/restore pill & squiggles on tab) | `Alt+Shift+H` | Yes (`0 B`) |
| **System-Wide Desktop Hotkey HUD** (native Tauri v2 tray app) | `Alt+Shift+G` | Yes (`0 B`) |
| **Offline Micro-Thesaurus** (register-labeled synonyms & antonyms) | Double-click word | Yes (`0 B`) |
| **Living Language Slang Decoder** (works while reading any webpage) | `Alt+Click` word | Yes (`0 B` offline glossary) |
| **Local Slash Snippets** (`/today`, `/sig`, custom macros) | `/slug` + `Space`/`Tab` | Yes (`0 B`) |

---

## Empirical Highlights (Tracks 1–6 Live on `v1.5.0` + Perf Track on `v1.5.1` — Reproducible via `npm run benchmark`, `benchmark:inbrowser`, `benchmark:systemone` & `benchmark:perf`)

![AIM Grammar — Live End-to-End System-One Pareto Frontier & Full 747 Bootstrap Proof](./benchmarks/assets/chart-07-system-one-pareto.png)

| Benchmark Track (`v1.5.0`, Live Measured) | Vanilla Harper WASM | LanguageTool Cloud (Free API, `$0/yr`) | AIM Tier 0 (`v1.5.0` Zero-Daemon WASM) | AIM Tier 0+2 (`CoEdIT-Small` / `T5-Base`, **Zero-Daemon**) | AIM System-1 (`d1:3b` / 1-Tok `logprobs`†) | AIM Live Hybrid S1→S2 (`d1:3b` → `qwen2.5vl:3b`, **30% Esc**) |
|---|---|---|---|---|---|---|
| **Official JFLEG GLEU+ (50-sent stride)** | `49.49` | `50.57` | **`51.79`** (+1.22 vs. LT Free) | **`53.68`** / **`64.81`*** | `51.40` / `50.38` | **`57.69`** (`61.83` always-on S2) |
| **Official JFLEG Edit F₀.₅ (50-sent stride)** | `48.45` | `51.42` | **`54.51`** (+3.09 vs. LT Free!) | **`52.31`** / **`77.24`*** | **`58.44`** (`6` FPs) / **`55.56`** (`6` FPs) | **`65.22`** (beats 100% S2 `63.16` · `-55.8%` FPs!) |
| **Full `747`-Sentence JFLEG (Live + Bootstrap)** | `48.81` / `39.22` | *(rate-limited)* | **`49.68` / `44.18`** (`+5.05`, `p<0.001`) | *(50-sent stride)* | `49.47` / `43.85` (`238` vs `272` FPs) | **`55.28` / `52.18`** (`35.9%` esc · `+8.00` vs T0, `p<0.001`) |
| **Live End-to-End Median Latency / Sentence** | `3.82 ms` | `206.31 ms` | **`4.30 ms`** (48× faster than cloud) | **`173.5 ms`** / `622.3 ms` | **`34.93 ms`** / `140.0 ms` | **`50.14 ms`** (`18.5×` faster than 100% S2 `928 ms`) |
| **Full `40/40` Do-No-Harm Tech Precision (`#68`)** | — | — | **`40/40` (`0%` corrupt · `17/17` fixed)** | N/A | **`40/40` (`0%` corrupt)** / **`40/40`** | **`40/40` (`0%` corrupt)** |
| **Clean Code/CLI False Positives (10 prompts)** | `17 FPs` (`9/10` corrupt) | `11 FPs` (`5/10` corrupt) | **`0 FPs` (`0/10` corrupt)** | N/A (masked by Tier 0) | **`0 FPs`** | **`0 FPs`** |
| **Mixed Code + Typos Clean Pass (10 prompts)** | `0/10` (`9/10` corrupt) | `0/10` (`9/10` corrupt) | **`10/10` (`0/10` corrupt)** | N/A | **`10/10`** | **`10/10`** |
| **Messy Typing 1-Click Fix Rate (10 prompts)** | `70%` (`7/10`) | `60%` (`6/10`) | **`100%` (`10/10`)** | `90%` / **`100%`** | **`100%` (`10/10`)** | **`100%` (`10/10`)** |
| **Anti-AI-Slop & Unconfounded Voice Retention** | `0/27` Slop | `0/27` Slop | **`27/27` (`100%`) Slop** | — | — | **`97.3%` Jaccard** vs `83.2%` polish (`+14.1 pts`) |
| **External WAN Egress (CDP Audit + 100 calls)** | `0 B` | `10,851 B` (`100/100` upsells) | **`0 B`** (`0` canary leaks) | **`0 B`** *(post-cache CDP)* | **`0 B`** (`127.0.0.1` loopback) | **`0 B`** (`127.0.0.1` loopback) |
| **Airplane-Mode Survival (`offline=true`)** | Core only | `0.0%` Cloud (Self-host JVM OK) | **`100.0%` (`5/5` core features)** | **`100.0%`** *(cached)* | **`100.0%`** (local) | **`100.0%`** (local) |
| **5,000-Word Incremental Edit (`v1.5.1`, `#70`)** | `225.52 ms` (full) | Cloud RTT | **`7.68 ms` (`29.4×` faster · `99.0%` hit · `15/15` parity)** | N/A | N/A | N/A |

> *Honest Methodological Notes:* `*` `Xenova/t5-base-grammar-correction` (`64.81` GLEU+ / `77.24` F₀.₅ / `25.5 MB` heap / `0 B` post-cache WAN) is a public Hugging Face checkpoint fine-tuned on JFLEG-domain GEC data; `CoEdIT-Small` (`53.68` GLEU+ / `52.31` F₀.₅ / `173.5 ms` / `0 B` WAN) provides an independent out-of-domain Zero-Daemon baseline that also beats LanguageTool Cloud Free (`50.57`/`51.42`). `†` The 1-Token `logprobs` System-1 row (`80.65%` prec / `55.56` F₀.₅ / `6` FPs) was measured via our `logprobs_decisions` adapter over standard OpenAI-compatible loopback `/v1/chat/completions` (`qwen2.5vl:3b` on `127.0.0.1:11434`; wire-protocol-identical across `llama.cpp` `llama-server :8080/v1`, LM Studio `:1234/v1`, and Ollama — zero `/v1/systemone` dependency). Automated live HTTP tests used LanguageTool's official Free public API (`v6.9-SNAPSHOT`, `$0/yr`); LanguageTool Premium (`$69.90/yr`) adds extra style rules and AI paraphrasing not evaluated via the public endpoint. For `#52` ([`benchmarks/BLIND_HUMAN_STUDY.md`](./benchmarks/BLIND_HUMAN_STUDY.md), currently `on-hold`), all 40 AIM Grammar `v1.5.0` Tier 0 baseline drafts are generated in [`benchmarks/blind-study/captures-template.json`](./benchmarks/blind-study/captures-template.json) with competitor slots strictly `null` (zero scraping, zero fabricated numbers).

![Track 5 — Zero-Daemon In-Browser Neural Benchmarks](./benchmarks/assets/chart-06-zero-ollama-tiers.png)

![AIM Grammar — 10-Axis Deep Competitive Breakdown](./benchmarks/assets/chart-05-deep-competitor-matrix.png)

![Hostile Real-World Writing Corpus Breakdown](./benchmarks/assets/chart-02-hostile-corpus.png)

---

## Workspaces (`v1.8.0`)

| Workspace | Path | Status |
|---|---|---|
| Core Engine | `packages/core` | Production (`v1.8.0`, 30k-word / 50k-bigram quantized offline LM + Wheel-of-Fortune multi-pass solver + Keyboard-Physics `±1` Space-Shift & Stray Punctuation Healer + Proper-Noun & Mobile SMS Do-No-Harm Shields + incremental paragraph-level linting + local Personal Typo Memory, 92 unit tests) |
| Chromium & Firefox MV3 Extension | `apps/extension` | Production (`v1.8.0`, `dist/`, `dist-firefox/` w/ AMO `data_collection_permissions`, inline Active-Learning popup + thicker 3px red underlines + local Personal Typo Profile JSON import/export, `.zip` & `.xpi` + Store Submission Kit, 60 unit tests + live Playwright smoke & 5-engine editor matrix E2E) |
| VS Code Extension | `apps/vscode` | Packagable `.vsix` (`v1.8.0`, self-contained `esbuild` + `harper.js/binaryInlined` + `.aim-grammar.pack.json` auto-discovery) |
| Obsidian Plugin | `apps/obsidian` | Packagable production bundle (`v1.8.0`, `main.js` + `manifest.json` + `styles.css` + `versions.json` + `.zip` + `.aim-grammar.pack.json` auto-discovery) |
| Tauri v2 Desktop Hotkey HUD | `apps/desktop` | Compiled native tray app (`v1.8.0`, boot-time Harper WASM pre-warm `47–60 ms` first capture / `~19 ms` warm, Linux `.deb`, Windows `.exe`/`.msi`, macOS `.dmg` via `.github/workflows/desktop.yml`; 6 Rust `hud-core` unit tests + live HUD E2E `0 B` WAN) |

## Quick Start

```bash
npm install
npm run typecheck             # Typechecks all 5 workspaces
npm test                      # Runs all 152 Vitest unit tests (92 core + 60 extension/desktop)
cargo test --manifest-path apps/desktop/src-tauri/hud-core/Cargo.toml  # Runs 6 Rust HUD core tests
npm run build                 # Builds core + Chromium MV3 extension (apps/extension/dist)
npm run build:firefox         # Builds Firefox MV3 extension (apps/extension/dist-firefox)
npm run package:all           # Builds Chrome .zip, Firefox .xpi, VS Code .vsix, Obsidian bundle & SHA256SUMS.txt
npm run package:store-kit     # Builds drag-and-drop Store Submission Kit (CWS/Edge, AMO source, VS Code, Obsidian)
npm run test:e2e              # Live Playwright Chromium MV3 smoke + 5-engine rich-text editor matrix E2E
npm run benchmark             # Reproduces Tracks 1-4 (JFLEG + Hostile Corpus + CDP telemetry + charts)
npm run benchmark:inbrowser   # Reproduces Track 5 Zero-Ollama In-Browser AI benchmarks + chart-06
npm run benchmark:systemone   # Reproduces Track 6 Do-No-Harm Precision & System-One (d1:3b) Hybrid S1->S2 benchmarks
npm run benchmark:perf        # Reproduces Incremental Paragraph Linting (29.4x on 5,000w) & WASM Pre-Warm benchmarks
```

### Load Unpacked / Install
- **Chrome / Brave / Edge / Arc:** Open `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select `apps/extension/dist` (or on Windows 11 + WSL2, run `npm run sync:win` and load `C:\Users\<user>\aim-grammar-ext`), or download `aim-grammar-chrome-v*.zip` from [GitHub Releases](https://github.com/BrianV1981/aim-grammar/releases).
- **Firefox:** Run `npm run build:firefox` → open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → select `apps/extension/dist-firefox/manifest.json` (Tier 0 Harper WASM + lazy `es`/`fr`/`de` packs + Tier 3 Ollama/BYOK supported; Chromium `chrome.offscreen` Tier 1/2 fails gracefully with a clear notice).
- **System-Wide Desktop Hotkey HUD (`Alt+Shift+G`):** Download native `.exe`/`.msi` (Windows), `.deb` (Linux), or `.dmg` (macOS) from [GitHub Releases](https://github.com/BrianV1981/aim-grammar/releases), or build locally via [`apps/desktop/README.md`](./apps/desktop/README.md).
- **Built-In User Guide:** Open the extension toolbar popup and click the **book icon** (or **Settings → User Guide & Docs**), or read [`docs/USER_GUIDE.md`](./docs/USER_GUIDE.md).

## Honest Limitations (Where Incumbents Still Lead)
- **Broad non-English grammar coverage:** AIM Grammar (`v1.8.0`) ships English (5 dialects) plus opt-in lazy-loaded offline **Spanish (`es`), French (`fr`), and German (`de`)** packs (`#53`) covering accents, contractions, common typos, and core grammar rules with `0 B` network egress; LanguageTool (30+ languages) and Grammarly Pro (20+ languages) still offer deeper morphology and wider language coverage.
- **Mobile keyboards & native Office add-ins:** Grammarly, LanguageTool, and ProWritingAid offer mature mobile keyboards and deep MS Word/Scrivener plugins; AIM Grammar provides cross-platform browser extensions, VS Code/Obsidian plugins, and our compiled Tauri v2 Desktop Hotkey HUD (`Alt+Shift+G`) for native desktop apps.

<!-- AIM_COFFEE_START -->
## ☕ Built by One Person — Not a SaaS

> **Own your stack. Don’t rent a seat.**

I’m a solo developer — no corporate budget, no VC runway, no product team. I build and ship the **A.I.M. Ecosystem** in the open so more of us can own our stack instead of renting every layer until the terms change.

| Principle | What It Means Here |
| :--- | :--- |
| **Own your stack. Don’t rent a seat.** | Local, open-source infrastructure beats another meter, seat fee, or feature gate. |
| **Ask, don’t thrash.** | Agents should consult the Operator, their tools, and shared memory instead of blindly thrashing a repo until something sticks. |

**Why this stays open source:**

- **Paywall fatigue & rug-pulls are real.** Too many of us have built a daily workflow only to watch the good parts get metered, gated, or deprecated because someone else’s roadmap shifted. When a tool you rely on stops being *yours*, you rebuild — locally and portably.
- **“Just $X/seat/month” adds up fast.** Multiply that across every CLI, model host, browser, and dashboard, and independence dies by a thousand subscriptions.
- **Hope, not hype.** Share the wrenches. Keep the soul of the stack on your own machine.

**Apache-2.0** means you can self-host, audit, fork, and walk away with the code — with clear patent and brand boundaries (see [LICENSE](LICENSE) and [NOTICE](NOTICE)). If these tools save you time or seat fees, a coffee is optional gratitude — never required access:

<p align="center">
  <a href="https://buymeacoffee.com/brianv1981" target="_blank" rel="noopener noreferrer">
    <img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="44" />
  </a>
  &nbsp;&nbsp;
  <a href="https://github.com/BrianV1981/aim-connect" target="_blank" rel="noopener noreferrer">
    <img src="https://img.shields.io/badge/FLAGSHIP_COCKPIT-AIM--Connect-00FFA3?style=for-the-badge&logo=github&logoColor=050505&labelColor=050505" alt="AIM-Connect on GitHub" height="44" />
  </a>
</p>
<p align="center">
  <sub>Explore the flagship browser/mobile AI fleet cockpit: <a href="https://github.com/BrianV1981/aim-connect"><strong>AIM-Connect</strong></a> · <a href="https://brianv1981.github.io/aim-connect/"><strong>Live Interactive Demo</strong></a> · <a href="https://github.com/BrianV1981/aim-ecosystem"><strong>Full A.I.M. Ecosystem</strong></a></sub>
</p>
<!-- AIM_COFFEE_END -->

## License
[Apache-2.0](./LICENSE) — see [NOTICE](./NOTICE) for A.I.M. Ecosystem attribution and Section 6 trademark terms.
