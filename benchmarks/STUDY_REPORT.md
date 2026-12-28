# AIM Grammar `v1.2.0` — Empirical Competitive Benchmark Study

> **Study Date:** 2026-12-28
> **Version:** `v1.2.0` (5-workspace + Tauri aligned; Tracks 1–4 measured on `v1.1.0` core baseline + Track 5 `#51` Zero-Ollama In-Browser AI measured live on `v1.2.0` offscreen; 5 live screenshots + 6 `@2x` charts)
> **Reproducibility Policy:** Zero synthetic or extrapolated metrics. Every latency, accuracy score, false-positive count, outbound byte total, heap measurement, and screenshot in this study was generated directly by scripts in [`benchmarks/`](./) and persisted to [`benchmarks/results/`](./results/). Unscraped competitors are explicitly marked `"Not measured"`.

---

## 1. Executive Summary

![Deep Competitive Breakdown — 10-Axis Scorecard](./assets/chart-05-deep-competitor-matrix.png)

| Dimension | Vanilla Harper WASM | LanguageTool Cloud (Free API, `$0/yr`) | AIM Grammar Tier 0 (Local WASM) | AIM Grammar Tier 0+3 (Local Ollama `qwen2.5vl:3b` + Minimal-Edit Guard) |
|---|---|---|---|---|
| **JFLEG Academic GLEU+ (50-sent uniform stride)** | `49.49` | `50.57` | **`50.71`** | **`61.56`** (+10.99 vs. LT Free API) |
| **JFLEG Token Edit F₀.₅ (50-sent uniform stride)** | `48.45` | `51.42` | `50.39` | **`63.06`** (+11.64 vs. LT Free API) |
| **JFLEG Academic GLEU+ (Full 747 sentences)** | `48.81` (`F0.5=39.22`) | *(rate-limited)* | **`49.26`** (`F0.5=40.32`) | *(50-sent stride)* |
| **Core Median Latency / Sentence** | `5.03 ms` | `221.05 ms` | **`5.20 ms`** (42× faster than cloud) | **`218.19 ms`** combined (`5.20 ms` T0 + `209.07 ms` Ollama) |
| **Code/CLI False Positives (10 clean dev prompts)** | `17 FPs` (`9/10` corrupted) | `11 FPs` (`5/10` corrupted) | **`0 FPs` (`0/10` corrupted)** | N/A (masked by Tier 0) |
| **Mixed Code + Typos Clean Pass (Fixed + 0% Corruption)** | `0/10` (`9/10` corrupted) | `0/10` (`9/10` corrupted) | **`10/10` (`0/10` corrupted)** | N/A |
| **Casual Slang Spelling False Positives (10 prompts)** | `7 FPs` | `8 FPs` | **`0 FPs`** (`17/17` Pro register clashes caught) | N/A |
| **Messy Typing 1-Click Fix Rate (10 prompts)** | `70%` (`7/10`) | `60%` (`6/10`) | **`100%` (`10/10`)** | **`100%` (`10/10`)** |
| **Anti-AI-Slop Cliché Detection (27 clichés)** | `0/27` (`0%`) | `0/27` (`0%`) | **`27/27` (`100%`)** | N/A |
| **Unconfounded Voice Retention (10 flawed drafts)** | N/A | N/A | N/A | **`95.2%` Jaccard / `97.5%` contr.** (`100%` typos) vs. `83.2%` / `97.5%` standard polish |
| **External WAN Bytes Sent (Live CDP Audit + 100 calls)** | `0 B` | **`10,851 B`** (`100/100` upsell hints) | **`0 B`** (`0` canary leaks) | **`0 B`** (`127.0.0.1` loopback only) |
| **Airplane-Mode Survival (`offline=true`)** | Core library | **`0.0%`** Cloud (Free self-host JVM offline) | **`100.0%` (`5/5` core features)** | **`100.0%`** (local Ollama) |
| **Tested Tier Cost (vs. Paid Tier)** | `$0/yr` (OSS) | `$0/yr` Free API (`$69.90/yr` Paid Premium not tested) | **`$0/yr`** (MIT, 0% paywalled) | **`$0/yr`** (MIT, 0% paywalled) |

---

## 2. Testbed & Methodology

