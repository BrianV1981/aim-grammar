# We Benchmarked Our Local-First Grammar Engine Against Cloud Checkers — Here Are the Unedited Numbers (`v1.0.1`)

Most grammar tools sell you the same bargain: send every keystroke you write—work emails, proprietary code, private drafts—to someone else's cloud, pay **$70 to $144 a year**, and accept that half your personality gets flattened into stiff corporate prose.

We built **[AIM Grammar](https://github.com/BrianV1981/aim-grammar)** (`v1.0.1`, MIT licensed) to break that bargain: a zero-paywall, 100% local-first grammar engine, AI assistant, and writing tutor running on WebAssembly (`harper.js`), Chrome Built-In AI / WebGPU small language models, and local Ollama.

Claims are cheap. Benchmarks are not.

So we built an open, reproducible benchmark suite—no mocked numbers, no cherry-picked prompts, and no hiding our own trade-offs—and ran it across **747 academic sentences**, **60 hostile real-world writing prompts**, and a **live Chromium MV3 browser session instrumented with Chrome DevTools Protocol (CDP)**. When our first `v1.0.0` pass surfaced three real edge-case bugs in our own engine (including a latent merged-word over-splitting bug on JFLEG), we opened public tickets (`#31`–`#33`), fixed them with generalizable guardrails, and re-ran the entire suite fresh for `v1.0.1`.

Here is the complete breakdown.

![AIM Grammar v1.0.1 — 10-Axis Deep Competitive Breakdown](../benchmarks/assets/chart-05-deep-competitor-matrix.png)

---

## What We Tested (And What We Refused to Fake)

We benchmarked four live engines side by side:
1. **Vanilla Harper WASM (`harper.js@3.2.0`)** — Raw Rust-to-WASM baseline to measure what AIM Grammar's extra layers add (or cost).
2. **AIM Grammar Tier 0 (`v1.0.1`)** — Instant offline WASM engine with syntax masking, QWERTY/Damerau typo reranking, 14 context grammar rules, 3-branch stray-semicolon healing, edit-distance-guarded merged-word splitting, 5 Living Language packs, Code-Switching Shield, and Anti-AI-Slop rules.
3. **LanguageTool Cloud API (`6.9-SNAPSHOT`, Free Tier)** — Live HTTPS calls to `https://api.languagetool.org/v2/check`, politely paced under public rate limits, recording exact round-trip latency, outbound UTF-8 bytes, and upsell banners.
4. **AIM Grammar Tier 3 (Local Ollama `qwen2.5vl:3b`)** — Our production `AimAIClient` running a compact 3.2 GB model strictly on `127.0.0.1` (`0 B` WAN egress).

**Why we did not scrape Grammarly, QuillBot, or ProWritingAid:** Those services require authenticated accounts and enforce bot protections and ToS restrictions against automated scraping. Rather than spoofing sessions or making up scores, we report them strictly on verified 2025–2026 published pricing, paywall boundaries, and architecture—and we open-sourced our exact 60-prompt [`hostile-corpus.json`](../benchmarks/hostile-corpus.json) so you can paste any prompt straight into Grammarly Pro and verify it yourself.

---

## Finding 1: A 3.2 GB Local Model Beat Cloud Grammar Accuracy — 1.4× Faster Than One Cloud Round-Trip

First, we evaluated academic Grammatical Error Correction on the official **JFLEG test corpus** (Napoles et al., EACL 2017—747 learner sentences with 4 human reference corrections each), scored with exact **GLEU+** (500 seeded Monte Carlo draws) and token-level **Edit F₀.₅**.

> **Methodological hygiene check:** Raw JFLEG text uses Penn Treebank spacing (`"society ."` with spaces before punctuation). Feeding PTB-spaced text straight into real browser checkers unfairly punishes every engine that fixes punctuation spacing. We detokenized source and references into natural English before inference and verified our unmodified `Source Baseline GLEU+ = 40.41` (full 747) / `40.52` (50-sentence stride)—matching the published paper's `40.54` baseline.

![Academic Grammar & Fluency Accuracy on Official JFLEG Corpus](../benchmarks/assets/chart-01-jfleg-accuracy.png)

On a strictly deterministic 50-sentence uniform stride across all 747 sentences (`indices 0, 15, 30, ..., 735`):

| Engine | JFLEG GLEU+ | Edit Recall | Edit F₀.₅ | Median Latency | External Bytes Sent |
|---|---:|---:|---:|---:|---:|
| Unmodified Source | `40.52` | `0.00%` | `0.00` | — | `0 B` |
| AIM Grammar Tier 0 (WASM) | `48.49` | `18.45%` | `41.13` | **`4.02 ms`** | **`0 B`** |
| Vanilla Harper WASM | `49.49` | `23.58%` | `48.45` | `3.74 ms` | `0 B` |
| LanguageTool Cloud (Live API) | `50.57` | `29.59%` | **`51.42`** | `248.71 ms` | `5,870 B` |
| **AIM Tier 3 (Local `qwen2.5vl:3b`)** | **`52.73`** | **`52.85%`** | `47.58` | **`176.80 ms`** | **`0 B`** |

Three real takeaways jump off the chart:
- **Tier 0 is 62× faster than the cloud (`4.02 ms` vs. `248.71 ms`)**, trading `1.00–2.08` GLEU on learner essays because our safe bulk-fix gate deliberately refuses to auto-mutate ambiguous style spans (`48.55` GLEU / `37.88` F₀.₅ across all 747 sentences).
- **Tier 3 local Ollama (`52.73` GLEU) beat LanguageTool Cloud (`50.57` GLEU) by +2.16 GLEU points while running 1.4× faster (`176.80 ms` vs. `248.71 ms`) and sending zero bytes to the internet.** LanguageTool kept a narrow lead on strict token-level Edit F₀.₅ (`51.42` vs. `47.58`) because neural models sometimes rephrase valid words beyond minimal edit spans.
- **How benchmarking improved our own engine:** Our initial JFLEG audit exposed a latent over-splitting bug where `MergedWordSplit` split single-word typos (`favorit → favor it`, `neighbour → neigh our`). Adding a `keyboardWeightedDistance <= 1.25` single-word guardrail (`#32`) achieved `100%` split precision across all 747 JFLEG sentences (`2/2`: `chanceof → chance of`, `doesnot → does not`) and raised full-747 F₀.₅ by `+0.67`.

---

## Finding 2: Cloud Checkers Actively Corrupt Developer Code and CLI Flags

Academic ESL datasets don't contain backticks, database column names, shell commands, or URLs. Real work does.

We ran 20 developer-focused prompts—10 clean technical sentences (**Category A**) and 10 realistic Slack/PR drafts containing both real typos and protected code tokens (**Category F**)—through all three deterministic engines.

![Hostile Real-World Writing Corpus Results](../benchmarks/assets/chart-02-hostile-corpus.png)

The results were brutal for unmasked checkers:
- On **Category A (clean technical prose)**, Vanilla Harper fired **17 false positives** and corrupted **9/10** prompts on auto-fix. LanguageTool Cloud fired **11 false positives** and corrupted **5/10** prompts. **AIM Grammar Tier 0 (`v1.0.1`) had `0` false positives and `0/10` corruptions.**
- On **Category F (mixed code + real typos)**, **both Vanilla Harper and LanguageTool Cloud scored `0/10` clean passes**—each corrupted **9 out of 10** prompts. **AIM Grammar Tier 0 scored `10/10` clean passes with `0/10` code corruptions.**

Look at what LanguageTool Cloud literally did to real developer messages during our live run:

| Original Draft | LanguageTool Cloud Auto-Fix (Broken) | AIM Grammar Tier 0 (Protected) |
|---|---|---|
| ``Please run `npm run teh_build` and confirm you recieve...`` | ``Please run `NPM run the_build` and confirm you receive...`` | ``Please run `npm run teh_build` and confirm you receive...`` |
| ``We shoudl update `user_profle_id` before pushing...`` | ``We should update `user_profile_id` before pushing...`` | ``We should update `user_profle_id` before pushing...`` |
| ``That flag `--disable-gpu-vsync` definately fixes the flicker...`` | ``That flag `--disable-GPU-vsync` definitely fixes the flicker...`` | ``That flag `--disable-gpu-vsync` definitely fixes the flicker...`` |

Silently mutating a shell command, CLI flag, or legacy column name inside a PR comment or runbook wastes real engineering hours. AIM Grammar's syntax masking keeps code spans off-limits while fixing the prose around them:

![Live Chromium MV3 Proof #1 — Syntax Masking & Real-Time Underlines](../benchmarks/assets/01-inline-code-masking.png)

One click on **Fix Safe (4)** fixes all four prose errors (`shoudl → should`, `Their → They're`, `becuase → because`, `alot → a lot`), leaves all four technical tokens untouched, and prints a non-destructive red/green diff receipt with instant Undo:

![Live Chromium MV3 Proof #2 — 1-Click Safe Bulk Fix & Diff Receipt](../benchmarks/assets/02-bulk-fix-diff-receipt.png)

---

## Finding 3: Generic AI Polish Destroys 70% of Your Contractions — Voice-Lock Preserves 95%

The loudest user complaint about paid grammar tools is that their AI rewrites turn everyone into the same LinkedIn ghostwriter.

To test whether our **Voice-Lock + Local Voice DNA** architecture actually works, we ran a controlled ablation (**Category E**) using the **exact same local model (`qwen2.5vl:3b`)** on 10 punchy, authentic human paragraphs:
- **Control (Generic Polish):** Standard business-polish prompt (no Voice-Lock, no Voice DNA).
- **Treatment (AIM Voice-Lock + Voice DNA):** Our local stylometric profile (`Punchy & Conversational`, `10.9` words/sent, `0.96` contraction ratio) injected into `minimal_voice_lock`.

| Voice Metric (10 Human Paragraphs, Same Model) | Generic Corporate Polish | AIM Voice-Lock + Voice DNA | Delta |
|---|---:|---:|---:|
| **Token Jaccard Voice Retention** | `34.1%` | **`85.0%`** | **`+50.9 pts`** |
| **Contraction Retention** | `30.0%` | **`95.0%`** | **`+65.0 pts`** |
| **Sentence-Length Drift (words/sent)** | `3.06 words` | **`0.25 words`** | **`12×` less drift** |

Look at a single real pair from the raw JSON (`voice-01`):
- **Original:** *"I don't buy the hype. We shipped the fix at 2 AM, it didn't break prod, and honestly that's all I care about right now."*
- **Generic Polish (`31.7%` Jaccard, `0%` contractions):** *"I do not believe the hype. We successfully shipped the fix at 2 AM, and it did not impact our production environment. This is the primary concern for me at this moment."*
- **AIM Voice-Lock + Voice DNA (`100%` Jaccard, `100%` contractions):** Kept the paragraph **100% untouched** because it contained zero genuine errors.

Meanwhile, on **Category D (27 telltale AI clichés across 10 drafts)**—phrases like *"delve into"*, *"rich tapestry"*, *"seamlessly integrates"*, and *"in today's fast-paced digital landscape"*—Vanilla Harper caught `0/27`, LanguageTool Cloud caught `0/27`, and **AIM Grammar caught `27/27` (`100%`)** completely offline, paired with our double-click WordNet-aligned Micro-Thesaurus:

![Live Chromium MV3 Proof #4 — Offline Micro-Thesaurus & Anti-AI-Slop Shield](../benchmarks/assets/04-micro-thesaurus-ai-slop.png)

---

## Finding 4: Living Language, Messy Typing & Code-Switching

Modern writing isn't 1995 textbook prose:
- On **Category B (10 modern slang/gaming/dev sentences)**, Vanilla Harper threw **7 spelling false positives** and LanguageTool Cloud threw **8**. **AIM Grammar Tier 0 threw `0` spelling false positives** on casual domains (`x.com`, `discord.com`, `reddit.com`)—and when switched to a Professional domain (`mail.google.com`, `linkedin.com`), our **Code-Switching Shield caught `17/17` (`100%`)** casual terms as soft, non-destructive register advisories with formal 1-click swaps.
- On **Category C (10 messy everyday typing slips—merged words, stray semicolons, homophones)**, LanguageTool Cloud scored `6/10` (turning `the;morning` into `themorning`, `Thankyou` into `Thank-you`, and missing `Their going` and `Your welcome`), Vanilla Harper scored `7/10`, and **AIM Grammar Tier 0 (`v1.0.1`) scored `10/10` (`100%`)**.

And when you hit unfamiliar slang while *reading* any webpage, `Alt+Click` pops the offline Slang Decoder lens instantly:

![Live Chromium MV3 Proof #3 — Offline Living Language Slang Decoder](../benchmarks/assets/03-slang-decoder-lens.png)

---

## Finding 5: `0 B` External Traffic (Verified by CDP) and `100%` Airplane-Mode Survival

A privacy badge inside an app is just UI unless an external capture confirms it. We loaded the real compiled MV3 extension into Playwright Chromium, attached Chrome DevTools Protocol (`Network.enable` + `Performance.enable`), injected three synthetic canary secrets (`CANARY_SSN_999-00-1234`, `sk-canary-secret-token-987654`, `project_titan_confidential_merger`), and exercised linting, bulk fix, `/today` slash snippets, and `Alt+Click` decoding.

![Latency, Memory Scaling, Zero-Trust Privacy & Offline Survival](../benchmarks/assets/chart-03-latency-privacy.png)

- **External WAN requests captured by CDP:** **`0`** | **External bytes:** **`0 B`** | **Canary leaks:** **`0`**
- **Contrast:** Running our 100 benchmark prompts through LanguageTool's live free API transmitted **`10,851 B`** of draft text to `api.languagetool.org`—and returned a `premiumHint` upsell prompt on **`100/100` (`100%`)** requests.
- **Airplane-Mode Survival (`Network.emulateNetworkConditions(offline=true)`):** AIM Grammar passed **`5/5` (`100%`)** core features offline. LanguageTool Cloud dropped to **`0.0%`** (`OFFLINE_FAILED`).
- **Memory Scaling:** Even on a **5,042-word document** with **126 typos detected**, AIM Grammar rendered only the 3 viewport-visible underlines and held JS heap overhead to a flat **`+1.45 MB`** over clean Chromium (`3.66 MB` vs. `2.21 MB`).

![Live Chromium MV3 Proof #5 — AIM-Connect V4 Cockpit & 0 B Privacy Firewall](../benchmarks/assets/05-cockpit-privacy-firewall.png)

---

## The Cost Gap & Honest Trade-Offs

![Annual Total Cost of Ownership Comparison](../benchmarks/assets/chart-04-tco-pricing.png)

Published individual annual plans for full-featured cloud grammar tools run **$69.90/yr** (LanguageTool Premium) to **$144.00/yr** (Grammarly Pro—or **$360/yr** month-to-month). AIM Grammar ships every feature at **$0/yr (MIT)** with zero paywalls.

**Where competitors genuinely still win today:**
1. **Non-English languages:** LanguageTool supports **30+ languages**; AIM Grammar currently covers 5 English dialects.
2. **Mobile keyboards & native Microsoft Word:** Grammarly and LanguageTool have mature mobile keyboards and Office add-ins today; our VS Code, Obsidian, and Tauri Desktop apps are currently typechecked scaffolds awaiting store packaging.
3. **Narrow minimal-edit F₀.₅ vs. generative fluency:** On JFLEG Stride 50, LanguageTool Cloud kept a slight edge in narrow Edit F₀.₅ (`51.42` vs. `47.58`) even while AIM Tier 3 beat it on GLEU+ (`52.73` vs. `50.57`), because generative SLMs occasionally swap a valid synonym (like `recieve → get` on `messy-01`, which scored `9/10` under our strict substring test).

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
