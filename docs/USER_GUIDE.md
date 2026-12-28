# AIM Grammar — Complete User Guide (`v1.0.2`)

AIM Grammar is a free, MIT-licensed, local-first grammar checker, 1-click bulk fixer, voice-preserving AI writing assistant, and Grammar Tutor. Everything runs locally on your machine by default (`0 B` external network egress).

---

## 1. Installation

### Option A: Chrome, Brave, Edge, or Arc (Unpacked Dev Build)
1. Clone and build from source:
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

> **Using alongside Grammarly:** Disable Grammarly at `chrome://extensions/?id=kbfnbcaeplbcioakkpcpgfkobkghlhen` so both overlays do not draw over the same text box.

### Option B: Firefox (MV3)
1. Build the Firefox manifest bundle:
   ```bash
   npm run build:firefox
   ```
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and select `apps/extension/dist-firefox/manifest.json`.

---

## 2. Daily Workflow: Fast Mode vs. Tutor Mode

Focus any `<textarea>`, `<input>`, or rich `contenteditable` editor (Gmail, X, Reddit, Slack, GitHub, Notion, Docs, etc.). A floating pill attaches below the editor in under `50 ms`.

- **Fast Mode (Default — Frictionless Editing):**
  - Hover any red/amber/sky underline for an instant popover with 1-click fixes.
  - Click **Fix N Typos** (`Alt+Shift+S`) to fix all unambiguous misspellings at once.
  - Click **Fix Safe (N)** (`Alt+Shift+F`) to fix all high-confidence spelling + deterministic grammar/punctuation slips without touching subjective style or code spans.
  - Every bulk fix opens a non-destructive **Undo** toast with a **See why** red/green diff receipt.
- **Tutor Mode (`Alt+Shift+M` — Mastery-Based Learning):**
  - Every popover expands a plain-English grammar lesson (*Why it matters*, *Quick tip*, *Wrong vs. Right examples*).
  - Tracks recurring patterns privately in your local **Mistake Ledger** (`Dashboard → Grammar Tutor & Drills`), generates 60-second practice drills, **graduates** rules after 5 straight drill wins or 14 quiet days, and computes a 100% local **Weekly Writing Wrapped** card.

---

## 3. Keyboard Shortcuts & Inline Lenses

| Action | Trigger | Works Offline? |
|---|---|---|
| Fix all misspellings | `Alt+Shift+S` | Yes (`0 B`) |
| Fix all safe spelling + grammar | `Alt+Shift+F` | Yes (`0 B`) |
| **Smart Fix** (context AI + rules; selection-scoped when highlighted) | `Alt+Shift+A` | Yes (with Tier 1/2/Ollama) |
| Toggle **Fast Mode** ↔ **Tutor Mode** | `Alt+Shift+M` | Yes (`0 B`) |
| **Offline Micro-Thesaurus** (register-labeled synonyms & antonyms) | **Double-click** any word in an editor | Yes (`0 B`) |
| **Living Language Slang Decoder** (reading & writing) | **`Alt+Click`** any word on any page | Yes (`0 B` offline glossary; optional live Urban Dict when opted in) |
| **Local Slash Snippets** (`/today`, `/sig`, custom slugs) | Type `/slug` + `Space` or `Tab` | Yes (`0 B`) |

---

## 4. Configuring the 4-Tier Local-First AI Stack

Open the **AIM-Connect V4 Settings Cockpit** via the toolbar icon, right-click → **Options**, or clicking **`⚙`** on the floating pill.

### Tier 0 — Instant Offline Core (Always On, `0 B`)
Powered by Harper WASM (`harper.js`), QWERTY/Damerau typo reranking, syntax masking, 14 context rules, Living Language packs, Code-Switching Shield, Anti-AI-Slop Shield, Micro-Thesaurus, and Slash Snippets. Zero downloads beyond the extension.

### Tier 1 — Chrome Built-In AI (Gemini Nano, 0 MB Download)
1. Navigate to **Local & Cloud AI** → select **Chrome Built-In AI (Gemini Nano)**.
2. Supported on Chrome 138+ with on-device Gemini Nano enabled. Unlocks zero-download, hardware-accelerated proofreads, tone rewrites, and grammar explanations strictly on-device.

### Tier 2 — Built-In Browser Neural Grammar & WebGPU SLMs (No API Key)
1. Select **Built-In Browser Neural** and choose a model:
   - **CoEdIT Small (~90 MB, Recommended):** Fast contextual grammar + sentence splitting on deterministic SIMD WASM (`q8`).
   - **SmolLM2-360M Instruct (~230 MB):** Modern WebGPU (`q4f16`, WASM fallback) causal SLM unlocking 100% offline Formal/Casual/Concise/Direct rewrites and custom sentence tutoring.
   - **Qwen2.5-0.5B Instruct (~340 MB):** Higher-precision sub-1B WebGPU SLM for offline tone rewrites and tutoring.
   - **T5-Base Grammar (~238 MB)** / **Grammar Synthesis Small (~91 MB):** Dedicated seq2seq grammar models on SIMD WASM.
2. Click **Download & Cache Model** once. After caching, inference runs completely offline inside an idle-reaped offscreen worker (`4 min` idle auto-close).

