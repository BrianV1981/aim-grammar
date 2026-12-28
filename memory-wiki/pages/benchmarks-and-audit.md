# Empirical Benchmarks & `aim-auditor` History (`v1.0.2`)

## Automated Benchmark Suite (`npm run benchmark`)
- **Track 1 — Official JFLEG Academic GEC Test Set (`keisks/jfleg`, Napoles et al. EACL 2017; `benchmarks/run-core-benchmarks.mjs`):**
  - Detokenizes PTB-spaced `test.src` and `test.ref0..3` into natural English before inference (verifying unmodified `Source GLEU+ = 40.41` full 747 / `40.52` 50-sentence uniform stride `i = 0, 15, ..., 735`).
  - **`v1.0.2` Measured Results (`benchmarks/results/jfleg-results.json`):**
    - Full 747: Vanilla Harper `48.81` GLEU (`39.22` F₀.₅, `3.80 ms`), AIM Tier 0 `48.55` GLEU (`37.88` F₀.₅, `4.04 ms`).
    - Uniform Stride 50: LanguageTool Cloud Free API (`6.9-SNAPSHOT`, `$0/yr`) `50.57` GLEU / `51.42` F₀.₅ (`231.66 ms`, `5,870 B` WAN); **AIM Tier 0+3 (Local Ollama `qwen2.5vl:3b`) `52.73` GLEU / `47.58` F₀.₅ (`187.48 ms` combined, `0 B` WAN)**.
- **Track 2 — Open 60-Prompt Hostile Real-World Corpus (`benchmarks/hostile-corpus.json`):**
  - **Cat A (Clean Code/CLI/Markdown):** Vanilla Harper `17` FPs (`9/10` corrupt), LT Free API `11` FPs (`5/10` corrupt), **AIM Tier 0 `0` FPs (`0/10` corrupt)**.
  - **Cat B (Living Language + Code-Switching):** Vanilla Harper `7` casual FPs, LT Free API `8` casual FPs, **AIM Tier 0 `0` casual FPs & `17/17` (`100%`) Pro register clashes**.
  - **Cat C (Messy Typing):** LT Free API `6/10`, Vanilla Harper `7/10`, **AIM Tier 0 `10/10` (`100%`)**, AIM Tier 3 `9/10` (`recieve → get`).
  - **Cat D (Anti-AI-Slop — 27 clichés):** Harper `0/27`, LT Free API `0/27`, **AIM Tier 0 `27/27` (`100%`)**.
  - **Cat E (Unconfounded Voice Preservation — 10 flawed human drafts, same `qwen2.5vl:3b` model):** Both fixed `100%` typos & retained `97.5%` contractions; **AIM Voice-Lock + Voice DNA retained `87.3%` Jaccard vs. `83.2%` standard grammar/clarity polish (`+4.1 pts`)**.
  - **Cat F (Mixed Code + Typos):** Harper `0/10` (`9/10` corrupt), LT Free API `0/10` (`9/10` corrupt), **AIM Tier 0 `10/10` (`0/10` corrupt)**.
- **Track 3 — Live Chromium MV3 CDP Telemetry & Zero-Trust Privacy (`benchmarks/run-browser-telemetry.py`):**
  - **CDP Privacy Audit (with 3 canary secrets):** `0` external requests, **`0 B` external bytes**, `0` canary leaks (`PASS_ZERO_BYTES`), repo-relative `extensionPath: "apps/extension/dist"`. Contrast: LT Free API sent `10,851 B` across 100 calls with `100/100` `premiumHint` upsells.
  - **Airplane-Mode Survival (`offline=true`):** **AIM `100.0%` (`5/5`)** vs. `0.0%` LT Cloud API (`OFFLINE_FAILED`).
  - **Memory & Scaling (`v1.0.2`):** 100w `287.58 ms` (`+1.42 MB`), 1,500w `322.28 ms` (`+1.45 MB`), 5,000w (`168` typos caught, `4` visible underlines) `422.37 ms` (`+1.87 MB`).
- **Artifacts:** `benchmarks/STUDY_REPORT.md`, `docs/BENCHMARK_ARTICLE.md`, `docs/USER_GUIDE.md`, 5 live proof screenshots + 5 `@2x` data charts (`chart-01`–`chart-05`, zero unmeasured estimates).

## `aim-auditor` Verification History (`#34`)
- **Living Audit Path:** `../aim-agents/aim-auditor/artifacts/AUDIT_AIM_GRAMMAR.md` (external auditor workspace)
- **Pass 1 (`5eea514`, `v1.0.1`) — Grade `C+`:** Minted `GRAM-001`–`009` (`3` HIGH, `5` MED, `1` LOW).
- **Pass 2 (`dabd9af`, `v1.0.2`, `#37`–`#45` closed) — Grade `A−` (`PASS`, cleared for publication & daily driving):**
  - Closed `7/9` (all `3/3` HIGH + `4/5` MED; `0` CRITICAL/HIGH open).
  - Remaining 2 non-blocking items tracked in **`#46`**: `GRAM-007` (partial — `.github/workflows/ci.yml` triggered run `52305728796` cleanly, runner blocked solely by GitHub private-repo billing limit) and `GRAM-009` (partial — sync `apps/desktop/src-tauri/tauri.conf.json` & `Cargo.toml` in `bump-version.mjs`, scrub workstation-specific paths in `HANDOFF.md`/`memory-wiki/`, and prune `archive-fix/*` before flipping `PRIVATE → PUBLIC`).

## Phased Roadmap (`A− → A+ → S-Tier`, Master Tracker `#55`)
- **Phase F (`A+`):** `#46` (Pre-public + green CI), `#47` (Store/release packaging: CWS `.zip`, AMO `.xpi`, VS Code `.vsix`, Obsidian bundle), `#48` (Minimal-edit neural diff guard + Tier 0 agreement/article rules), `#49` (Rich-text editor matrix: Lexical, ProseMirror/TipTap, Slate, multi-line `contenteditable`).
- **Phase G (`S-Tier`):** `#50` (Compiled Tauri v2 Desktop Hotkey HUD binary), `#51` (Zero-Ollama in-browser Gemini Nano + WebGPU SLM benchmarks).
- **Phase H (`S-Tier`):** `#52` (Blind human A/B study vs. Grammarly Pro / LT Premium / QuillBot Premium), `#53` (Opt-in Spanish/French/German packs), `#54` (Curated community `.aim-pack.json` Style Cartridge gallery).
