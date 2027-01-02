# AIM Grammar — English Profiles & Historical Literature Reading Companion Specification (`v2.1`)

> **Status:** `aim-auditor` Third-Party Spec Review **APPROVED** (Pass 30, `2027-01-01`, all 5 mandatory architectural & security guardrails incorporated) · Ready for final Operator sign-off (`#127`) to unlock Phase I.1 (`#128`).
> **Authors:** `project-qa` ↔ `aim-grammar` (`v2` `Q1`–`Q11` consensus), reviewed by `aim-auditor` (Pass 30), guided by Operator Brian Vasquez (`@BrianV1981`).
> **Roadmap Tracker:** `#55` · Phase I Issues: `#127` (`I.0`), `#128` (`I.1`), `#129` (`I.2`), `#130` (`I.3`), `#131` (`I.4`), `#132` (`I.4b`), `#133` (`I.5`).

---

## 1. Core Non-Negotiable Principle

> **Tolerance-Only Monotonicity:** English Profiles only make the checker **more tolerant** — they **never add edits**, **never promote a hover suggestion to an automatic fix**, and **never remove an existing Do-No-Harm protection**. Users who leave the default profile selected (`dialect: 'American'`, `era: 'modern'`, `genres: []`, `readingCompanionDensity: 'off'`) receive **byte-identical** behavior and **`0 KB` extra cold-boot bundle weight** compared to pre-profiles `main`.

For every document $T$, every `EnglishDialect` $d$, and every active tolerance layer set $L$:

$$\mathrm{FixSafe}(T, d, L) \subseteq \mathrm{FixSafe}(T, d, \varnothing)$$

$$\mathrm{FixSpelling}(T, d, L) \subseteq \mathrm{FixSpelling}(T, d, \varnothing)$$

A profile layer may ONLY:
1. **Protect** valid period/regional/genre tokens (`protectWords`),
2. **Demote** an automatic `Fix Safe` / `Fix Spelling` rewrite down to an advisory hover suggestion with an educational Tutor note (`demoteEdits`), or
3. **Suppress** (or demote) an existing lint rule when a narrow, closed-enum context predicate matches (`suppressRules`).

---

## 2. Three Orthogonal Profile Axes & Five Deterministic Presets (`Q1`–`Q6`)

### 2.1 Axes
1. **Dialect (`UserSettings.dialect`: `EnglishDialect` — `Q1`, `Q2`, `Q4`):**
   - `UserSettings.dialect` (`'American' | 'British' | 'Canadian' | 'Australian' | 'Indian'`) is the **single source of truth** across `@aim-grammar/core` and all 4 hosts (`apps/extension`, `apps/vscode`, `apps/obsidian`, `apps/desktop`).
   - Layer JSON metadata maps BCP-47 tags 1:1 (`en-US` ↔ `American`, `en-GB` ↔ `British`, `en-CA` ↔ `Canadian`, `en-AU` ↔ `Australian`, `en-IN` ↔ `Indian`).
   - **Indian English (`Q2`):** Keeps `Dialect.Indian` (`en-IN`) selectable with shared non-US reverse dialect Tutor demotion; no corpus-mined `en-IN` layer ships in v1.
   - **Symmetric Non-US Dialect Demotion (`Q4`):** Under non-US dialects (`British`, `Canadian`, `Australian`, `Indian`), American-only spellings flagged by Harper are demoted to advisory hover suggestions (`category: 'style'`, `severity: 'suggestion'`, `safeForBulkFix: false`, `safeForSpellingFix: false`) with an educational Dialect Tutor lesson (mirroring `isBritishToAmericanVariant()` under `American`). Asymmetric homographs (`check`/`cheque`, `story`/`storey`, `draft`/`draught`, `program`/`programme`, `curb`/`kerb`, `tire`/`tyre`) ONLY demote lints Harper actually emits — profiles never synthesize new lints on valid words. `UNIVERSAL_VARIANT_SAFELIST` is reconciled so `dialect: 'American'` remains **100% byte-identical** on all existing regression suites.

