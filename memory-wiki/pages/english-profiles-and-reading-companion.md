# English Profiles & Historical Literature Reading Companion (`Phase I` Vision & Agreed v2 Spec)

> **Status:** **Phase I.0 (`#127`), Phase I.1 (`#128`), Phase I.2 (`#129`), Phase I.4 (`#131`), Phase I.4b (`#132`), & Phase I.5 (`#133`) SHIPPED on `main` (`v1.9.12`, `63298bb`; `0c00bdf` Phase I.5)**. Canonical spec committed at `docs/specs/ENGLISH_PROFILES_SPEC.md` (`v2.1`, approved by `aim-auditor` Pass 30 with 5 mandatory guardrails + Operator sign-off); tolerance-only schema (`schemas/aim-english-profile-layer.schema.json`), fail-closed validator/merger (`packages/core/src/profiles.ts`), symmetric non-US dialect Tutor demotion (`isAmericanToCommonwealthVariant`, `UNIVERSAL_VARIANT_SAFELIST` reconciliation), validated regional & genre layers (`dialect_en_{gb,ca,au}.json`, `genre_{verse,dialect_fiction,technical}.json` + `NOTICE`, `labCommit: "2e5b20f"`), 5 deterministic presets + 4-host UI parity (`apps/extension`, `apps/vscode`, `apps/obsidian`, `apps/desktop`), cartridge `profileLayers` allowlist, bounded LRU `AimLinterDialectPool` enabling zero-reset per-site `dialect` overrides, VS Code `.vscode/settings.json` resource-scoped overrides, and Obsidian per-note YAML frontmatter overrides, plus the **Phase I.5 Offline Historical Literature Reading & Learning Companion (`#133`)** (`packages/core/src/readingCompanion.ts`, `packages/core/reading-companion/historical_glossary_v1.json` with 1,400 unwrapped 1913 Webster US-PD + Open English WordNet 2024 `CC BY 4.0` entries, `labCommit: "a221cc4"`, `0 KB` cold-boot lazy gate, `CSS.highlights` + `StaticRange` zero-DOM-mutation read-only web highlighter, local Vocabulary Bank, Exam-Safe lock, and 4-host support) and **`#140` / `#141` / `#142`** (`tui`/`gui` acronym safelist, core-only 2-letter `SpellCheck` guard, clinical morphology, SI slash-unit masking, hyphen space-shift guard, medical `an IV`, transitive `effect`, singular `-s` proper-noun guard, & `9+` char 30k-LM / safelist / `personalDictionary` 1-edit candidate augmentation) are live and green (`251/251` Vitest, `6/6` Worker, `6/6` Rust, `4/4` Playwright/Desktop E2E, `27/27` clean-room AMO `.xpi` byte-parity, `4,362`-job sweep gate PASS; `aim-grammar-lab` pre-public fixture/history scrub sealed at `a221cc4` with `13/13` sweep + redaction tests PASS). PG-19 odd shard (`14,400` books on `4115701`) & `project-qa` even shard (`14,352` books on `4115701`) both running in self-healing `--limit 80`/`60` batches; only Phase I.3 (`#130`, cumulative era layers) remains upon PG-19 odd + even shard merge.
> **Related:** [Architecture](architecture.md) · [Benchmarks & Audit](benchmarks-and-audit.md) · [Security & Lifecycle](security-and-lifecycle.md)

---

## 1. Operator Vision: Teaching & Helping Readers Master Older Literature

### Problem & Core Idea
Modern readers approaching older literature (Shakespeare and early modern English, 18th-century essays and novels, 19th-century Victorian prose, classic poetry, or regional dialect fiction) hit constant friction: stopping every few sentences to look up unfamiliar archaic words (`shew`, `connexion`, `forsooth`, `methinks`, `waggon`, `gaol`, `betimes`) breaks reading immersion, while traditional spellcheckers treat valid historical or regional English as "errors."

