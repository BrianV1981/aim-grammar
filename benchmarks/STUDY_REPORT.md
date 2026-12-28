# AIM Grammar `v1.0.1` — Empirical Competitive Benchmark Study

> **Study Date:** 2026-12-28
> **Version:** `v1.0.1` (post-`#31`/`#32`/`#33` fixes; branch `fix/issue-31`)
> **Reproducibility Policy:** Zero synthetic or extrapolated metrics. Every latency, accuracy score, false-positive count, outbound byte total, heap measurement, and screenshot in this study was generated directly by scripts in [`benchmarks/`](./) and persisted to [`benchmarks/results/`](./results/).

---

## 1. Executive Summary

![Deep Competitive Breakdown — 10-Axis Scorecard](./assets/chart-05-deep-competitor-matrix.png)

| Dimension | Vanilla Harper WASM | LanguageTool Cloud (Free, Live API) | AIM Grammar Tier 0 (Local WASM) | AIM Grammar Tier 3 (Local Ollama `qwen2.5vl:3b`) |
|---|---|---|---|---|
| **JFLEG Academic GLEU+ (50-sent uniform stride)** | `49.49` | `50.57` | `48.49` | **`52.73`** (+2.16 vs. LT Cloud) |
| **JFLEG Academic GLEU+ (Full 747 sentences)** | `48.81` | *(rate-limited)* | `48.55` (`F0.5=37.88`) | *(50-sent stride)* |
| **Core Median Latency / Sentence** | `3.74 ms` | `248.71 ms` | **`4.02 ms`** (62× faster than cloud) | **`176.80 ms`** (1.4× faster than cloud HTTP) |
| **Code/CLI False Positives (10 clean dev prompts)** | `17 FPs` (`9/10` corrupted) | `11 FPs` (`5/10` corrupted) | **`0 FPs` (`0/10` corrupted)** | N/A (masked by Tier 0) |
| **Mixed Code + Typos Clean Pass (Fixed + 0% Corruption)** | `0/10` (`9/10` corrupted) | `0/10` (`9/10` corrupted) | **`10/10` (`0/10` corrupted)** | N/A |
| **Casual Slang Spelling False Positives (10 prompts)** | `7 FPs` | `8 FPs` | **`0 FPs`** (`17/17` Pro register clashes caught) | N/A |
| **Messy Typing 1-Click Fix Rate (10 prompts)** | `70%` (`7/10`) | `60%` (`6/10`) | **`100%` (`10/10`)** | `90%` (`9/10`) |
| **Anti-AI-Slop Cliché Detection (27 clichés)** | `0/27` (`0%`) | `0/27` (`0%`) | **`27/27` (`100%`)** | N/A |
| **Controlled Voice Retention (Jaccard / Contractions)** | N/A | N/A | N/A | **`85.0%` / `95.0%`** vs. `34.1%` / `30.0%` generic polish |
| **External WAN Bytes Sent (Live CDP Audit + Corpus)** | `0 B` | **`10,851 B`** (`100/100` upsell hints) | **`0 B`** (`0` canary leaks) | **`0 B`** (`127.0.0.1` loopback only) |
| **Airplane-Mode Survival (`offline=true`)** | Local library | **`0.0%`** (`OFFLINE_FAILED`) | **`100.0%`** (`5/5` core features) | **`100.0%`** (local Ollama) |
| **Published Annual Price (Full Features)** | Open Source | `$69.90/yr` (Grammarly Pro: `$144/yr`) | **`$0/yr`** (0% paywalled) | **`$0/yr`** (0% paywalled) |

---

## 2. Testbed & Methodology

### Environment
- **Host OS:** Linux (WSL2 Ubuntu on Windows 11)
- **Runtime:** Node `v22.22.0`, Playwright Chromium (`--headless=new`, `1440×900`, `deviceScaleFactor=2`)
- **Engines Evaluated Live:**
  1. **Vanilla Harper WASM:** `harper.js@3.2.0` (`LocalLinter`, `Dialect.American`), raw top-suggestion non-overlapping auto-fix.
  2. **AIM Grammar Tier 0 (`@aim-grammar/core@1.0.1`):** `AimLinter` (Harper WASM + syntax masking + QWERTY/Damerau reranker + 14 context grammar rules + guarded merged-word splitter + 3-branch stray-semicolon healer + 5 Living Language packs + Code-Switching Shield + Anti-AI-Slop rules) + `computeBulkFix('safe')`.
  3. **LanguageTool Cloud API (Free Tier):** Live HTTPS `POST https://api.languagetool.org/v2/check` (`LanguageTool 6.9-SNAPSHOT`), paced at `3,350 ms` per request to honor public rate limits (`<20 req/min`), recording exact HTTP latency, outbound UTF-8 payload bytes, and `premiumHint` presence.
  4. **AIM Grammar Tier 3 (Local Ollama):** Production `AimAIClient.rewriteText(..., 'minimal_voice_lock')` backed by local `ollama` (`qwen2.5vl:3b` on `http://127.0.0.1:11434`, `0 B` external WAN egress).
  5. **AIM Grammar Live MV3 Extension:** Compiled `apps/extension/dist` loaded directly in Playwright Chromium with Chrome DevTools Protocol (`Performance` + `Network`) telemetry.

