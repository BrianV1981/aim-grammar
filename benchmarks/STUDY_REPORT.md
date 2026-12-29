# AIM Grammar `v1.5.0` — Empirical Competitive Benchmark Study

> **Study Date:** 2026-12-28
> **Version:** `v1.5.0` (5-workspace + Tauri aligned; ALL 6 tracks freshly measured on `v1.5.0`: Tracks 1–3, Track 5 Zero-Daemon `CoEdIT-Small` + `T5-Base`, and Track 6 Live End-to-End 747-Sentence JFLEG + Paired Bootstrap 95% CIs + Ollama-Free 1-Token `logprobs` + 40/40 Do-No-Harm + `#57`/`#53` ablations; 5 live screenshots + 7 `@2x` charts)
> **Reproducibility Policy:** Zero synthetic, replayed, or extrapolated metrics. Every latency, accuracy score, false-positive count, bootstrap CI, outbound byte total, heap measurement, and screenshot in this study was generated live by scripts in [`benchmarks/`](./) and persisted to [`benchmarks/results/`](./results/). Unscraped competitors are explicitly marked `"Not measured"`.

---

## 1. Executive Summary

![Track 6 — Live System-One Pareto Frontier & Full 747 Bootstrap Proof](./assets/chart-07-system-one-pareto.png)

![Deep Competitive Breakdown — 10-Axis Scorecard](./assets/chart-05-deep-competitor-matrix.png)

| Dimension (`v1.5.0` Live Measured) | Vanilla Harper WASM | LanguageTool Cloud (Free API, `$0/yr`) | AIM Tier 0 (`v1.5.0` Zero-Daemon WASM) | AIM Tier 0+2 (`CoEdIT-Small` / `T5-Base`, **Zero-Daemon**) | AIM Live Hybrid S1→S2 (`d1:3b` → `qwen2.5vl:3b`, **30% Esc**) |
|---|---|---|---|---|---|
| **JFLEG Academic GLEU+ (50-sent stride)** | `49.49` | `50.57` | **`51.79`** (+1.22 vs. LT Free) | **`53.68`** / **`64.81`*** | **`57.69`** (`61.83` always-on S2) |
| **JFLEG Token Edit F₀.₅ (50-sent stride)** | `48.45` | `51.42` | **`54.51`** (+3.09 vs. LT Free) | **`52.31`** / **`77.24`*** | **`65.22`** (`+2.06` vs Always-On S2 `63.16`; `-55.8%` FPs) |
| **JFLEG Full `747` Sentences (Live + Bootstrap)** | `48.81` (`F0.5=39.22`) | *(rate-limited)* | **`49.68`** (`F0.5=44.18`, `+5.05`, `p<0.001`) | *(50-sent stride)* | **`55.28`** (`F0.5=52.18`, `35.9%` esc, `+8.00` vs T0, `p<0.001`) |
| **Core Median Latency / Sentence** | `3.82 ms` | `206.31 ms` | **`4.30 ms`** (48× faster than cloud) | **`173.5 ms`** / `622.3 ms` | **`50.14 ms`** (`18.5×` faster than 100% S2 `927.89 ms`) |
| **Full `40/40` Do-No-Harm Tech Precision** | — | — | **`40/40` (`0.0%` corrupt · `17/17` fixed)** | N/A | **`40/40` (`0.0%` corrupt)** |
| **Code/CLI False Positives (10 clean dev prompts)** | `17 FPs` (`9/10` corrupted) | `11 FPs` (`5/10` corrupted) | **`0 FPs` (`0/10` corrupted)** | N/A (masked by Tier 0) | **`0 FPs`** |
| **Mixed Code + Typos Clean Pass (Fixed + 0% Corrupt)** | `0/10` (`9/10` corrupted) | `0/10` (`9/10` corrupted) | **`10/10` (`0/10` corrupted)** | N/A | **`10/10`** |
| **Casual Slang Spelling False Positives (10 prompts)** | `7 FPs` | `8 FPs` | **`0 FPs`** (`17/17` Pro register clashes caught) | N/A | N/A |
| **Messy Typing 1-Click Fix Rate (10 prompts)** | `70%` (`7/10`) | `60%` (`6/10`) | **`100%` (`10/10`)** | `90%` (`9/10`) / **`100%` (`10/10`)** | **`100%` (`10/10`)** |
| **Anti-AI-Slop Cliché Detection (27 clichés)** | `0/27` (`0%`) | `0/27` (`0%`) | **`27/27` (`100%`)** | N/A | N/A |
| **Unconfounded Voice Retention (10 flawed drafts)** | N/A | N/A | N/A | N/A | **`97.3%` Jaccard / `97.5%` contr.** (`100%` typos) vs. `83.2%` polish |
| **External WAN Bytes Sent (Live CDP Audit + 100 calls)** | `0 B` | **`10,851 B`** (`100/100` upsells) | **`0 B`** (`0` canary leaks) | **`0 B`** *(post-cache CDP)* | **`0 B`** (`127.0.0.1` loopback only) |
| **Airplane-Mode Survival (`offline=true`)** | Core library | **`0.0%`** Cloud (Self-host JVM OK) | **`100.0%` (`5/5` core features)** | **`100.0%`** *(cached)* | **`100.0%`** (local) |
| **Tested Tier Cost (vs. Paid Tier)** | `$0/yr` (OSS) | `$0/yr` Free API (`$69.90/yr` Paid not tested) | **`$0/yr`** (Apache-2.0, 0% paywalled) | **`$0/yr`** (Apache-2.0, Zero-Daemon) | **`$0/yr`** (Apache-2.0, 0% paywalled) |