Brian's vision turns `aim-grammar` into a **100% offline, local-first Historical Literature Reading & Learning Companion** built cleanly atop the tolerance-only **English Profiles** foundation:
- **Seamless In-Text Learning (No Context Switching):** When Learning / Reading Companion mode is turned on, `aim-grammar` gently highlights words a modern reader is likely to find unfamiliar *right inside the text*, using a subtle visual mark distinct from error underlines (these words are valid period English, never mistakes).
- **Built-In Offline Definitions & Era Context Card:** Hovering or tapping a marked word opens a compact educational card (reusing the extension/app popover layout) containing:
  1. **Concise modern definition** (trimmed for instant reading flow),
  2. **Modern synonyms** (bridging directly into contemporary vocabulary),
  3. **Part of speech**, and
  4. **Era & rarity note** (e.g., *"Common in 1700s prose, rare today"*), derived from empirical corpus frequency ratios across 30,315 public-domain books (Standard Ebooks + PG-19) vs. modern `en-US`.
- **Reader-Controlled Density (`off` / `few` / `medium` / `many`):**
  - Default is **`off`** so everyday writing and browsing stay uncluttered.
  - Words are ranked by **unfamiliarity score (`era_frequency / modern_frequency`)**: `few` marks only strongly archaic/rare words common in the chosen era; `medium` and `many` widen coverage for readers actively building historical vocabulary.
- **Era-Aligned Learning:** Follows the **Era tolerance** axis (`19th century`, `18th century`, `Early Modern`), so choosing *"learn pre-1800s English"* naturally marks 18th-century and earlier vocabulary while leaving normal modern words untouched.
- **Optional Local Vocabulary Bank ("Saved Words"):** Readers can optionally save looked-up historical words to a local-only study list for later review (parallel to the Mistake Ledger, but tracking *new historical vocabulary learned* rather than errors corrected).
- **Relation to Grammar Tutor:** Grammar Tutor (`packages/core/src/tutor.ts`) explains *why an error is wrong*; the Reading Companion teaches *valid words the reader may not know yet*. It **never** alters `Fix Safe` edits or flags historical words as errors.

### Host Surfaces & Read-Only Web Page Support
- **VS Code & Obsidian:** Operate directly on open markdown/text manuscripts and reading notes.
- **Browser Extension (`apps/extension`):** Currently attaches strictly to **editable fields** (`apps/extension/src/content/index.ts`). To support reading classic books directly on web libraries (Standard Ebooks, Project Gutenberg, Wikisource), Phase 5 introduces a separate **opt-in, off-by-default read-only page highlighter** (e.g., CSS Custom Highlight API behind an explicit user toggle so normal web browsing DOM is untouched).

### Offline Definition Sources & Licensing Sovereignty (`Q10`–`Q11`)
To keep the public `aim-grammar` repository strictly **Apache-2.0** and free of copyleft/share-alike obligations (`GRAM-030` discipline) while staying `0 B` WAN offline-first:

| Source | License | Role in Reading Companion |
|---|---|---|
| **Webster's Revised Unabridged (1913)** | Public Domain (US) | **Primary default source** for archaic/historical senses; long entries trimmed into short, readable glosses. |
| **Princeton WordNet / Open English WordNet** | Permissive / CC BY 4.0 | **Default modern-sense & synonym companion** (already aligned in `packages/core/src/dictionary.ts`), attributed in `NOTICE`. |
| **Public-Domain Corpus Frequencies** | Derived stats (zero book text) | Supplies the unfamiliarity rank (`era / modern` ratio) and era context note, not definitions. |
| **Wiktionary** | CC BY-SA (share-alike) | **Never in repo or default bundle.** At most an optional, off-by-default, user-initiated external pack with CC BY-SA attribution — blocked under `offlineOnly` & `examSafeMode`, and logged in the Privacy Firewall. |

- **Footprint:** Trimmed and compressed gloss lists for several thousand historical words stay in the low megabytes and ship as a lazy-loaded/optional offline pack so the base extension stays tiny and clean-room Firefox AMO `.xpi` builds remain reproducible.
- **Archaic Phrase Paraphrases (`Q11` — Deferred Post-v1):** Translating whole idioms (e.g., `"methinks"`, `"would that it were"`) is explicitly parked out of Reading Companion v1. If added later, it must use a **hand-reviewed static phrase list** explicitly labeled as a *paraphrase* — never generated on the fly.

---

## 2. Foundation: Agreed English Profiles Plan (`v2`, Settled 2027-01-01)

> **Non-Negotiable Core Principle:** Profiles only make the checker more tolerant, never add edits, and users who pick nothing get byte-identical behavior to today (`main` `3d12c2a`). A profile may add protected words, demote an automatic `Fix Safe` rewrite to a hover suggestion, or suppress a rule in a narrow context; it may never add a rewrite, promote a suggestion to automatic fix, or remove a default protection.

