# AIM Grammar — Complete User Guide (`v1.9.12`)

AIM Grammar is a free, Apache-2.0 licensed, **Zero-Daemon-by-default**, local-first grammar checker, 1-click bulk fixer, voice-preserving AI writing assistant, Academic Exam-Safe proofreader, and Grammar Tutor. Everything runs locally on your machine by default (`0 B` external network egress).

> **Built-In In-App Guide & Interactive Playground:** You can read this guide and try live interactive examples directly inside the extension via **Settings → User Guide & Docs** (or click the **book icon** in the toolbar popup), or open the standalone offline **[Interactive Browser Playground](./demo/index.html)** in any browser with `0 B` network egress.

---

## 1. Installation

### Option A: Chrome, Brave, Edge, or Arc (Unpacked Dev Build or `.zip`)
1. Clone and build from source (or download `aim-grammar-chrome-v1.9.12.zip` from GitHub Releases):
   ```bash
   git clone https://github.com/BrianV1981/aim-grammar.git
   cd aim-grammar
   npm install
   npm run build
   ```
2. Open `chrome://extensions` (or `brave://extensions` / `edge://extensions`).
3. Toggle **Developer mode** ON (top right).
4. Click **Load unpacked** and select `apps/extension/dist`.
5. Refresh any already-open tabs (`Ctrl+R` / `Cmd+R`) once so the content script attaches cleanly.

> **Windows 11 + WSL2 Users:** Run `npm run sync:win` from WSL2 to mirror the built extension into `C:\Users\<YourWindowsUser>\aim-grammar-ext` (set `AIM_WIN_USER=<user>` if your Windows username differs from WSL), then click **Load unpacked** on that Windows path. After any update, click the reload arrow on the extension card and refresh open tabs.

> **Using alongside other writing extensions:** Disable any competing browser spellcheck overlay at `chrome://extensions` so two overlays do not draw over the same text box.

### Option B: Firefox (MV3 / `.xpi`)
1. Build the Firefox manifest bundle (or download `aim-grammar-firefox-v1.9.12.xpi`):
   ```bash
   npm run build:firefox
   ```
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and select `apps/extension/dist-firefox/manifest.json`.

### Option C: VS Code, Obsidian & Compiled Desktop Hotkey HUD (`Alt+Shift+G`)
- **VS Code:** Install `aim-grammar-vscode-v1.9.12.vsix` (built via `npm run package:all`). Auto-discovers `.aim-grammar.pack.json` in your repo root.
- **Obsidian:** Copy `release/obsidian/` (`main.js`, `manifest.json`, `styles.css`) into `<vault>/.obsidian/plugins/aim-grammar/`. Auto-discovers `.aim-grammar.pack.json` in your vault root.
- **System-Wide Desktop Hotkey HUD:** Install the native `.exe`/`.msi` (Windows), `.deb` (Linux), or `.dmg` (macOS) from GitHub Releases, then press **`Alt+Shift+G`** inside any desktop app to proofread the selected text offline (`0 B` WAN). See [apps/desktop/README.md](../apps/desktop/README.md).

---

## 2. Daily Workflow: Fast Mode, Tutor Mode & Stealth HUD

Focus any `<textarea>`, `<input>`, or rich `contenteditable` editor (Gmail, X, Reddit, Slack, GitHub, Notion, Docs, etc.). A floating pill attaches below the editor in under `50 ms`.

- **Fast Mode (Default — Frictionless Editing):**
  - Hover any red/amber/sky underline for an instant popover with 1-click fixes.
  - Click **Fix N Typos** (`Alt+Shift+S`) to fix all unambiguous misspellings at once.
  - Click **Fix Safe (N)** (`Alt+Shift+F`) to fix all high-confidence spelling + deterministic grammar/punctuation slips without touching subjective style or code spans.
  - Every bulk fix opens a non-destructive **Undo** toast with a **See why** red/green diff receipt.