> `*` `Xenova/t5-base-grammar-correction` is fine-tuned on JFLEG-domain GEC data; `CoEdIT-Small` provides an independent out-of-domain Zero-Daemon baseline.

---

## 2. Testbed & Methodology

### Environment
- **Host OS:** Linux (WSL2 Ubuntu on Windows 11)
- **Runtime:** Node `v22.22.0`, Playwright Chromium (`--headless=new`, `1440×900`, `deviceScaleFactor=2`)
- **Engines Evaluated Live:**
  1. **Vanilla Harper WASM:** `harper.js@3.2.0` (`LocalLinter`, `Dialect.American`), raw top-suggestion non-overlapping auto-fix.
  2. **AIM Grammar Tier 0 (`@aim-grammar/core@1.5.0`):** `AimLinter` (Harper WASM + syntax masking + 4-token contextual LM reranker + 29 deterministic context/agreement/article/irregular-tense/real-word rules + Do-No-Harm Precision Shield + guarded merged-word splitter + 3-branch stray-semicolon healer + 5 Living Language packs + Code-Switching Shield + Anti-AI-Slop rules) + `computeBulkFix('safe')`.
  3. **LanguageTool Cloud API (Free Tier, `$0/yr`):** Live HTTPS `POST https://api.languagetool.org/v2/check` (`LanguageTool 6.9-SNAPSHOT`), paced at `3,350 ms` per request to honor public rate limits (`<20 req/min`), recording exact HTTP latency, outbound UTF-8 payload bytes, and `premiumHint` presence. Paid LanguageTool Premium (`$69.90/yr`) extra style rules and AI paraphrases were not evaluated via the public API.
  4. **AIM Grammar Tier 0+3 (Local `qwen2.5vl:3b` + Minimal-Edit Guard):** Tier 0 `AimLinter` followed by production `AimAIClient.rewriteText(..., 'minimal_voice_lock')` backed by local `127.0.0.1` (`qwen2.5vl:3b`, `0 B` external WAN egress) with deterministic post-diff `applyMinimalEditGuard`, reporting combined Tier 0 + Tier 3 latency (`257.42 ms` median; `253.93 ms` System-2-only in Track 1).
  5. **AIM Grammar Live MV3 Extension (`v1.5.0`):** Compiled `apps/extension/dist` loaded directly in Playwright Chromium with Chrome DevTools Protocol (`Performance` + `Network`) telemetry.