### Environment
- **Host OS:** Linux (WSL2 Ubuntu on Windows 11)
- **Runtime:** Node `v22.22.0`, Playwright Chromium (`--headless=new`, `1440×900`, `deviceScaleFactor=2`)
- **Engines Evaluated Live:**
  1. **Vanilla Harper WASM:** `harper.js@3.2.0` (`LocalLinter`, `Dialect.American`), raw top-suggestion non-overlapping auto-fix.
  2. **AIM Grammar Tier 0 (`@aim-grammar/core@1.1.0`):** `AimLinter` (Harper WASM + syntax masking + QWERTY/Damerau reranker + 21 deterministic context/agreement/article/irregular-tense rules + guarded merged-word splitter + 3-branch stray-semicolon healer + 5 Living Language packs + Code-Switching Shield + Anti-AI-Slop rules) + `computeBulkFix('safe')`.
  3. **LanguageTool Cloud API (Free Tier, `$0/yr`):** Live HTTPS `POST https://api.languagetool.org/v2/check` (`LanguageTool 6.9-SNAPSHOT`), paced at `3,350 ms` per request to honor public rate limits (`<20 req/min`), recording exact HTTP latency, outbound UTF-8 payload bytes, and `premiumHint` presence. Paid LanguageTool Premium (`$69.90/yr`) extra style rules and AI paraphrases were not evaluated via the public API.
  4. **AIM Grammar Tier 0+3 (Local Ollama + Minimal-Edit Guard):** Tier 0 `AimLinter` followed by production `AimAIClient.rewriteText(..., 'minimal_voice_lock')` backed by local `ollama` (`qwen2.5vl:3b` on `http://127.0.0.1:11434`, `0 B` external WAN egress) with deterministic post-diff `applyMinimalEditGuard`, reporting combined Tier 0 + Tier 3 latency (`218.19 ms` median; `209.07 ms` Ollama-only).
  5. **AIM Grammar Live MV3 Extension (`v1.1.0`):** Compiled `apps/extension/dist` loaded directly in Playwright Chromium with Chrome DevTools Protocol (`Performance` + `Network`) telemetry.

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

### Track 1 Raw Metrics ([`results/jfleg-results.json`](./results/jfleg-results.json))

| Engine | Scope | GLEU+ (500 draws) | Edit Precision | Edit Recall | Edit F₀.₅ | Exact Match | Median Latency | p95 Latency | WAN Bytes |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Source (Unmodified) | Full 747 | `40.41 ± 0.74` | `100.00%` | `0.00%` | `0.00` | `24.36%` | — | — | `0 B` |
| Vanilla Harper WASM | Full 747 | `48.81 ± 0.81` | `51.99%` | `19.79%` | `39.22` | `30.25%` | `4.50 ms` | `10.41 ms` | `0 B` |
| **AIM Grammar Tier 0** | Full 747 | **`49.26 ± 0.83`** | **`52.31%`** | **`21.04%`** | **`40.32`** | **`31.46%`** | `4.73 ms` | `10.57 ms` | `0 B` |
| Source (Unmodified) | Stride 50 | `40.52 ± 2.77` | `100.00%` | `0.00%` | `0.00` | `24.00%` | — | — | `0 B` |
| Vanilla Harper WASM | Stride 50 | `49.49 ± 3.12` | `65.79%` | `23.58%` | `48.45` | `32.00%` | `5.03 ms` | `10.79 ms` | `0 B` |
| AIM Grammar Tier 0 | Stride 50 | `50.71 ± 3.19` | **`66.67%`** | `25.49%` | `50.39` | `36.00%` | `5.20 ms` | `11.19 ms` | `0 B` |
| LanguageTool Cloud (Free API v6.9) | Stride 50 | `50.57 ± 3.17` | `63.04%` | `29.59%` | `51.42` | `36.00%` | `221.05 ms` | `289.61 ms` | `5,870 B` |
| **AIM Tier 0+3 (Ollama `qwen2.5vl:3b` + Guard)** | Stride 50 | **`61.56 ± 3.35`** | `62.50%` | **`65.42%`** | **`63.06`** | **`46.00%`** | **`218.19 ms`** | `487.33 ms` | **`0 B`** |

---

## 4. Track 2 — Hostile Real-World Writing Corpus (60 Prompts, 6 Categories)

Raw outputs: [`results/hostile-corpus-results.json`](./results/hostile-corpus-results.json). Corpus source: [`hostile-corpus.json`](./hostile-corpus.json).

![Track 2 — Hostile Real-World Writing Corpus](./assets/chart-02-hostile-corpus.png)

### Category-by-Category Breakdown (`v1.1.0`)
- **Category A — Clean Code, CLI, Markdown & Tech Prose (10 prompts):**
  - Vanilla Harper: `17` false positives, **`9/10` corrupted** on auto-fix.
  - LanguageTool Cloud Free API: `11` false positives, **`5/10` corrupted**.
  - **AIM Grammar Tier 0 (`v1.1.0`):** **`0` false positives, `0/10` corrupted (`0%` corruption)**.