### Tier 3 — Local Ollama or Bring-Your-Own-Key (BYOK) Cloud AI
- **Local Ollama (`0 B` external WAN egress):**
  1. Start Ollama allowing extension origins:
     ```bash
     OLLAMA_ORIGINS="chrome-extension://*" ollama serve
     ```
  2. In Cockpit → **Local & Cloud AI**, choose **Ollama**, keep `http://localhost:11434`, set your model (e.g., `qwen2.5vl:3b` or `llama3.2`), and click **Test Engine**.
- **BYOK Cloud (Opt-In Only):**
  - Supports **OpenAI-Compatible** (LM Studio, vLLM, OpenRouter, OpenAI), **Google Gemini** (`x-goog-api-key` header), and **Anthropic Claude**.
  - API keys stay exclusively in background extension storage and are **stripped** before settings reach webpage content scripts.
  - Syntax masking replaces code blocks, inline code, URLs, and CLI flags with `[[CODE_N]]` placeholders before sending prose to any model.

---

## 5. Living Language Packs, Code-Switching & Anti-AI-Slop

### Living Language Lexicons (`Dictionary, Sites & Rules`)
Toggle any of 5 modular offline vocabulary packs:
- **Internet & Gen-Z Slang** (`lowkey`, `cooked`, `no cap`, `delulu`, `rizz`, `bussin`, `based`, `touch grass`)
- **Developer / AI / DevOps** (`wasm`, `monorepo`, `upsert`, `idempotent`, `kubectl`, `worktree`, `quantized`)
- **Gaming & Esports** (`nerf`, `buff`, `clutch`, `aggro`, `meta`, `dps`, `kiting`)
- **Finance & Crypto** (`bps`, `ebitda`, `drawdown`, `slippage`, `tvl`)
- **Trades & Field Ops** (`hvac`, `psi`, `gpm`, `softwash`, `sh`, `osha`)

### Per-Site Code-Switching Shield
AIM Grammar maps domains to default registers (`mail.google.com` / `linkedin.com` → **Professional**; `x.com` / `reddit.com` / `discord.com` → **Casual**; `github.com` / `linear.app` → **Technical**):
- On **Casual** sites, enabled slang words get **zero** red squiggles.
- On **Professional** sites, casual slang triggers a gentle sky-blue advisory offering formal 1-click alternatives (*"keep your voice or swap for 'overwhelmed'?"*)—never marked as a spelling error and never auto-changed by bulk fix.

### Anti-AI-Slop Shield & Voice DNA
- **Anti-AI-Slop Shield** flags 20+ robotic LLM clichés (*delve into*, *rich tapestry*, *seamlessly integrate*, *in today's fast-paced landscape*) with crisp human swaps—100% offline.
- **Voice DNA** computes a tiny, purely numerical local fingerprint (`avgSentenceWords`, `contractionRatio`, `exclamationRate`, `formalityScore`—never stores raw drafts) and injects a 3-line constraint into every AI rewrite so your contractions, cadence, and tone stay intact.

---

## 6. Slash Snippets & Portable Style Cartridges (`.aim-pack.json`)

- **Slash Snippets:** Type `/today` + `Space` (or configure custom `/sig`, `/cal`, `/bug` triggers with dynamic tokens `{{date}}`, `{{iso_date}}`, `{{time}}`, `{{domain}}`).
- **Sovereign Style Cartridges (`.aim-pack.json`):** Import or export team/project style guides (custom dictionary words, capitalization rules, find/replace rules, snippets) as plain JSON committed right alongside your Git repo—zero SaaS seat fees. All custom rules are bounded and ReDoS-safe.

---

## 7. Verifiable Privacy Firewall & Offline-Only Gate

- Check the bottom-left rail of the Cockpit or toolbar Popup for **`EXTERNAL SENT: 0 B`**.
- Every opt-in outbound AI or live-slang request is logged locally with timestamp, provider, character count, and masked preview.
- Toggle **Strict Offline-Only Mode** to hard-block every external WAN HTTP call (cloud BYOK, remote non-loopback servers, uncached Hugging Face model downloads, and live Urban Dictionary lookups), while continuing to allow 100% on-device Tier 0 Harper WASM, Tier 1 Chrome Built-In AI (Gemini Nano), cached Tier 2 local models, and loopback Tier 3 Ollama/LM Studio (`http://localhost` / `http://127.0.0.1`).

---

## 8. Appearance, Backup & Troubleshooting

- **6 Live Color Themes:** Switch between *Emerald Matrix*, *Pure OLED Black*, *Daylight Crisp*, *Classic AIM Navy*, *Cyber Amethyst*, and *Tactical Amber* — syncs live across every open tab.
- **Floating Pill Anchor:** Choose `Bottom` (default), `Above`, or `Auto` in **Appearance & Themes**.
- **Full JSON Backup:** Export/Import your personal dictionary, snippets, cartridges, and Mistake Ledger from the top-right Cockpit header (API keys are automatically redacted on export).
- **Troubleshooting:**
  - *Pill doesn't appear after reloading extension:* Refresh the target tab (`Ctrl+R`) once so the updated content script attaches.
  - *Ollama returns `403 Forbidden`:* Restart Ollama with `OLLAMA_ORIGINS="chrome-extension://*" ollama serve`.
  - *Site-specific disable:* Use the toolbar popup's **Pause on this site** toggle or configure Allowlist/Blocklist in **Dictionary, Sites & Rules**.