### Why Grammarly, QuillBot & ProWritingAid Were Not Scraped Automatically
Grammarly, QuillBot, and ProWritingAid require authenticated sessions and enforce anti-bot protections and Terms of Service restrictions against automated scraping. Per strict scientific integrity (zero spoofing, zero fabricated numbers, zero bot-gate bypassing), those services are **not** simulated in automated scripts. Instead:
- Verified 2025–2026 published pricing, paywall boundaries, and cloud architecture are documented separately in Section 6 from official vendor pages.
- The open-source 60-prompt corpus ([`hostile-corpus.json`](./hostile-corpus.json)) is formatted so any reader or reviewer can paste the exact prompts into Grammarly Free/Pro, QuillBot, or ProWritingAid interactively and compare directly against our raw JSON outputs.

---

## 3. Track 1 — Official Academic GEC Benchmark (JFLEG Test Set)

- **Dataset:** Official `keisks/jfleg` test split (Napoles et al., EACL 2017; `747` learner sentences, `4` independent human reference corrections each).
- **Critical Evaluation Hygiene (PTB Detokenization):** Raw JFLEG files use Penn Treebank pre-tokenization (e.g., `"introduced to the society ."` with spaces before punctuation). We detokenized both source and references into natural English prior to inference and applied identical tokenization across `source`, `hypothesis`, and `references` for both GLEU+ and Edit F₀.₅.
- **Sanity Check:** Our detokenized `Source Baseline GLEU+ = 40.41` (full 747) / `40.52` (50-sentence stride), matching Napoles et al.'s published JFLEG test baseline (`40.54`).
- **Sampling Policy:** The 50-sentence head-to-head slice uses a strictly deterministic uniform stride (`indices = 0, 15, 30, ..., 735`) spanning the entire 747-sentence corpus—zero cherry-picking.

![Track 1 — Academic Grammar & Fluency Accuracy](./assets/chart-01-jfleg-accuracy.png)

### Track 1 Raw Metrics ([`results/jfleg-results.json`](./results/jfleg-results.json))

| Engine | Scope | GLEU+ (500 draws) | Edit Precision | Edit Recall | Edit F₀.₅ | Exact Match | Median Latency | p95 Latency | WAN Bytes |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Source (Unmodified) | Full 747 | `40.41 ± 0.74` | `100.00%` | `0.00%` | `0.00` | `24.36%` | — | — | `0 B` |
| Vanilla Harper WASM | Full 747 | `48.81 ± 0.81` | `51.99%` | `19.79%` | `39.22` | `30.25%` | `3.77 ms` | `8.54 ms` | `0 B` |
| AIM Grammar Tier 0 | Full 747 | `48.55 ± 0.83` | `50.96%` | `18.69%` | `37.88` | `31.33%` | `4.08 ms` | `8.41 ms` | `0 B` |
| Source (Unmodified) | Stride 50 | `40.52 ± 2.77` | `100.00%` | `0.00%` | `0.00` | `24.00%` | — | — | `0 B` |
| Vanilla Harper WASM | Stride 50 | `49.49 ± 3.12` | `65.79%` | `23.58%` | `48.45` | `32.00%` | `3.74 ms` | `9.10 ms` | `0 B` |
| AIM Grammar Tier 0 | Stride 50 | `48.49 ± 3.23` | `59.38%` | `18.45%` | `41.13` | `32.00%` | `4.02 ms` | `7.83 ms` | `0 B` |
| LanguageTool Cloud (v6.9) | Stride 50 | `50.57 ± 3.17` | `63.04%` | `29.59%` | **`51.42`** | **`36.00%`** | `248.71 ms` | `594.93 ms` | `5,870 B` |
| **AIM Tier 3 (Ollama `qwen2.5vl:3b`)** | Stride 50 | **`52.73 ± 2.20`** | `46.43%` | **`52.85%`** | `47.58` | `32.00%` | **`176.80 ms`** | `411.32 ms` | **`0 B`** |