- **Tutor Mode (`Alt+Shift+M` — Mastery-Based Learning):**
  - Every popover expands a plain-English grammar lesson (*Why it matters*, *Quick tip*, *Wrong vs. Right examples*).
  - Tracks recurring patterns privately in your local **Mistake Ledger** (`Dashboard → Grammar Tutor & Drills`), generates 60-second practice drills, **graduates** rules after 5 straight drill wins or 14 quiet days, and computes a 100% local **Weekly Writing Wrapped** card.
- **Stealth / Minimalist HUD & Eyeball Quick-Hide (`#61`):**
  - Choose **`Standard`**, **`Compact`**, or **`Stealth`** density in **Appearance & Themes**.
  - Tune **UI Scale** (`75%–110%`), **Idle Opacity** (`15%–100%`), **Transparent Ghost BG**, **Quiet Mode** (only appears when issues exist), and **Smart Compact-Form Auto-Skip** (skips utility inputs `<120px`).
  - Click the **Eyeball (`👁`)** button on the floating pill or press **`Alt+Shift+H`** to instantly hide the HUD and underlines; click the subtle corner restore pip (or press `Alt+Shift+H` again) to bring it right back.

---

## 3. Keyboard Shortcuts & Inline Lenses

| Action | Trigger | Works Offline? |
|---|---|---|
| Fix all misspellings | `Alt+Shift+S` | Yes (`0 B`) |
| Fix all safe spelling + grammar | `Alt+Shift+F` | Yes (`0 B`) |
| **Smart Fix** (context AI + rules; selection-scoped when highlighted; honors `es`/`fr`/`de` packs) | `Alt+Shift+A` | Yes (with Tier 0/1/2/Ollama) |
| Toggle **Fast Mode** ↔ **Tutor Mode** | `Alt+Shift+M` | Yes (`0 B`) |
| **Eyeball Quick-Hide Toggle** (hide/restore HUD & squiggles on current tab) | `Alt+Shift+H` | Yes (`0 B`) |
| **System-Wide Desktop Hotkey HUD** (native Tauri v2 tray app) | `Alt+Shift+G` | Yes (`0 B`) |
| **Offline Micro-Thesaurus** (register-labeled synonyms & antonyms) | **Double-click** any word in an editor | Yes (`0 B`) |
| **Living Language Slang Decoder** (reading & writing) | **`Alt+Click`** any word on any page | Yes (`0 B` offline glossary; optional live Urban Dict when opted in) |
| **Local Slash Snippets** (`/today`, `/sig`, custom slugs) | Type `/slug` + `Space` or `Tab` | Yes (`0 B`) |

---

## 4. Configuring the 4-Tier Local-First AI Stack

Open the **AIM-Connect V4 Settings Cockpit** via the toolbar icon, right-click → **Options**, or clicking **`⚙`** on the floating pill.

### Tier 0 — Zero-Daemon Instant Offline Core (Always On, `0 B`)
Powered by Harper WASM (`harper.js`), a **Gboard-grade on-device 4-token contextual spelling reranker** (`0.05 ms/call` with dropped-double physics, dropped-apostrophe contraction recovery, and LM `SplitWords` disambiguation), syntax masking, 29 deterministic context/agreement/article/tense/real-word rules + Do-No-Harm Precision Shield (`40/40` drafts `0%` corruption), Living Language packs, Code-Switching Shield, Anti-AI-Slop Shield, Offline Burstiness/Humanity Cadence Meter, Micro-Thesaurus, Slash Snippets, and opt-in lazy-loaded `es`/`fr`/`de` packs.

### Tier 1 — Zero-Daemon Chrome Built-In AI (Gemini Nano, 0 MB Download)
1. Navigate to **Local & Cloud AI** → select **Chrome Built-In AI (Gemini Nano)**.
2. Supported on Chrome 138+ with on-device Gemini Nano enabled. Unlocks zero-download, hardware-accelerated proofreads, tone rewrites, and grammar explanations strictly on-device — even with **Strict Offline-Only Mode** active.

