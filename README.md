# AIM Grammar (`v1.9.11`)

> **Own your stack. Don't rent a seat. Keep sovereignty over your mind and the words it produces.**
>
> Free, **Apache-2.0 licensed**, **Zero-Daemon-by-default**, 100% local-first writing, grammar, macro, and language-learning suite. Runs completely on your own machine out of the box — **zero accounts, zero sign-in, zero paywalls, zero cloud keylogging (`0 B` verified external egress via Chrome DevTools Protocol)**.

![AIM Grammar v1.9.11 Live Interactive Walkthrough](./docs/assets/aim-grammar-demo.gif)

> **Try the Offline Interactive Mockup (`0 B` Network):** Open **[`docs/demo/index.html`](./docs/demo/index.html)** locally in any browser (zero CDN, zero trackers, 6 live themes, clickable scenarios) — or open **Settings → User Guide & Docs** (or the book icon in the toolbar popup) inside the extension for the built-in Interactive Quick-Try Sandbox.
>
> **Documentation:** [Complete User Guide](./docs/USER_GUIDE.md) · [Interactive Browser Mockup](./docs/demo/index.html) · [Empirical Benchmark Study](./benchmarks/STUDY_REPORT.md) · [Full Benchmark Article](./docs/BENCHMARK_ARTICLE.md) · [Store Listing & Privacy Policy](./docs/STORE_LISTING.md) · [Desktop HUD Guide](./apps/desktop/README.md) · [Plugin Schema (`aim-pack.schema.json`)](./schemas/aim-pack.schema.json) · [License (Apache-2.0)](./LICENSE) · [Notice](./NOTICE)