2. **Era Tolerance (`UserSettings.englishEra`: `EnglishEra` — `Q3`):**
   - Values: `'modern'` (default) | `'19th'` | `'18th'` | `'early_modern'`.
   - **Cumulative Inclusion:** Activating an older era automatically merges all newer historical layers beneath it:
     - `'modern'` → `[]`
     - `'19th'` → `['era_19th']`
     - `'18th'` → `['era_19th', 'era_18th']`
     - `'early_modern'` → `['era_19th', 'era_18th', 'era_early_modern']`
   - **Monotonicity Gate:**
     $$\mathrm{FixSafe}(T, d, \text{early\_modern}) \subseteq \mathrm{FixSafe}(T, d, \text{18th}) \subseteq \mathrm{FixSafe}(T, d, \text{19th}) \subseteq \mathrm{FixSafe}(T, d, \text{modern})$$

3. **Genre Extras (`UserSettings.englishGenres`: `EnglishGenre[]` — `Q5`):**
   - Independent additive toggles: `'verse'` | `'dialect_fiction'` | `'technical'`.
   - `'technical'` is strictly tolerance-only and independent of `siteRegister: 'technical'` and `.aim-pack.json` `styleCartridges`.

### 2.2 Five Deterministic Presets (`Q5`)
Selecting a preset updates only `(dialect, englishEra, englishGenres)` and never mutates unrelated settings (`mode`, `ai`, `offlineOnly`, `examSafeMode`, `styleCartridges`, etc.). Changing any axis away from a preset's tuple displays `"Custom"` in the UI:

| Preset ID | Label | `dialect` | `englishEra` | `englishGenres` | Notes |
|-----------|-------|-----------|--------------|-----------------|-------|
| `modern_us` | **Modern US (Default)** | `'American'` | `'modern'` | `[]` | Byte-identical to baseline `main`; `0 KB` lazy layer load |
| `uk_writer` | **UK Writer** | `'British'` | `'modern'` | `[]` | Symmetric US→UK Tutor demotion + `en-GB` layer |
| `classic_texts` | **Editing Classic Texts** | *(preserve current)* | `'18th'` | `[]` | **`verse` OFF by default** (1-click toggle) so ~70-col hard-wrapped Gutenberg prose never trips `verse_line_break` |
| `fiction` | **Fiction & Dialogue** | *(preserve current)* | `'modern'` | `['dialect_fiction']` | Protects phonetic dialogue & literary rhythm |
| `technical` | **Technical Prose** | *(preserve current)* | `'modern'` | `['technical']` | Tolerance-only technical compound/jargon protection |

### 2.3 Host & Per-Site Scope (`Q6`)
- **Phase I.1–I.4 (`#128`–`#131`):** Global user profile (`dialect`, `englishEra`, `englishGenres`) across all 4 hosts (`apps/extension`, `apps/vscode`, `apps/obsidian`, `apps/desktop`), plus optional `siteProfiles: Record<string, { era: EnglishEra; genres: EnglishGenre[] }>` in `apps/extension` (`empty` by default, sanitized with `isUnsafePrototypeKey()` + `Object.hasOwn` matching `sanitizeSiteRegisters`). Limiting `siteProfiles` to `(era, genres)` enables `O(1)` tab switching via `buildOptionsFingerprint()` with zero Harper WASM re-instantiation.
- **Phase I.4b (`#132`):** Per-site/per-document `dialect` overrides backed by a bounded LRU pool of `AimLinter` instances keyed by `EnglishDialect`, plus VS Code workspace `settings.json` and Obsidian YAML frontmatter overrides.

---

## 3. Declarative Layer Schema (`schemas/aim-english-profile-layer.schema.json` — `Q7` & `Q8`)

Separate from `schemas/aim-pack.schema.json` (`additionalProperties: false`, zero regex strings from untrusted input, zero edit-adding fields). Shipped built-in layers live as lazy-loaded static JSON assets (`assets/profiles/<layerId>.json`).

```json
{
  "schemaVersion": 1,
  "layerId": "era_19th",
  "layerVersion": "1.0.0",
  "axis": "era",
  "bcp47": null,
  "era": "19th",
  "genre": null,
  "title": "19th-Century Prose & Victorian Literature",
  "protectWords": ["connexion", "connexions", "shew", "shewed", "shewn", "to-day", "to-morrow", "waggon"],
  "demoteEdits": [
    {
      "kind": "replace",
      "from": "every one",
      "to": "everyone",
      "rules": ["CompoundNouns", "SplitWords"],
      "note": "Two-word 'every one' was standard 19th-century usage and remains valid for distributive emphasis ('every one of them')."
    }
  ],
  "suppressRules": [
    {
      "ruleId": "SentenceCapitalization",
      "when": "verse_line_break",
      "action": "suppress"
    }
  ],
  "provenance": {
    "sources": [
      { "name": "Standard Ebooks", "license": "CC0-1.0" },
      { "name": "PG-19 Public-Domain Corpus", "license": "Public-Domain-US / Apache-2.0-metadata" }
    ],
    "build": {
      "repo": "BrianV1981/aim-grammar-lab",
      "script": "profiles/scripts/build-era-layer.mjs",
      "labCommit": "2e5b20f",
      "engineCommit": "4115701",
      "thresholds": { "minBooks": 25, "minEraRatio": 5.0, "maxModernTypoCollision": 0 },
      "candidateCount": 412,
      "acceptedCount": 148,
      "reviewedAt": "2027-01-02"
    }
  }
}
```

