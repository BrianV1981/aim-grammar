# Empirical Benchmarks & `aim-auditor` History (`v1.4.0`)

## Automated Benchmark Suite (`npm run benchmark`)
- **Track 1 — Official JFLEG Academic GEC Test Set (`keisks/jfleg`, Napoles et al. EACL 2017; `benchmarks/run-core-benchmarks.mjs`):**
  - Detokenizes PTB-spaced `test.src` and `test.ref0..3` into natural English before inference (verifying unmodified `Source GLEU+ = 40.41` full 747 / `40.52` 50-sentence uniform stride `i = 0, 15, ..., 735`).
  - **`v1.1.0` Measured Results (`benchmarks/results/jfleg-results.json`):**
    - Full 747: Vanilla Harper `48.81` GLEU (`39.22` F₀.₅, `4.50 ms`), **AIM Tier 0 `49.26` GLEU (`40.32` F₀.₅, `4.73 ms`)** — beats Vanilla Harper on both GLEU+ and F₀.₅.
    - Uniform Stride 50: LanguageTool Cloud Free API (`6.9-SNAPSHOT`, `$0/yr`) `50.57` GLEU / `51.42` F₀.₅ (`221.05 ms`, `5,870 B` WAN); AIM Tier 0 `50.71` GLEU / `50.39` F₀.₅ (`5.20 ms`, `0 B`); **AIM Tier 0+3 (Local Ollama `qwen2.5vl:3b` + `applyMinimalEditGuard`) `61.56` GLEU / `63.06` F₀.₅ (`218.19 ms` combined, `0 B` WAN)** — beats LanguageTool Free API by `+10.99` GLEU+ and `+11.64` F₀.₅.
- **Track 2 — Open 60-Prompt Hostile Real-World Corpus (`benchmarks/hostile-corpus.json`):**
  - **Cat A (Clean Code/CLI/Markdown):** Vanilla Harper `17` FPs (`9/10` corrupt), LT Free API `11` FPs (`5/10` corrupt), **AIM Tier 0 `0` FPs (`0/10` corrupt)**.
  - **Cat B (Living Language + Code-Switching):** Vanilla Harper `7` casual FPs, LT Free API `8` casual FPs, **AIM Tier 0 `0` casual FPs & `17/17` (`100%`) Pro register clashes**.
  - **Cat C (Messy Typing):** LT Free API `6/10`, Vanilla Harper `7/10`, **AIM Tier 0 `10/10` (`100%`)**, **AIM Tier 3 `10/10` (`100%`)**.
  - **Cat D (Anti-AI-Slop — 27 clichés):** Harper `0/27`, LT Free API `0/27`, **AIM Tier 0 `27/27` (`100%`)**.
  - **Cat E (Unconfounded Voice Preservation — 10 flawed human drafts, same `qwen2.5vl:3b` model):** Both fixed `100%` typos & retained `97.5%` contractions; **AIM Voice-Lock + Voice DNA + Minimal-Edit Guard retained `95.2%` Jaccard vs. `83.2%` standard grammar/clarity polish (`+12.0 pts`, sentence-length drift `0.40` vs. `0.85` words)**.
  - **Cat F (Mixed Code + Typos):** Harper `0/10` (`9/10` corrupt), LT Free API `0/10` (`9/10` corrupt), **AIM Tier 0 `10/10` (`0/10` corrupt)**.
- **Track 3 — Live Chromium MV3 CDP Telemetry & Zero-Trust Privacy (`benchmarks/run-browser-telemetry.py`):**
  - **CDP Privacy Audit (with 3 canary secrets):** `0` external requests, **`0 B` external bytes**, `0` canary leaks (`PASS_ZERO_BYTES`), repo-relative `extensionPath: "apps/extension/dist"`. Contrast: LT Free API sent `10,851 B` across 100 calls with `100/100` `premiumHint` upsells.
  - **Airplane-Mode Survival (`offline=true`):** **AIM `100.0%` (`5/5`)** vs. `0.0%` LT Cloud API (`OFFLINE_FAILED`).
  - **Memory & Scaling (`v1.1.0`):** 100w `294.50 ms` (`+1.45 MB`), 1,500w `336.62 ms` (`+1.45 MB`), 5,000w (`168` typos caught, `4` visible underlines) `465.09 ms` (`+2.22 MB`).