### Why Grammarly, QuillBot & ProWritingAid Were Not Scraped Automatically
Grammarly, QuillBot, and ProWritingAid require authenticated sessions and enforce anti-bot protections and Terms of Service restrictions against automated scraping. Per strict scientific integrity (zero spoofing, zero fabricated numbers, zero bot-gate bypassing), those services are **not** simulated or estimated in automated scripts or charts (`"Not measured"`). Instead:
- Verified 2025–2026 published pricing, paywall boundaries, and capabilities are documented separately in Section 6 with official vendor URLs and verification dates.
- The open-source 60-prompt corpus ([`hostile-corpus.json`](./hostile-corpus.json)) is formatted so any reader or reviewer can test Grammarly Pro, LanguageTool Premium, QuillBot, or ProWritingAid interactively against our raw JSON outputs.

---

## 3. Track 1 — Official Academic GEC Benchmark (JFLEG Test Set)

- **Dataset:** Official `keisks/jfleg` test split (Napoles et al., EACL 2017; `747` learner sentences, `4` independent human reference corrections each).
- **Critical Evaluation Hygiene (PTB Detokenization):** Raw JFLEG files use Penn Treebank pre-tokenization (e.g., `"introduced to the society ."`). We detokenized both source and references into natural English prior to inference and applied identical tokenization across `source`, `hypothesis`, and `references` for both GLEU+ and Edit F₀.₅.
- **Sanity Check:** Our detokenized `Source Baseline GLEU+ = 40.41` (full 747) / `40.52` (50-sentence stride), matching Napoles et al.'s published JFLEG test baseline (`40.54`).
- **Sampling Policy:** Deterministic uniform stride (`indices = 0, 15, 30, ..., 735`) across all 747 sentences—zero cherry-picking.

![Track 1 — Academic Grammar & Fluency Accuracy](./assets/chart-01-jfleg-accuracy.png)

### Track 1 Raw Metrics ([`results/jfleg-results.json`](./results/jfleg-results.json), `v1.5.0`)

| Engine | Scope | GLEU+ (500 draws) | Edit Precision | Edit Recall | Edit F₀.₅ | Exact Match | Median Latency | p95 Latency | WAN Bytes |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Source (Unmodified) | Full 747 | `40.41 ± 0.74` | `100.00%` | `0.00%` | `0.00` | `24.36%` | — | — | `0 B` |
| Vanilla Harper WASM | Full 747 | `48.81 ± 0.81` | `51.99%` | `19.79%` | `39.22` | `30.25%` | `3.92 ms` | `9.23 ms` | `0 B` |
| **AIM Grammar Tier 0 (`v1.5.0`)** | Full 747 | **`49.68 ± 0.84`** | **`57.10%`** | **`23.19%`** | **`44.18`** | **`32.13%`** | `4.11 ms` | `9.25 ms` | `0 B` |
| Source (Unmodified) | Stride 50 | `40.52 ± 2.77` | `100.00%` | `0.00%` | `0.00` | `24.00%` | — | — | `0 B` |
| Vanilla Harper WASM | Stride 50 | `49.49 ± 3.12` | `65.79%` | `23.58%` | `48.45` | `32.00%` | `3.82 ms` | `8.72 ms` | `0 B` |
| **AIM Grammar Tier 0 (`v1.5.0`)** | Stride 50 | **`51.79 ± 3.21`** | **`70.73%`** | `28.43%` | **`54.51`** | **`38.00%`** | **`4.30 ms`** | **`8.22 ms`** | **`0 B`** |
| LanguageTool Cloud (Free API v6.9) | Stride 50 | `50.57 ± 3.17` | `63.04%` | `29.59%` | `51.42` | `36.00%` | `206.31 ms` | `284.84 ms` | `5,870 B` |
| **AIM Tier 0+3 (Local `qwen2.5vl:3b` + Guard)** | Stride 50 | **`61.83 ± 3.15`** | `62.61%` | **`65.45%`** | **`63.16`** | **`46.00%`** | **`257.42 ms`** | `635.68 ms` | **`0 B`** |

---

## 4. Track 2 — Hostile Real-World Writing Corpus (60 Prompts, 6 Categories)

Raw outputs: [`results/hostile-corpus-results.json`](./results/hostile-corpus-results.json). Corpus source: [`hostile-corpus.json`](./hostile-corpus.json).

![Track 2 — Hostile Real-World Writing Corpus](./assets/chart-02-hostile-corpus.png)

