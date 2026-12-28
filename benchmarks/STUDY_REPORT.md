# AIM Grammar `v1.0.2` — Empirical Competitive Benchmark Study

> **Study Date:** 2026-12-28
> **Version:** `v1.0.2` (5-workspace aligned; all 3 tracks + 5 screenshots + 5 charts freshly generated on `v1.0.2`)
> **Reproducibility Policy:** Zero synthetic or extrapolated metrics. Every latency, accuracy score, false-positive count, outbound byte total, heap measurement, and screenshot in this study was generated directly by scripts in [`benchmarks/`](./) and persisted to [`benchmarks/results/`](./results/). Unscraped competitors are explicitly marked `"Not measured"`.

---

## 1. Executive Summary

![Deep Competitive Breakdown — 10-Axis Scorecard](./assets/chart-05-deep-competitor-matrix.png)

| Dimension | Vanilla Harper WASM | LanguageTool Cloud (Free API, `$0/yr`) | AIM Grammar Tier 0 (Local WASM) | AIM Grammar Tier 0+3 (Local Ollama `qwen2.5vl:3b`) |
|---|---|---|---|---|
| **JFLEG Academic GLEU+ (50-sent uniform stride)** | `49.49` | `50.57` | `48.49` | **`52.73`** (+2.16 vs. LT Free API) |
| **JFLEG Academic GLEU+ (Full 747 sentences)** | `48.81` | *(rate-limited)* | `48.55` (`F0.5=37.88`) | *(50-sent stride)* |
| **Core Median Latency / Sentence** | `3.70 ms` | `231.66 ms` | **`4.14 ms`** (56× faster than cloud) | **`187.48 ms`** combined (`4.14 ms` T0 + `183.12 ms` Ollama) |
| **Code/CLI False Positives (10 clean dev prompts)** | `17 FPs` (`9/10` corrupted) | `11 FPs` (`5/10` corrupted) | **`0 FPs` (`0/10` corrupted)** | N/A (masked by Tier 0) |
| **Mixed Code + Typos Clean Pass (Fixed + 0% Corruption)** | `0/10` (`9/10` corrupted) | `0/10` (`9/10` corrupted) | **`10/10` (`0/10` corrupted)** | N/A |
| **Casual Slang Spelling False Positives (10 prompts)** | `7 FPs` | `8 FPs` | **`0 FPs`** (`17/17` Pro register clashes caught) | N/A |
| **Messy Typing 1-Click Fix Rate (10 prompts)** | `70%` (`7/10`) | `60%` (`6/10`) | **`100%` (`10/10`)** | `90%` (`9/10`) |
| **Anti-AI-Slop Cliché Detection (27 clichés)** | `0/27` (`0%`) | `0/27` (`0%`) | **`27/27` (`100%`)** | N/A |
| **Unconfounded Voice Retention (10 flawed drafts)** | N/A | N/A | N/A | **`87.3%` Jaccard / `97.5%` contr.** (`100%` typos) vs. `83.2%` / `97.5%` standard polish |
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
  2. **AIM Grammar Tier 0 (`@aim-grammar/core@1.0.2`):** `AimLinter` (Harper WASM + syntax masking + QWERTY/Damerau reranker + 14 context grammar rules + guarded merged-word splitter + 3-branch stray-semicolon healer + 5 Living Language packs + Code-Switching Shield + Anti-AI-Slop rules) + `computeBulkFix('safe')`.
  3. **LanguageTool Cloud API (Free Tier, `$0/yr`):** Live HTTPS `POST https://api.languagetool.org/v2/check` (`LanguageTool 6.9-SNAPSHOT`), paced at `3,350 ms` per request to honor public rate limits (`<20 req/min`), recording exact HTTP latency, outbound UTF-8 payload bytes, and `premiumHint` presence. Paid LanguageTool Premium (`$69.90/yr`) extra style rules and AI paraphrases were not evaluated via the public API.
  4. **AIM Grammar Tier 0+3 (Local Ollama):** Tier 0 `AimLinter` followed by production `AimAIClient.rewriteText(..., 'minimal_voice_lock')` backed by local `ollama` (`qwen2.5vl:3b` on `http://127.0.0.1:11434`, `0 B` external WAN egress), reporting combined Tier 0 + Tier 3 latency (`187.48 ms` median; `183.12 ms` Ollama-only).
  5. **AIM Grammar Live MV3 Extension (`v1.0.2`):** Compiled `apps/extension/dist` loaded directly in Playwright Chromium with Chrome DevTools Protocol (`Performance` + `Network`) telemetry.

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
| Vanilla Harper WASM | Full 747 | `48.81 ± 0.81` | `51.99%` | `19.79%` | `39.22` | `30.25%` | `3.80 ms` | `8.77 ms` | `0 B` |
| AIM Grammar Tier 0 | Full 747 | `48.55 ± 0.83` | `50.96%` | `18.69%` | `37.88` | `31.33%` | `4.04 ms` | `8.73 ms` | `0 B` |
| Source (Unmodified) | Stride 50 | `40.52 ± 2.77` | `100.00%` | `0.00%` | `0.00` | `24.00%` | — | — | `0 B` |
| Vanilla Harper WASM | Stride 50 | `49.49 ± 3.12` | `65.79%` | `23.58%` | `48.45` | `32.00%` | `3.70 ms` | `8.42 ms` | `0 B` |
| AIM Grammar Tier 0 | Stride 50 | `48.49 ± 3.23` | `59.38%` | `18.45%` | `41.13` | `32.00%` | `4.14 ms` | `7.41 ms` | `0 B` |
| LanguageTool Cloud (Free API v6.9) | Stride 50 | `50.57 ± 3.17` | `63.04%` | `29.59%` | **`51.42`** | **`36.00%`** | `231.66 ms` | `358.12 ms` | `5,870 B` |
| **AIM Tier 0+3 (Ollama `qwen2.5vl:3b`)** | Stride 50 | **`52.73 ± 2.20`** | `46.43%` | **`52.85%`** | `47.58` | `32.00%` | **`187.48 ms`** | `421.62 ms` | **`0 B`** |