- **Category B — Living Language Slang & Code-Switching (10 prompts):**
  - Casual Spelling False Positives: Vanilla Harper `7`, LanguageTool Cloud Free API `8`, **AIM Tier 0 `0`**.
  - Professional Register Code-Switching Shield: AIM Tier 0 flagged **`17/17` (`100.0%`)** casual slang terms as soft sky-blue register advisories (never calling them typos).
- **Category C — Messy Real-World Typing (10 prompts):**
  - LanguageTool Cloud Free API: **`6/10` (`60%`)** (`the;morning → themorning`, `Thankyou → Thank-you`, missed `Their going` and `Your welcome`).
  - Vanilla Harper: **`7/10` (`70%`)**.
  - **AIM Grammar Tier 0 (`v1.1.0`):** **`10/10` (`100.0%`)**.
  - **AIM Grammar Tier 3 (Local Ollama + Minimal-Edit Guard):** **`10/10` (`100.0%`)** (Minimal-Edit Guard eliminated the prior `recieve → get` synonym swap in `messy-01`).
- **Category D — Anti-AI-Slop Cliché Detection (27 clichés across 10 prompts):**
  - Vanilla Harper: `0/27` (`0.0%`) | LanguageTool Cloud Free API: `0/27` (`0.0%`) | **AIM Grammar Tier 0:** **`27/27` (`100.0%`)**.
- **Category E — Unconfounded Voice Preservation Ablation (10 human-voiced drafts each containing 1 genuine typo, same `qwen2.5vl:3b` model):**
  - Local Voice DNA extracted: `Crisp & Direct` (`11.6` words/sent, `0.96` contraction ratio, `0.23` formality score).
  - **Treatment (`AIM Voice-Lock + Voice DNA + Minimal-Edit Guard`):** **`100%`** typos fixed (`10/10`), **`95.2%`** mean token Jaccard retention vs. typo-fixed reference, **`97.5%`** contraction retention, `0.40` words sentence-length drift, `0` AI-slop clichés injected.
  - **Unconfounded Control (`Standard Grammar & Clarity Polish`, no forced business/formal instruction, no Voice-Lock/DNA):** **`100%`** typos fixed (`10/10`), **`83.2%`** mean token Jaccard retention (`-12.0 pts`), **`97.5%`** contraction retention, `0.85` words sentence-length drift, `0` AI-slop clichés injected.
  - *Takeaway:* Adding the deterministic `applyMinimalEditGuard` post-diff guard raised lexical voice retention from `87.3%` to **`95.2%`** (`+12.0` percentage points over standard polish) while maintaining `100%` typo-fix accuracy and cutting sentence-length drift by more than half (`0.40` vs. `0.85` words).
- **Category F — Mixed Code + Real Typos (10 realistic PR/Slack prompts):**
  - Vanilla Harper: **`0/10` clean passes** (`9/10` corrupted protected code/URLs).
  - LanguageTool Cloud Free API: **`0/10` clean passes** (`9/10` corrupted — e.g., `` `npm run teh_build` → `NPM run the_build` ``, `` `user_profle_id` → `user_profile_id` ``, `` `--disable-gpu-vsync` → `--disable-GPU-vsync` ``).
  - **AIM Grammar Tier 0 (`v1.1.0`):** **`10/10` (`100.0%`) clean passes** and **`0/10` code corruptions**.

---

## 5. Track 3 — Live Chromium MV3 Browser Telemetry, Privacy Audit & Offline Survival (`v1.1.0`)

Raw outputs: [`results/browser-telemetry.json`](./results/browser-telemetry.json) (freshly captured on `v1.1.0`, repo-relative `extensionPath: "apps/extension/dist"`).

![Track 3 — Latency, Memory Scaling, Zero-Trust Privacy & Offline Survival](./assets/chart-03-latency-privacy.png)

### Scaling Curve (5 timed trials each, live `v1.1.0` `apps/extension/dist` in Chromium MV3)

| Document Size | Typos Detected | Viewport Underlines Rendered | E2E Paint Median (incl. 220ms debounce) | E2E Paint p95 | Clean Chromium Heap | AIM MV3 Heap | Heap Delta |
|---|---:|---:|---:|---:|---:|---:|---:|
| **100 words** | `4` | `4` | `294.50 ms` | `350.88 ms` | `1.95 MB` | `3.40 MB` | **`+1.45 MB`** |
| **1,500 words** | `52` | `5` | `336.62 ms` | `352.79 ms` | `2.05 MB` | `3.50 MB` | **`+1.45 MB`** |
| **5,000 words** | `168` | `4` | `465.09 ms` | `472.63 ms` | `2.21 MB` | `4.43 MB` | **`+2.22 MB`** |