### Category-by-Category Breakdown (`v1.5.0`)
- **Category A — Clean Code, CLI, Markdown & Tech Prose (10 prompts):**
  - Vanilla Harper: `17` false positives, **`9/10` corrupted** on auto-fix.
  - LanguageTool Cloud Free API: `11` false positives, **`5/10` corrupted**.
  - **AIM Grammar Tier 0 (`v1.5.0`):** **`0` false positives, `0/10` corrupted (`0%` corruption)**.
- **Category B — Living Language Slang & Code-Switching (10 prompts):**
  - Casual Spelling False Positives: Vanilla Harper `7`, LanguageTool Cloud Free API `8`, **AIM Tier 0 `0`**.
  - Professional Register Code-Switching Shield: AIM Tier 0 flagged **`17/17` (`100.0%`)** casual slang terms as soft sky-blue register advisories (never calling them typos).
- **Category C — Messy Real-World Typing (10 prompts):**
  - LanguageTool Cloud Free API: **`6/10` (`60%`)** (`the;morning → themorning`, `Thankyou → Thank-you`, missed `Their going` and `Your welcome`).
  - Vanilla Harper: **`7/10` (`70%`)**.
  - **AIM Grammar Tier 0 (`v1.5.0`):** **`10/10` (`100.0%`)**.
  - **AIM Grammar Tier 3 (Local Ollama + Minimal-Edit Guard):** **`10/10` (`100.0%`)** (Minimal-Edit Guard eliminated the prior `recieve → get` synonym swap in `messy-01`).
- **Category D — Anti-AI-Slop Cliché Detection (27 clichés across 10 prompts):**
  - Vanilla Harper: `0/27` (`0.0%`) | LanguageTool Cloud Free API: `0/27` (`0.0%`) | **AIM Grammar Tier 0:** **`27/27` (`100.0%`)**.
- **Category E — Unconfounded Voice Preservation Ablation (10 human-voiced drafts each containing 1 genuine typo, same `qwen2.5vl:3b` model):**
  - Local Voice DNA extracted: `Crisp & Direct` (`11.6` words/sent, `0.96` contraction ratio, `0.23` formality score).
  - **Treatment (`AIM Voice-Lock + Voice DNA + Minimal-Edit Guard`, `v1.5.0`):** **`100%`** typos fixed (`10/10`), **`97.3%`** mean token Jaccard retention vs. typo-fixed reference, **`97.5%`** contraction retention, **`0.25`** words sentence-length drift (`-71%` vs. control), `0` AI-slop clichés injected.
  - **Unconfounded Control (`Standard Grammar & Clarity Polish`, no forced business/formal instruction, no Voice-Lock/DNA):** **`100%`** typos fixed (`10/10`), **`83.2%`** mean token Jaccard retention (`-14.1 pts`), **`97.5%`** contraction retention, `0.85` words sentence-length drift, `0` AI-slop clichés injected.
  - *Takeaway:* Tightening `applyMinimalEditGuard` (`#48` + `#68` 2–3 word zero-overlap paraphrase guard) raised lexical voice retention to **`97.3%`** (`+14.1` percentage points over standard polish) and cut sentence-length drift by **`71%`** (`0.25` vs. `0.85` words) while preserving `100%` typo-fix accuracy.
- **Category F — Mixed Code + Real Typos (10 realistic PR/Slack prompts):**
  - Vanilla Harper: **`0/10` clean passes** (`9/10` corrupted protected code/URLs).
  - LanguageTool Cloud Free API: **`0/10` clean passes** (`9/10` corrupted — e.g., `` `npm run teh_build` → `NPM run the_build` ``, `` `user_profle_id` → `user_profile_id` ``, `` `--disable-gpu-vsync` → `--disable-GPU-vsync` ``).
  - **AIM Grammar Tier 0 (`v1.5.0`):** **`10/10` (`100.0%`) clean passes** and **`0/10` code corruptions**.

---

## 5. Track 3 — Live Chromium MV3 Browser Telemetry, Privacy Audit & Offline Survival (`v1.5.0`)