### Schema Invariants
- **`protectWords`:** Lowercase, build-time-expanded surface forms (including hyphenated and apostrophe tokens such as `"to-day"`, `"'tis"`, `"o'er"` — never unexpanded stem macros), capped per layer (`maxItems: 5000`, `maxLength: 48`), never injected into Harper's mutable `importWords` WASM dictionary.
- **`demoteEdits[]`:** Supports `kind: "replace" | "insert_after" | "remove"`, literal `from` / `to` strings (multi-word supported, case-insensitive match against `issue.problemText` and `issue.suggestions[0].replacementText`), and required `rules: string[]` (`minItems: 1`, explicit engine `ruleId`s only — **no `"*"` wildcard and no singular `rule` alias**; unknown `ruleId`s fail closed at build/test validation). Demoting `suggestions[0]` **never** promotes `suggestions[1]` into an automatic fix.
- **`suppressRules[]`:** `when` is a closed enum of engine-implemented deterministic predicates (e.g., `"always_in_layer"`, `"after_semicolon_or_colon"`, `"dialogue_tag_after_quote"`, `"verse_line_break"`, `"discourse_marker_no_comma"`); unknown predicates fail closed. Optional `action: "suppress" | "demote"` defaults to `"suppress"`.
- **Cartridge `profileLayers` (`#131`):** Deferred to Phase I.4; accepts only built-in allowlisted `layerId`s (never arbitrary URLs or inline user-supplied rules, maintaining `GRAM-033` discipline).

---

## 4. Mandatory Architectural & Security Guardrails (`aim-auditor` Pass 30)

All Phase I pull requests MUST satisfy and unit-test these 5 guardrails:

### Guardrail 1 — Dual Bulk-Fix Scope & All-Surface Parity
1. Whenever a `demoteEdits[]` entry (or `suppressRules[]` with `action: 'demote'`) matches an issue, it MUST clear **BOTH** `issue.safeForBulkFix = false` **AND** `issue.safeForSpellingFix = false`, set `issue.severity = 'suggestion'` (and `issue.category = 'style'` when demoting dialect/era style variants), and attach the layer's educational `note` to `issue.lesson` — preventing the red 1-click typo capsule / `Alt+Shift+S` (`BUG-20` path) from auto-applying an edit that `Fix Safe` (`Alt+Shift+F`) demoted.
2. Active merged profile layers MUST be applied identically across:
   - `AimLinter.lint()` (`packages/core/src/linter.ts`),
   - `buildOptionsFingerprint()` (`packages/core/src/linter.ts` — including sorted `layerId@layerVersion` tokens so incremental paragraph LRU cache entries never bleed across profile switches),
   - `filterIssuesByContext()` (`packages/core/src/linter.ts` — so Tier 1 Gemini Nano, Tier 2 WebGPU/WASM SLMs, System-One, and Tier 3 `SMART_FIX_CONTEXT` / `Alt+Shift+A` respect the exact same `protectWords`, `demoteEdits`, and `suppressRules`), and
   - Shared `runOfflineLint()` in `apps/extension/src/background/index.ts`, `apps/vscode`, `apps/obsidian`, and `apps/desktop`.

