# We Benchmarked Our Zero-Daemon Local-First Grammar Engine Against Cloud Checkers — Here Are the Unedited Numbers (`v1.5.0`)

Most grammar tools sell you the same bargain: send every keystroke you write—work emails, proprietary code, private drafts—to someone else's cloud, pay **$70 to $144 a year**, and accept paywalls on snippets, style guides, and tone tools.

We built **[AIM Grammar](https://github.com/BrianV1981/aim-grammar)** (`v1.5.0`, Apache-2.0 licensed) to break that bargain: a **Zero-Daemon-by-default**, zero-paywall, 100% local-first grammar engine, AI assistant, Grammar Tutor, and compiled 3-OS Desktop Hotkey HUD running directly inside your browser on WebAssembly (`harper.js`), Chrome Built-In AI, and in-browser `CoEdIT-Small` / `T5-Base` WASM—with optional **Ollama-free `llama.cpp` (`llama-server`) & LM Studio** plus a **System-One Calibrated Decision Router** (`1-token logprobs`, `d1:3b`, or BYOK OpenRouter `Clef`/`Jev`) for power users.

Claims are cheap. Statistically tested benchmarks—and independent hostile audits—are not.

So we built an open, reproducible 6-track benchmark suite across **all 747 official JFLEG academic sentences** (with **1,000-resample paired bootstrap 95% confidence intervals**), **40 real-world Do-No-Harm drafts**, **60 hostile developer/slang/voice prompts**, a **live Chromium MV3 browser session instrumented with Chrome DevTools Protocol (CDP)**, **Zero-Daemon in-browser neural benchmarks**, and **live end-to-end timed System-One Pareto routing**. Here are the unedited `v1.5.0` numbers.

![AIM Grammar v1.5.0 — Live System-One Pareto Frontier & Full 747 Bootstrap Proof](../benchmarks/assets/chart-07-system-one-pareto.png)

![AIM Grammar v1.5.0 — 10-Axis Deep Competitive Breakdown](../benchmarks/assets/chart-05-deep-competitor-matrix.png)

---

## What We Tested (And What We Refused to Fake)

We benchmarked four live engines side by side:
1. **Vanilla Harper WASM (`harper.js@3.2.0`)** — Raw Rust-to-WASM baseline to measure what AIM Grammar's extra layers add (or cost).
2. **AIM Grammar Tier 0 (`v1.5.0`)** — Instant offline WASM engine with syntax masking, 4-token contextual LM reranking, 29 deterministic context/agreement/article/irregular-tense/real-word rules + Do-No-Harm Precision Shield, 3-branch stray-semicolon healing, edit-distance-guarded merged-word splitting, 5 Living Language packs, Code-Switching Shield, and Anti-AI-Slop rules.
3. **LanguageTool Cloud Free API (`6.9-SNAPSHOT`, `$0/yr`)** — Live HTTPS calls to `https://api.languagetool.org/v2/check`, politely paced under public rate limits, recording exact round-trip latency, outbound UTF-8 bytes, and upsell banners. *(Paid LanguageTool Premium at `$69.90/yr` adds extra rules and AI rephrases not tested via the free public endpoint; LanguageTool also offers a free open-source self-hosted Java/Docker server for offline base rules.)*
4. **AIM Grammar Tier 0+3 (Local Ollama `qwen2.5vl:3b` + Minimal-Edit Guard)** — Tier 0 `AimLinter` followed by production `AimAIClient` running a compact 3.2 GB model strictly on `127.0.0.1` (`0 B` WAN egress) with deterministic post-diff synonym/contraction protection, reporting combined Tier 0 + Tier 3 latency honestly.

**Why Grammarly, QuillBot, and ProWritingAid are marked `"Not measured"` in live rows:** Those services require authenticated accounts and enforce anti-bot protections and ToS restrictions against automated scraping. Zero latencies or drift scores are estimated or invented; only verified 2025–2026 published pricing and official capabilities are listed, and our open 60-prompt [`hostile-corpus.json`](../benchmarks/hostile-corpus.json) lets anyone test them interactively.

---

## Finding 1: A 3.2 GB Local Model Beat Cloud Free-API Fluency AND Edit F₀.₅ — With `0 B` External Egress

First, we evaluated academic Grammatical Error Correction on the official **JFLEG test corpus** (Napoles et al., EACL 2017—747 learner sentences with 4 human reference corrections each), scored with exact **GLEU+** (500 seeded Monte Carlo draws) and token-level **Edit F₀.₅**.

> **Methodological hygiene check:** Raw JFLEG text uses Penn Treebank spacing (`"society ."`). We detokenized source and references into natural English prior to inference and verified our unmodified `Source Baseline GLEU+ = 40.41` (full 747) / `40.52` (50-sentence stride)—matching the published paper's `40.54` baseline.

![Academic Grammar & Fluency Accuracy on Official JFLEG Corpus](../benchmarks/assets/chart-01-jfleg-accuracy.png)

### Zero-Daemon Proof: Pure Browser WASM Models Beat Cloud Free-API Accuracy (`#51` / `#68`)

What if a user installs **zero local daemons** (no Ollama, no `llama.cpp`, no LM Studio)? We benchmarked our Tier 2 Zero-Daemon in-browser models directly inside compiled `v1.5.0` Chromium MV3 `offscreen.html` (locked to `offlineOnly=true`, `applyMinimalEditGuard`, + CDP `0 B` audit after one-time weight caching):

![Zero-Daemon In-Browser Neural Benchmarks](../benchmarks/assets/chart-06-zero-ollama-tiers.png)

- **Tier 0 alone (`v1.5.0` Harper WASM + Do-No-Harm Shield + 29 rules, `4.30 ms`):** Already hits **`51.79` GLEU+ / `54.51` Edit F₀.₅** on JFLEG Stride-50 — beating LanguageTool Cloud Free (`50.57` GLEU+ / `51.42` F₀.₅, `206.31 ms`) on **both** metrics at **48× faster speed** and **`0 B` WAN** — while achieving **`40/40` (`0.0%` corruption) & `17/17` (`100%`) fixed** across all 40 real-world Do-No-Harm drafts!
- **Tier 0+2 `CoEdIT-Small` (`q8` SIMD WASM, ~90 MB, Zero-Daemon):** Achieved **`53.68` GLEU+** (`+3.11` over LanguageTool Cloud Free) and **`52.31` F₀.₅** (`9/10` Cat C) at **`173.50 ms`** combined median latency, **`30.99 MB`** peak JS heap, and **`0 B` post-cache WAN (`PASS_ZERO_BYTES`)**.
- **Tier 0+2 `T5-Base Grammar` (`q8` SIMD WASM, ~238 MB, Zero-Daemon):** Achieved **`64.81` GLEU+ / `77.24` F₀.₅** (`10/10` Cat C) at **`622.34 ms`** combined median latency, **`25.48 MB`** peak JS heap, and **`0 B` post-cache WAN**. *(Honest provenance note: `vennify/t5-base-grammar-correction` was fine-tuned on JFLEG-domain GEC data; `CoEdIT-Small` provides an independent out-of-domain Zero-Daemon baseline.)*
- **Honest SLM finding:** General sub-1B chat SLMs (`Qwen2.5-0.5B`: `44.55` GLEU+, `7.7s` WASM; `SmolLM2-360M`: `36.31` GLEU+, `3.1s` WASM) over-rewrite valid prose on raw GEC, confirming why AIM Grammar defaults Tier 2 GEC to dedicated task-trained `CoEdIT-Small` / `T5-Base` and reserves causal SLMs for Tone Rewrites and Grammar Tutor explanations.

### Live End-to-End System-One Routing & Full `747`-Sentence Bootstrap Proof (`#66` / `#68`)

On Stride-50 (zero replay, every sentence timed live end-to-end):

| Engine (`v1.5.0`, Live Measured) | JFLEG GLEU+ | Edit Recall | Edit F₀.₅ | False Positives | Live Median Latency | External WAN |
|---|---:|---:|---:|---:|---:|---:|
| Unmodified Source | `40.52` | `0.00%` | `0.00` | `0` | — | `0 B` |
| Vanilla Harper WASM | `49.49` | `23.58%` | `48.45` | `13` | `3.82 ms` | `0 B` |
| LanguageTool Cloud (Free API) | `50.57` | `29.59%` | `51.42` | `17` | `206.31 ms` | `5,870 B` |
| **AIM Tier 0 (`v1.5.0` Zero-Daemon WASM)** | **`51.79`** | `28.43%` | **`54.51`** | `12` | **`4.30 ms`** | **`0 B`** |
| **AIM System-1 `d1:3b` (`0` output tokens)** | `51.40` | `27.27%` | **`58.44`** | **`6`** | `34.93 ms` | **`0 B`** |
| **AIM 1-Token `logprobs` S1 (OpenAI API)†** | `50.38` | `24.75%` | **`55.56`** | **`6`** | `140.03 ms` | **`0 B`** |
| **AIM Live Hybrid S1→S2 (`esc>=0.30`, `30%` esc)** | `57.69` | `48.00%` | **`65.22`** | **`19`** | **`50.14 ms`** | **`0 B`** |
| AIM Always-On System-2 (`qwen2.5vl:3b`, `100%`) | `61.83` | `65.45%` | `63.16` | `43` | `927.89 ms` | `0 B` |

> `†` *Endpoint provenance:* The 1-Token `logprobs` S1 row was measured via our `logprobs_decisions` adapter over standard OpenAI-compatible loopback `/v1/chat/completions` (`qwen2.5vl:3b` on `127.0.0.1:11434`; wire-protocol-identical across `llama.cpp` `llama-server :8080/v1`, LM Studio `:1234/v1`, and Ollama — zero `/v1/systemone` dependency).

And across **all `747` official JFLEG sentences** (`1,000` paired bootstrap resamples, seed `20261228`):
- **AIM Tier 0 `v1.5.0` (`4.16 ms` median):** **`49.68` GLEU+ / `44.18` F₀.₅** (`95% CI [40.96, 47.29]`) — beats Vanilla Harper (`39.13` F₀.₅) by **`+5.05` F₀.₅ (`p < 0.001`)**.
- **AIM Live Hybrid S1→S2 (`35.9%` escalated — skipping `64.1%` of sentences, `60.62 ms` median):** **`55.28` GLEU+ / `52.18` F₀.₅** (`95% CI [49.56, 54.83]`) — beats Tier 0 by **`+8.00` F₀.₅ (`95% CI [+4.95, +11.26]`, `p < 0.001`)** and Vanilla Harper by **`+13.05` F₀.₅ (`p < 0.001`)**, with **`0 B` WAN egress**.
- **Ablations:** Our `#57` 4-token contextual LM lifts messy/homophone Top-1 accuracy from **`10.0% → 95.0%` (`+85.0 pts`, `0.05 ms/call`)**, and our `#53` opt-in `es`/`fr`/`de` packs add **`0 B`** to the English JS bundle (`100%` language detection).

---

## Finding 2: Unmasked Checkers Actively Corrupt Developer Code and CLI Flags

Academic ESL datasets don't contain backticks, database column names, shell commands, or URLs. Real work does.

We ran 20 developer-focused prompts—10 clean technical sentences (**Category A**) and 10 realistic Slack/PR drafts containing both real typos and protected code tokens (**Category F**)—through all three deterministic engines.

![Hostile Real-World Writing Corpus Results](../benchmarks/assets/chart-02-hostile-corpus.png)

- On **Category A (clean technical prose)**, Vanilla Harper fired **17 false positives** (`9/10` corrupted), LanguageTool Cloud Free API fired **11 false positives** (`5/10` corrupted), and **AIM Grammar Tier 0 (`v1.5.0`) had `0` false positives and `0/10` corruptions**.
- On **Category F (mixed code + real typos)**, **both Vanilla Harper and LanguageTool Cloud Free API scored `0/10` clean passes** (each corrupted **9/10** prompts). **AIM Grammar Tier 0 scored `10/10` clean passes with `0/10` code corruptions.**

Look at what LanguageTool Cloud Free API literally did to real developer messages during our live run:

| Original Draft | LanguageTool Cloud Free API Auto-Fix (Broken) | AIM Grammar Tier 0 (Protected) |
|---|---|---|
| ``Please run `npm run teh_build` and confirm you recieve...`` | ``Please run `NPM run the_build` and confirm you receive...`` | ``Please run `npm run teh_build` and confirm you receive...`` |
| ``We shoudl update `user_profle_id` before pushing...`` | ``We should update `user_profile_id` before pushing...`` | ``We should update `user_profle_id` before pushing...`` |
| ``That flag `--disable-gpu-vsync` definately fixes the flicker...`` | ``That flag `--disable-GPU-vsync` definitely fixes the flicker...`` | ``That flag `--disable-gpu-vsync` definitely fixes the flicker...`` |

AIM Grammar's syntax masking keeps code spans off-limits while fixing the prose around them:

![Live Chromium MV3 Proof #1 — Syntax Masking & Real-Time Underlines](../benchmarks/assets/01-inline-code-masking.png)

One click on **Fix Safe (4)** fixes all prose errors, leaves all technical tokens untouched, and prints a non-destructive red/green diff receipt with instant Undo:

![Live Chromium MV3 Proof #2 — 1-Click Safe Bulk Fix & Diff Receipt](../benchmarks/assets/02-bulk-fix-diff-receipt.png)

---

## Finding 3: Unconfounded Voice Preservation & 100% Offline AI-Slop Detection

During our audit, we threw out our initial Category E voice ablation because comparing a minimal-edit prompt against a formal business-rewrite prompt was a confounded strawman. Instead, we ran a strictly **unconfounded, matched ablation** on 10 punchy human paragraphs each containing 1 real typo, using the exact same local model (`qwen2.5vl:3b`):
- **Treatment (`AIM Voice-Lock + Voice DNA + Guard`):** `minimal_voice_lock` + local stylometric Voice DNA (`Crisp & Direct`, `11.6` words/sent, `0.96` contraction ratio) + deterministic `applyMinimalEditGuard`.
- **Control (`Standard Grammar & Clarity Polish`):** Plain *"Fix any spelling or grammar mistakes and polish the clarity and flow"* prompt with zero formal/corporate bias.

| Voice Metric (10 Flawed Human Drafts, Same Model) | Standard Grammar & Clarity Polish | AIM Voice-Lock + Voice DNA + Guard | Delta |
|---|---:|---:|---:|
| **Real Typos Fixed** | `100%` (`10/10`) | **`100%`** (`10/10`) | Parity |
| **Token Jaccard Voice Retention** | `83.2%` | **`97.3%`** | **`+14.1 pts`** |
| **Contraction Retention** | `97.5%` | **`97.5%`** | Parity |
| **Sentence-Length Drift** | `0.85 words` | **`0.25 words`** | **`-71%` drift** |
| **AI-Slop Clichés Injected** | `0` | **`0`** | Parity |

Even against a completely fair, non-corporate control prompt on the exact same model, Voice-Lock + Voice DNA + the Minimal-Edit Guard delivered **`+14.1` percentage points higher lexical voice retention** (`97.3%` vs. `83.2%`) at equal `100%` typo-fix accuracy.

Meanwhile, on **Category D (27 telltale AI clichés across 10 drafts)**—phrases like *"delve into"*, *"rich tapestry"*, *"seamlessly integrates"*, and *"in today's fast-paced digital landscape"*—Vanilla Harper caught `0/27`, LanguageTool Cloud Free API caught `0/27`, and **AIM Grammar caught `27/27` (`100%`)** completely offline, alongside our double-click WordNet-aligned Micro-Thesaurus:

![Live Chromium MV3 Proof #4 — Offline Micro-Thesaurus & Anti-AI-Slop Shield](../benchmarks/assets/04-micro-thesaurus-ai-slop.png)

---

## Finding 4: Living Language, Messy Typing & Code-Switching

- On **Category B (10 modern slang/gaming/dev sentences)**, Vanilla Harper threw **7 spelling false positives** and LanguageTool Cloud Free API threw **8**. **AIM Grammar Tier 0 threw `0` spelling false positives** on casual domains (`x.com`, `discord.com`, `reddit.com`)—and when switched to a Professional domain (`mail.google.com`, `linkedin.com`), our **Code-Switching Shield caught `17/17` (`100%`)** casual terms as soft, non-destructive register advisories.
- On **Category C (10 messy everyday typing slips)**, LanguageTool Cloud Free API scored `6/10`, Vanilla Harper scored `7/10`, and **both AIM Grammar Tier 0 (`v1.5.0`) and AIM Tier 3 (Ollama + Guard) scored `10/10` (`100%`)**.

![Live Chromium MV3 Proof #3 — Offline Living Language Slang Decoder](../benchmarks/assets/03-slang-decoder-lens.png)

---

## Finding 5: `0 B` External Traffic (Verified by CDP) and `100%` Airplane-Mode Survival

We loaded the compiled `v1.5.0` MV3 extension into Playwright Chromium, attached Chrome DevTools Protocol (`Network.enable` + `Performance.enable`), injected three synthetic canary secrets (`CANARY_SSN_999-00-1234`, `sk-canary-secret-token-987654`, `project_titan_confidential_merger`), and exercised linting, bulk fix, `/today` slash snippets, and `Alt+Click` decoding.

![Latency, Memory Scaling, Zero-Trust Privacy & Offline Survival](../benchmarks/assets/chart-03-latency-privacy.png)

- **External WAN requests captured by CDP:** **`0`** | **External bytes:** **`0 B`** | **Canary leaks:** **`0`**
- **Contrast:** Running our 100 benchmark prompts through LanguageTool's live Free API transmitted **`10,851 B`** of draft text to `api.languagetool.org`—and returned a `premiumHint` upsell prompt on **`100/100` (`100%`)** requests.
- **Airplane-Mode Survival (`Network.emulateNetworkConditions(offline=true)`):** AIM Grammar passed **`5/5` (`100%`)** core features offline. LanguageTool Cloud API dropped to **`0.0%`** (`OFFLINE_FAILED`).
- **Memory & Scaling (`v1.5.0`):** On a **5,042-word document** with **168 typos detected**, AIM Grammar rendered only the 4 viewport-visible underlines, painted end-to-end in **`469.56 ms`** (including the 220ms typing debounce), and held JS heap overhead to **`+1.15 MB`** over clean Chromium (`3.36 MB` vs. `2.21 MB`).

![Live Chromium MV3 Proof #5 — AIM-Connect V4 Cockpit & 0 B Privacy Firewall](../benchmarks/assets/05-cockpit-privacy-firewall.png)

---

## The Cost Gap & Where Competitors Still Win

![Annual Total Cost of Ownership Comparison](../benchmarks/assets/chart-04-tco-pricing.png)

Published individual annual plans for full-featured cloud grammar tools run **$69.90/yr** (LanguageTool Premium) to **$144.00/yr** (Grammarly Pro—or **$360/yr** month-to-month), with ProWritingAid offering `$120/yr` or `$399` lifetime. AIM Grammar ships every feature at **$0/yr (Apache-2.0)** with zero paywalls.

**Where competitors genuinely still win today:**
1. **Non-English languages:** AIM Grammar (`v1.5.0`) ships opt-in lazy-loaded offline **Spanish (`es`), French (`fr`), and German (`de`)** packs (`#53`, `0 B` English bundle delta); LanguageTool (**30+ languages**) and Grammarly Pro (**20+ languages**) still offer deeper morphology and wider language coverage.
2. **Mobile keyboards & native Microsoft Word / Scrivener:** Grammarly, LanguageTool, and ProWritingAid have mature mobile keyboards and Office integrations today; AIM Grammar ships store-packaged Chrome `.zip`, Firefox `.xpi`, VS Code `.vsix`, Obsidian bundles, and compiled cross-platform **Tauri v2 Desktop Hotkey HUD** installers (`.exe`/`.msi`, `.deb`, `.dmg` via `#50`).
3. **Blind human preference studies & proprietary Gemini Nano:** Track 5 (`#51`/`#68`) empirically proves Zero-Daemon in-browser `CoEdIT-Small` (`53.68` GLEU+) and `T5-Base` (`64.81` GLEU+, `0 B` post-cache WAN); blind human A/B preference trials (`#52`, currently on hold) and consumer-Chrome Gemini Nano measurements remain open without any fabricated numbers.

---

## Verify Every Number Yourself

Every prompt, raw JSON output, screenshot, chart generator, and CDP telemetry script is committed directly in this repository:

- Technical Study & Methodology: [`benchmarks/STUDY_REPORT.md`](../benchmarks/STUDY_REPORT.md)
- Complete User Guide: [`docs/USER_GUIDE.md`](./USER_GUIDE.md)
- Open 60-Prompt Hostile Corpus: [`benchmarks/hostile-corpus.json`](../benchmarks/hostile-corpus.json)
- Raw Measured JSON Results: [`benchmarks/results/`](../benchmarks/results/)

```bash
npm run build && npm run benchmark && npm run benchmark:inbrowser && npm run benchmark:systemone
```

Own your stack. Don't rent a seat.
