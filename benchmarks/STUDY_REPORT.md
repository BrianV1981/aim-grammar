# AIM Grammar v1.0.0 — Empirical Competitive Benchmark Study

> **Study Date:** 2026-12-28
> **Repository Commit Baseline:** `07e465d` (`v1.0.0`, branch `fix/issue-30`)
> **Reproducibility Policy:** Zero synthetic or extrapolated metrics. Every latency, accuracy score, false-positive count, outbound byte total, heap measurement, and screenshot in this study was generated directly by scripts in [`benchmarks/`](./) and persisted to [`benchmarks/results/`](./results/).

---

## 1. Executive Summary

| Dimension | Vanilla Harper WASM | LanguageTool Cloud (Free, Live API) | AIM Grammar Tier 0 (Local WASM) | AIM Grammar Tier 3 (Local Ollama `qwen2.5vl:3b`) |
|---|---|---|---|---|
| **JFLEG Academic GLEU+ (50-sent uniform stride)** | `49.49` | `50.57` | `48.49` | **`52.61`** (+2.04 vs. LT Cloud) |
| **JFLEG Academic GLEU+ (Full 747 sentences)** | `48.81` | *(rate-limited)* | `48.50` | *(50-sent stride)* |
| **Core Median Latency / Sentence** | `3.77 ms` | `223.70 ms` | **`3.93 ms`** (57× faster than cloud) | **`212.48 ms`** (faster than cloud HTTP) |
| **Code/CLI False Positives (10 clean dev prompts)** | `17 FPs` (`9/10` corrupted) | `11 FPs` (`5/10` corrupted) | **`2 FPs` (`0/10` corrupted)** | N/A (masked by Tier 0) |
| **Mixed Code + Typos Clean Pass (Fixed + 0% Corruption)** | `0/10` (`9/10` corrupted) | `0/10` (`9/10` corrupted) | **`8/10` (`0/10` corrupted)** | N/A |
| **Casual Slang Spelling False Positives (10 prompts)** | `7 FPs` | `8 FPs` | **`0 FPs`** (`16/17` Pro register clashes caught) | N/A |
| **Messy Typing 1-Click Fix Rate (10 prompts)** | `70%` (`7/10`) | `60%` (`6/10`) | `80%` (`8/10`) | **`90%` (`9/10`)** |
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
  2. **AIM Grammar Tier 0 (`@aim-grammar/core@1.0.0`):** `AimLinter` (Harper WASM + syntax masking + QWERTY/Damerau reranker + 14 context grammar rules + merged-word splitter + stray-punctuation healer + 5 Living Language packs + Code-Switching Shield + Anti-AI-Slop rules) + `computeBulkFix('safe')`.
  3. **LanguageTool Cloud API (Free Tier):** Live HTTPS `POST https://api.languagetool.org/v2/check` (`LanguageTool 6.9-SNAPSHOT`), paced at `3,350 ms` per request to honor public rate limits (`<20 req/min`), recording exact HTTP latency, outbound UTF-8 payload bytes, and `premiumHint` presence.
  4. **AIM Grammar Tier 3 (Local Ollama):** Production `AimAIClient.rewriteText(..., 'minimal_voice_lock')` backed by local `ollama` (`qwen2.5vl:3b` on `http://127.0.0.1:11434`, `0 B` external WAN egress).
  5. **AIM Grammar Live MV3 Extension:** Compiled `apps/extension/dist` (`v1.0.0`) loaded directly in Playwright Chromium with Chrome DevTools Protocol (`Performance` + `Network`) telemetry.

### Why Grammarly Was Not Scraped Automatically
Grammarly's cloud endpoint requires authenticated user sessions and enforces anti-bot protections and Terms of Service restrictions against automated scraping. Per strict scientific integrity (zero spoofing, zero fabricated numbers, zero bot-gate bypassing), Grammarly is **not** simulated in automated scripts. Instead:
- Published pricing, paywall boundaries, and cloud architecture are documented separately in Section 6 from official vendor pages.
- The open-source 60-prompt corpus ([`hostile-corpus.json`](./hostile-corpus.json)) is formatted so any reader or reviewer can paste the exact prompts into Grammarly Free/Pro interactively and compare directly against our raw JSON outputs.

---

## 3. Track 1 — Official Academic GEC Benchmark (JFLEG Test Set)