Raw outputs: [`results/browser-telemetry.json`](./results/browser-telemetry.json) (freshly captured on `v1.5.0`, repo-relative `extensionPath: "apps/extension/dist"`).

![Track 3 — Latency, Memory Scaling, Zero-Trust Privacy & Offline Survival](./assets/chart-03-latency-privacy.png)

### Scaling Curve (5 timed trials each, live `v1.5.0` `apps/extension/dist` in Chromium MV3)

| Document Size | Typos Detected | Viewport Underlines Rendered | E2E Paint Median (incl. 220ms debounce) | E2E Paint p95 | Clean Chromium Heap | AIM MV3 Heap | Heap Delta |
|---|---:|---:|---:|---:|---:|---:|---:|
| **100 words** | `4` | `4` | `286.42 ms` | `342.39 ms` | `1.95 MB` | `3.48 MB` | **`+1.53 MB`** |
| **1,500 words** | `52` | `5` | `335.70 ms` | `355.91 ms` | `2.05 MB` | `3.66 MB` | **`+1.61 MB`** |
| **5,000 words** | `168` | `4` | `469.56 ms` | `486.35 ms` | `2.21 MB` | `3.36 MB` | **`+1.15 MB`** |

### External Zero-Trust CDP Privacy Audit
- **Canaries injected:** `CANARY_SSN_999-00-1234`, `sk-canary-secret-token-987654`, `project_titan_confidential_merger`.
- **CDP `Network.requestWillBeSent` + Playwright Context Capture:** **`0` external requests**, **`0 B` external bytes**, **`0` canary leaks** (`PASS_ZERO_BYTES`).
- **Contrast with LanguageTool Cloud Free API during this study:** `100` API calls sent **`10,851 B`** of draft text to `api.languagetool.org` and returned a `premiumHint` upsell on **`100/100` (`100%`)** responses.

### Airplane-Mode Survival (`Network.emulateNetworkConditions(offline=true)`)
- **AIM Grammar MV3 (`v1.5.0`):** **`100.0%` (`5/5`)** — inline linting, 1-click bulk fix, `/today` Slash Snippets, double-click Offline Micro-Thesaurus, and `Alt+Click` Slang Decoder all passed offline.
- **LanguageTool Cloud API:** **`0.0%`** (`OFFLINE_FAILED`; note LanguageTool also offers a separate free open-source self-hosted Java/Docker server for offline base-rule checking).

---

## 5b. Track 5 — Zero-Daemon In-Browser Neural Benchmarks (`#51` / `#68`, `v1.5.0`)

Raw outputs: [`results/inbrowser-ai-results.json`](./results/inbrowser-ai-results.json) (captured live inside compiled `v1.5.0` Chromium MV3 `offscreen.html` + `offscreen.js` with `offlineOnly=true`, `applyMinimalEditGuard`, and CDP `Network` auditing after one-time model caching).

![Track 5 — Zero-Daemon In-Browser Neural Benchmarks](./assets/chart-06-zero-ollama-tiers.png)

| In-Browser Engine (Zero Daemon / Zero Ollama) | Device | Cold Cache Load | Peak JS Heap | JFLEG Stride 50 GLEU+ | Edit F₀.₅ | Hostile Cat C | Combined Median Latency | Post-Cache WAN (CDP) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **AIM Tier 0+2: `T5-Base Grammar` (`q8` SIMD WASM)\*** | `wasm` | `3.73 s` | **`25.48 MB`** | **`64.81 ± 3.30`** | **`77.24`** | **`10/10`** | **`622.34 ms`** | **`0 B` (`PASS_ZERO_BYTES`)** |
| **AIM Tier 0+2: `CoEdIT-Small` (`q8` SIMD WASM)** | `wasm` | `3.15 s` | **`30.99 MB`** | **`53.68 ± 3.21`** (+3.11 vs. LT Free) | **`52.31`** | **`9/10`** | **`173.50 ms`** | **`0 B` (`PASS_ZERO_BYTES`)** |
| AIM Tier 0+2: `Qwen2.5-0.5B-Instruct` (`q4` WASM) | `wasm` | `22.23 s` | `40.21 MB` | `44.55 ± 2.21` | `31.88` | `5/10` | `7,712.81 ms` | **`0 B` (`PASS_ZERO_BYTES`)** |
| AIM Tier 0+2: `SmolLM2-360M-Instruct` (`q8` WASM) | `wasm` | `9.90 s` | `19.16 MB` | `36.31 ± 2.61` | `22.00` | `9/10` | `3,068.84 ms` | **`0 B` (`PASS_ZERO_BYTES`)** |
| AIM Tier 1: Chrome Built-In AI (`Gemini Nano`) | live probe | — | — | *Unavailable in open-source Chromium binary* | — | — | — | — |