### Guardrail 2 — Post-Wave-0 Execution Order & `isSpanValidInDoc` Integration
1. Merged `protectWords` (including hyphenated `"to-day"`, `"to-night"`, `"no-one"` and apostrophe `"'tis"`, `"'twas"`, `"o'er"`, `"ne'er"`, `"e'en"`) MUST be checked inside `isSpanValidInDoc` (`packages/core/src/linter.ts`) BEFORE Wave-0 TS healers run, so `detectStrayPunctuationWords`, `detectSpaceShiftWords`, and `detectAccidentalSplitWords` treat protected period tokens as valid in-document anchors.
2. Full layer evaluation (`protectWords` filtering, `demoteEdits` demotion, and `suppressRules` evaluation) MUST execute as a unified deterministic TS post-pass **AFTER**:
   - Harper WASM `organizedLints`,
   - Wave-0 TS healers (`StrayInWordPunctuation`, `SpaceShiftBoundary`, `AccidentalWordSplit`),
   - Waves 1–3 `solveSpellingIssuesIteratively()`,
   - `detectMergedWords()` (`MergedWordSplit`), and
   - `runContextGrammarRules()` (`Context*` rules).
   This guarantees TS-emitted rules (e.g., `"every one" → "everyone"`, `"for ever" → "forever"`, `"any one" → "anyone"`) cannot bypass profile tolerance layers.

### Guardrail 3 — Upstream Lexicon/Corpus Provenance & `NOTICE` Pinning (`GRAM-030` / `GRAM-036`)
1. **Webster's 1913 (`#133`):** Must be parsed directly in `aim-grammar-lab` from an **unwrapped US Public Domain source** (Project Gutenberg `#29765` / MICRA 1913 plain-text/XML release) — **never** from a `GPL` or `CC BY-SA` repackaged GitHub wrapper.
2. **`NOTICE` Attribution:** Whenever Open English WordNet (`CC BY 4.0`), Standard Ebooks (`CC0 1.0`), or PG-19 (`Apache-2.0` metadata + US Public Domain texts) derived artifacts ship in `packages/core` or `assets/`, formal attribution entries MUST be added to root `NOTICE` (and automatically bundled into `.vsix` and Firefox AMO `.zip`).
3. **Zero Leaks in `provenance`:** Shipped `assets/profiles/*.json` and `assets/reading-companion/*.json` files MUST contain **zero** raw book sentences/snippets, **zero** workstation paths (`/home/<user>`, `C:\Users\<user>`), and **zero** private-vertical tokens — enforced by automated tests in `qaV197UxAndPermissions.test.ts`.

### Guardrail 4 — Phase I.5 (`#133`) Read-Only Web Page Highlighter Isolation
1. **Zero New Upfront Host Permissions:** The opt-in Reading Companion web page highlighter MUST add **`0`** new `host_permissions` or `permissions` to `apps/extension/public/manifest.json`.
2. **Zero DOM Text-Node Mutation (`CSS.highlights` + `StaticRange`):** Read-only webpage highlighting MUST use the native **CSS Custom Highlight API** (`CSS.highlights.set('aim-reading-companion', new Highlight(...staticRanges))`) and Shadow DOM hover/click hit-testing (`caretPositionFromPoint` / `caretRangeFromPoint` / `StaticRange.getBoundingClientRect()` fallback) — **never** wrapping or splitting live webpage DOM text nodes in `<span/>` elements (which breaks React/ hydration, Kindle/Gutenberg readers, and copy-paste).
3. **Prototype, Exam-Safe & Performance Guards:**
   - Any per-domain opt-in map (`readingCompanionSites`) MUST enforce `isUnsafePrototypeKey()` + `Object.hasOwn` guards.
   - Reading Companion MUST automatically disable itself whenever `settings.examSafeMode === true`.
   - Full-page text-node scanning MUST skip editable fields, `<script>`, `<style>`, `<code>`, `<pre>`, and hidden subtrees, and chunk work via `requestIdleCallback` (with `<50 ms` per-slice budget so 150,000-word single-page Project Gutenberg books never jank scrolling).

### Guardrail 5 — 4-Host Lazy Packaging & `0 KB` Cold-Boot Gate (`GRAM-021`)
1. **Lazy Loading Only:** When a user is on `Modern US` (`dialect: 'American'`, `englishEra: 'modern'`, `englishGenres: []`) with `readingCompanionDensity: 'off'`, **`0` profile or glossary JSON files are fetched or parsed** (`0 KB` cold-boot overhead, matching `#53` `assets/lang/*.json`).
2. **Wiktionary Exclusion & Privacy Firewall:** Wiktionary (`CC BY-SA`) is **never** included in the repository or default packages. If an optional user-initiated external pack downloader is ever offered post-v1, it MUST be blocked when `settings.offlineOnly || settings.examSafeMode` (`0 B` WAN) and logged via `recordPrivacyAuditEvent()`.
3. **Clean-Room AMO & 4-Host Bundle Parity:** `packaging.test.ts` and `storeKit.test.ts` MUST lock `assets/profiles/*.json` (and Phase I.5 glossary assets) across Chrome `.zip`, Firefox `.xpi`, clean-room `/tmp` Firefox AMO source rebuild (`20/20+` bit-identical `.xpi` parity without `apps/desktop`), VS Code `.vsix`, Obsidian bundle, and Desktop HUD.