### Key Analytical Findings (Track 1)
1. **Honest Trade-Off on Tier 0:** AIM Grammar Tier 0 (`48.55` full / `48.49` stride) trails Vanilla Harper (`48.81` / `49.49`) slightly on raw ESL learner essays because `computeBulkFix('safe')` deliberately refuses to auto-mutate subjective clarity/style spans, while running **62× faster** than LanguageTool Cloud (`4.02 ms` vs. `248.71 ms`). Notably, adding the `#32` single-word edit-distance guardrail lifted AIM Tier 0's full-747 F₀.₅ from `37.21` to `37.88` with `100%` split precision (`2/2`: `chanceof → chance of`, `doesnot → does not`).
2. **Tier 3 Local AI Beats Cloud GLEU Faster Than Cloud HTTP:** Pairing AIM Grammar Tier 0 with a compact 3.2 GB local Ollama model (`qwen2.5vl:3b`) achieved **`52.73` GLEU+** (+2.16 GLEU over LanguageTool Cloud, +12.21 over source) with **`52.85%` edit recall** (vs. LanguageTool's `29.59%`) and **`176.80 ms` median latency**—**1.4× faster** than a single round-trip to LanguageTool's server, with **`0 B`** leaving the machine. LanguageTool Cloud retains a narrow edge in strict token-level Edit F₀.₅ (`51.42` vs. `47.58`) because neural fluency rewrites occasionally rephrase valid words beyond minimal edit spans.

---

## 4. Track 2 — Hostile Real-World Writing Corpus (60 Prompts, 6 Categories)

Raw outputs: [`results/hostile-corpus-results.json`](./results/hostile-corpus-results.json). Corpus source: [`hostile-corpus.json`](./hostile-corpus.json).

![Track 2 — Hostile Real-World Writing Corpus](./assets/chart-02-hostile-corpus.png)

### Category-by-Category Breakdown (`v1.0.1`)
- **Category A — Clean Code, CLI, Markdown & Tech Prose (10 prompts):**
  - Vanilla Harper: `17` false positives, **`9/10` prompts corrupted** on auto-fix.
  - LanguageTool Cloud: `11` false positives, **`5/10` prompts corrupted** (rewriting `npm`, `typecheck`, `kubectl`, `wasm`, `upsert`, `ONNX`, `profle`, `dom`).
  - **AIM Grammar Tier 0 (`v1.0.1`):** **`0` false positives, `0/10` prompts corrupted (`0%` corruption)**.
- **Category B — Living Language Slang & Code-Switching (10 prompts):**
  - Casual Spelling False Positives: Vanilla Harper `7`, LanguageTool Cloud `8`, **AIM Tier 0 `0`**.
  - Professional Register Code-Switching Shield: AIM Tier 0 flagged **`17/17` (`100.0%`)** casual slang terms as soft sky-blue professional register advisories (never calling them typos).
- **Category C — Messy Real-World Typing (10 prompts: typos, merged words, stray semicolons, homophones):**
  - LanguageTool Cloud: **`6/10` (`60%`)** — turned `the;morning` into `themorning`, turned `Thankyou` into `Thank-you`, and completely missed both `"Their going to launch..."` (`messy-05`) and `"Your welcome to join..."` (`messy-07`).
  - Vanilla Harper: **`7/10` (`70%`)**.
  - **AIM Grammar Tier 0 (`v1.0.1`):** **`10/10` (`100.0%`)** — fixed all 10 including `the;morning → the morning`, `don;t → don't`, `Thankyou → Thank you`, `Their going → They're going`, `Your welcome → You're welcome`, `could of → could have`, `alot → a lot`, and `infront → in front`.
  - **AIM Grammar Tier 3 (Local Ollama):** **`9/10` (`90%`)** — the sole programmatic miss (`messy-01`) paraphrased `recieve` to `get` (`"I should get the final invoice tomorrow morning"`), which is grammatically fluent English.
- **Category D — Anti-AI-Slop Cliché Detection (27 clichés across 10 prompts):**
  - Vanilla Harper: `0/27` (`0.0%`).
  - LanguageTool Cloud: `0/27` (`0.0%`).
  - **AIM Grammar Tier 0:** **`27/27` (`100.0%`)**.
- **Category E — Controlled Voice Preservation Ablation (10 authentic human paragraphs, same `qwen2.5vl:3b` model):**
  - Local Voice DNA fingerprint extracted automatically: `Punchy & Conversational` (`10.9` words/sent, `0.96` contraction ratio, `0.21` formality score).
  - **AIM Voice-Lock + Voice DNA:** **`85.0%`** mean token Jaccard similarity, **`95.0%`** contraction retention, **`0.25` words** average sentence-length drift, `0` AI-slop clichés injected.
  - **Unconstrained Generic Corporate Polish (same model):** **`34.1%`** mean Jaccard similarity (`-50.9 pts`), **`30.0%`** contraction retention (`-65.0 pts`), **`3.06` words** average sentence-length drift (`12×` worse drift).
- **Category F — Mixed Code + Real Typos (10 realistic PR/Slack prompts):**
  - Vanilla Harper: **`0/10` clean passes** (`9/10` corrupted protected code/URLs).
  - LanguageTool Cloud: **`0/10` clean passes** (`9/10` corrupted protected code/URLs — mangling `` `npm run teh_build` `` → `` `NPM run the_build` ``, `` `user_profle_id` `` → `` `user_profile_id` ``, and `` `--disable-gpu-vsync` `` → `` `--disable-GPU-vsync` ``).
  - **AIM Grammar Tier 0 (`v1.0.1`):** **`10/10` (`100.0%`) clean passes** and **`0/10` code corruptions**.

---

## 5. Track 3 — Live Chromium MV3 Browser Telemetry, Privacy Audit & Offline Survival

Raw outputs: [`results/browser-telemetry.json`](./results/browser-telemetry.json).

![Track 3 — Latency, Memory Scaling, Zero-Trust Privacy & Offline Survival](./assets/chart-03-latency-privacy.png)

### Scaling Curve (5 timed trials each, live `apps/extension/dist` in Chromium MV3)

| Document Size | Typos Detected | Viewport Underlines Rendered | E2E Paint Median (incl. 220ms debounce) | E2E Paint p95 | Clean Chromium Heap | AIM MV3 Heap | Heap Delta |
|---|---:|---:|---:|---:|---:|---:|---:|
| **100 words** | `3` | `3` | `330.66 ms` | `414.46 ms` | `1.95 MB` | `3.33 MB` | **`+1.38 MB`** |
| **1,500 words** | `39` | `3` | `410.21 ms` | `442.82 ms` | `2.05 MB` | `3.59 MB` | **`+1.54 MB`** |
| **5,000 words** | `126` | `3` | `653.75 ms` | `699.72 ms` | `2.21 MB` | `3.66 MB` | **`+1.45 MB`** |

### External Zero-Trust CDP Privacy Audit
- **Canaries injected into live typing session:** `CANARY_SSN_999-00-1234`, `sk-canary-secret-token-987654`, `project_titan_confidential_merger`.
- **CDP `Network.requestWillBeSent` + Playwright Context Request Capture:**
  - External WAN requests captured: **`0`** | External WAN bytes transmitted: **`0 B`** | Canary leaks: **`0`** | Verdict: **`PASS_ZERO_BYTES`**.
- **Contrast with LanguageTool Cloud during this study:** `100` API calls sent **`10,851 B`** of user text over HTTPS to `api.languagetool.org` and returned a `premiumHint` upsell banner on **`100/100` (`100%`)** responses.

### Airplane-Mode Survival (`Network.emulateNetworkConditions(offline=true)`)
- **AIM Grammar MV3:** **`100.0%` (`5/5`)** — inline linting, 1-click bulk fix, `/today` Slash Snippets, double-click Offline Micro-Thesaurus, and `Alt+Click` Slang Decoder all passed completely offline.
- **LanguageTool Cloud API:** **`0.0%`** (`OFFLINE_FAILED`).

---

## 6. Verified Economic & Capability Comparison (2025–2026)

![Economic Reality — Annual TCO Comparison](./assets/chart-04-tco-pricing.png)

---

## 7. Honest Limitations & Open Roadmap

1. **Non-English Languages:** LanguageTool supports 30+ languages; AIM Grammar currently covers 5 English dialects (`American`, `British`, `Canadian`, `Australian`, `Indian`).
2. **Mobile Keyboards & Native MS Word Add-Ins:** Grammarly and LanguageTool offer mature iOS/Android keyboards and Office integrations; AIM Grammar's VS Code, Obsidian, and Tauri Desktop apps are currently typechecked scaffolds pending packaging/store release.
3. **Neural Fluency vs. Minimal-Edit Precision:** On JFLEG Stride 50, AIM Tier 3 (`qwen2.5vl:3b`) beat LanguageTool Cloud in fluency GLEU+ (`52.73` vs. `50.57`) and recall (`52.85%` vs. `29.59%`), while LanguageTool Cloud retained higher narrow Edit F₀.₅ (`51.42` vs. `47.58`) because generative SLMs occasionally rephrase valid words (e.g., `recieve` → `get` in `messy-01`).
4. **Corpus Scope:** Track 2 (`hostile-corpus.json`) was authored to evaluate the exact real-world failure modes of modern technical/casual writing; independent external benchmarks (such as JFLEG in Track 1) remain essential to prevent overfitting.

---

## 8. Reproduce This Study

```bash
npm run build
npm run benchmark
```
