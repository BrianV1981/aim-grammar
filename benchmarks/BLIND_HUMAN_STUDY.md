# Blind Human A/B Preference Study Protocol (`#52`)

> **Status:** **PROTOCOL & 40-DRAFT CORPUS READY — AWAITING INTERACTIVE HUMAN CAPTURE & BLIND RATING**
> **Integrity Rule:** Zero fabricated competitor outputs, zero automated vendor scraping, and zero synthetic human ratings. Competitor rows remain strictly blank until captured interactively from licensed accounts and scored blind by a human evaluator.

---

## 1. Study Design
- **Corpus:** 40 real-world drafts in [`benchmarks/blind-study/drafts.json`](blind-study/drafts.json) spanning 5 equal slices (`8` work emails, `8` GitHub PR reviews, `8` X/Reddit posts, `8` technical docs, `8` messy casual notes).
- **Systems Compared:**
  1. **AIM Grammar** (100% local-first, `$0/yr`, `0 B` WAN)
  2. **Grammarly Pro** (interactive human capture via licensed browser UI)
  3. **LanguageTool Premium** (interactive human capture via licensed browser UI)
  4. **QuillBot Premium** (interactive human capture via licensed browser UI)
- **Randomization & Blinding:** Per-draft seeded Fisher-Yates shuffle (`run-blind-study.mjs --blind-pack`) strips all vendor identifiers into anonymous labels `A` / `B` / `C` / `D` and seals the mapping in `blinding-key.json` until rating concludes.
- **Evaluation Axes (3 Binary / Winner Metrics + Wilson 95% CI):**
  1. **Grammar Accuracy:** Which candidate fixed spelling, agreement, and punctuation errors most accurately without introducing regressions?
  2. **Preserved Original Voice:** Which candidate kept the writer's natural tone, contractions, and cadence without corporate homogenization?
  3. **Send As-Is Without Re-Editing:** Which candidates could you paste and send immediately with zero manual undo/re-editing? (Multi-select per draft.)

## 2. Reproducible Execution Steps
```bash
# 1. Populate local AIM Grammar Tier 0 outputs (0 B WAN)
node benchmarks/blind-study/run-blind-study.mjs --generate-aim

# 2. Interactively capture Grammarly Pro, LanguageTool Premium & QuillBot Premium outputs
#    into benchmarks/blind-study/captures-template.json (respecting vendor ToS)

# 3. Generate randomized, vendor-anonymized blind rating sheet + sealed key
node benchmarks/blind-study/run-blind-study.mjs --blind-pack benchmarks/blind-study/captures-template.json 20261228

# 4. Score blind-sheet.json without viewing blinding-key.json, then compute unblinded 95% Wilson CIs
node benchmarks/blind-study/run-blind-study.mjs --score benchmarks/blind-study/blind-sheet.json benchmarks/blind-study/blinding-key.json
```

## 3. Results
_Pending interactive capture and blind human evaluation (no unmeasured or simulated competitor numbers published)._