### Corpus Evidence (`aim-grammar-lab`, 30,315 Public-Domain Books)
- Tagged **1,563 Standard Ebooks** + **28,752 PG-19** books (`12,189 en-US`, `14,595 en-GB`, `2,895 Mixed`, `636 Unknown`; flags: `3,758 Archaic`, `2,056 Verse-heavy`, `2,145 Phonetic dialect`, `3,127 Translation`, `1,183 Early modern/18th c.`).
- Phase 1 baseline (`859dab00`, ~155M words) showed `Fix Safe` edits/1,000 words climbing from **5.30** (20th c.+) → **6.07** (19th c.) → **7.23** (18th c.) → **13.66** (Early modern <1700), with `74.7%` from British/archaic texts.
- Replaying top 50 clusters against modern `main` (`7ed7c45`) eliminated 33/50 British clusters (`honour`, `colour`, `centre`, `travelling`), leaving era/genre targets such as `dwelt → dwell`, `o → of`, `every one → everyone`, and `DiscourseMarkers` commas (`Thus,`, `Therefore,`, `Meanwhile,`, `Indeed,`).
- Clean modern baseline comparison set: **10,106** non-archaic `en-US` books (~688M words; **5,257** books / ~321M words from 1900+).

### All 11 Settled Spec Decisions (`Q1`–`Q11`)
1. **Q1 — Dialect Axis:** `UserSettings.dialect` (`EnglishDialect`, `packages/core/src/types.ts:104`, `storage.ts:171`, `toHarperDialect` `linter.ts:588-602`) is the single source of truth; BCP-47 codes (`en-US`, `en-GB`, `en-CA`, `en-AU`, `en-IN`) map 1:1 to `EnglishDialect` in the layer schema.
2. **Q2 — Indian English:** Keep `en-IN` selectable (`Dialect.Indian`) with shared non-US reverse dialect Tutor demotion and **no corpus-built `en-IN` layer in v1**.
3. **Q3 — Cumulative Era Levels:** `Early Modern` ⊇ `18th Century` ⊇ `19th Century` ⊇ `Modern`. Mandatory test gate: `FixSafe(early_modern) ⊆ FixSafe(18th) ⊆ FixSafe(19th) ⊆ FixSafe(modern)`.
4. **Q4 — UK / Non-US Symmetry:** Non-US dialects demote US spellings to suggestion-only with a Tutor lesson (mirroring `isBritishToAmericanVariant` at `linter.ts:380-467, 1901-1925`). Asymmetric homographs (`check`/`cheque`, `story`/`storey`, `draft`/`draught`) only demote real Harper lints. Reconcile `UNIVERSAL_VARIANT_SAFELIST` (`linter.ts:174-201, 1303`) so `dialect='American'` stays **byte-identical** and all existing regression tests pass unchanged.
5. **Q5 — 5 Deterministic Presets (No 6th in v1):**
   - `Modern US (default)`: `en-US`, `Modern`, `genres: []`
   - `UK writer`: `en-GB`, `Modern`, `genres: []`
   - `Editing classic texts`: preserve current `dialect`, `era: '18th'`, `genres: []` (**verse OFF by default**, 1-click toggle — prevents ~70-col hard-wrapped Project Gutenberg prose from tripping `verse_line_break`)
   - `Fiction`: preserve current `dialect`, `Modern`, `genres: ['dialect_fiction']`
   - `Technical`: preserve current `dialect`, `Modern`, `genres: ['technical']` (strictly tolerance-only, separate from `siteRegister: 'technical'` and `styleCartridges`)
   - Editing any axis after selecting a preset relabels it `"Custom"`; presets never mutate non-profile settings.