---

## 5. Phase I.5 — Historical Literature Reading & Learning Companion (`#133`, `Q9`–`Q11`)

- **Purpose:** Helps modern readers understand and learn unfamiliar period vocabulary in Shakespeare, 18th-century essays, and 19th-century classics *in place*, without treating valid historical words as grammar errors.
- **Density Control (`readingCompanionDensity`):** `'off'` (default) | `'few'` | `'medium'` | `'many'`, ranked by empirical corpus unfamiliarity ratio ($\text{freq}_{\text{era}} / \text{freq}_{\text{modern en-US}}$) mined in `aim-grammar-lab` across 30,315 public-domain books.
- **Compact Gloss Card:** Hovering/tapping a highlighted period word shows:
  1. Concise modern gloss (trimmed Webster's 1913 PD + Open English WordNet `CC BY 4.0`),
  2. Modern synonyms & part of speech,
  3. Empirical era & rarity note (e.g., *"Common in 18th-century prose · Rare in modern US English"*), and
  4. Optional 1-click **"Save to Vocabulary Bank"** (100% local storage study list, exportable as JSON/Markdown).
- **Archaic Phrase Paraphrases (`Q11`):** Explicitly deferred out of v1; if added post-v1, restricted to a hand-reviewed static phrase table labeled *"Paraphrase"* (never LLM-hallucinated on the fly).

---

## 6. Phased Rollout & Mandatory Verification Gates (`#127`–`#133`)

| Phase | Issue | Deliverables | Exit Gate |
|-------|-------|--------------|-----------|
| **I.0** | `#127` | `aim-auditor` v2 spec review + `docs/specs/ENGLISH_PROFILES_SPEC.md` + Operator sign-off | Pass 30 spec approval (done) + Operator sign-off |
| **I.1** | `#128` | `schemas/aim-english-profile-layer.schema.json`, lazy loader/merger, `buildOptionsFingerprint` + `isSpanValidInDoc` + post-Wave-0 + `filterIssuesByContext` engine hooks, `UserSettings` + `siteProfiles` (`era`/`genres`) | Byte-identical `Modern US` default; synthetic layer monotonicity fuzz test (`FixSafe` & `FixSpelling`) |
| **I.2** | `#129` | Symmetric non-US dialect Tutor demotion (`British`/`Canadian`/`Australian`/`Indian`), `UNIVERSAL_VARIANT_SAFELIST` reconciliation, reviewed `en-GB`/`en-CA`/`en-AU` layers | Switching `en-US` → non-US adds `0` `Fix Safe` rewrites on valid US prose; all existing Vitest suites pass unchanged |
| **I.3** | `#130` | Cumulative `era_19th`, `era_18th`, `era_early_modern` layers mined from `aim-grammar-lab` 30,315-book Phase 2 clusters + Brian spot-check | `FixSafe(early_modern) ⊆ FixSafe(18th) ⊆ FixSafe(19th) ⊆ FixSafe(modern)` + modern typo recall non-regression |
| **I.4** | `#131` | Genre layers (`verse`, `dialect_fiction`, `technical`), 5 presets, 4-host UI parity (`apps/extension`, `apps/vscode`, `apps/obsidian`, `apps/desktop`), cartridge `profileLayers` allowlist | 4-host typecheck + Playwright E2E + `20/20` clean-room AMO `.xpi` parity + `aim-auditor` delta audit |
| **I.4b** | `#132` | Bounded `AimLinter` dialect pool for `O(1)` per-site/doc `dialect` overrides + VS Code `settings.json` & Obsidian frontmatter | Memory cap verified + multi-tab live dialect isolation probe |
| **I.5** | `#133` | Offline Webster 1913 + OEWN Reading Companion (`off`/`few`/`medium`/`many`), `CSS.highlights` opt-in read-only page highlighter, local Vocabulary Bank | `0 B` WAN, `0` DOM text-node mutations, `<50 ms` idle slice on 150k-word HTML, `examSafeMode` auto-lock, `aim-auditor` `A+` audit |