### External Zero-Trust CDP Privacy Audit
- **Canaries injected:** `CANARY_SSN_999-00-1234`, `sk-canary-secret-token-987654`, `project_titan_confidential_merger`.
- **CDP `Network.requestWillBeSent` + Playwright Context Capture:** **`0` external requests**, **`0 B` external bytes**, **`0` canary leaks** (`PASS_ZERO_BYTES`).
- **Contrast with LanguageTool Cloud Free API during this study:** `100` API calls sent **`10,851 B`** of draft text to `api.languagetool.org` and returned a `premiumHint` upsell on **`100/100` (`100%`)** responses.

### Airplane-Mode Survival (`Network.emulateNetworkConditions(offline=true)`)
- **AIM Grammar MV3 (`v1.1.0`):** **`100.0%` (`5/5`)** — inline linting, 1-click bulk fix, `/today` Slash Snippets, double-click Offline Micro-Thesaurus, and `Alt+Click` Slang Decoder all passed offline.
- **LanguageTool Cloud API:** **`0.0%`** (`OFFLINE_FAILED`; note LanguageTool also offers a separate free open-source self-hosted Java/Docker server for offline base-rule checking).

---

## 5b. Track 5 — Zero-Ollama In-Browser Neural Benchmarks (`#51`)

Raw outputs: [`results/inbrowser-ai-results.json`](./results/inbrowser-ai-results.json) (captured live inside compiled Chromium MV3 `offscreen.html` + `offscreen.js` with `offlineOnly=true` and CDP `Network` auditing after one-time model caching).

![Track 5 — Zero-Ollama In-Browser Neural Benchmarks](./assets/chart-06-zero-ollama-tiers.png)

| In-Browser Engine (Zero Ollama Installed) | Device | Cold Cache Load | Peak JS Heap | JFLEG Stride 50 GLEU+ | Edit F₀.₅ | Hostile Cat C | Combined Median Latency | Post-Cache WAN (CDP) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **AIM Tier 0+2: `CoEdIT-Small` (`q8` SIMD WASM)** | `wasm` | `3.45 s` | **`30.60 MB`** | **`52.61 ± 3.17`** (+2.04 vs. LT Free) | **`50.12`** | **`9/10`** | **`265.83 ms`** | **`0 B` (`PASS_ZERO_BYTES`)** |
| AIM Tier 0+2: `Qwen2.5-0.5B-Instruct` (`q4` WASM) | `wasm` | `22.23 s` | `40.21 MB` | `44.55 ± 2.21` | `31.88` | `5/10` | `7,712.81 ms` | **`0 B` (`PASS_ZERO_BYTES`)** |
| AIM Tier 0+2: `SmolLM2-360M-Instruct` (`q8` WASM) | `wasm` | `9.90 s` | `19.16 MB` | `36.31 ± 2.61` | `22.00` | `9/10` | `3,068.84 ms` | **`0 B` (`PASS_ZERO_BYTES`)** |
| AIM Tier 1: Chrome Built-In AI (`Gemini Nano`) | live probe | — | — | *Unavailable in open-source Chromium binary* | — | — | — | — |