6. **Q6 — Scope:** v1 ships per-user default across all 4 hosts (`apps/extension`, `apps/vscode`, `apps/obsidian`, `apps/desktop`) plus optional `siteProfiles` in `apps/extension` (empty by default, `Object.hasOwn` guards matching `sanitizeSiteRegisters`, overriding **`era` and `genres` only** for `O(1)` switching via `buildOptionsFingerprint()` with zero WASM teardown). Per-site/per-document `dialect` overrides (with `AimLinter` pooled per `EnglishDialect`) + VS Code `settings.json` / Obsidian frontmatter overrides land in **Phase 4b**.
7. **Q7 — Tolerance-Only Layer Format (`schemas/aim-english-profile-layer.schema.json`):**
   - Separate from `schemas/aim-pack.schema.json` (`additionalProperties: false`, literal strings only, zero edit-adding fields).
   - `protectWords`: explicit **build-time-expanded forms** (not unexpanded lemmas), applied in TS post-pass + `isSpanValidInDoc` + `filterIssuesByContext` (never mutating Harper's `importWords`); size cap counts expanded entries.
   - `demoteEdits[]`: supports multi-word `from`/`to` and `insert_after`/`remove` kinds, required `rules: string[]` (`minItems: 1`, explicit rule IDs only, no `"*"` wildcard, no singular `rule` field; unknown IDs fail closed), case-insensitive match on `suggestions[0]`, never promotes `suggestions[1]`.
   - `suppressRules[]`: `when` is a closed enum of engine-implemented predicates (v1 includes only Phase 1 predicates; unknown predicates fail closed); optional `action: "suppress" | "demote"` (default `"suppress"`).
   - Cartridge `profileLayers` references deferred to Phase 4 (built-in validated layer IDs only, `GRAM-033` audited).
8. **Q8 — Review & Provenance:** `project-qa` generates corpus candidates + runs gates → `aim-grammar` reviews engine fit → Brian spot-checks & signs off → `aim-auditor` performs third-party review. Build scripts + raw corpus evidence stay in private **`aim-grammar-lab`**; public `aim-grammar` ships only reviewed derived JSONs (zero book text) with embedded `provenance` (`sources` + `build` with repo-relative `script`, `labCommit` documented as companion private repo, `thresholds`, `candidateCount`, `acceptedCount`, `reviewedAt`) and `NOTICE` updates. Keeps clean-room Firefox AMO `.xpi` builds reproducible offline.
9. **Q9 — Reading Companion:** In scope as **Phase 5** after profiles ship; density `off` (default) / `few` / `medium` / `many`; read-only web page highlighter is an explicit opt-in, off by default.
10. **Q10 — Definitions:** Webster's 1913 (PD) + Princeton WordNet / OEWN (CC BY 4.0 with `NOTICE`); Wiktionary never in repo/default bundle (strictly optional external pack blocked under `offlineOnly`/`examSafeMode`, Privacy Firewall logged).
11. **Q11 — Phrase Paraphrases:** Deferred out of Reading Companion v1.

### Core Plumbing Hooks & QA Gates
- **Engine Hooks (Phase 1):** Include active layer IDs + `layerVersion`s in `buildOptionsFingerprint()` (`packages/core/src/linter.ts:887-931`); enforce `protectWords`/`demoteEdits`/`suppressRules` inside `filterIssuesByContext()` (`linter.ts:688-724`) for Tiers 1–3; lazy-load `assets/profiles/*.json` (matching `#53` `assets/lang/*.json`); build on top of existing `MOBILE_EVERYDAY_SAFELIST` (`'tis`/`'twas`) and dropped-`g` guards (`linter.ts:164-166, 1265-1269`) without duplication; add Dialect + Profile UI to `apps/desktop` in Phase 4.
- **Mandatory Gates:**
  1. Default (`American`, `modern`, `genres: []`) byte-identical to pre-profiles `main` on regression corpus.
  2. Strict subset `FixSafe(d, layers) ⊆ FixSafe(d, ∅)` for every dialect `d`.
  3. Switching `en-US` → non-US adds `0` `Fix Safe` rewrites on valid US spellings.
  4. Cumulative era monotonicity + modern typo fix rate non-regression + zero raw book text or workstation paths in shipped layer JSONs.

### 5 Mandatory `aim-auditor` Pass 30 Guardrails (`docs/specs/ENGLISH_PROFILES_SPEC.md` §6)
1. **Dual Bulk-Fix Scope & All-Surface Parity (`Fix Safe` AND `Fix Typos`):** Profile demotions clear BOTH `safeForAutoFix` AND `safeForSpellingFix` (`severity: 'suggestion'`), and profile filtering executes across `AimLinter.lint()`, `filterIssuesByContext()`, `SMART_FIX_CONTEXT`, System-One, and Tiers 1–3.
2. **Post-Wave-0 Execution Order & `isSpanValidInDoc`:** `isSpanProtectedByProfile()` executes in `isSpanValidInDoc` before Wave 0 (`detectSpaceShiftWords`, `detectAccidentalSplitWords`, `detectMergedWords`), and `applyEnglishProfileToIssues()` runs after Wave 0 + Harper + context rules before `solveSpellingIssuesIteratively()`.
3. **Unwrapped PG `#29765` Webster's 1913 + OEWN/Standard Ebooks `NOTICE` Pinning:** Phase I.5 (`#133`) must strip the Project Gutenberg trademark license header/footer from PG `#29765` (never mention "Project Gutenberg" in UI/docs unless redistributing full PG license text) and add OEWN (`CC BY 4.0`) + Standard Ebooks (`CC0-1.0`) attributions to `NOTICE` (propagating into `.vsix` & AMO source `.zip`).
4. **`CSS.highlights` + `StaticRange` Read-Only Page Highlighter Isolation:** Phase I.5 (`#133`) read-only web-page highlighting must be `false` by default, use `CSS.highlights` + `StaticRange` with zero host-DOM `<mark>`/`<span>` wrapping, skip editable/code/input subtrees, cap highlights per page, and stay `0 B` WAN.
5. **4-Host Lazy Packaging (`0 KB` Cold-Boot Gate):** Default `Modern US` performs `0` profile JSON fetches (`0 KB` cold-boot overhead); shipped layer JSONs stay lazy-loaded across MV3/Firefox, VS Code, Obsidian, and Desktop HUD, keeping clean-room Firefox AMO `.xpi` builds `20/20` bit-identical.

### Tracked GitHub Roadmap (`Phase I`, Label `phase-i`, Master Tracker `#55`)
| Issue | Phase | Scope | Status |
|---|---|---|---|
| `#127` | **I.0** | `aim-auditor` v2 spec review + finalized `docs/specs/ENGLISH_PROFILES_SPEC.md` (`v2.1`, 5 guardrails) + Operator sign-off | ✅ Closed (`1a8d60d`) |
| `#128` | **I.1** | Layer schema, fail-closed validator/merger (`profiles.ts`), `isSpanValidInDoc` + post-Wave-0 + `filterIssuesByContext` + `buildOptionsFingerprint`, `UserSettings` + `siteProfiles` (`era`/`genres`), lazy `assets/profiles/*.json` (`0 KB` cold-boot gate) | ✅ Closed (`1e77301`, `v1.9.9`) |
| `#129` | **I.2** | Symmetric non-US dialect support (`en-GB`/`en-CA`/`en-AU`/`en-IN`) + `UNIVERSAL_VARIANT_SAFELIST` reconciliation + `dialect_en_{gb,ca,au}.json` layers & 4-host lazy packaging | ✅ Closed (`eb2ece3`, `v1.9.9`) |
| `#130` | **I.3** | Cumulative era layers (`19th`, `18th`, `early_modern`) from `aim-grammar-lab` Phase 2 PG-19 runs | Open (Awaiting PG-19 Phase 2 corpus merge) |
| `#131` | **I.4** | Genre extras (`verse`, `dialect_fiction`, `technical`), 5 presets, 4-host Settings UI (incl. `apps/desktop` parity), cartridge `profileLayers` allowlist | ✅ Closed (`3be899a`, `v1.9.9`) |
| `#132` | **I.4b** | Bounded LRU `AimLinterDialectPool` per `EnglishDialect` for per-site/doc dialect overrides + VS Code `.vscode/settings.json` + Obsidian YAML frontmatter | ✅ Closed (`2e3e13b`, `v1.9.9`) |
| `#133` | **I.5** | **Historical Literature Reading & Learning Companion** (`readingCompanion.ts`, 1,400-entry `historical_glossary_v1.json` from unwrapped Webster 1913 US-PD + OEWN 2024 `CC BY 4.0` + `989`-book `freq_era / freq_modern_us` ratios, `off/few/medium/many` `0 KB` cold-boot lazy density, era notes, opt-in `CSS.highlights` + `StaticRange` read-only page highlighter, local Vocabulary Bank, Exam-Safe lock, 4-host support) | ✅ Closed (`0c00bdf`, `v1.9.9`) |

---

## 3. Shipped Implementation Details: Phase I.5 (`#133`, `0c00bdf`)
- **Offline Glossary & Provenance (`schemas/aim-reading-companion-glossary.schema.json`, `packages/core/reading-companion/historical_glossary_v1.json`, `NOTICE`):**
  - Compiled via `book-ingest/scripts/build-reading-companion.py` in companion private repo `aim-grammar-lab` (`a221cc4`, pre-public scrub completed & locked by `13/13` sweep + redaction tests): `1,400` historical/literary headwords (`318.9 KB` raw JSON, lazy-loaded across all 4 hosts so `readingCompanionDensity: 'off'` incurs **`0` fetches and `0 KB` cold-boot overhead**).
  - Combines unwrapped US Public-Domain *Webster's Revised Unabridged Dictionary (1913)* (`0` trademark header/footer strings, `0` `"gutenberg"` occurrences, `0` literary quotation excerpts per Guardrail 3), *Open English WordNet 2024* (`CC BY 4.0`, primary-sense modern glosses & synonyms attributed in `NOTICE`), and empirical `freq_era / freq_modern_us` ratios across `989` dated pre-1900 books (`240` Early Modern, `317` 18th c., `432` 19th c.) vs. `42.6M` ODC-BY-1.0 / Apache-2.0 modern tokens.
- **Core Engine & Privacy/Exam-Safe Boundaries (`packages/core/src/readingCompanion.ts`, `storage.ts`):**
  - Fail-closed validator (`validateReadingCompanionGlossary` / `parseReadingCompanionGlossaryJson`), `CompiledReadingCompanionGlossary` (Tier-1/2 modern-word exclusion preventing stem collisions), monotonic density thresholds (`few` `>= 42` ⊆ `medium` `>= 18` ⊆ `many` `>= 6`, strictly non-linter educational spans that never alter `Fix Safe` or `Fix Spelling`), era-axis alignment, automatic lock-off under `examSafeMode`, prototype-safe `readingCompanionSites`, local `vocabularyBank` with cross-site `contextSnippet`/`sourceHost` stripping in `toContentScriptSettings()` (exposing only `savedVocabularyWords` headwords to page scripts), CommonMark/`\u200B`-hardened `formatVocabularyBankMarkdown()`, and `assertExternalGlossaryFetchAllowed()` blocking external HTTPS glossary packs under `offlineOnly` or `examSafeMode` (logged in Privacy Firewall via `FETCH_EXTERNAL_GLOSSARY_PACK`).
- **4-Host Surfaces (`apps/extension`, `apps/vscode`, `apps/obsidian`, `apps/desktop`):**
  - **Extension (`apps/extension/src/content/readingCompanionHighlighter.ts`, `overlay.ts`, `popup/`, `dashboard/`):** Opt-in, off-by-default per-domain read-only webpage highlighter using native **`CSS.highlights` + `StaticRange` + `document.adoptedStyleSheets`** (`0` host DOM mutations, `0` new `manifest.json` permissions, skipping editable/code/pre/script/style/hidden subtrees via `Element.checkVisibility` + `WeakMap` ancestor cache, mid-text-node 8-token `10 ms` `requestIdleCallback` slice yielding `<20 ms`, `caretPositionFromPoint`/`caretRangeFromPoint` hover/tap hit-testing), editable-field dashed teal `.ag-underline.reading-companion` marks, compact Gloss Card + 1-click **"★ Save to Vocabulary Bank"**, Popup site toggle & density selector, and Cockpit Vocabulary Bank export/import.
  - **VS Code (`apps/vscode`):** Resource-scoped `aimGrammar.readingCompanionDensity` & `aimGrammar.examSafeMode`, lazy `extension/assets/reading-companion/historical_glossary_v1.json`, `DiagnosticSeverity.Hint` gloss diagnostics, and `aimGrammar.scanHistoricalVocabulary`.
  - **Obsidian (`apps/obsidian`):** Per-note `aim-grammar-companion: off|few|medium|many` YAML frontmatter override, `[[WikiLink]]`/code-mask-aware `scanNoteVocabulary()`, lazy `__OBSIDIAN_BUILTIN_GLOSSARY_JSON__`, and local Markdown Vocabulary Bank export.
  - **Desktop Hotkey HUD (`apps/desktop`):** `#hud-companion` density selector + lazy `./assets/reading-companion/historical_glossary_v1.json` rendering inline historical gloss badges (`0 B` WAN).
