# We Benchmarked Our Local-First Grammar Engine Against Cloud Checkers — Here Are the Unedited Numbers (`v1.0.2`)

Most grammar tools sell you the same bargain: send every keystroke you write—work emails, proprietary code, private drafts—to someone else's cloud, pay **$70 to $144 a year**, and accept paywalls on snippets, style guides, and tone tools.

We built **[AIM Grammar](https://github.com/BrianV1981/aim-grammar)** (`v1.0.2`, MIT licensed) to break that bargain: a zero-paywall, 100% local-first grammar engine, AI assistant, and writing tutor running on WebAssembly (`harper.js`), Chrome Built-In AI / WebGPU small language models, and local Ollama.

Claims are cheap. Benchmarks—and independent hostile audits—are not.

So we built an open, reproducible benchmark suite across **747 academic sentences**, **60 hostile real-world writing prompts**, and a **live Chromium MV3 browser session instrumented with Chrome DevTools Protocol (CDP)**. Then we put our own codebase and study through an independent red-team audit (`#34`) that caught 9 concrete defects—from unlogged opt-in privacy paths to an overly aggressive voice-ablation control prompt and estimated competitor latency cells. We ticketed (`#37`–`#45`), fixed every single one, and re-ran the entire `v1.0.2` suite fresh from scratch.

Here are the unedited `v1.0.2` numbers.

![AIM Grammar v1.0.2 — 10-Axis Deep Competitive Breakdown](../benchmarks/assets/chart-05-deep-competitor-matrix.png)

---

## What We Tested (And What We Refused to Fake)

We benchmarked four live engines side by side:
1. **Vanilla Harper WASM (`harper.js@3.2.0`)** — Raw Rust-to-WASM baseline to measure what AIM Grammar's extra layers add (or cost).
2. **AIM Grammar Tier 0 (`v1.0.2`)** — Instant offline WASM engine with syntax masking, QWERTY/Damerau typo reranking, 14 context grammar rules, 3-branch stray-semicolon healing, edit-distance-guarded merged-word splitting, 5 Living Language packs, Code-Switching Shield, and Anti-AI-Slop rules.
3. **LanguageTool Cloud Free API (`6.9-SNAPSHOT`, `$0/yr`)** — Live HTTPS calls to `https://api.languagetool.org/v2/check`, politely paced under public rate limits, recording exact round-trip latency, outbound UTF-8 bytes, and upsell banners. *(Paid LanguageTool Premium at `$69.90/yr` adds extra rules and AI rephrases not tested via the free public endpoint; LanguageTool also offers a free open-source self-hosted Java/Docker server for offline base rules.)*
4. **AIM Grammar Tier 0+3 (Local Ollama `qwen2.5vl:3b`)** — Tier 0 `AimLinter` followed by production `AimAIClient` running a compact 3.2 GB model strictly on `127.0.0.1` (`0 B` WAN egress), reporting combined Tier 0 + Tier 3 latency honestly.

**Why Grammarly, QuillBot, and ProWritingAid are marked `"Not measured"` in live rows:** Those services require authenticated accounts and enforce anti-bot protections and ToS restrictions against automated scraping. Zero latencies or drift scores are estimated or invented; only verified 2025–2026 published pricing and official capabilities are listed, and our open 60-prompt [`hostile-corpus.json`](../benchmarks/hostile-corpus.json) lets anyone test them interactively.

---

## Finding 1: A 3.2 GB Local Model Beat Cloud Free-API Fluency — Faster Than One Cloud Round-Trip

First, we evaluated academic Grammatical Error Correction on the official **JFLEG test corpus** (Napoles et al., EACL 2017—747 learner sentences with 4 human reference corrections each), scored with exact **GLEU+** (500 seeded Monte Carlo draws) and token-level **Edit F₀.₅**.

> **Methodological hygiene check:** Raw JFLEG text uses Penn Treebank spacing (`"society ."`). We detokenized source and references into natural English prior to inference and verified our unmodified `Source Baseline GLEU+ = 40.41` (full 747) / `40.52` (50-sentence stride)—matching the published paper's `40.54` baseline.

![Academic Grammar & Fluency Accuracy on Official JFLEG Corpus](../benchmarks/assets/chart-01-jfleg-accuracy.png)

On a strictly deterministic 50-sentence uniform stride across all 747 sentences (`indices 0, 15, 30, ..., 735`):

| Engine | JFLEG GLEU+ | Edit Recall | Edit F₀.₅ | Median Latency | External Bytes Sent |
|---|---:|---:|---:|---:|---:|
| Unmodified Source | `40.52` | `0.00%` | `0.00` | — | `0 B` |
| AIM Grammar Tier 0 (WASM) | `48.49` | `18.45%` | `41.13` | **`4.14 ms`** | **`0 B`** |
| Vanilla Harper WASM | `49.49` | `23.58%` | `48.45` | `3.70 ms` | `0 B` |
| LanguageTool Cloud (Free API) | `50.57` | `29.59%` | **`51.42`** | `231.66 ms` | `5,870 B` |
| **AIM Tier 0+3 (Local `qwen2.5vl:3b`)** | **`52.73`** | **`52.85%`** | `47.58` | **`187.48 ms`** *(combined)* | **`0 B`** |

Three takeaways stand out:
- **Tier 0 is 56× faster than the cloud (`4.14 ms` vs. `231.66 ms`)**, trading `1.00–2.08` GLEU on learner essays because our safe bulk-fix gate deliberately refuses to auto-mutate ambiguous style spans (`48.55` GLEU / `37.88` F₀.₅ across all 747 sentences).
- **Tier 0+3 local Ollama (`52.73` GLEU) beat LanguageTool Cloud Free API (`50.57` GLEU) by +2.16 GLEU points while running 1.2× faster end-to-end (`187.48 ms` combined vs. `231.66 ms`) with zero WAN egress.** LanguageTool kept a narrow lead on strict token-level Edit F₀.₅ (`51.42` vs. `47.58`) because generative models occasionally rephrase valid words beyond minimal edit spans.
- **How benchmarking improved our own engine:** Auditing JFLEG exposed a latent over-splitting bug where `MergedWordSplit` split single-word typos (`favorit → favor it`, `neighbour → neigh our`). Adding a `keyboardWeightedDistance <= 1.25` single-word guardrail (`#32`) achieved `100%` split precision across all 747 JFLEG sentences (`2/2`: `chanceof → chance of`, `doesnot → does not`) and raised full-747 F₀.₅ by `+0.67`.

---

## Finding 2: Unmasked Checkers Actively Corrupt Developer Code and CLI Flags

Academic ESL datasets don't contain backticks, database column names, shell commands, or URLs. Real work does.

We ran 20 developer-focused prompts—10 clean technical sentences (**Category A**) and 10 realistic Slack/PR drafts containing both real typos and protected code tokens (**Category F**)—through all three deterministic engines.

![Hostile Real-World Writing Corpus Results](../benchmarks/assets/chart-02-hostile-corpus.png)

- On **Category A (clean technical prose)**, Vanilla Harper fired **17 false positives** (`9/10` corrupted), LanguageTool Cloud Free API fired **11 false positives** (`5/10` corrupted), and **AIM Grammar Tier 0 (`v1.0.2`) had `0` false positives and `0/10` corruptions**.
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
- **Treatment (`AIM Voice-Lock + Voice DNA`):** `minimal_voice_lock` + local stylometric Voice DNA (`Crisp & Direct`, `11.6` words/sent, `0.96` contraction ratio).
- **Control (`Standard Grammar & Clarity Polish`):** Plain *"Fix any spelling or grammar mistakes and polish the clarity and flow"* prompt with zero formal/corporate bias.

| Voice Metric (10 Flawed Human Drafts, Same Model) | Standard Grammar & Clarity Polish | AIM Voice-Lock + Voice DNA | Delta |
|---|---:|---:|---:|
| **Real Typos Fixed** | `100%` (`10/10`) | **`100%`** (`10/10`) | Parity |
| **Token Jaccard Voice Retention** | `83.2%` | **`87.3%`** | **`+4.1 pts`** |
| **Contraction Retention** | `97.5%` | **`97.5%`** | Parity |
| **AI-Slop Clichés Injected** | `0` | **`0`** | Parity |

Even against a completely fair, non-corporate control prompt on the exact same model, Voice-Lock + Voice DNA delivered **`+4.1` percentage points higher lexical voice retention** at equal `100%` typo-fix accuracy.

Meanwhile, on **Category D (27 telltale AI clichés across 10 drafts)**—phrases like *"delve into"*, *"rich tapestry"*, *"seamlessly integrates"*, and *"in today's fast-paced digital landscape"*—Vanilla Harper caught `0/27`, LanguageTool Cloud Free API caught `0/27`, and **AIM Grammar caught `27/27` (`100%`)** completely offline, alongside our double-click WordNet-aligned Micro-Thesaurus:

![Live Chromium MV3 Proof #4 — Offline Micro-Thesaurus & Anti-AI-Slop Shield](../benchmarks/assets/04-micro-thesaurus-ai-slop.png)

---

## Finding 4: Living Language, Messy Typing & Code-Switching

- On **Category B (10 modern slang/gaming/dev sentences)**, Vanilla Harper threw **7 spelling false positives** and LanguageTool Cloud Free API threw **8**. **AIM Grammar Tier 0 threw `0` spelling false positives** on casual domains (`x.com`, `discord.com`, `reddit.com`)—and when switched to a Professional domain (`mail.google.com`, `linkedin.com`), our **Code-Switching Shield caught `17/17` (`100%`)** casual terms as soft, non-destructive register advisories.
- On **Category C (10 messy everyday typing slips)**, LanguageTool Cloud Free API scored `6/10`, Vanilla Harper scored `7/10`, and **AIM Grammar Tier 0 (`v1.0.2`) scored `10/10` (`100%`)**.

![Live Chromium MV3 Proof #3 — Offline Living Language Slang Decoder](../benchmarks/assets/03-slang-decoder-lens.png)

---

## Finding 5: `0 B` External Traffic (Verified by CDP) and `100%` Airplane-Mode Survival

We loaded the compiled `v1.0.2` MV3 extension into Playwright Chromium, attached Chrome DevTools Protocol (`Network.enable` + `Performance.enable`), injected three synthetic canary secrets (`CANARY_SSN_999-00-1234`, `sk-canary-secret-token-987654`, `project_titan_confidential_merger`), and exercised linting, bulk fix, `/today` slash snippets, and `Alt+Click` decoding.

![Latency, Memory Scaling, Zero-Trust Privacy & Offline Survival](../benchmarks/assets/chart-03-latency-privacy.png)

- **External WAN requests captured by CDP:** **`0`** | **External bytes:** **`0 B`** | **Canary leaks:** **`0`**
- **Contrast:** Running our 100 benchmark prompts through LanguageTool's live Free API transmitted **`10,851 B`** of draft text to `api.languagetool.org`—and returned a `premiumHint` upsell prompt on **`100/100` (`100%`)** requests.
- **Airplane-Mode Survival (`Network.emulateNetworkConditions(offline=true)`):** AIM Grammar passed **`5/5` (`100%`)** core features offline. LanguageTool Cloud API dropped to **`0.0%`** (`OFFLINE_FAILED`).
- **Memory & Scaling (`v1.0.2`):** On a **5,042-word document** with **168 typos detected**, AIM Grammar rendered only the 4 viewport-visible underlines, painted end-to-end in **`422.37 ms`** (including the 220ms typing debounce), and held JS heap overhead to **`+1.87 MB`** over clean Chromium (`4.08 MB` vs. `2.21 MB`).

![Live Chromium MV3 Proof #5 — AIM-Connect V4 Cockpit & 0 B Privacy Firewall](../benchmarks/assets/05-cockpit-privacy-firewall.png)

---

## The Cost Gap & Where Competitors Still Win

![Annual Total Cost of Ownership Comparison](../benchmarks/assets/chart-04-tco-pricing.png)

Published individual annual plans for full-featured cloud grammar tools run **$69.90/yr** (LanguageTool Premium) to **$144.00/yr** (Grammarly Pro—or **$360/yr** month-to-month), with ProWritingAid offering `$120/yr` or `$399` lifetime. AIM Grammar ships every feature at **$0/yr (MIT)** with zero paywalls.

**Where competitors genuinely still win today:**
1. **Non-English languages:** LanguageTool supports **30+ languages** and Grammarly Pro supports **20+ languages**; AIM Grammar currently covers 5 English dialects.
2. **Mobile keyboards & native Microsoft Word / Scrivener:** Grammarly, LanguageTool, and ProWritingAid have mature mobile keyboards and Office integrations today; our VS Code, Obsidian, and Tauri Desktop apps are currently typechecked scaffolds awaiting store packaging.
3. **Narrow minimal-edit F₀.₅ vs. generative fluency:** On JFLEG Stride 50, LanguageTool Cloud Free API kept a slight edge in narrow Edit F₀.₅ (`51.42` vs. `47.58`) even while AIM Tier 0+3 beat it on GLEU+ (`52.73` vs. `50.57`), because generative SLMs occasionally swap a valid synonym (like `recieve → get` on `messy-01`).

---

## Verify Every Number Yourself

Every prompt, raw JSON output, screenshot, chart generator, and CDP telemetry script is committed directly in this repository:

- Technical Study & Methodology: [`benchmarks/STUDY_REPORT.md`](../benchmarks/STUDY_REPORT.md)
- Complete User Guide: [`docs/USER_GUIDE.md`](./USER_GUIDE.md)
- Open 60-Prompt Hostile Corpus: [`benchmarks/hostile-corpus.json`](../benchmarks/hostile-corpus.json)
- Raw Measured JSON Results: [`benchmarks/results/`](../benchmarks/results/)

```bash
npm run build && npm run benchmark
```

Own your stack. Don't rent a seat.