### Key Empirical Discoveries from Track 5 (`#51`)
1. **Zero-Ollama Beats Cloud Fluency:** `CoEdIT-Small` (`~90 MB`, `q8` SIMD WASM) running entirely inside Chromium MV3 offscreen achieved **`52.61` GLEU+** (beating LanguageTool Cloud Free API's `50.57` by **`+2.04` GLEU+**) at **`265.83 ms`** combined median latency, **`30.60 MB`** peak JS heap, and **`0 B`** post-cache external WAN egress.
2. **Task-Trained Seq2Seq GEC Outperforms Sub-1B Chat SLMs for Grammar:** Dedicated 60M-param `CoEdIT-Small` outperformed general-purpose causal chat SLMs (`Qwen2.5-0.5B`: `44.55` GLEU+, `31.88` F₀.₅; `SmolLM2-360M`: `36.31` GLEU+, `22.00` F₀.₅) by **`+8.06` to `+16.30` GLEU+** and **`11×–29×` faster** on CPU WASM because sub-1B chat SLMs frequently over-rewrite valid prose or prepend chatty preambles. This empirically validates keeping `CoEdIT-Small` as the default Tier 2 GEC engine while reserving causal SLMs for Tone Rewrites and Grammar Tutor explanations.
3. **Production Bugs Caught & Fixed via Benchmarking:** Live Chromium profiling uncovered two real bugs fixed in `apps/extension/src/offscreen/index.ts`: (a) `isHardwareWebGpuAdapter()` now rejects software fallback WebGPU adapters (`swiftshader`, `llvmpipe`, `softpipe`, `Microsoft Basic Render Driver`), preventing a 25× slowdown on WSL2/VM/headless hosts; (b) `SmolLM2-360M-Instruct` is pinned to `q8` on WASM because 4-bit `q4` collapsed instruction adherence during warmup.
4. **Honest Tier 1 (`chrome_builtin` Gemini Nano) Disclosure:** Open-source Playwright Chromium (`HeadlessChrome/151`) does not ship Google's proprietary Optimization Guide / Gemini Nano weights (`proofreader: unavailable`, `rewriter: unavailable`, `languageModel: unavailable`). Per our zero-fabrication mandate, Tier 1 is reported honestly as unavailable in this binary rather than simulated.

---

## 6. Verified Economic & Capability Comparison (Verified `2026-12-28`)

![Economic Reality — Annual TCO Comparison](./assets/chart-04-tco-pricing.png)

| Vendor / Plan | Annual Rate | Monthly Rate | Notable Tier Details | Official Source URL (Verified `2026-12-28`) |
|---|---|---|---|---|
| **AIM Grammar `v1.2.0`** | **`$0.00/yr`** | **`$0.00/mo`** | MIT open source; 0% paywalled; on-device WASM/WebGPU/Ollama + Desktop HUD | https://github.com/BrianV1981/aim-grammar |
| **Grammarly Pro** | `$144.00/yr` (`$12/mo`) | `$30.00/mo` (`$360/yr`) | 20+ languages, Brand Tones, Snippets, Style Guides, 2,000 AI prompts/mo | https://www.grammarly.com/plans |
| **LanguageTool Premium** | `$69.90/yr` (`$5.83/mo`) | `$24.90/mo` (`$298.80/yr`) | 30+ languages, unlimited AI rephrases, 150k chars/check; free OSS self-host JVM server | https://languagetool.org/premium |
| **QuillBot Premium** | `$99.95/yr` (`$8.33/mo`) | `$19.95/mo` (`$239.40/yr`) | Unlimited paraphrasing modes, multi-language, plagiarism quota | https://quillbot.com/upgrade |
| **ProWritingAid Premium** | `$120.00/yr` (`$10/mo`) | `$30.00/mo` (`$360/yr`) | Also offers `$399` Lifetime Premium (`$699` Lifetime Pro); 25+ craft reports, Scrivener/Word | https://prowritingaid.com/pricing |

---

## 7. Honest Limitations & Open Roadmap

1. **Non-English Languages:** LanguageTool supports 30+ languages and Grammarly Pro supports 20+ languages; AIM Grammar currently covers 5 English dialects (opt-in multilingual packs tracked in `#53`).
2. **Mobile Keyboards & Native MS Word Add-Ins:** Grammarly, LanguageTool, and ProWritingAid offer mature mobile keyboards and Office/Scrivener integrations; AIM Grammar ships store-packaged Chrome `.zip`, Firefox `.xpi`, VS Code `.vsix`, Obsidian bundles (`npm run package:all`), and compiled cross-platform **Tauri v2 Desktop Hotkey HUD** installers (`.exe`/`.msi`, `.deb`, `.dmg` via `#50`).
3. **Chrome Built-In Gemini Nano & Blind Human Preference Studies:** Track 5 (`#51`) now empirically benchmarks zero-Ollama in-browser Tier 2 models (`CoEdIT-Small`, `SmolLM2-360M`, `Qwen2.5-0.5B`) with `0 B` post-cache CDP proof; proprietary Chrome Built-In Gemini Nano still requires a consumer Google Chrome profile with Optimization Guide weights, and blind human A/B preference trials (`#52`) are queued in Phase H.
4. **Corpus Scope:** Track 2 (`hostile-corpus.json`) was authored to test modern technical/casual writing failure modes; independent external benchmarks (such as JFLEG in Track 1) and blind human A/B preference studies (`#52`) remain essential to prevent overfitting.

---

## 8. Reproduce This Study

```bash
npm run build
npm run benchmark
npm run benchmark:inbrowser
```