---

## 4. Track 2 — Hostile Real-World Writing Corpus (60 Prompts, 6 Categories)

Raw outputs: [`results/hostile-corpus-results.json`](./results/hostile-corpus-results.json). Corpus source: [`hostile-corpus.json`](./hostile-corpus.json).

![Track 2 — Hostile Real-World Writing Corpus](./assets/chart-02-hostile-corpus.png)

### Category-by-Category Breakdown (`v1.0.2`)
- **Category A — Clean Code, CLI, Markdown & Tech Prose (10 prompts):**
  - Vanilla Harper: `17` false positives, **`9/10` corrupted** on auto-fix.
  - LanguageTool Cloud Free API: `11` false positives, **`5/10` corrupted**.
  - **AIM Grammar Tier 0 (`v1.0.2`):** **`0` false positives, `0/10` corrupted (`0%` corruption)**.
- **Category B — Living Language Slang & Code-Switching (10 prompts):**
  - Casual Spelling False Positives: Vanilla Harper `7`, LanguageTool Cloud Free API `8`, **AIM Tier 0 `0`**.
  - Professional Register Code-Switching Shield: AIM Tier 0 flagged **`17/17` (`100.0%`)** casual slang terms as soft sky-blue register advisories (never calling them typos).
- **Category C — Messy Real-World Typing (10 prompts):**
  - LanguageTool Cloud Free API: **`6/10` (`60%`)** (`the;morning → themorning`, `Thankyou → Thank-you`, missed `Their going` and `Your welcome`).
  - Vanilla Harper: **`7/10` (`70%`)**.
  - **AIM Grammar Tier 0 (`v1.0.2`):** **`10/10` (`100.0%`)**.
  - **AIM Grammar Tier 3 (Local Ollama):** **`9/10` (`90%`)** (paraphrased `recieve → get` in `messy-01`, which is fluent English but failed the strict substring check).