> `*` **In-Domain Provenance Note:** `Xenova/t5-base-grammar-correction` (`vennify/t5-base-grammar-correction`) is a public Hugging Face checkpoint fine-tuned on JFLEG-domain GEC training/dev data, so its `64.81` GLEU+ / `77.24` F₀.₅ reflects in-domain adaptation alongside `10/10` out-of-domain Cat C messy typing. `CoEdIT-Small` (`53.68` GLEU+ / `52.31` F₀.₅ / `173.50 ms` / `0 B` WAN) provides an independent out-of-domain Zero-Daemon baseline that beats LanguageTool Cloud Free (`50.57` / `51.42`, `206.31 ms`) on both accuracy and latency with zero daemon.

---

## 5c. Track 6 — Live End-to-End System-One Pareto, Full `747` JFLEG Bootstrap CIs, 40/40 Do-No-Harm & `#57`/`#53` Ablations (`#66` / `#68`)

Raw outputs: [`results/system-one-results.json`](./results/system-one-results.json) (zero cached replay, zero estimated latency — every sentence timed live end-to-end).

### A. Full `40/40` Real-World Do-No-Harm Benchmark (`benchmarks/blind-study/drafts.json`)

| Engine (`v1.5.0`) | Drafts Preserved | Corruption Rate | Fix Checks Passed | Median / p95 Latency | Output Tokens | External WAN |
|---|---:|---:|---:|---:|---:|---:|
| **AIM Tier 0 `v1.5.0` (Zero-Daemon)** | **`40/40`** | **`0.0%`** | **`17/17` (`100.0%`)** | `11.81 ms` / `22.29 ms` | `0` | **`0 B`** |
| **Targeted System-1 (`d1:3b`)** | **`40/40`** | **`0.0%`** | `15/17` (`88.2%`) | `0.08 ms` / `114.03 ms` | **`0`** | **`0 B`** |
| **1-Token `logprobs` S1 (OpenAI API)†** | **`40/40`** | **`0.0%`** | `15/17` (`88.2%`) | `0.07 ms` / `347.10 ms` | `21` (`1`/q) | **`0 B`** |

### B. Live End-to-End Timed Stride-50 Pareto Frontier (Zero Replay)

| System (`v1.5.0`, Live Timed) | Escalated | GLEU+ | Precision | Recall | Edit F₀.₅ | FPs | Median / Mean Latency | WAN |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| AIM Tier 0 `v1.5.0` (WASM) | `0%` | `51.79` | `70.73%` | `28.43%` | `54.51` | `12` | `5.83 ms` / `6.90 ms` | `0 B` |
| Targeted System-1 (`d1:3b`, `0` out tok) | `0%` | `51.40` | **`81.82%`** | `27.27%` | `58.44` | **`6`** | `34.93 ms` / `51.88 ms` | `0 B` |
| **1-Token `logprobs` S1 (OpenAI API)†** | `0%` | `50.38` | **`80.65%`** | `24.75%` | `55.56` | **`6`** | `140.03 ms` / `187.39 ms` | `0 B` |
| Live Hybrid S1→S2 (`esc>=0.40`) | `22%` | `55.30` | `75.47%` | `40.00%` | `64.10` | `13` | `38.96 ms` / `331.79 ms` | `0 B` |
| **Live Hybrid S1→S2 (`esc>=0.30`)** | **`30%`** | `57.69` | `71.64%` | `48.00%` | **`65.22`** | **`19`** | **`50.14 ms`** / `417.05 ms` | **`0 B`** |
| Live `logprobs` Hybrid (`esc>=0.30`)† | `68%` | `59.97` | `63.73%` | `59.63%` | `62.86` | `37` | `803.21 ms` / `969.30 ms` | `0 B` |
| Live Always-On System-2 (`100%`) | `100%` | `61.83` | `62.61%` | `65.45%` | `63.16` | `43` | `927.89 ms` / `1,087.54 ms` | `0 B` |