### Tier 2 — Zero-Daemon Built-In Browser Neural Grammar & WebGPU SLMs (No Daemon, No API Key)
1. Select **Built-In Browser Neural** and choose a model:
   - **CoEdIT Small (~90 MB, Recommended Default):** Fast contextual grammar + sentence splitting on deterministic SIMD WASM (`q8`, `53.68` GLEU+ / `52.31` F₀.₅ at `173.5 ms`, `0 B` post-cache WAN).
   - **T5-Base Grammar (~238 MB, Higher Grammar Accuracy):** Dedicated seq2seq grammar model on SIMD WASM (`q8`, `64.81` GLEU+ / `77.24` F₀.₅, `10/10` Cat C, `25.5 MB` peak heap, `0 B` post-cache WAN).
   - **SmolLM2-360M Instruct (~230 MB):** Modern WebGPU (`q4f16`, WASM `q8` fallback) causal SLM unlocking 100% offline Formal/Casual/Concise/Direct rewrites and custom sentence tutoring.
   - **Qwen2.5-0.5B Instruct (~340 MB):** Higher-precision sub-1B WebGPU SLM for offline tone rewrites and tutoring.
   - **Grammar Synthesis Small (~91 MB):** Lightweight seq2seq grammar model on SIMD WASM.
2. Click **Download & Cache Model** once. After caching, inference runs completely offline inside an idle-reaped offscreen worker (`4 min` idle auto-close) with `0 B` WAN egress.

### Tier 3 — Optional Local Servers (`llama.cpp`, LM Studio, Ollama) or BYOK Cloud AI
- **Local `llama.cpp` (`llama-server`, `0 B` WAN, Ollama-Free):**
  1. Start `llama-server -m <model.gguf> --port 8080 --host 127.0.0.1` (permitted under Strict Offline-Only Mode).
  2. In Cockpit → **Local & Cloud AI**, choose **llama.cpp / llama-server (`127.0.0.1:8080/v1`)**, set your model alias, and click **Test Engine**.
- **Local LM Studio (`0 B` WAN, Ollama-Free):**
  1. Start LM Studio's Local Server on `127.0.0.1:1234` (permitted under Strict Offline-Only Mode).
  2. Choose **LM Studio (`127.0.0.1:1234/v1`)** and click **Test Engine**.
- **Local Ollama (`0 B` external WAN egress):**
  1. Start Ollama allowing extension origins:
     ```bash
     OLLAMA_ORIGINS="chrome-extension://*" ollama serve
     ```
  2. In Cockpit → **Local & Cloud AI**, choose **Ollama**, keep `http://localhost:11434`, set your model (e.g., `qwen2.5vl:3b` or `llama3.2`), and click **Test Engine**.
- **BYOK Cloud (Opt-In Only — DeepSeek, OpenRouter, OpenAI, Gemini, Claude):**
  - Configure all regular chat/writing LLMs in **Local & Cloud AI → AI & Neural Grammar Engine** (NOT in the System-One Decision Router card below it), and turn **Offline-Only Privacy Kill Switch** OFF.
  - **OpenAI-Compatible** supports OpenRouter (`Base URL: https://openrouter.ai/api/v1`, `Model: deepseek/deepseek-chat`), Direct DeepSeek (`Base URL: https://api.deepseek.com/v1`, `Model: deepseek-chat`), OpenAI (`https://api.openai.com/v1`), Apple MLX, and vLLM. Also includes native **Google Gemini** (`x-goog-api-key` header) and **Anthropic Claude** presets.
  - Cloud API hosts are requested **only at runtime** via `optional_host_permissions` when you save or test a cloud provider (never requested at install time).
  - API keys stay exclusively in background extension storage and are **stripped** before settings reach webpage content scripts.
  - Syntax masking replaces code blocks, inline code, URLs, and CLI flags with `[[CODE_N]]` placeholders before sending prose to any model, and `applyMinimalEditGuard` preserves your natural voice.