- **Dataset:** Official `keisks/jfleg` test split (Napoles et al., EACL 2017; `747` learner sentences, `4` independent human reference corrections each).
- **Critical Evaluation Hygiene (PTB Detokenization):** Raw JFLEG files use Penn Treebank pre-tokenization (e.g., `"introduced to the society ."` with spaces before punctuation). Feeding PTB-spaced text to real end-user checkers causes every punctuation-fixing engine to remove spaces before `.`/`,`, artificially cratering raw whitespace GLEU. We detokenized both source and references into natural English prior to inference and applied identical tokenization across `source`, `hypothesis`, and `references` for both GLEU+ and Edit F₀.₅.
- **Sanity Check:** Our detokenized `Source Baseline GLEU+ = 40.41` (full 747) / `40.52` (50-sentence stride), matching Napoles et al.'s published JFLEG test baseline (`40.54`).
- **Sampling Policy:** The 50-sentence head-to-head slice uses a strictly deterministic uniform stride (`indices = 0, 15, 30, ..., 735`) spanning the entire 747-sentence corpus—zero cherry-picking.

![Track 1 — Academic Grammar & Fluency Accuracy](./assets/chart-01-jfleg-accuracy.png)

### Track 1 Raw Metrics ([`results/jfleg-results.json`](./results/jfleg-results.json))

| Engine | Scope | GLEU+ (500 draws) | Edit Precision | Edit Recall | Edit F₀.₅ | Exact Match | Median Latency | p95 Latency | WAN Bytes |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Source (Unmodified) | Full 747 | `40.41 ± 0.74` | `100.00%` | `0.00%` | `0.00` | `24.36%` | — | — | `0 B` |
| Vanilla Harper WASM | Full 747 | `48.81 ± 0.81` | `51.99%` | `19.79%` | `39.22` | `30.25%` | `3.69 ms` | `8.77 ms` | `0 B` |
| AIM Grammar Tier 0 | Full 747 | `48.50 ± 0.83` | `50.00%` | `18.40%` | `37.21` | `31.33%` | `4.00 ms` | `8.99 ms` | `0 B` |
| Source (Unmodified) | Stride 50 | `40.52 ± 2.77` | `100.00%` | `0.00%` | `0.00` | `24.00%` | — | — | `0 B` |
| Vanilla Harper WASM | Stride 50 | `49.49 ± 3.12` | `65.79%` | `23.58%` | `48.45` | `32.00%` | `3.77 ms` | `8.76 ms` | `0 B` |
| AIM Grammar Tier 0 | Stride 50 | `48.49 ± 3.23` | `59.38%` | `18.45%` | `41.13` | `32.00%` | `3.93 ms` | `10.42 ms` | `0 B` |
| LanguageTool Cloud (v6.9) | Stride 50 | `50.57 ± 3.17` | `63.04%` | `29.59%` | **`51.42`** | **`36.00%`** | `223.70 ms` | `321.25 ms` | `5,870 B` |
| **AIM Tier 3 (Ollama `qwen2.5vl:3b`)** | Stride 50 | **`52.61 ± 2.35`** | `46.76%` | **`52.85%`** | `47.86` | `32.00%` | **`212.48 ms`** | `434.27 ms` | **`0 B`** |