### Install in 3 Steps (Chrome / Brave / Edge / Arc — Zero Build Required)
1. Download **`aim-grammar-chrome-v1.9.11.zip`** from [GitHub Releases](https://github.com/BrianV1981/aim-grammar/releases) and unzip it anywhere on your computer.
2. Open `chrome://extensions` (or `brave://extensions` / `edge://extensions`), toggle **Developer mode** ON (top right), and click **Load unpacked** → select the unzipped folder.
3. Refresh open tabs (`Ctrl+R` / `Cmd+R`) and start typing — **Firefox `.xpi`**, **VS Code `.vsix`**, **Obsidian**, and **Desktop Hotkey HUD** (`.exe`/`.msi`, `.deb`, `.dmg`) installers are on the same [Releases](https://github.com/BrianV1981/aim-grammar/releases) page.

---

## Sovereignty Over Your Mind & Your Data

Most writing assistants treat every keystroke you type — private emails, drafts, medical notes, legal memos, source code, half-formed thoughts — as cloud telemetry to feed proprietary models behind a recurring subscription.

**That model is broken — even when the tool is built by an independent developer.**

- **No company — not even the creator of AIM Grammar — should ever be allowed to keylog you**, even with the benign excuse of *"learning common typos."* Your thoughts and raw drafts belong solely to you.
- **Zero accounts. Zero sign-in. Zero forced sharing.** You should never have to create an account, accept cloud terms of service, or stream your writing to a server just to get great spelling, grammar, and learning feedback.
- **100% local adaptive learning.** When you teach AIM Grammar a custom fix (`Wrong / Type my own fix`) or keep a domain word (`Keep my word`), that memory stays strictly in your own browser storage (`0 B` WAN).
- **Voluntary, Zero-PII typo sharing (opt-in only, 100% inspectable).** If you *want* to help improve the open-source offline typo engine for everyone, AIM Grammar includes a **Data Sovereignty & Voluntary Zero-PII Typo Sharing** card in Settings. Before anything is ever copied or exported, a deterministic local scrubber strips **every sentence, context snippet, URL, hostname, timestamp, capitalized proper noun, number, email, file path, and personal dictionary word**, leaving only generic lowercase `typo → fix` word pairs with aggregate counts. You inspect every single pair, uncheck anything you want excluded, and manually choose whether to copy or export it — **never putting either you or the creator in a position to expose private or personal data.**

---

## Promotional Showcase & Live Screenshots (`v1.9.11`)

Every screenshot below is captured live at `@2x` Retina resolution directly from the running MV3 browser extension, the standalone offline Interactive Mockup, and the native Desktop Hotkey HUD (`0 B` external egress).

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>1. Live In-Page Compact Capsule &amp; Active-Learning Popover</strong><br />
      <img src="./docs/assets/06-live-compact-capsule.png" alt="Live in-page composer showing red spelling underlines, Inside Bottom-Right Smart-Shrink compact capsule, it';s semicolon healer, Active Learning, and Report Issue button" /><br />
      <sub>Inside Bottom-Right Smart-Shrink capsule (<code>⋮⋮ | ✨ | 🔴 4</code>), stray semicolon-apostrophe healing (<code>it';s → it's</code>), inline <strong>Wrong / Type my own fix</strong>, <strong>Keep my word</strong>, and <strong>⚑ Report Issue</strong>.</sub>
    </td>
    <td width="50%" valign="top">
      <strong>2. 6 Live Themes, Matrix Scramble UI &amp; Live HUD Preview</strong><br />
      <img src="./docs/assets/07-cockpit-appearance-themes.png" alt="AIM-Connect V4 Cockpit showing 6 live color schemes and accurate Live Floating HUD Preview" /><br />
      <sub>6 instant color schemes (Emerald Matrix, Pure OLED Black, Daylight Crisp, Classic AIM Navy, Cyber Amethyst, Tactical Amber) with Matrix hover scramble and a live interactive HUD anchor preview.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>3. Data Sovereignty, Voluntary Zero-PII Sharing &amp; Issue Queue</strong><br />
      <img src="./docs/assets/08-cockpit-sovereignty-macros.png" alt="Data Sovereignty and Voluntary Zero-PII Typo Sharing card with checkbox review, Personal Typo Memory, and local Reported Issues Queue" /><br />
      <sub>Inspect &amp; uncheck strictly scrubbed lowercase typo pairs before optional manual sharing, manage Personal Typo Memory, and review local <code>⚑ Report Issue</code> tickets.</sub>
    </td>
    <td width="50%" valign="top">
      <strong>4. Standalone Offline Interactive Browser Mockup</strong><br />
      <a href="./docs/demo/index.html"><img src="./docs/assets/01-interactive-playground.png" alt="AIM Grammar Offline Interactive Browser Mockup with Tutor Popover, Cadence Meter, and Exam-Safe Receipt" /></a><br />
      <sub>Zero-CDN interactive sandbox (<a href="./docs/demo/index.html"><code>docs/demo/index.html</code></a>) demonstrating Fast/Tutor modes, Code Masking, Anti-AI-Slop, Exam-Safe SHA-256 Receipts, and Spanish pack fixes.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>5. Built-In Searchable User Guide &amp; Quick-Try Sandbox</strong><br />
      <img src="./docs/assets/02-cockpit-user-guide.png" alt="AIM Grammar Settings Cockpit — Built-In User Guide and Interactive Sandbox" /><br />
      <sub>Searchable <strong>User Guide &amp; Docs</strong> tab inside Settings with interactive quick-try examples, keyboard shortcut matrix, local AI setup presets, and 1-click tab navigation.</sub>
    </td>
    <td width="50%" valign="top">
      <strong>6. Academic Exam-Safe Lock &amp; SHA-256 Zero-AI Proof Receipt</strong><br />
      <img src="./docs/assets/03-cockpit-exam-safe.png" alt="AIM Grammar Academic Exam-Safe Lock and Zero-AI Proof Receipt" /><br />
      <sub>Hard-locks every generative AI endpoint off and exports a tamper-evident JSON/Markdown Human-Authorship Receipt with a SHA-256 integrity digest (<code>VERIFIED_ZERO_AI</code>).</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>7. Lightweight <code>.aim-pack.json</code> Plugins &amp; Multilingual Packs</strong><br />
      <img src="./docs/assets/04-cockpit-cartridges-i18n.png" alt="AIM Grammar Opt-In Spanish, French, and German Offline Packs and Curated Style Cartridges" /><br />
      <sub>Lazy-loaded offline Spanish (<code>es</code>), French (<code>fr</code>), and German (<code>de</code>) packs (<code>0%</code> English bundle bloat), 5 Living Language packs, and 1-click Style/Macro Cartridges.</sub>
    </td>
    <td width="50%" valign="top">
      <strong>8. Compiled 3-OS Tauri v2 Desktop Hotkey HUD (<code>Alt+Shift+G</code>)</strong><br />
      <img src="./docs/assets/05-desktop-hotkey-hud.png" alt="AIM Grammar Compiled System-Wide Desktop Hotkey HUD" /><br />
      <sub>Native Linux <code>.deb</code>, Windows <code>.exe</code>/<code>.msi</code>, and macOS <code>.dmg</code> tray HUD with pre-warmed offline Harper WASM (<code>17–39 ms</code>), diff chips, Cadence badge, and <code>0 B</code> WAN CSP.</sub>
    </td>
  </tr>
</table>

---

## Interactive Mock Walkthroughs (Click Any Scenario)

Preview how AIM Grammar behaves on real writing directly here — or open the full clickable offline mockup at [`docs/demo/index.html`](./docs/demo/index.html).

<details open>
<summary><strong>Scenario 1 — Keyboard-Physics Healing, Stray Semicolons &amp; Space-Shift Typos (Tier 0 · 4.6 ms · 0 B WAN)</strong></summary>

**Input Draft:**
> He has the data on paper, `it';s` true. We `shoudl` check `comp;laints` and `nee dto` ship this `Thankyou` update `sooner then` expected.

**Detected Underlines (100% Offline WASM + 30K/50K Quantized LM):**
- `it';s` → **`it's`** *(ContractionSemicolon — fixes adjacent `;`+`'` keystroke collisions like `it';s`, `don';t`, `i';m`)*
- `shoudl` → **`should`** *(Wheel-of-Fortune Multi-Pass Solver + QWERTY Damerau Reranker)*
- `comp;laints` → **`complaints`** *(StraySemicolon — deterministic mid-word `;` healer)*
- `nee dto` → **`need to`** *(Wave 0 ±1 Space-Shift Boundary Healer)*
- `Thankyou` → **`Thank you`** *(Edit-distance-guarded merged-word splitter, 100% JFLEG precision)*
- `sooner then` → **`sooner than`** *(Deterministic Offline Context Rule)*

**After 1-Click `Fix Safe` (`Alt+Shift+F`) — Non-Destructive Red/Green Undo Receipt:**
```diff
- He has the data on paper, it';s true. We shoudl check comp;laints and nee dto ship this Thankyou update sooner then expected.
+ He has the data on paper, it's true. We should check complaints and need to ship this Thank you update sooner than expected.
```
*External network egress: **`0 B`** · Native `Ctrl+Z` & 1-click Undo intact.*

</details>

<details>
<summary><strong>Scenario 2 — Developer PRs, CLI Flags &amp; Code Masking (0% Code Corruption)</strong></summary>

**Input Draft (`github.com`):**
> Before merging, run `` `kubectl apply -f deploy.yaml --dry-run=client` `` and check `teh` output of `fetchUserProfile()` in `CSVEditor`. We `shoudl` also verify `--strict-offline` passes.

**Syntax-Aware Masking Result:**
- Protected untouched (`0` false positives): `` `kubectl apply -f deploy.yaml --dry-run=client` ``, `fetchUserProfile()`, `CSVEditor`, `--strict-offline`
- Fixed in prose (`2` typos): `teh` → **`the`**, `shoudl` → **`should`**

</details>

<details>
<summary><strong>Scenario 3 — Lightweight Custom Macro &amp; Dictionary Plugin (<code>.aim-pack.json</code>)</strong></summary>

Export your own custom `/slash` macros and personal dictionary in one click from Settings, or drop a declarative zero-JS `.aim-pack.json` file into any project repo (`.aim-grammar.pack.json` auto-loads in VS Code, Obsidian, and the Desktop HUD):

```json
{
  "version": 1,
  "id": "acme-eng-handbook",
  "name": "Engineering Handbook + Macros",
  "author": "Acme Engineering",
  "description": "Team terminology, exact casing, style rules, and instant /slash expansions.",
  "enabled": true,
  "dictionaryWords": ["LanceDB", "AimLinter", "worktree"],
  "exactCasingTerms": ["Kubernetes", "WebGPU", "TypeScript"],
  "termReplacements": [
    {
      "from": "utilize",
      "to": "use",
      "reason": "Prefer plain English: 'use' instead of 'utilize'."
    }
  ],
  "macros": [
    {
      "trigger": "/prcheck",
      "body": "Verified with typecheck, unit tests, and live E2E.",
      "description": "PR verification stamp"
    },
    {
      "trigger": "/lgtm",
      "body": "Looks good to me — clean diff and tests pass!",
      "description": "Quick review approval"
    }
  ]
}
```
*Type `/prcheck` + `Space` or `Tab` in any text field → expands instantly offline (`0 B` WAN).*

</details>

<details>
<summary><strong>Scenario 4 — Anti-AI-Slop Shield, Cadence Meter &amp; Academic Exam-Safe SHA-256 Receipt</strong></summary>

**Anti-AI-Slop & Offline Humanity Cadence:**
- Flags 27 hollow LLM clichés (`delve into` → `examine`, `seamlessly integrate` → `work cleanly`, `rich tapestry` → `wide range`) and measures sentence-length rhythm (`CoV` burstiness) locally.

**Academic Exam-Safe Lock (`canvas.instructure.com`):**
- Hard-locks every generative AI endpoint off and exports a tamper-evident integrity receipt straight from Settings:
```text
verdict: VERIFIED_ZERO_AI
examSafeLock: ACTIVE (Tier 0 deterministic rules only)
generativeRewrites: 0
externalNetworkBytes: 0 B
deterministicFixes: 2 (demostrates -> demonstrates, improvse -> improves)
integrityHashSha256Hex: <64-char SHA-256 digest>
```

</details>

---

## System Architecture & Dataflow Charts

### 1. Zero-Daemon-First 4-Tier Engine & Wheel-of-Fortune Pipeline

```mermaid
flowchart LR
  subgraph Surfaces["Writing Surfaces (Zero Paywalls)"]
    Web["Browser MV3 Extension\nChrome · Brave · Edge · Firefox"]
    Desk["Tauri v2 Desktop HUD\nSystem-Wide Alt+Shift+G Tray"]
    IDE["VS Code (.vsix) & Obsidian\nAuto .aim-grammar.pack.json"]
  end

  subgraph Core["Tier 0 — Instant Zero-Daemon Offline Core (0 B WAN)"]
    Mask["Syntax & Entity Masking\nCode · URLs · CLI · AcronymPascalCase\nProper-Noun & Mobile SMS Shields"]
    Incr["Incremental Paragraph LRU\n29.4x Faster on 5,000w Docs"]
    Wasm["Harper Rust WASM + 40+ Rules\n5 English Dialects + Lazy es/fr/de"]
    WoF["Wheel-of-Fortune Multi-Pass Solver\nWave 0 Keyboard Physics + 30K/50K LM\nWave 1-3 Anchor Propagation + Personal Memory"]
  end

  subgraph LocalAI["Zero-Daemon In-Browser & Optional Local/BYOK AI"]
    T1["Tier 1: Chrome Gemini Nano (0 B)"]
    T2["Tier 2: CoEdIT-Small / T5-Base WASM\nWebGPU SmolLM2 / Qwen2.5 (0 B post-cache)"]
    S1["Optional System-One Decision Router\nllama.cpp / LM Studio 1-Tok Logprobs\nOllama d1:3b · BYOK Decisions"]
    T3["Optional Tier 3 Rewriter\nMinimal-Edit Guard + Voice DNA"]
  end

  Web --> Mask
  Desk --> Mask
  IDE --> Mask
  Mask --> Incr --> Wasm --> WoF
  WoF --> T1
  WoF --> T2
  WoF --> S1 --> T3
```

### 2. Framework-Safe Rich Editor Adapter & `0 B` Privacy Firewall

```mermaid
flowchart TD
  Input["User Types or Clicks Fix / Smart Fix\nDraft.js · Lexical · Slate · ProseMirror · Quill · Shadow DOM"]
  Detect{"Framework-Managed\nRich Editor?"}
  StdPath["Standard Textarea / Input / Plain CE\nRange Update + Non-Destructive Inverse Undo"]
  FwPath["Framework-Safe Bridge (v1.9.1+)\n1. Set DOM Selection + Wait selectionchange\n2. Dispatch Synthetic ClipboardEvent Paste / execCommand\n3. Re-Verify Anchor Between Staged Patches\n4. NEVER Mutate Raw Text Nodes or Wipe Block Wrappers"]
  AbortSafe["Stale Span or Blocked Mutation?\nAbort Cleanly + Show 'Copy Fixed Text' Toast"]
  Firewall["MV3 Service Worker & 0 B Privacy Firewall\nPrivileged Sender Auth · Exam-Safe Hard-Lock\n7/7 Outbound UTF-8 Byte Ledger"]

  Input --> Detect
  Detect -- "No" --> StdPath
  Detect -- "Yes" --> FwPath
  FwPath -- "Success" --> Firewall
  FwPath -- "Reconcile Drift" --> AbortSafe
  StdPath --> Firewall
```

### 3. Lightweight `.aim-pack.json` Plugins & Voluntary Zero-PII Contribution Loop

```mermaid
flowchart LR
  User["Writer Uses AIM Grammar Locally (0 B WAN)\nNo Account · No Sign-In · No Keylogging"]
  Learn["Local Active Learning\nWrong/Type My Own Fix · Keep My Word\nCustom Dictionary · /Slash Macros"]
  Plugin["1-Click .aim-pack.json Plugin Export\nZero-JS Declarative Rules + Dictionary + Macros\nShareable Across Browser, VS Code, Obsidian & HUD"]
  Scrub["Deterministic Zero-PII Scrubber\nDrops Sentences, Context, URLs, Timestamps,\nProper Nouns, Digits & Personal Dictionary"]
  Review["Interactive Settings Checklist\nInspect Every Generic Lowercase typo -> fix Pair\nUncheck Anything You Want Excluded"]
  Manual["Optional Manual Copy / Export\nZero Background Uploads · Full User Sovereignty"]

  User --> Learn
  Learn --> Plugin
  Learn --> Scrub --> Review --> Manual
```

---

## Open-Source Comparison: AIM Grammar vs. Harper vs. LanguageTool vs. Scramble

AIM Grammar is built **on top of Harper's Apache-2.0 Rust/WASM engine** — we openly credit Automattic's Harper team for creating the fastest local-first rule core in open source. Below is an honest, empirically grounded comparison across the main open-source writing tools, including where each tool genuinely wins today:

| Capability | **AIM Grammar (`v1.9.11`)** | **Harper (Vanilla)** | **LanguageTool** | **Scramble** |
|---|---|---|---|---|
| **License & Pricing** | **Apache-2.0**, `$0` forever, zero paywalls, zero accounts | **Apache-2.0**, `$0`, zero accounts | Core LGPL (self-hosted Docker); Cloud freemium (`$60–$240/yr` Premium) | **MIT**, `$0` (BYO LLM / API cost) |
| **English Precision & Code Safety (Measured)** | **Best overall:** Harper WASM + 30K/50K LM + Multi-Pass Solver + Keyboard Physics (`it';s`, `nee dto`, `comp;laints`) + Code/CLI masking + Do-No-Harm Shields (`51.79` GLEU+ / `54.51` F₀.₅ Tier 0; `0/10` code corruptions; `0.1%` edge FPs) | Fast Rust rules (`49.49` GLEU+ / `48.45` F₀.₅; `9/10` code prompts corrupted; raw `I.→IF`, `ill-natured→ill-nature`, `an honour→a honour`) | Strong rules (`50.57` GLEU+ / `51.42` F₀.₅ Free API; `5/10` code prompts corrupted; `206 ms` RTT + cloud upsells) | No deterministic inline rules — LLM prompt wrapper only |
| **Local AI & Token Efficiency** | **Best hybrid:** `0 B` Tier 0 + Zero-Daemon in-browser `CoEdIT-Small`/`T5-Base`/Gemini Nano + optional local `llama.cpp`/LM Studio/Ollama **System-One router** (`65.22` F₀.₅, `-55.8%` FPs) | None (rule-only by design) | Paid cloud AI rewrites only (not in OSS core) | Every rewrite hits an LLM (cloud or local) |
| **English Pedagogy & Education** | **Clear winner:** Tutor Mode, American-vs-British Dialect cards, Mistake Ledger, 60s Drills, Rule Graduation, Offline Thesaurus, Slang Decoder, Anti-AI-Slop & Cadence Meter | Short rule message only | Rule notes only (no drills, graduation, slang, or slop meter) | None (black-box LLM rewrite) |
| **Privacy & Academic Proof** | **`0 B` WAN default** + live UTF-8 Privacy Firewall + **Academic Exam-Safe Lock + SHA-256 Receipt** | **`0 B` WAN** (strictly offline Rust/WASM) | Cloud streams text to servers; self-hosted Docker is local (~1–2 GB JVM) | Sends selected text to configured LLM endpoint |
| **Custom Macros & Portable Packs** | **Declarative zero-JS `.aim-pack.json`** (rules + dictionary + `/slash` macros) + Git repo auto-load | Custom word list only | Server-side XML rules | Custom prompt templates |
| **Non-English Languages** | 5 English dialects + lightweight opt-in offline `es`/`fr`/`de` packs (`11.4 KB` total) | English only (4 dialects) | **Clear winner:** 30+ languages with deep morphology | Depends on underlying LLM (slower, token-costly) |
| **Editor & Office Coverage** | Chrome/Brave/Edge, Firefox, VS Code, Obsidian, **compiled 3-OS Desktop Hotkey HUD (`Alt+Shift+G`)** | **Wins terminal/LSP editors:** Neovim, Zed, Helix, Emacs, `harper-ls` CLI/LSP, Chrome/VS Code/Obsidian | **Wins native Office/Safari:** Word, LibreOffice, Google Docs native, Safari, Chrome/Firefox | Chrome extension only |
| **Project Maturity** | Solo-dev (`v1.9.11`), rapid iteration, `4,362`-job automated QA gate | **Backed by Automattic**; mature Rust core (our Tier 0 foundation) | **20+ years** of community rules & deployments | Lightweight MIT Chrome extension |

**Which Open-Source Tool Fits Best?**
- **Choose AIM Grammar** if you want the strongest **local-first English grammar, education, and writing suite** across browsers, VS Code, Obsidian, and desktop apps — with code/CLI safety, keyboard-physics typo recovery, American-vs-British dialect coaching, `/slash` macros, Exam-Safe receipts, and optional Zero-Daemon / local hybrid AI.
- **Choose Vanilla Harper** if you want a featherweight Rust LSP (`harper-ls`) embedded directly in **Neovim, Zed, Helix, Emacs, or CI/CLI pipelines** with zero extra UI or neural tiers.
- **Choose LanguageTool** if you write heavily in **non-English languages** (30+ tongues) or require native **Microsoft Word / LibreOffice / Safari** add-ins.
- **Choose Scramble** if you only want a minimal prompt wrapper to send highlighted text to an LLM endpoint (or **Vale** for CI/CD documentation style linting).

---

## Comparison: Local-First Sovereign Stack vs. Cloud SaaS vs. Browser Spellcheck

| Capability | **AIM Grammar (`v1.9.11`, Apache-2.0)** | **Typical Cloud Grammar SaaS (`$120–$360/yr`)** | **Built-In Browser Spellcheck** |
|---|---|---|---|
| **Price & Paywalls** | **`$0` forever** (100% open-source, zero gated rules) | Freemium (`$10–$30/mo` for tone, rewrites, style packs) | Free |
| **Account / Sign-In Required** | **Never** (zero accounts, works instantly) | Required for full features & sync | None |
| **Cloud Keylogging / Telemetry** | **`0 B` external egress** (CDP-verified + live byte firewall) | Streams draft text to cloud servers | Local OS dictionary (limited) |
| **Offline / Airplane-Mode Support** | **100% full core + cached neural + local AI** | Degrades or stops completely offline | Basic single-word red squiggles |
| **Keyboard-Physics & Multi-Pass Typo Solver** | **30K/50K Offline LM + `±1` Space-Shift + `it';s`/`comp;laints` + Anchor Solver** | Cloud-dependent neural spelling | Single-token edit distance only |
| **Developer Code & CLI Protection** | **Syntax-aware masking (`0/10` code corruptions)** | Frequent false positives on code/flags/paths | Flags identifiers & CLI flags |
| **Custom Macros & Dictionary Plugins** | **Declarative `.aim-pack.json` (rules + dictionary + `/macros`, zero-JS)** | Team style guides locked behind Enterprise seats | Flat custom word list only |
| **Learning & Multilingual Tutor** | **Tutor Mode, Mistake Ledger, 60s Drills, Graduation, Thesaurus, Slang Decoder, `es`/`fr`/`de`** | Minimal pedagogy (auto-click fixes without teaching) | None |
| **Academic Integrity Proof** | **Exam-Safe Hard-Lock + SHA-256 Zero-AI Receipt** | Cloud AI blurs human vs. AI authorship | None |
| **Rich-Editor Safety** | **Framework-safe bridge + 5-round Playwright Chaos Torture Suite** | Proprietary injections | Native browser handling |
| **Desktop & Editor Ecosystem** | **Chrome/Brave/Edge, Firefox, Native 3-OS Desktop HUD, VS Code, Obsidian** | Proprietary web/desktop apps | Browser only |

---

## Everything Built So Far (`v0.1` → `v1.9.11`) — Deep Breakdown

### 1. Tier 0 Instant Offline Engine & Keyboard-Physics Solver (`packages/core`, `0 B` WAN)
- **Harper Rust → WebAssembly (`harper.js`):** Sub-5 ms offline grammar and spellcheck across **5 English dialects** (American, British, Canadian, Australian, Indian) with zero background daemon required.
- **30,000-Unigram + 50,000-Bigram Quantized Offline Language Model (`offlineLmData.ts`, `177.8 KB` gzipped):** Compiled strictly from commercial-permissive open corpora (**AllenAI C4 `ODC-BY-1.0`** + **CoEdIT `Apache-2.0`**) using LEB128 delta-varint `Uint32Array`/`Uint8Array` lookup (`<0.001 ms` `O(log N)`) and zero-allocation `Float64Array` QWERTY Damerau-Levenshtein scoring (`0 B` WAN).
- **Wheel-of-Fortune Multi-Pass Iterative Solver (`#73`–`#75`):** Solves cascading multi-typo sentences anchor-first across 3 waves (high-confidence anchors unlock surrounding bigram context for ambiguous words), guarded by confidence gating and `O(1)` in-doc zero-WASM validity checks (`-96.6%` redundant inspections).
- **Keyboard-Physics Healers (`#76`–`#84`):**
  - **Contraction Semicolon/Apostrophe Healer:** Fixes adjacent `;`/`'` key collisions (`it';s → it's`, `don';t → don't`, `i';m → I'm`, `it;'s → it's`, `it''s → it's`).
  - **Wave 0 `±1` Space-Shift Boundary Healer:** Recovers mistimed thumb spaces (`nee dto → need to`, `weaite dfor → waited for`).
  - **Stray Punctuation & Accidental Space Healer:** Fixes `comp;laints → complaints`, `com,parisons → comparisons`, trailing `,m`, `cancel ling → canceling`, `everyweek → every week`, and merged words (`Thankyou → Thank you`).
  - **2-Char Drop, Contraction-Stem & Mobile Thumb-Typo Boosts:** Recovers `nd → and`, `th → the`, `tej → the`, `trned → turned`, `dnt → don't`, `gonan → gonna`, `maked → made`, and Shift-hold caps (`THis → This`).
- **Precision Do-No-Harm Shields (`#66`, `#81`–`#83`):**
  - **Mid-Sentence Proper-Noun Shield** + **Mobile Everyday Safelist** (`mins`, `pavers`, `u`, `ur`, `rn`, `idk`, `pls`, `wks`, `bday`, `tmrw`, `prolly`, `you guys`).
  - **Syntax-Aware Masking:** Protects fenced code blocks, inline `` `code` ``, URLs, emails, CLI `--flags`, file paths, version strings (`v1.9.11`), `camelCase`/`snake_case`/`AcronymPascalCase` (`CSVEditor`), and hotkey chords (`Ctrl+Z`) — `0/10` code corruptions and `40/40` technical drafts preserved.
- **29.4× Faster Incremental Paragraph-Level Linting (`#70`):** Blank-line paragraph chunking with a bounded 512-entry LRU cache and mutation-safe span rebasing drops 5,000-word document edits from `225.52 ms` to **`7.68 ms`** (`15/15` exact parity).

### 2. Smart-Shrink Floating HUD, Active Learning & Framework-Safe Editing (`apps/extension`)
- **Inside Bottom-Right Smart-Shrink Default & Zero-Shift Hover (`#84`–`#86`, `#98`):** Sits neatly inside the bottom-right corner of your text box above chat toolbars (never covering emoji, attachment, or send buttons):
  - Displays a clean compact capsule (`⋮⋮ | ✨ | 🔴 N`) when corner space is clear.
  - **Auto-shrinks to a 12 px status dot** when your text approaches the right margin so it never obscures what you are typing.
  - **Zero-Shift Hover Expansion (`0 px` Movement):** Hovering reveals `⏻` **Power Menu** and `👁` **Quick-Hide** (`Alt+Shift+H`) strictly on the free edge away from the pinned anchor so whichever resting button you move to click never shifts out from under your cursor.
  - **Always-Present `⋮⋮` Drag Handle:** Grab and dock the pill to any of **7 snap zones** (`Inside Bottom-Right`, `Smart Auto`, `Above Right`, `Below Right`, `Bottom Corner`, `Right Margin`, `Left Margin`) — persisted per domain.
- **Stealth, Quiet Mode & Minimalist Controls (`#61`, `#98`):** Tune HUD density (`Compact Capsule`, `Compact Minimal`, `Standard`, `Stealth`), UI Scale (`75%–110%`), Idle Opacity (`15%–100%`), Transparent Ghost BG, **Quiet Mode (Hide Until Issues)** (invisible on clean text, appears only when typos/grammar issues exist), Smart Compact-Form Auto-Skip (`<120px`), and a codified `chrome://extensions` Details **`Extension options`** link.
- **Inline Active Learning & `⚑ Report Issue` Queue (`#76`, `#84`):**
  - Click any red underline (`3px` thick with `7–10px` easy-click rail) to apply the fix, pick suggestion #2/#3 (auto-boosted on repeat), click **`Wrong / Type my own fix`** (permanently saved in local `PersonalTypoMemory`), click **`Keep my word`** (instant safelist), or click **`⚑ Report Issue`** to log a bad span/suggestion locally with a note — reviewable in Settings with 1-click Markdown/JSON export.
- **Active Editor Lifecycle Watchdog, Iframe Composers & Framework-Safe Bridge (`#87`, `#89`–`#96`):**
  - Detects React/framework-managed rich editors (`Draft.js` on X/Twitter, `Lexical`, `Slate`, `ProseMirror`/`TipTap`, `Quill`, `CKEditor`, `CodeMirror`, nested `Shadow DOM`, same-origin/`srcdoc`/cross-origin `<iframe>` composers, and CJK/dead-key IME).
  - Reconciles programmatic SPA clears, fade-in modals, offscreen scroll, CSS `transform: scale` underline mirrors, and 2-step `Escape` popover dismissal (preserving host SPA modals).
  - Routes edits through `selectionchange` synchronization and synthetic `ClipboardEvent('paste')` / `execCommand` reconciliation — **forbidding raw DOM text-node mutations** that cause Backspace text duplication or editor lockups. Verified by our 5-round adversarial **Playwright Chaos Torture Suite** (`e2e-editor-chaos.py`) and 61-probe adaptive QA suite.

### 3. Lightweight Custom Macros & Dictionaries Plugin System (`.aim-pack.json`, `#54`, `#60`, `#88`)
- **Zero-JS, Safe-by-Construction Plugins:** Anyone can create, share, or version-control a lightweight `.aim-pack.json` plugin (validated by [`schemas/aim-pack.schema.json`](./schemas/aim-pack.schema.json) with ReDoS-safe literal matching — zero arbitrary regex execution) containing:
  1. **Custom Slash Macros** (`{ "trigger": "/standup", "body": "..." }`) that expand on `Space`/`Tab` in any browser input.
  2. **Custom Dictionaries & Exact Casing** (`dictionaryWords` & `exactCasingTerms` for product names, medical/legal jargon, and multilingual terms) protected across all checks.
  3. **Custom Style & Term Rules** (`termReplacements` for team terminology, banned buzzwords, and plain-English phrasing).
- **1-Click Export Your Own Plugin:** Click **`EXPORT MACROS + DICTIONARY AS .AIM-PACK PLUGIN`** in Settings to bundle your personal `/slash` macros and custom dictionary into a portable `.aim-pack.json` file for backup, teammates, or community sharing.
- **5 Built-In Preset Cartridges + Automatic Repo Discovery:** Toggle built-in **Engineering RFCs**, **Academic APA**, **Plain-English Legal**, **Punchy Creator / X**, and **Support & Customer Ops** cartridges in Settings — or commit `.aim-grammar.pack.json` to any Git repo for automatic loading in VS Code, Obsidian, and the Desktop HUD.

### 4. Writing Mastery, Pedagogy & Multilingual Learning Suite (`#14`–`#25`, `#53`, `#59`)
AIM Grammar is designed to make you a **stronger writer over time**, not dependent on a cloud crutch:
- **Tutor Mode (`Alt+Shift+M`):** Explains *why* each edit matters in plain English instead of silently rewriting your prose.
- **Private Mistake Ledger, 60-Second Drills & Spaced-Repetition Rule Graduation:** Tracks your recurring slip patterns locally, generates focused 60-second practice drills, graduates mastered rules automatically, and builds a private **Weekly Writing Wrapped** summary.
- **Opt-In Lazy-Loaded Offline Multilingual Packs (`#53`):** Install-free offline **Spanish (`es`)**, **French (`fr`)**, and **German (`de`)** packs (`11.4 KB` total across all 3, `0 B` English bundle delta) covering accents, contractions, common typos, and core grammar with automatic language detection and a per-site pill language switcher.
- **Inline Language Lenses (`0 B` Offline):**
  - **Double-Click Micro-Thesaurus:** Register-labeled synonyms and antonyms without leaving your draft.
  - **`Alt+Click` Living Language Slang Decoder:** Hover/decode internet, gaming, developer, finance, and trades idioms while reading any webpage.
  - **5 Living Language Packs & Code-Switching Shield:** Prevents over-correcting intentional casual/domain register while keeping formal channels sharp.
- **Anti-AI-Slop Shield & Offline Humanity Cadence Meter (`#18`, `#59`):** Flags 27 hollow AI clichés and computes sentence-length burstiness (`CoV`) locally so your writing stays unmistakably human — backed by numerical-only **Voice DNA**.

### 5. Zero-Daemon Local AI, System-One Router & Academic Integrity (`#20`–`#21`, `#58`, `#66`, `#68`)
- **Zero-Daemon Browser Neural AI (No Ollama Needed):**
  - **Tier 1:** Chrome Built-In **Gemini Nano** (`0 B` WAN).
  - **Tier 2:** In-browser **CoEdIT-Small** (`53.68` GLEU+ / `52.31` F₀.₅ / `173.5 ms` / `0 B` post-cache WAN) and **T5-Base** (`64.81` GLEU+ / `77.24` F₀.₅) WASM neural GEC, plus WebGPU `SmolLM2-360M` / `Qwen2.5-0.5B`.
- **Optional Local Daemon & System-One Calibrated Decision Router:**
  - First-class loopback presets for **`llama.cpp` (`llama-server :8080/v1`)**, **LM Studio (`:1234/v1`)**, and **Ollama** (all allowed under Strict Offline-Only Mode at `0 B` WAN), plus optional BYOK OpenAI/Anthropic/Gemini/OpenRouter.
  - **System-One Decision Router:** Uses 1-token `logprobs` over standard OpenAI `/v1/chat/completions` (or Ollama `d1:3b` `/v1/systemone`) to adjudicate risky spans and escalate only ambiguous sentences (`30%` Stride-50 / `35.9%` Full-747) to System-2 AI — reaching **`65.22` Live Hybrid F₀.₅** with **`-55.8%` fewer false positives** and **`18.5×` faster median latency** than always-on LLM editing, guarded by `applyMinimalEditGuard` (`97.3%` Voice Jaccard retention).
- **Academic Exam-Safe Lock & SHA-256 Zero-AI Proof Receipt (`#58`):** Hard-locks all generative AI endpoints off across single fixes, bulk fixes, rewrites, and Smart Fix, and exports a tamper-evident SHA-256 receipt (`VERIFIED_ZERO_AI`).
- **Verifiable `0 B` Privacy Firewall:** Logs exact UTF-8 byte counts across all 7 outbound code paths, with Strict Offline-Only Mode blocking external WAN at the service worker boundary.

### 6. Voluntary Zero-PII Typo Sharing — Exact Scrubbing Proof (`anonymousContrib.ts`)

| What Exists Locally on Your Machine | Kept in Zero-PII Export? | Why |
|---|---|---|
| Raw draft sentence (`"Email Sarah at sarah@acme.io..."`) | **STRIPPED (Never Read)** | Only word-level replacement maps are inspected |
| Proper nouns, personal names & org tokens (`Sarah`, `sarah`, `AcmeCorp`, `acme corp`) | **STRIPPED** | Capitalized tokens, common lowercase first names/org tokens, and non-dictionary targets are automatically filtered out |
| Numbers, emails, URLs, paths, timestamps | **STRIPPED** | Regex-restricted strictly to lowercase alphabetic letters + internal apostrophe/space |
| Words in your Personal Dictionary | **STRIPPED** | Protects custom names, handles, and private jargon |
| Generic lowercase typo pair (`shoudl → should`, count `4`) | **SHOWN FOR YOUR REVIEW** | Displayed with an individual checkbox so you can uncheck anything before manually copying/exporting |

---

---

## How AIM Grammar Improves Without Keylogging You (Zero-Keylogging Precision Loop)

Cloud writing tools justify keylogging users by claiming they need private user keystrokes to improve accuracy. **AIM Grammar proves you never need user telemetry to build a high-precision English engine.**

Instead of training on private user text, AIM Grammar combines a **deterministic + statistical Tier 0 core** (`177.8 KB` gzipped 30,000-unigram / 50,000-bigram offline LM compiled strictly from commercial-permissive **AllenAI C4 `ODC-BY-1.0`** + **CoEdIT `Apache-2.0`**) with an **automated, zero-keylogging adversarial QA loop**:

1. **Automated Sweep Gate (`4,362` nightly checks):** Every core change is gated against **`1,847` hostile known-good edge fixtures** (names, medical/legal terms, code/CLI flags, file paths, diacritics, British English, slang, foreign sentences) paired with **`324` injected real-world American English typos**, plus the official **747-sentence JFLEG** benchmark and open public typo/GEC corpora (`GitHub Typo Corpus`, `CoEdIT`, `C4_200M`).
   - **Measured result (`#111`–`#124`):** Slashed `Fix Safe` edge-case false rewrites from **`341 → 1`** (`-99.7%`, `2/1,847 = 0.1%` on the latest `b45ada9` gate) and cut mined known-good false rewrites from `10.3%` down to **`5.5%`** while lifting real typo exact-fixes from **`284/319 → 318/324`** (`98.1%` default / `323/324 = 99.7%` with language packs).
2. **Proofread Literature Stress-Testing (Standard Ebooks — ~1,510 books / ~155M words, active Phase 1 run):** Clean, professionally proofread English books act as a free, deterministic answer key: *any* auto-rewrite on clean prose exposes a baseline rule flaw. Even in the first **`254` proofread books** analyzed against baseline rules, standard English patterns triggered **tens of thousands of false rewrites** — every one of which we fixed **structurally** (and demoted risky rules to educational Tutor suggestions rather than deleting them):

| Real Baseline Engine Trap Found in Clean Prose | Measured Volume (First 254 Books) | Concrete Example (Before → After `#116`–`#120`) | Structural Fix & Educational Behavior |
|---|---|---|---|
| **Sentence-final `"I."` & Roman numerals** (`SpellCheck`) | `1,725` edits across `222` books | `"Nor I. I have not..."` → ~~`"Nor IF..."`~~ → **unchanged** (`I.` / `II.` / `III.` protected) | Unconditionally suppress `SpellCheck` on `/^[IVXLCDM]+\.$/` & scoped `/^[A-Z]\.$/` list markers (`#116`) |
| **Lowercase after `?` / `!` / `:` / `;` / `—`** (`SentenceCapitalization`) | `30,400+` edits across `249` books (`91%` after `?`/`!`) | `"Alas! this happiness..."`, `"What's the matter? and why..."` → **unchanged in `Fix Safe`** | Demoted to educational Tutor suggestions; everyday start-of-message capitalization stays active with `iPhone`/`eBay`/`macOS`/`npm`/`...and then` guards (`#117`) |
| **Silent-`h` & initialism articles** (`AnA`) | `2,651` edits across `82/85` books | `"an honour"` → ~~`"a honour"`~~, `"an HVAC"` / `"an LED"` → **unchanged** (`"a HUD"` / `"a HIPAA"` intact) | Suppress silent-`h` roots across all dialects + structural `[FHLMNRSX]` initialism rule; demote `"an historical"` / `"an hotel"` to Tutor notes (`#118`) |
| **British-to-American regional swaps** (`SpellCheck`) | `4,600+` edits across `80/85` books | `defence`, `centre`, `travelling`, `honour`, `afterwards` → **unchanged in `Fix Safe`** | American English default + 5-dialect setting; pure `en-GB → en-US` variants demote to **American vs. British Tutor cards** instead of silent auto-rewrites (`#119`) |
| **Blanket `'Typo'` leak, idiomatic `"of"`, hyphenated halves & comparative modals** | `1,325+` hyphen splits, `745` `quite→quiet`, `704` `of→have`, `306` `that→than` | `"ill-natured"`, `"hard-hearted"`, `"would of course"`, `"could of herself"`, `"quite four years"`, `"would sooner"` → **unchanged in `Fix Safe`** | Removed blanket `'Typo'` pass-through (`QuiteQuiet`/`ThatThan` suggestion-only), guarded idiomatic `of`, hyphenated `-ed`/`-ing` halves, and `would sooner/rather`/`had better` (`#120`) |

---

## Empirical Benchmarks (Reproducible via `npm run benchmark`, `benchmark:inbrowser`, `benchmark:systemone` & `benchmark:perf`)

Every published metric below is measured live and reproducible directly from this repository with zero fabricated cells.

![AIM Grammar — Live End-to-End System-One Pareto Frontier & Full 747 Bootstrap Proof](./benchmarks/assets/chart-07-system-one-pareto.png)

| Benchmark Track (Live Measured) | Vanilla Harper WASM | LanguageTool Cloud (Free API, `$0/yr`) | AIM Tier 0 (Zero-Daemon WASM) | AIM Tier 0+2 (`CoEdIT-Small` / `T5-Base`, **Zero-Daemon**) | AIM System-1 (`d1:3b` / 1-Tok `logprobs`†) | AIM Live Hybrid S1→S2 (`d1:3b` → `qwen2.5vl:3b`, **30% Esc**) |
|---|---|---|---|---|---|---|
| **Official JFLEG GLEU+ (50-sent stride)** | `49.49` | `50.57` | **`51.79`** (+1.22 vs. LT Free) | **`53.68`** / **`64.81`*** | `51.40` / `50.38` | **`57.69`** (`61.83` always-on S2) |
| **Official JFLEG Edit F₀.₅ (50-sent stride)** | `48.45` | `51.42` | **`54.51`** (+3.09 vs. LT Free) | **`52.31`** / **`77.24`*** | **`58.44`** (`6` FPs) / **`55.56`** (`6` FPs) | **`65.22`** (beats 100% S2 `63.16` · `-55.8%` FPs) |
| **Full `747`-Sentence JFLEG (Live + Bootstrap)** | `48.81` / `39.22` | *(rate-limited)* | **`49.68` / `44.18`** (`+5.05`, `p<0.001`) | *(50-sent stride)* | `49.47` / `43.85` (`238` vs `272` FPs) | **`55.28` / `52.18`** (`35.9%` esc · `+8.00` vs T0, `p<0.001`) |
| **Live End-to-End Median Latency / Sentence** | `3.82 ms` | `206.31 ms` | **`4.30 ms`** (48× faster than cloud) | **`173.5 ms`** / `622.3 ms` | **`34.93 ms`** / `140.0 ms` | **`50.14 ms`** (`18.5×` faster than 100% S2 `928 ms`) |
| **Full `40/40` Do-No-Harm Tech Precision** | — | — | **`40/40` (`0%` corrupt · `17/17` fixed)** | N/A | **`40/40` (`0%` corrupt)** / **`40/40`** | **`40/40` (`0%` corrupt)** |
| **Clean Code/CLI False Positives (10 prompts)** | `17 FPs` (`9/10` corrupt) | `11 FPs` (`5/10` corrupt) | **`0 FPs` (`0/10` corrupt)** | N/A (masked by Tier 0) | **`0 FPs`** | **`0 FPs`** |
| **Mixed Code + Typos Clean Pass (10 prompts)** | `0/10` (`9/10` corrupt) | `0/10` (`9/10` corrupt) | **`10/10` (`0/10` corrupt)** | N/A | **`10/10`** | **`10/10`** |
| **Messy Typing 1-Click Fix Rate (10 prompts)** | `70%` (`7/10`) | `60%` (`6/10`) | **`100%` (`10/10`)** | `90%` / **`100%`** | **`100%` (`10/10`)** | **`100%` (`10/10`)** |
| **Anti-AI-Slop & Unconfounded Voice Retention** | `0/27` Slop | `0/27` Slop | **`27/27` (`100%`) Slop** | — | — | **`97.3%` Jaccard** vs `83.2%` polish (`+14.1 pts`) |
| **External WAN Egress (CDP Audit + 100 calls)** | `0 B` | `10,851 B` (`100/100` upsells) | **`0 B`** (`0` canary leaks) | **`0 B`** *(post-cache CDP)* | **`0 B`** (`127.0.0.1` loopback) | **`0 B`** (`127.0.0.1` loopback) |
| **Airplane-Mode Survival (`offline=true`)** | Core only | `0.0%` Cloud (Self-host JVM OK) | **`100.0%` (`5/5` core features)** | **`100.0%`** *(cached)* | **`100.0%`** (local) | **`100.0%`** (local) |
| **5,000-Word Incremental Edit (`#70`)** | `225.52 ms` (full) | Cloud RTT | **`7.68 ms` (`29.4×` faster · `99.0%` hit · `15/15` parity)** | N/A | N/A | N/A |

> *Methodological Notes:* `*` `Xenova/t5-base-grammar-correction` (`64.81` GLEU+ / `77.24` F₀.₅ / `25.5 MB` heap / `0 B` post-cache WAN) is a public Hugging Face checkpoint fine-tuned on JFLEG-domain GEC data; `CoEdIT-Small` (`53.68` GLEU+ / `52.31` F₀.₅ / `173.5 ms` / `0 B` WAN) provides an independent out-of-domain Zero-Daemon baseline. `†` The 1-Token `logprobs` System-1 row (`80.65%` prec / `55.56` F₀.₅ / `6` FPs) was measured over standard OpenAI-compatible loopback `/v1/chat/completions` (`127.0.0.1`; wire-protocol-identical across `llama.cpp` `:8080/v1`, LM Studio `:1234/v1`, and Ollama). Live HTTP checks compared against LanguageTool's official Free public API (`v6.9-SNAPSHOT`); paid tiers add extra rules not evaluated via the public endpoint.

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Track 5 — Zero-Daemon In-Browser Neural Benchmarks</strong><br />
      <img src="./benchmarks/assets/chart-06-zero-ollama-tiers.png" alt="Track 5 Zero-Daemon In-Browser Neural Benchmarks" />
    </td>
    <td width="50%" valign="top">
      <strong>Track 1 — Official JFLEG Accuracy Progression</strong><br />
      <img src="./benchmarks/assets/chart-01-jfleg-accuracy.png" alt="Track 1 Official JFLEG Accuracy Chart" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Track 2 — Hostile Real-World Writing Corpus Breakdown</strong><br />
      <img src="./benchmarks/assets/chart-02-hostile-corpus.png" alt="Track 2 Hostile Real-World Writing Corpus Breakdown" />
    </td>
    <td width="50%" valign="top">
      <strong>Track 3 &amp; 4 — Latency Scaling &amp; 0 B Privacy Telemetry</strong><br />
      <img src="./benchmarks/assets/chart-03-latency-privacy.png" alt="Track 3 and 4 Latency Scaling and 0 B Privacy Telemetry" />
    </td>
  </tr>
</table>

---

## Keyboard Shortcuts & Inline Lenses

| Action | Trigger | Offline? |
|---|---|---|
| Fix all unambiguous spelling typos | `Alt+Shift+S` | Yes (`0 B`) |
| Fix all safe spelling, punctuation & deterministic grammar | `Alt+Shift+F` | Yes (`0 B`) |
| **Smart Fix** (staged sentence context + rules; selection-scoped; honors `es`/`fr`/`de`) | `Alt+Shift+A` | Yes (Tier 0/1/2/Local AI) |
| Toggle **Fast Mode** ↔ **Tutor Mode** | `Alt+Shift+M` | Yes (`0 B`) |
| **Eyeball Quick-Hide Toggle** (hide/restore capsule & underlines on tab) | `Alt+Shift+H` | Yes (`0 B`) |
| **System-Wide Desktop Hotkey HUD** (native Tauri v2 tray app) | `Alt+Shift+G` | Yes (`0 B`) |
| **Offline Micro-Thesaurus** (register-labeled synonyms & antonyms) | Double-click word | Yes (`0 B`) |
| **Living Language Slang Decoder** (works while reading any webpage) | `Alt+Click` word | Yes (`0 B` offline glossary) |
| **Local & Plugin Slash Macros** (`/today`, `/sig`, `.aim-pack.json` macros) | `/slug` + `Space`/`Tab` | Yes (`0 B`) |

---

## Workspaces (`v1.9.11`)

| Workspace | Path | Status |
|---|---|---|
| **Core Engine** | `packages/core` | Production (`v1.9.11`, tolerance-only English Profiles + pooled `AimLinterDialectPool`, offline Historical Literature Reading & Learning Companion (`Webster 1913 PD` + `OEWN 2024 CC BY 4.0`), 30K/50K quantized offline LM, Wheel-of-Fortune multi-pass solver, `±1` Space-Shift & Contraction Semicolon healer, Proper-Noun, Dialect Tutor & Mobile SMS Shields, incremental paragraph linting, `.aim-pack.json` macro/dictionary plugin engine, deterministic Zero-PII typo scrubber, 147 unit tests) |
| **Chromium & Firefox MV3 Extension** | `apps/extension` | Production (`v1.9.11`, Inside Bottom-Right Smart-Shrink HUD + 7 drag-to-dock snap zones, opt-in `CSS.highlights` zero-DOM-mutation Webpage Reading Companion + local Vocabulary Bank, Active Editor Lifecycle Watchdog + iframe composer support, Framework-Safe Draft.js/Lexical/Slate/ProseMirror bridge, Active Learning + `⚑ Report Issue` queue, Data Sovereignty Zero-PII contributor, `.aim-pack.json` macro/dictionary export, 101 unit tests + Playwright smoke, 5-engine matrix & 5-round Chaos Torture E2E) |
| **VS Code Extension** | `apps/vscode` | Packagable `.vsix` (`v1.9.11`, self-contained `esbuild` + `harper.js/binaryInlined` + `.aim-grammar.pack.json` auto-discovery) |
| **Obsidian Plugin** | `apps/obsidian` | Packagable production bundle (`v1.9.11`, `main.js` + `manifest.json` + `styles.css` + `versions.json` + `.zip` + `.aim-grammar.pack.json` auto-discovery) |
| **Tauri v2 Desktop Hotkey HUD** | `apps/desktop` | Compiled native tray app (`v1.9.11`, pre-warmed offline Harper WASM `17–39 ms`, Linux `.deb`, Windows `.exe`/`.msi`, macOS `.dmg` via `.github/workflows/desktop.yml`; 6 Rust `hud-core` unit tests + live HUD E2E `0 B` WAN) |

---

## Quick Start (Build from Source)

> **Prerequisites:** **Node.js `20+`** (CI runs Node `22`), **Rust / `cargo`** (optional — only needed for `cargo test` on the Desktop HUD crate), and **Python 3 + Playwright Chromium** (`pip install playwright && playwright install chromium`, optional — only needed for `npm run test:e2e`).

```bash
npm install
npm run typecheck             # Typechecks all 5 workspaces
npm test                      # Runs all 250 Vitest unit tests (149 core + 101 extension/desktop) + 6 Worker tests
cargo test --manifest-path apps/desktop/src-tauri/hud-core/Cargo.toml  # Runs 6 Rust HUD core tests
npm run build                 # Builds core, Chromium MV3 extension (apps/extension/dist), & Desktop HUD bundle
npm run build:firefox         # Builds Firefox MV3 extension (apps/extension/dist-firefox)
npm run package:all           # Builds Chrome .zip, Firefox .xpi, VS Code .vsix, Obsidian bundle & SHA256SUMS.txt
npm run package:store-kit     # Builds drag-and-drop Store Submission Kit (CWS/Edge, AMO source, VS Code, Obsidian)
npm run test:e2e              # Live Playwright smoke + 5-engine rich-text matrix + 5-round Chaos Torture E2E
npm run benchmark             # Reproduces Tracks 1-4 (JFLEG + Hostile Corpus + CDP telemetry + charts)
npm run benchmark:inbrowser   # Reproduces Track 5 Zero-Daemon In-Browser AI benchmarks + chart-06
npm run benchmark:systemone   # Reproduces Track 6 Do-No-Harm Precision & System-One Hybrid S1->S2 benchmarks
npm run benchmark:perf        # Reproduces Incremental Paragraph Linting (29.4x on 5,000w) & WASM Pre-Warm benchmarks
```

### Install / Load Unpacked
- **Chrome / Brave / Edge / Arc:** Open `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select `apps/extension/dist` (or on Windows 11 + WSL2, run `npm run sync:win` and load `C:\Users\<user>\aim-grammar-ext`), or download `aim-grammar-chrome-v*.zip` from [GitHub Releases](https://github.com/BrianV1981/aim-grammar/releases).
- **Firefox:** Run `npm run build:firefox` → open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → select `apps/extension/dist-firefox/manifest.json`.
- **System-Wide Desktop Hotkey HUD (`Alt+Shift+G`):** Download native `.exe`/`.msi` (Windows), `.deb` (Linux), or `.dmg` (macOS) from [GitHub Releases](https://github.com/BrianV1981/aim-grammar/releases), or build locally via [`apps/desktop/README.md`](./apps/desktop/README.md).
- **Built-In User Guide & Mockup:** Open the toolbar popup and click the **book icon** (or **Settings → User Guide & Docs**), open [`docs/demo/index.html`](./docs/demo/index.html), or read [`docs/USER_GUIDE.md`](./docs/USER_GUIDE.md).

## Honest Limitations (Roadmap Transparency)
- **Broad non-English grammar coverage:** AIM Grammar (`v1.9.11`) ships English (5 dialects) plus opt-in lazy-loaded offline **Spanish (`es`), French (`fr`), and German (`de`)** packs covering accents, contractions, common typos, and core grammar rules with `0 B` network egress; mature cloud suites and LanguageTool (30+ languages) still offer deeper non-English morphology and wider language breadth.
- **Mobile keyboards & native Office add-ins:** Dedicated mobile IME keyboards and deep native MS Word/Scrivener add-ins are not yet built; today AIM Grammar covers Chromium/Firefox browsers, VS Code, Obsidian, and system-wide desktop editing via the compiled Tauri v2 Desktop Hotkey HUD (`Alt+Shift+G`).

<!-- AIM_COFFEE_START -->
## ☕ Built by One Person — Not a SaaS

> **Own your stack. Don’t rent a seat.**

I’m a solo developer — no corporate budget, no VC runway, no product team. I build and ship the **A.I.M. Ecosystem** in the open so more of us can own our stack instead of renting every layer until the terms change.

| Principle | What It Means Here |
| :--- | :--- |
| **Own your stack. Don’t rent a seat.** | Local, open-source infrastructure beats another meter, seat fee, or feature gate. |
| **Ask, don’t thrash.** | Agents should consult the Operator, their tools, and shared memory instead of blindly thrashing a repo until something sticks. |

**Why this stays open source:**

- **Paywall fatigue & rug-pulls are real.** Too many of us have built a daily workflow only to watch the good parts get metered, gated, or deprecated because someone else’s roadmap shifted. When a tool you rely on stops being *yours*, you rebuild — locally and portably.
- **“Just $X/seat/month” adds up fast.** Multiply that across every CLI, model host, browser, and dashboard, and independence dies by a thousand subscriptions.
- **Hope, not hype.** Share the wrenches. Keep the soul of the stack on your own machine.

**Apache-2.0** means you can self-host, audit, fork, and walk away with the code — with clear patent and brand boundaries (see [LICENSE](LICENSE) and [NOTICE](NOTICE)). If these tools save you time or seat fees, a coffee is optional gratitude — never required access:

<p align="center">
  <a href="https://buymeacoffee.com/brianv1981" target="_blank" rel="noopener noreferrer">
    <img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="44" />
  </a>
  &nbsp;&nbsp;
  <a href="https://github.com/BrianV1981/aim-connect" target="_blank" rel="noopener noreferrer">
    <img src="https://img.shields.io/badge/FLAGSHIP_COCKPIT-AIM--Connect-00FFA3?style=for-the-badge&logo=github&logoColor=050505&labelColor=050505" alt="AIM-Connect on GitHub" height="44" />
  </a>
</p>
<p align="center">
  <sub>Explore the flagship browser/mobile AI fleet cockpit: <a href="https://github.com/BrianV1981/aim-connect"><strong>AIM-Connect</strong></a> · <a href="https://brianv1981.github.io/aim-connect/"><strong>Live Interactive Demo</strong></a> · <a href="https://github.com/BrianV1981/aim-ecosystem"><strong>Full A.I.M. Ecosystem</strong></a></sub>
</p>
<!-- AIM_COFFEE_END -->

## License
[Apache-2.0](./LICENSE) — see [NOTICE](./NOTICE) for A.I.M. Ecosystem attribution and Section 6 trademark terms.