> `†` **Endpoint Provenance:** The 1-Token `logprobs` System-1 rows were measured live via `logprobs_decisions` over standard OpenAI-compatible loopback `/v1/chat/completions` (`max_tokens: 1, logprobs: true, top_logprobs: 5`) serving `qwen2.5vl:3b` on `127.0.0.1:11434` — zero `/v1/systemone` calls, using the exact same OpenAI wire schema exposed by `llama.cpp` (`llama-server :8080/v1`) and LM Studio (`:1234/v1`).

### C. Full `747`-Sentence Live JFLEG + Paired Bootstrap 95% Confidence Intervals (`1,000` Resamples, Seed `20261228`)

| Full 747 System (`n = 747`, Live Timed) | GLEU+ | Precision | Recall | Edit F₀.₅ (95% CI) | FPs | Median / Mean Latency | Paired Bootstrap ΔF₀.₅ (`p`-value) |
|---|---:|---:|---:|---:|---:|---:|---|
| Vanilla Harper WASM | `48.75` | `52.01%` | `19.66%` | `39.13` | `287` | `3.98 ms` / `6.20 ms` | Baseline |
| **AIM Tier 0 `v1.5.0` (WASM)** | **`49.68`** | `57.10%` | `23.19%` | **`44.18`** `[40.96, 47.29]` | `272` | **`4.16 ms`** / `4.78 ms` | **`+5.05`** `[+3.10, +7.15]` vs Harper (`p < 0.001`) |
| Targeted System-1 (`d1:3b`, `0` out tok) | `49.47` | **`58.89%`** | `21.69%` | `43.85` `[40.84, 47.09]` | **`238`** | `45.95 ms` / `53.06 ms` | **`+4.72`** `[+2.30, +7.29]` vs Harper (`p < 0.001`) |
| **Live Hybrid S1→S2 (`35.9%` esc)** | **`55.28`** | `57.56%` | **`37.99%`** | **`52.18`** `[49.56, 54.83]` | `469` | **`60.62 ms`** / `467.98 ms` | **`+8.00`** `[+4.95, +11.26]` vs T0 (`p < 0.001`) |

### D. Empirical Ablations (`#57` Contextual LM & `#53` Lazy Multilingual Packs)
- **`#57` 4-Token Contextual LM (`20` messy/homophone/contraction/split cases):** Unreranked Top-1 `10.0%` → Reranked Top-1 **`95.0%` (`+85.0 pts`)** at **`0.05 ms/call`**, `0 B` WAN.
- **`#53` Lazy `es`/`fr`/`de` Packs:** **`0 B` English JS bundle delta** (`dist/background.js` = `338,282 B` untouched; all 3 lazy JSON packs combined = `11,409 B`), **`100.0%` language auto-detection**, `83.3%` `es` / `83.3%` `fr` / `50.0%` `de` fix recall at `0.09–1.26 ms` median, `0 B` WAN.

---

## 5d. Performance Addendum (`v1.5.1`, `#70`) — Incremental Paragraph-Level Linting & Desktop HUD Boot Pre-Warm

Raw outputs: [`results/incremental-perf-results.json`](./results/incremental-perf-results.json) (reproducible via `npm run benchmark:perf` and `python3 apps/desktop/scripts/e2e-hud.py`).

| Workload (`v1.5.1`, Live Measured) | Full-Doc Median (p95) | Incremental Median (p95) | Speedup | Cache Hit Rate | Exact Parity | External WAN |
|---|---:|---:|---:|---:|---:|---:|
| **1,533-word technical doc** (`27` paras, `15` single-para edits) | `65.15 ms` (`73.03 ms`) | **`9.04 ms`** (`10.55 ms`) | **`7.2×`** | `96.7%` | **`15/15`** (`100%`) | **`0 B`** |
| **5,047-word technical doc** (`89` paras, `15` single-para edits) | `225.52 ms` (`242.94 ms`) | **`7.68 ms`** (`10.45 ms`) | **`29.4×`** | `99.0%` | **`15/15`** (`100%`) | **`0 B`** |
| **Desktop HUD Boot Pre-Warm** (`e2e-hud.py`, hidden tray boot) | `1,015.1 ms` *(cold boot)* | **`60.6 ms`** *(first capture)* / **`19.3 ms`** *(warm)* | **`16.8×`** | — | `100%` | **`0 B`** |