- **Category D — Anti-AI-Slop Cliché Detection (27 clichés across 10 prompts):**
  - Vanilla Harper: `0/27` (`0.0%`) | LanguageTool Cloud Free API: `0/27` (`0.0%`) | **AIM Grammar Tier 0:** **`27/27` (`100.0%`)**.
- **Category E — Unconfounded Voice Preservation Ablation (10 human-voiced drafts each containing 1 genuine typo, same `qwen2.5vl:3b` model):**
  - Local Voice DNA extracted: `Crisp & Direct` (`11.6` words/sent, `0.96` contraction ratio, `0.23` formality score).
  - **Treatment (`AIM Voice-Lock + Voice DNA`):** **`100%`** typos fixed (`10/10`), **`87.3%`** mean token Jaccard retention vs. typo-fixed reference, **`97.5%`** contraction retention, `0.93` words sentence-length drift, `0` AI-slop clichés injected.
  - **Unconfounded Control (`Standard Grammar & Clarity Polish`, no forced business/formal instruction, no Voice-Lock/DNA):** **`100%`** typos fixed (`10/10`), **`83.2%`** mean token Jaccard retention (`-4.1 pts`), **`97.5%`** contraction retention, `0.85` words sentence-length drift, `0` AI-slop clichés injected.
  - *Honest takeaway:* Removing the formal-tone prompt confound narrowed the contraction gap to parity (`97.5%` vs. `97.5%`) while confirming a clean **`+4.1` percentage-point lexical voice-retention advantage** (`87.3%` vs. `83.2%`) at identical `100%` typo-fix accuracy.
- **Category F — Mixed Code + Real Typos (10 realistic PR/Slack prompts):**
  - Vanilla Harper: **`0/10` clean passes** (`9/10` corrupted protected code/URLs).
  - LanguageTool Cloud Free API: **`0/10` clean passes** (`9/10` corrupted — e.g., `` `npm run teh_build` → `NPM run the_build` ``, `` `user_profle_id` → `user_profile_id` ``, `` `--disable-gpu-vsync` → `--disable-GPU-vsync` ``).
  - **AIM Grammar Tier 0 (`v1.0.2`):** **`10/10` (`100.0%`) clean passes** and **`0/10` code corruptions**.

---

## 5. Track 3 — Live Chromium MV3 Browser Telemetry, Privacy Audit & Offline Survival (`v1.0.2`)

Raw outputs: [`results/browser-telemetry.json`](./results/browser-telemetry.json) (freshly captured on `v1.0.2`, repo-relative `extensionPath: "apps/extension/dist"`).

![Track 3 — Latency, Memory Scaling, Zero-Trust Privacy & Offline Survival](./assets/chart-03-latency-privacy.png)

### Scaling Curve (5 timed trials each, live `v1.0.2` `apps/extension/dist` in Chromium MV3)

| Document Size | Typos Detected | Viewport Underlines Rendered | E2E Paint Median (incl. 220ms debounce) | E2E Paint p95 | Clean Chromium Heap | AIM MV3 Heap | Heap Delta |
|---|---:|---:|---:|---:|---:|---:|---:|
| **100 words** | `4` | `4` | `287.58 ms` | `307.86 ms` | `1.95 MB` | `3.37 MB` | **`+1.42 MB`** |
| **1,500 words** | `52` | `5` | `322.28 ms` | `335.94 ms` | `2.05 MB` | `3.50 MB` | **`+1.45 MB`** |
| **5,000 words** | `168` | `4` | `422.37 ms` | `437.36 ms` | `2.21 MB` | `4.08 MB` | **`+1.87 MB`** |