- **Track 5 — Zero-Ollama In-Browser Neural Benchmarks (`#51`, `npm run benchmark:inbrowser`, `benchmarks/results/inbrowser-ai-results.json`):**
  - Measured live inside compiled Chromium MV3 `offscreen.html` locked to `offlineOnly=true` + CDP `Network` auditing after one-time model caching:
  - **`CoEdIT-Small` (`q8` SIMD WASM, ~90 MB):** **`52.61` GLEU+** (`+2.04` over LT Cloud Free `50.57`), **`50.12` Edit F₀.₅**, `9/10` Cat C, **`265.83 ms`** combined median latency, **`30.60 MB`** peak JS heap, **`0 B` post-cache WAN (`PASS_ZERO_BYTES`)** — zero Ollama required.
  - **`Qwen2.5-0.5B-Instruct` (`q4` WASM):** `44.55` GLEU+ / `31.88` F₀.₅ (`7,712.81 ms`, `40.21 MB`, `0 B` WAN); **`SmolLM2-360M-Instruct` (`q8` WASM):** `36.31` GLEU+ / `22.00` F₀.₅ (`3,068.84 ms`, `19.16 MB`, `0 B` WAN) — empirically confirming task-trained seq2seq `CoEdIT-Small` beats general sub-1B chat SLMs for raw GEC by `+8–16` GLEU+ at `11–29×` lower latency.
  - **Tier 1 (`chrome_builtin` Gemini Nano):** Live probe recorded honestly as `unavailable_in_chromium_binary` (open-source Playwright Chromium lacks Google's proprietary Optimization Guide weights).
- **Track 6 — Do-No-Harm Real-World Precision & System-One Hybrid Routing (`#66`, `npm run benchmark:systemone`, `benchmarks/results/system-one-results.json`):**
  - **40-Draft Real-World Do-No-Harm Checks (`v1.4.0`):** Tier 0 `v1.4.0` (`9.57 ms`, `0 B` WAN) jumped from `10/10` destructive baseline corruptions (`SSO→So`, `LGTM→Lam`, `BYOK→Book`, `Ctrl+Z→Curl+Z`, `v1.3→vi.3`, `ShadowRoot→Shadowbox`, `ngrok→grok`, `rewriters→rewrites`, `wont→want`, `matter alot→allot`) to **`10/10` preserved (`0.0%` corruption) & `10/10` fixed**; Targeted System-1 (`d1:3b`, `0` output tokens, invoked on `35%` of drafts) also hit **`10/10` preserved & `10/10` fixed**.
  - **Official JFLEG Stride-50 (`v1.4.0`):**
    - **Tier 0 `v1.4.0` (Zero AI, `5.05 ms`):** **`51.21` GLEU+ / `52.33` F₀.₅** (`69.23%` precision) — **beats LanguageTool Cloud Free (`50.57` / `51.42`, `221 ms`) on BOTH metrics at 44× faster speed!**
    - **Targeted System-1 (`d1:3b`, `34.81 ms`, `0` output tokens):** **`51.17` GLEU+ / `54.11` F₀.₅ / `75.76%` precision (`8` FPs)** — highest precision & fewest false positives ever measured.
    - **Hybrid System-1 (`d1:3b`) → System-2 (`qwen2.5vl:3b`, `esc≥0.30`):** Escalates **only `30%`** of sentences (70% skipped!), hitting **`63.86` F₀.₅ / `70.15%` precision (`20` FPs) at `109.4 ms` avg** — beating Always-On Ollama (`63.06` F₀.₅, `42` FPs, `218.2 ms`) at half the latency and `-52%` fewer FPs!
  - **Empirical Model Sizing Note:** `d1-omni:600m` (`24 ms`) proved too conservative for multi-choice grammar replacement (`7.04` F₀.₅ on JFLEG); `d1:3b` is the recommended local System-1 default.
- **Artifacts:** `benchmarks/STUDY_REPORT.md`, `docs/BENCHMARK_ARTICLE.md`, `docs/USER_GUIDE.md`, `docs/STORE_LISTING.md`, `docs/demo/index.html`, `docs/assets/*` (5 `@2x` screenshots + `aim-grammar-demo.gif`), `benchmarks/results/system-one-results.json`, 5 live proof screenshots + 6 `@2x` data charts (`chart-01`–`chart-06`, zero unmeasured estimates).

## `aim-auditor` Verification History (`#34`, `#46`–`#51`, `#56`, `#62`–`#63`)
- **Living Audit Path:** `../aim-agents/aim-auditor/artifacts/AUDIT_AIM_GRAMMAR.md` (external auditor workspace)
- **Pass 1 (`5eea514`, `v1.0.1`) — Grade `C+`:** Minted `GRAM-001`–`009` (`3` HIGH, `5` MED, `1` LOW).
- **Pass 2 (`dabd9af`, `v1.0.2`, `#37`–`#45` closed) — Grade `A−`:** Closed `7/9` (`GRAM-007`/`009` partial pending public flip).
- **Pass 3 (`f9a43ee`, `v1.1.0`, Phase F `#46`–`#49` closed) — Grade `A`:** Closed `GRAM-007`/`009`; minted 1 LOW finding `GRAM-010` (`docs/STORE_LISTING.md`).
- **Pass 4 (`7a6b8b4`, `v1.1.0`, `#56` closed) — Grade `A+` (`0` open findings):** Closed `GRAM-010` (`10/10` closed, `75/75` Vitest PASS, green public CI `52324597705`). Published `v1.1.0` GitHub Release (`52326720024`).
- **Pass 5 (`f61027b`, `v1.2.0`, Phase G `#50`–`#51` closed) — Grade `B+`:** Verified `#50` Desktop HUD security/3-OS CI and `#51` Track 5 benchmarks 1:1; minted `GRAM-011` (`packaging.test.ts` 60s timeout on 2-vCPU CI), `GRAM-012` (`README.md`/docs `v1.2.0` sync), and `GRAM-013` (`CAUSAL_PREAMBLE_RE` `"The corrected version is:"`).
- **Pass 6 (`febeb0b`, `#62` closed) — Grade `A`:** Closed `GRAM-012` & `GRAM-013`, verified green CI `52367034038` + 3/3 OS Desktop HUD `52365350671`; caught subtle Vitest worker 60s RPC heartbeat timeout caused by synchronous `execFileSync` in `packaging.test.ts` (`GRAM-011` partial).
- **Pass 7 (`d9c38dc`, `#63` closed) — Grade `A+` (`13/13` `GRAM-001`..`013` CLOSED, `0` open findings, CLEARED FOR `v1.2.0`):** Switched `packaging.test.ts` to async `promisify(execFile)`; verified `82/82` Vitest PASS (`rc=0`), `6/6` Rust `hud-core`, `19.3ms` live HUD E2E (`0 B` WAN), green CI `52368676385` + 3/3 OS Desktop HUD `52365350671`.
- **Pass 8 (`19afc68`, `v1.3.0`) — Grade `A−`:** Verified `#52`–`#54`, `#57`–`#61`, `104/104` Vitest, `6/6` Rust, live E2E, & green CI `52379213804`; minted `GRAM-014` (`README`/`USER_GUIDE` `v1.3.0` drift), `GRAM-015` (Exam-Safe receipt omissions on `FIX_ADVISORY_ISSUE`/`SMART_FIX_CONTEXT`/`REWRITE_TEXT` + `overlay.ts` `canSimplify`), and `GRAM-016` (`SMART_FIX_CONTEXT` ignoring `#53` i18n packs).
- **Pass 9 (`afa97f6`, `#64` closed) — Grade `A+` (`16/16` `GRAM-001`..`016` CLOSED, `0` open findings, CLEARED FOR `v1.3.0`):** Verified `107/107` Vitest, `6/6` Rust, live E2E, green CI `52381712181`, and `v1.3.0` GitHub Release `52383319522`.

## Phased Roadmap (`A− → A+ → S-Tier`, Master Tracker `#55`)
- **Phase F (`A+`, ✅ COMPLETE):** `#46`–`#49`, `#56` (`v1.1.0` GitHub Release published).
- **Phase G (`S-Tier` `A+`, ✅ COMPLETE):** `#50` (Compiled 3-OS Tauri v2 Desktop Hotkey HUD), `#51` (Zero-Ollama In-Browser AI Benchmarks), `#62`–`#63` (`GRAM-011`–`013` closed; `v1.2.0` GitHub Release published).
- **Phase H + UX/Moats + Showcase + System-One (`v1.3.0` → `v1.4.0`, ✅ SHIPPED):**
  - Closed: **`#61`** (Stealth HUD + Eyeball Hide), **`#57`** (Gboard Contextual Reranker), **`#58`** (Academic Exam-Safe Lock & SHA-256 Zero-AI Receipt), **`#59`** (Offline Burstiness/Humanity Cadence Meter), **`#60`** (Git-Committed `.aim-grammar.pack.json` auto-discovery), **`#54`** (5 Curated Cartridges + JSON Schema + Cockpit Gallery), **`#53`** (Opt-In `es`/`fr`/`de` Lazy Offline Packs), **`#64`** (Pass 8 `GRAM-014..016` → Pass 9 `A+` & `v1.3.0` Release), **`#65`** (`v1.3.1` In-App Settings User Guide + Interactive Browser Playground + Live Showcase Screenshots/GIF + `#52` AIM baseline), **`#66`** (`v1.4.0` Tier 0 Do-No-Harm Precision Shield + Universal System-One Calibrated Decision Router for Local Ollama `d1:3b` & BYOK OpenRouter `Clef`/`Jev` + Track 6 Benchmark, green CI `52394498867`).
  - Open awaiting human capture: **`#52`** (40-draft `benchmarks/blind-study/captures-template.json` populated with `v1.4.0` zero-corruption Tier 0 baseline; awaiting interactive Grammarly Pro / LanguageTool Premium / QuillBot Premium capture & blind rating by Operator — zero fabricated competitor data) and master tracker **`#55`**.