---

## 6. Verified Economic & Capability Comparison (Verified `2026-12-28`)

![Economic Reality — Annual TCO Comparison](./assets/chart-04-tco-pricing.png)

| Vendor / Plan | Annual Rate | Monthly Rate | Notable Tier Details | Official Source URL (Verified `2026-12-28`) |
|---|---|---|---|---|
| **AIM Grammar `v1.5.0`** | **`$0.00/yr`** | **`$0.00/mo`** | Apache-2.0 open source; 0% paywalled; Zero-Daemon WASM/WebGPU + `llama.cpp`/LM Studio/Ollama + Desktop HUD | https://github.com/BrianV1981/aim-grammar |
| **Grammarly Pro** | `$144.00/yr` (`$12/mo`) | `$30.00/mo` (`$360/yr`) | 20+ languages, Brand Tones, Snippets, Style Guides, 2,000 AI prompts/mo | https://www.grammarly.com/plans |
| **LanguageTool Premium** | `$69.90/yr` (`$5.83/mo`) | `$24.90/mo` (`$298.80/yr`) | 30+ languages, unlimited AI rephrases, 150k chars/check; free OSS self-host JVM server | https://languagetool.org/premium |
| **QuillBot Premium** | `$99.95/yr` (`$8.33/mo`) | `$19.95/mo` (`$239.40/yr`) | Unlimited paraphrasing modes, multi-language, plagiarism quota | https://quillbot.com/upgrade |
| **ProWritingAid Premium** | `$120.00/yr` (`$10/mo`) | `$30.00/mo` (`$360/yr`) | Also offers `$399` Lifetime Premium (`$699` Lifetime Pro); 25+ craft reports, Scrivener/Word | https://prowritingaid.com/pricing |

---

## 7. Honest Limitations & Open Roadmap

1. **Non-English Languages:** AIM Grammar (`v1.5.0`) now ships opt-in lazy-loaded offline **Spanish (`es`), French (`fr`), and German (`de`)** packs (`#53`, `0 B` English bundle delta); LanguageTool (30+ languages) and Grammarly Pro (20+ languages) still offer wider language coverage and deeper morphological parsers.
2. **Mobile Keyboards & Native MS Word Add-Ins:** Grammarly, LanguageTool, and ProWritingAid offer mature mobile keyboards and Office/Scrivener integrations; AIM Grammar ships store-packaged Chrome `.zip`, Firefox `.xpi`, VS Code `.vsix`, Obsidian bundles (`npm run package:all`), and compiled cross-platform **Tauri v2 Desktop Hotkey HUD** installers (`.exe`/`.msi`, `.deb`, `.dmg` via `#50`).
3. **Chrome Built-In Gemini Nano & Blind Human Preference Studies:** Track 5 (`#51`/`#68`) empirically benchmarks Zero-Daemon in-browser Tier 2 models (`CoEdIT-Small`, `T5-Base`, `SmolLM2-360M`, `Qwen2.5-0.5B`) with `0 B` post-cache CDP proof; proprietary Chrome Built-In Gemini Nano still requires a consumer Google Chrome profile with Optimization Guide weights, and `#52` blind human A/B preference trials remain on hold with zero fabricated vendor data.
4. **Corpus Scope:** Track 2 (`hostile-corpus.json`) was authored to test modern technical/casual writing failure modes; Track 6 now scales official JFLEG evaluation to all **747 sentences** with deterministic 1,000-resample paired bootstrap 95% confidence intervals (`p < 0.001`).

---

## 8. Reproduce This Study

```bash
npm run build
npm run benchmark
npm run benchmark:inbrowser
npm run benchmark:systemone
npm run benchmark:perf
```