### System-One Calibrated Decision Router (Optional Advanced "Fast Bouncer" — Most Users Leave Disabled)
In **Local & Cloud AI → System-One Decision Router**, you can optionally enable a fast single-pass / 1-token `logprobs` **gatekeeper** across both **Smart Fix (`Alt+Shift+A`)** and **Live Auto Pause-Checking (`ANALYZE_CONTEXT_AI`)**. Unlike your main writing AI above, System-One does **not** rewrite sentences — it makes split-second multiple-choice decisions (*"Is this sentence clean or ambiguous?"*) so AIM Grammar skips ~60–70% of heavy main AI calls. **Do not enter chat models like DeepSeek or Claude here.**
- **`llama.cpp` / LM Studio 1-Token `logprobs` (`0 B` WAN, Ollama-Free):** Queries any compact local GGUF over standard `/v1/chat/completions` (`max_tokens: 1, logprobs: true, top_logprobs: 5`) and converts first-token logprobs into calibrated softmax probabilities — zero dependency on Ollama's `/v1/systemone`, allowed in Strict Offline-Only Mode.
- **Local Ollama System-1 (`d1:3b`, `0 B` WAN, `0` Output Tokens):** Pull `ollama pull d1:3b`, select **Local Ollama System-1**, and click **Test System-1**.
- **OpenRouter Decisions / Custom Endpoint (BYOK):** Paste your OpenRouter key and choose specialized classifier models `cloudflare/clef-flash` (Apache 2.0), `cloudflare/clef`, or `typesafe/jev-1.14` on OpenRouter's `/api/v1/decisions` endpoint.
- Evaluates risky spans and real-word confusions (`then/than`, `lets/let's`, `wont/won't`, `thing/think`, `everyday/every day`, `weather/whether`) and selectively escalates only ambiguous sentences (`~30%`) to System-2 AI instead of invoking heavy LLMs on every typing pause.

---

## 5. Academic Exam-Safe Lock & SHA-256 Zero-AI Proof Receipt (`#58`)

Built for students, researchers, and compliance-sensitive writers who need **provable zero-AI authorship**:
1. Toggle **Academic Exam-Safe Lock** ON in the Cockpit (or Toolbar Popup) and click **Start Fresh Assignment Session** before writing.
2. While active, **every generative AI endpoint is hard-locked off** (`REWRITE_TEXT`, `FIX_ADVISORY_ISSUE`, `EXPLAIN_ISSUE_AI`, `ANALYZE_CONTEXT_AI`, and the AI part of `SMART_FIX_CONTEXT`), leaving only deterministic Tier 0 spelling, punctuation, and grammar fixes active.
3. Any generative edit run during the session (even if Exam-Safe is toggled off temporarily to use local `0 B` Ollama/CoEdIT/Gemini Nano and toggled back on) is permanently recorded in the session counter so the receipt cannot falsely certify `VERIFIED_ZERO_AI`.
4. Click **Export Receipt (JSON / Markdown)** in the Cockpit to download a **tamper-evident `HumanAuthorshipReceipt` with a SHA-256 integrity digest** proving `VERIFIED_ZERO_AI`, `0 B` external network egress, and every deterministic fix applied.

---

## 6. Living Language, Anti-AI-Slop, Burstiness Meter & Multilingual Packs

### Living Language Lexicons & Per-Site Code-Switching Shield
Toggle any of 5 modular offline vocabulary packs:
- **Internet & Gen-Z Slang** (`lowkey`, `cooked`, `no cap`, `delulu`, `rizz`, `bussin`, `based`, `touch grass`)
- **Developer / AI / DevOps** (`wasm`, `monorepo`, `upsert`, `idempotent`, `kubectl`, `worktree`, `quantized`)
- **Gaming & Esports** (`nerf`, `buff`, `clutch`, `aggro`, `meta`, `dps`, `kiting`)
- **Finance & Crypto** (`bps`, `ebitda`, `drawdown`, `slippage`, `tvl`)
- **Trades & Field Ops** (`hvac`, `psi`, `gpm`, `softwash`, `sh`, `osha`)