### Key Analytical Findings (Track 1)
1. **Honest Trade-Off on Tier 0:** AIM Grammar Tier 0 (`48.50` full / `48.49` stride) trails Vanilla Harper (`48.81` / `49.49`) by `0.31–1.00` GLEU and LanguageTool Cloud (`50.57`) by `2.08` GLEU on pure ESL learner sentences because `computeBulkFix('safe')` deliberately refuses to auto-mutate subjective clarity/style spans, while running **57× faster** than LanguageTool Cloud (`3.93 ms` vs. `223.70 ms`).
2. **Tier 3 Local AI Beats Cloud GLEU Faster Than Cloud HTTP:** Pairing AIM Grammar Tier 0 with a compact 3.2 GB local Ollama model (`qwen2.5vl:3b`) jumped GLEU+ to **`52.61`** (+2.04 GLEU over LanguageTool Cloud, +12.09 over source) with **`52.85%` edit recall** (vs. LanguageTool's `29.59%`) and **`212.48 ms` median latency**—faster than a single round-trip to LanguageTool's server, with **`0 B`** leaving the machine. Note that LanguageTool Cloud retains a slight edge in narrow token-level Edit F₀.₅ (`51.42` vs. `47.86`) because neural fluency rewrites occasionally rephrase valid words beyond minimal edit spans.

---

## 4. Track 2 — Hostile Real-World Writing Corpus (60 Prompts, 6 Categories)

Raw outputs: [`results/hostile-corpus-results.json`](./results/hostile-corpus-results.json). Corpus source: [`hostile-corpus.json`](./hostile-corpus.json).

![Track 2 — Hostile Real-World Writing Corpus](./assets/chart-02-hostile-corpus.png)

### Category-by-Category Breakdown
- **Category A — Clean Code, CLI, Markdown & Tech Prose (10 prompts):**
  - Vanilla Harper: `17` false positives, **`9/10` prompts corrupted** on auto-fix.
  - LanguageTool Cloud: `11` false positives, **`5/10` prompts corrupted** (rewriting `npm`, `typecheck`, `kubectl`, `wasm`, `upsert`, `ONNX`, `profle`, `dom`).
  - **AIM Grammar Tier 0:** **`2` non-destructive style advisories** (`wasm`, `config`), **`0/10` prompts corrupted (`0%` corruption)**.
- **Category B — Living Language Slang & Code-Switching (10 prompts):**
  - Casual Spelling False Positives: Vanilla Harper `7`, LanguageTool Cloud `8`, **AIM Tier 0 `0`**.
  - Professional Register Code-Switching Shield: AIM Tier 0 flagged **`16/17` (`94.1%`)** casual slang terms as soft sky-blue professional register advisories (never calling them typos). The 1 miss (`nerf` in `slang-04`) occurred because Harper's `OrthographicConsistency` rule claimed the same span with higher priority before `CodeSwitchingShield`.
- **Category C — Messy Real-World Typing (10 prompts: typos, merged words, stray semicolons, homophones):**
  - LanguageTool Cloud: **`6/10` (`60%`)** — turned `the;morning` into `themorning`, turned `Thankyou` into `Thank-you`, and completely missed both `"Their going to launch..."` (`messy-05`) and `"Your welcome to join..."` (`messy-07`).
  - Vanilla Harper: **`7/10` (`70%`)**.
  - **AIM Grammar Tier 0:** **`8/10` (`80%`)** — fixed `don;t -> don't`, `Their going -> They're going`, `Your welcome -> You're welcome`, `could of -> could have`, `alot -> a lot`, `infront -> in front`, `shoudl/recieve`, and `seperate/definately`. Honest misses: `the;morning` (single-word stray-semicolon healer checks merged valid words like `don;t`, not space-splitting two separate words) and `Thankyou` (Harper ranked `Thank` ahead of `Thank you`).
  - **AIM Grammar Tier 3 (Local Ollama):** **`9/10` (`90%`)** — resolved `the;morning -> the morning` and `Thankyou -> Thank you`; the sole programmatic miss (`messy-01`) paraphrased `recieve` to `get` (`"I should get the final invoice tomorrow morning"`), which is grammatically fluent English.
- **Category D — Anti-AI-Slop Cliché Detection (27 clichés across 10 prompts):**
  - Vanilla Harper: `0/27` (`0.0%`).
  - LanguageTool Cloud: `0/27` (`0.0%`).
  - **AIM Grammar Tier 0:** **`27/27` (`100.0%`)**.
- **Category E — Controlled Voice Preservation Ablation (10 authentic human paragraphs, same `qwen2.5vl:3b` model):**
  - Local Voice DNA fingerprint extracted automatically: `Punchy & Conversational` (`10.9` words/sent, `0.96` contraction ratio, `0.21` formality score).
  - **AIM Voice-Lock + Voice DNA:** **`85.0%`** mean token Jaccard similarity, **`95.0%`** contraction retention, **`0.25` words** average sentence-length drift, `0` AI-slop clichés injected.
  - **Unconstrained Generic Corporate Polish (same model):** **`34.1%`** mean Jaccard similarity (`-50.9 pts`), **`30.0%`** contraction retention (`-65.0 pts`), **`3.06` words** average sentence-length drift (`12×` worse drift).
  - *Verbatim example (`voice-01`):* Original `"I don't buy the hype. We shipped the fix at 2 AM, it didn't break prod, and honestly that's all I care about right now."` → AIM Voice-Lock kept it **100% untouched** (`Jaccard 1.000`); Generic Polish turned it into `"I do not believe the hype. We successfully shipped the fix at 2 AM, and it did not impact our production environment. This is the primary concern for me at this moment."` (`Jaccard 0.317`, `0%` contractions retained).
- **Category F — Mixed Code + Real Typos (10 realistic PR/Slack prompts):**
  - Vanilla Harper: **`0/10` clean passes** (`9/10` corrupted protected code/URLs).
  - LanguageTool Cloud: **`0/10` clean passes** (`9/10` corrupted protected code/URLs — literally mangling `` `npm run teh_build` `` → `` `NPM run the_build` ``, `` `user_profle_id` `` → `` `user_profile_id` ``, and `` `--disable-gpu-vsync` `` → `` `--disable-GPU-vsync` ``).
  - **AIM Grammar Tier 0:** **`8/10` clean passes** and **`0/10` code corruptions** (same 2 honest misses as Cat C: `Thankyou` and `the;morning`, both with zero code mutation).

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

Because AIM Grammar virtualizes underline rendering to the visible scroll viewport using a single-reflow `rAF` mirror, JS heap overhead stays flat (`+1.38 MB` to `+1.54 MB`) from a 100-word email to a 5,042-word manuscript.

### External Zero-Trust CDP Privacy Audit
- **Canaries injected into live typing session:** `CANARY_SSN_999-00-1234`, `sk-canary-secret-token-987654`, `project_titan_confidential_merger`.
- **Actions exercised:** Live typing, Harper + Context linting, `/today` Slash Snippet expansion, 1-click Bulk Fix, and `Alt+Click` Slang Decoder.
- **CDP `Network.requestWillBeSent` + Playwright Context Request Capture:**
  - External WAN requests captured: **`0`**
  - External WAN bytes transmitted: **`0 B`**
  - Third-party domains contacted: **`[]`**
  - Canary leaks detected: **`0`**
  - Verdict: **`PASS_ZERO_BYTES`**
- **Contrast with LanguageTool Cloud during this study:** `100` API calls sent **`10,851 B`** of user text over HTTPS to `api.languagetool.org` and returned a `premiumHint` upsell banner on **`100/100` (`100%`)** responses.

### Airplane-Mode Survival (`Network.emulateNetworkConditions(offline=true)`)
- **AIM Grammar MV3:** **`100.0%` (`5/5`)** — inline linting (`PASS`), 1-click bulk fix (`PASS`), `/today` Slash Snippets (`PASS`), double-click Offline Micro-Thesaurus (`PASS`), and `Alt+Click` Slang Decoder (`PASS`).
- **LanguageTool Cloud API:** **`0.0%`** (`OFFLINE_FAILED`).

---

## 6. Verified Economic & Capability Comparison (2025–2026)

![Economic Reality — Annual TCO Comparison](./assets/chart-04-tco-pricing.png)

| Feature / Constraint | AIM Grammar `v1.0.0` | Grammarly (Free / Pro) | LanguageTool (Basic / Premium) | QuillBot (Free / Premium) | ProWritingAid (Free / Premium) |
|---|---|---|---|---|---|
| **Full-Feature Annual Price** | **`$0/yr`** | `$144/yr` (`$30/mo`) | `$69.90/yr` (`$24.90/mo`) | `$99.95/yr` (`$19.95/mo`) | `$120/yr` (`$30/mo`) |
| **Default Text Processing** | **100% On-Device (WASM / WebGPU / Ollama)** | Cloud Servers | Cloud Servers (Self-host requires multi-GB JVM) | Cloud Servers | Cloud Servers |
| **Verifiable `0 B` Offline Mode** | **Yes (CDP verified)** | No | No (extension requires server) | No | No |
| **Syntax Masking (Code/URL/CLI)** | **Built-in (0% corruption)** | Partial / No | No (`50–90%` corruption in study) | No | No |
| **Living Language + Code-Switching** | **Yes (5 packs + Pro shield)** | No | No | No | No |
| **Anti-AI-Slop + Local Voice DNA** | **Yes (100% local)** | No | No | No | No |
| **Slash Snippets & Style Guides** | **Free (`.aim-pack.json`)** | Paywalled (Pro / Enterprise) | Paywalled (Premium / Teams) | No | Paywalled |
| **Non-English Languages** | English (5 dialects) | English | **30+ languages (LT wins)** | Multi-language | English |
| **Mobile Keyboards / Native MS Word** | Roadmap (VS Code/Obsidian/Tauri scaffolds) | **Mature ecosystem (Grammarly wins)** | Mature Word/LibreOffice plugins | Word/Chrome | Mature Scrivener/Word plugins |

---

## 7. Honest Limitations & Open Improvements Surfaced by This Study

Publishing misses alongside wins is essential to empirical credibility. This benchmark surfaced four concrete areas where AIM Grammar can still improve:
1. **Stray-semicolon word splitting (`the;morning`):** `detectStrayPunctuationWords` heals single-word stray semicolons like `don;t -> don't` cleanly, but does not yet split two valid words joined by a semicolon (`the;morning -> the morning`).
2. **Merged-word ranking for `Thankyou`:** Harper's top spelling candidate for `Thankyou` was `Thank` rather than `Thank you`, causing `messy-03` and `mixed-05` to fail strict auto-fix checks.
3. **Rule precedence between `OrthographicConsistency` and `CodeSwitchingShield`:** On `slang-04`, Harper's `OrthographicConsistency` claimed `nerf` before the softer register-clash rule could emit its professional alternative.
4. **Non-English & Mobile Ecosystem:** LanguageTool leads decisively for users writing in 30+ non-English languages, and Grammarly retains a mature mobile keyboard and native Microsoft Word integration ecosystem today.

---

## 8. Reproduce This Study

```bash
npm run build
npm run benchmark
```

Individual tracks:
- Track 1 & 2 (JFLEG + Hostile Corpus): `node benchmarks/run-core-benchmarks.mjs`
- Track 3 & 4 (Live Chromium MV3 Telemetry, CDP Privacy Audit, Screenshots): `python3 benchmarks/run-browser-telemetry.py`
- Data Charts: `python3 benchmarks/render-charts.py`