### External Zero-Trust CDP Privacy Audit
- **Canaries injected:** `CANARY_SSN_999-00-1234`, `sk-canary-secret-token-987654`, `project_titan_confidential_merger`.
- **CDP `Network.requestWillBeSent` + Playwright Context Capture:** **`0` external requests**, **`0 B` external bytes**, **`0` canary leaks** (`PASS_ZERO_BYTES`).
- **Contrast with LanguageTool Cloud Free API during this study:** `100` API calls sent **`10,851 B`** of draft text to `api.languagetool.org` and returned a `premiumHint` upsell on **`100/100` (`100%`)** responses.

### Airplane-Mode Survival (`Network.emulateNetworkConditions(offline=true)`)
- **AIM Grammar MV3 (`v1.0.2`):** **`100.0%` (`5/5`)** — inline linting, 1-click bulk fix, `/today` Slash Snippets, double-click Offline Micro-Thesaurus, and `Alt+Click` Slang Decoder all passed offline.
- **LanguageTool Cloud API:** **`0.0%`** (`OFFLINE_FAILED`; note LanguageTool also offers a separate free open-source self-hosted Java/Docker server for offline base-rule checking).

---

## 6. Verified Economic & Capability Comparison (Verified `2026-12-28`)

![Economic Reality — Annual TCO Comparison](./assets/chart-04-tco-pricing.png)

| Vendor / Plan | Annual Rate | Monthly Rate | Notable Tier Details | Official Source URL (Verified `2026-12-28`) |
|---|---|---|---|---|
| **AIM Grammar `v1.0.2`** | **`$0.00/yr`** | **`$0.00/mo`** | MIT open source; 0% paywalled; on-device WASM/WebGPU/Ollama | https://github.com/BrianV1981/aim-grammar |
| **Grammarly Pro** | `$144.00/yr` (`$12/mo`) | `$30.00/mo` (`$360/yr`) | 20+ languages, Brand Tones, Snippets, Style Guides, 2,000 AI prompts/mo | https://www.grammarly.com/plans |
| **LanguageTool Premium** | `$69.90/yr` (`$5.83/mo`) | `$24.90/mo` (`$298.80/yr`) | 30+ languages, unlimited AI rephrases, 150k chars/check; free OSS self-host JVM server | https://languagetool.org/premium |
| **QuillBot Premium** | `$99.95/yr` (`$8.33/mo`) | `$19.95/mo` (`$239.40/yr`) | Unlimited paraphrasing modes, multi-language, plagiarism quota | https://quillbot.com/upgrade |
| **ProWritingAid Premium** | `$120.00/yr` (`$10/mo`) | `$30.00/mo` (`$360/yr`) | Also offers `$399` Lifetime Premium (`$699` Lifetime Pro); 25+ craft reports, Scrivener/Word | https://prowritingaid.com/pricing |

---

## 7. Honest Limitations & Open Roadmap

1. **Non-English Languages:** LanguageTool supports 30+ languages and Grammarly Pro supports 20+ languages; AIM Grammar currently covers 5 English dialects.
2. **Mobile Keyboards & Native MS Word Add-Ins:** Grammarly, LanguageTool, and ProWritingAid offer mature mobile keyboards and Office/Scrivener integrations; AIM Grammar's VS Code, Obsidian, and Tauri Desktop apps are currently typechecked scaffolds pending packaging/store release.
3. **Neural Fluency vs. Minimal-Edit Precision:** On JFLEG Stride 50, AIM Tier 0+3 (`qwen2.5vl:3b`) beat LanguageTool Cloud Free API in fluency GLEU+ (`52.73` vs. `50.57`) and recall (`52.85%` vs. `29.59%`), while LanguageTool retained higher narrow Edit F₀.₅ (`51.42` vs. `47.58`) because generative SLMs occasionally rephrase valid words (e.g., `recieve → get` in `messy-01`).
4. **Corpus Scope:** Track 2 (`hostile-corpus.json`) was authored to test modern technical/casual writing failure modes; independent external benchmarks (such as JFLEG in Track 1) remain essential to prevent overfitting.

---

## 8. Reproduce This Study

```bash
npm run build
npm run benchmark
```