Domains map to default registers (`mail.google.com` / `linkedin.com` → **Professional**; `x.com` / `reddit.com` / `discord.com` → **Casual**; `github.com` / `linear.app` → **Technical**): zero slang false positives on casual sites, and gentle sky-blue formal swaps on professional sites.

### Anti-AI-Slop Shield, Voice DNA & Offline Burstiness / Humanity Cadence Meter (`#59`)
- **Anti-AI-Slop Shield** flags 27 robotic LLM clichés (*delve into*, *rich tapestry*, *seamlessly integrate*, *in today's fast-paced landscape*) with crisp human swaps — 100% offline.
- **Offline Burstiness & Humanity Cadence Meter** scores sentence-length rhythm (`CoV`, burstiness, robotic uniformity) right in the floating pill, Cockpit, and Desktop HUD so flat AI-cadence paragraphs stand out immediately.
- **Voice DNA** computes a tiny, purely numerical local fingerprint (`avgSentenceWords`, `contractionRatio`, `exclamationRate`, `formalityScore` — never stores raw drafts) and injects a 3-line constraint into opt-in AI rewrites so your cadence stays intact.

### English Dialects & Educational Suggestions (American Default + British / Commonwealth)
AIM Grammar defaults to **American English** and includes a **5-dialect selector** (`American`, `British`, `Canadian`, `Australian`, `Indian`) under **Settings → Dictionary, Sites & Rules**:
- **Do-No-Harm `Fix Safe` + Educational Tutor Cards (`#117`–`#120`):** Under default American English, valid British/Commonwealth spellings (`defence`, `centre`, `travelling`, `honour`, `afterwards`), contested unstressed-`h` articles (`an historical`, `an hotel`), and literary punctuation capitalization (`Alas! this...`, `"What?" she asked.`) are **never silently rewritten by 1-click `Fix Safe`**. Instead, they surface as gentle educational **Tutor suggestions** explaining the American vs. British or stylistic convention so you learn the difference while keeping full control over quoted or international text.
- **Native British / Commonwealth Mode:** Switching your English Dialect to **British**, **Canadian**, **Australian**, or **Indian** configures the offline engine natively for that regional standard.

### Historical Literature Reading & Learning Companion (`#133`)
Turn AIM Grammar into a **100% offline reading & vocabulary companion** for Shakespeare, 18th-century prose, and 19th-century classics under **Settings → Dictionary, Sites & Rules → Historical Literature Reading & Learning Companion** (or directly from the Toolbar Popup):
- **Density Control (`Off` / `Few` / `Medium` / `Many`):** Defaults to **`Off`** (`0 KB` cold-boot overhead). Ranked by empirical corpus unfamiliarity ratio (`era frequency / modern US frequency`) and aligned with your **Historical Era Tolerance** axis (`Early Modern`, `18th Century`, `19th Century`).
- **Offline Gloss Card & Local Vocabulary Bank:** Hovering or tapping a marked period word (`forsooth`, `methinks`, `betimes`, `gaol`, `wainscot`, `chirurgeon`) displays a concise modern definition (unwrapped US Public-Domain *Webster's Revised Unabridged Dictionary (1913)* + *Open English WordNet 2024* `CC BY 4.0`), modern synonyms, part of speech, and an empirical era/rarity note — with 1-click **★ Save to Vocabulary Bank** (exportable as Markdown or JSON in **Grammar Tutor & Drills**). Never changes `Fix Safe` edits and automatically locks off whenever **Academic Exam-Safe Lock** is active.
- **Zero-DOM-Mutation Read-Only Webpage Highlighter (`CSS.highlights`):** Strictly opt-in (`false` by default) globally or per domain (e.g., `standardebooks.org`, `en.wikisource.org`). Uses the browser's native **CSS Custom Highlight API** (`CSS.highlights` + `StaticRange`) in `<25 ms` `requestIdleCallback` slices — adding `0` new manifest permissions and performing `0` DOM text-node mutations. Also supported in **VS Code** (`aimGrammar.readingCompanionDensity`), **Obsidian** (`aim-grammar-companion: medium` YAML frontmatter), and the **Desktop Hotkey HUD**.

### Opt-In Lazy-Loaded Offline Multilingual Packs (`#53`)
Enable **Spanish (`es`)**, **French (`fr`)**, or **German (`de`)** in **Dictionary, Sites & Rules → Opt-In Offline Languages**:
- Packs live in lazy-loaded `assets/lang/*.json` files (`0` runtime cost for English-only users, `0 B` WAN).
- Auto-detect switches cleanly when enabled, or click the compact **language pill** (`EN` / `ES` / `FR` / `DE` / `AUTO`) on the floating bar to pin a language per site (honored by both live linting and `Alt+Shift+A` Smart Fix).

---

## 7. Slash Snippets, Curated Style Cartridges & Repo `.aim-grammar.pack.json` (`#54`, `#60`)

- **Slash Snippets:** Type `/today` + `Space` (or configure custom `/sig`, `/cal`, `/bug` triggers with dynamic tokens `{{date}}`, `{{iso_date}}`, `{{time}}`, `{{domain}}`).
- **Curated 5-Cartridge Offline Gallery (`#54`):** Install **Engineering RFC & Docs**, **Plain English / Executive Brief**, **Academic & Research Paper**, **Inclusive & Accessible Copy**, or **Customer Support & Empathy** with 1 click directly from the Cockpit (`0 B` WAN, ReDoS-safe literal rules validated against `schemas/aim-pack.schema.json`).
- **Git-Committed `.aim-grammar.pack.json` (`#60`):** Commit an `.aim-grammar.pack.json` cartridge at the root of your repository or Obsidian vault — **VS Code**, **Obsidian**, and the **Desktop HUD** automatically discover and apply your team's terminology and style rules with zero SaaS seat fees.

---

## 8. Verifiable Privacy Firewall & Offline-Only Gate

- Check the bottom-left rail of the Cockpit or toolbar Popup for **`EXTERNAL SENT: 0 B`**.
- Every opt-in outbound AI, Hugging Face model download, or live-slang request is logged locally with exact UTF-8 byte count, timestamp, provider, and masked preview.
- Toggle **Strict Offline-Only Mode** to hard-block every external WAN HTTP call (cloud BYOK, remote non-loopback servers, uncached Hugging Face model downloads, and live Urban Dictionary lookups), while continuing to allow 100% on-device Tier 0 Harper WASM, Tier 1 Chrome Built-In AI (Gemini Nano), cached Tier 2 local models, and loopback Tier 3 Ollama/LM Studio (`http://localhost` / `http://127.0.0.1`).

---

## 9. Appearance, Backup & Troubleshooting

- **6 Live Color Themes:** Switch between *Emerald Matrix*, *Pure OLED Black*, *Daylight Crisp*, *Classic AIM Navy*, *Cyber Amethyst*, and *Tactical Amber* — syncs live across every open tab and the Desktop HUD.
- **Floating Pill Anchor:** Defaults to **`Inside Bottom-Right` (`inside_br`)** Smart-Shrink compact capsule (with 7 drag-to-dock snap zones saved per domain: Inside Bottom-Right, Smart Auto, Bottom-Right, Bottom-Left, Above Top-Right, Above Top-Left, and Fixed Screen Corner) in **Appearance & Themes**.
- **Full JSON Backup:** Export/Import your personal dictionary, snippets, cartridges, and Mistake Ledger from the top-right Cockpit header (API keys are automatically redacted on export).
- **Troubleshooting:**
  - *Pill doesn't appear after reloading extension:* Refresh the target tab (`Ctrl+R`) once so the updated content script attaches, or check if Eyeball Quick-Hide (`Alt+Shift+H`) or Quiet Mode is active.
  - *Ollama returns `403 Forbidden`:* Restart Ollama with `OLLAMA_ORIGINS="chrome-extension://*" ollama serve`.
  - *Site-specific disable:* Use the toolbar popup's **Pause on this site** toggle or configure Allowlist/Blocklist in **Dictionary, Sites & Rules**.
