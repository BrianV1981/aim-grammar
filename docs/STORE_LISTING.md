# AIM Grammar — Store Listing Metadata & Privacy Policy

This document holds the reproducible store listing copy, permission justifications, visual asset map, and Privacy Policy for Chrome Web Store (`.zip`), Firefox Add-ons / AMO (`.xpi`), VS Code Marketplace (`.vsix`), and Obsidian Community Plugins.

---

## 1. Store Listing Copy

- **Title:** AIM Grammar — Free Local-First Grammar Checker & Writing Tutor
- **Short Summary (≤132 chars):** Free, 100% local-first grammar checker, 1-click bulk fixer, Anti-AI-Slop Shield, and Grammar Tutor. Zero paywalls, 0 bytes sent.
- **Category:** Productivity / Writing Assistant
- **License:** Apache-2.0 (`https://github.com/BrianV1981/aim-grammar/blob/main/LICENSE`)
- **Homepage / Support:** `https://github.com/BrianV1981/aim-grammar`

### Full Description
AIM Grammar is an open-source, zero-paywall, local-first grammar and writing assistant powered by Rust/WASM (`harper.js`) right inside your browser—with zero mandatory cloud servers and zero subscriptions.

- **Instant Offline Grammar & Spelling (Tier 0):** Sub-5ms local checking with code/CLI/URL syntax masking (`0/20` code corruptions), stray-semicolon healer, merged-word splitter, and 1-click Bulk Fix with non-destructive `Ctrl+Z` Undo.
- **Living Language Packs & Code-Switching Shield:** 5 toggleable slang/jargon packs (Internet Slang, Gaming, Dev & AI, Finance & Crypto, Trades & Ops) plus per-site Casual vs. Professional tone awareness.
- **Anti-AI-Slop Shield & Voice DNA:** Catches 20+ robotic AI clichés (`delve`, `tapestry`, `leverage`) and locks optional AI rewrites to your natural sentence cadence and contraction style.
- **On-Device & Opt-In AI (Tiers 1–3):** Supports Chrome Built-In AI (Gemini Nano), built-in Transformers.js WebGPU/WASM neural models, local Ollama / LM Studio, or opt-in BYOK cloud keys (OpenAI, Gemini, Anthropic).
- **Verifiable `0 B` Privacy Firewall:** Strict Offline-Only mode blocks all external domains while logging exact UTF-8 byte counts for every opt-in AI call.
- **Dual-Mode UX:** Fast Mode (hover-to-fix) + Grammar Tutor Mode (Mistake Ledger, Spaced-Repetition Rule Graduation, Weekly Writing Wrapped).

---

## 2. Permission Justifications (Chrome Web Store & Firefox AMO)

Every entry in `apps/extension/public/manifest.json` (`permissions`, `host_permissions`, and `optional_host_permissions`) is mapped 1:1 below:

| Permission / Host Pattern | Scope | Justification |
|-----------|-------|---------------|
| `storage` | Permission | Persists user preferences, personal dictionary, Slash Snippets, Style Cartridges, Mistake Ledger, and the local Privacy Firewall ring buffer locally in `chrome.storage.local`. |
| `unlimitedStorage` | Permission | Stores locally cached on-device WebGPU/WASM neural model weights (`~90–340 MB` once downloaded on user opt-in) plus local Mistake Ledger / Style Cartridge data without hitting Chrome's default 10 MB quota. |
| `activeTab` | Permission | Allows popup quick actions and diagnostics on the currently active tab when explicitly invoked by the user. |
| `offscreen` *(Chromium only; stripped in Firefox MV3)* | Permission | Hosts local in-browser WebGPU/WASM neural models (`@huggingface/transformers`) and Chrome Built-In AI (`LanguageModel`) in an isolated extension document without injecting model runtimes into web pages. |
| `http://localhost/*`, `http://127.0.0.1/*` | Host permission | Strictly loopback connections to the user's local Ollama (`:11434`) or LM Studio (`:1234`) server (`0 B` external WAN egress; permitted under Offline-Only Mode). |
| `https://huggingface.co/*`, `https://*.hf.co/*` | Host permission | Used **only** when the user clicks Download for an on-device neural model (`CoEdIT Small`, `SmolLM2-360M`, `Qwen2.5-0.5B`) to fetch ONNX weights and CDN redirects into browser cache; hard-blocked when Offline-Only Mode is active. |
| `https://api.openai.com/*`, `https://generativelanguage.googleapis.com/*`, `https://api.anthropic.com/*`, `https://openrouter.ai/*` | Host permission | Opt-in BYOK cloud AI endpoints used **only** when the user explicitly disables Offline-Only Mode, selects a cloud provider, and supplies their own API key; every outbound request is UTF-8 byte-logged in the Privacy Firewall. |
| `https://api.urbandictionary.com/*` | Host permission | Opt-in live fallback for the `Alt+Click` Slang Decoder lens when the user explicitly toggles **Live Slang Lookup** on (disabled by default; offline bundled slang glossary handles lookups with `0 B` egress). |
| `http://*/*`, `https://*/*` | `optional_host_permissions` | Requested only at runtime if the user explicitly configures a custom self-hosted OpenAI-compatible or remote Ollama base URL outside the default allowlisted hosts. |

---

## 3. Store Screenshots, Promo Tiles & Submission Kit

Generate the complete drag-and-drop Store Submission Kit (`release/store-kit/` covering Chrome Web Store, Microsoft Edge Add-ons, Firefox AMO `.xpi` + reproducible source `.zip`, VS Code/Open VSX `.vsix`, and Obsidian `main.js`/`manifest.json`/`styles.css`/`versions.json`) via:
```bash
npm run package:store-kit      # builds release/store-kit/
npm run package:store-kit:win  # also mirrors to C:\Users\<user>\aim-grammar-store-kit on WSL2
```

All store graphics are 24-bit RGB PNG (zero alpha) derived from our live Chromium MV3 captures (`scripts/render-store-assets.py`):
- **Chrome Web Store / Edge / AMO `1280×800` RGB Screenshots (`docs/store-assets/`):**
  - `docs/store-assets/01-inline-code-masking-1280x800.png` *(from `benchmarks/assets/01-inline-code-masking.png`)* — Live Syntax Masking & Real-Time Underlines
  - `docs/store-assets/02-bulk-fix-diff-receipt-1280x800.png` *(from `benchmarks/assets/02-bulk-fix-diff-receipt.png`)* — 1-Click Safe Bulk Fix + Non-Destructive Diff Receipt & Undo Toast
  - `docs/store-assets/03-slang-decoder-lens-1280x800.png` *(from `benchmarks/assets/03-slang-decoder-lens.png`)* — Offline Living Language `Alt+Click` Slang Decoder Lens
  - `docs/store-assets/04-micro-thesaurus-ai-slop-1280x800.png` *(from `benchmarks/assets/04-micro-thesaurus-ai-slop.png`)* — Offline Micro-Thesaurus & Anti-AI-Slop Shield
  - `docs/store-assets/05-cockpit-privacy-firewall-1280x800.png` *(from `benchmarks/assets/05-cockpit-privacy-firewall.png`)* — AIM-Connect V4 Settings Cockpit & Verifiable `0 B` Privacy Firewall
- **Chrome Web Store / Edge Promo Tiles (`docs/store-assets/`):**
  - `docs/store-assets/small-promo-440x280.png` — Small Promo Tile (`440×280` RGB PNG)
  - `docs/store-assets/marquee-promo-1400x560.png` — Marquee Promo Tile (`1400×560` RGB PNG)

---

## 4. Privacy Policy

**Effective Date:** 2026-12-28  
**Data Controller:** AIM Grammar Open-Source Project (`https://github.com/BrianV1981/aim-grammar`)

1. **Zero Data Collection by Default:** AIM Grammar operates 100% locally on your device in Offline-Only mode. Zero keystrokes, drafts, URLs, analytics, crash reports, or telemetry bytes are transmitted to any external server (`0 B` verified via Chrome DevTools Protocol network audits).
2. **Local-Only Storage:** Settings, personal dictionary entries, Slash Snippets, Style Cartridges, Mistake Ledger records, and Privacy Firewall logs are stored exclusively on your device via browser/editor local storage and can be exported or deleted at any time.
3. **Opt-In Local, Slang & BYOK Cloud Calls:** If you explicitly disable Offline-Only mode and configure a third-party API key (OpenAI, Google Gemini, Anthropic, OpenRouter, or a custom endpoint) or enable Live Slang Lookup (`api.urbandictionary.com`), only the text/term you submit for that action is sent directly from your browser to that provider under their privacy policy and logged with exact UTF-8 byte counts in your local Privacy Firewall. AIM Grammar operates no proxy server and never sees your API keys or text.
4. **Open-Source Verification:** All source code, build scripts, and release packages (`SHA256SUMS.txt`) are Apache-2.0 licensed and publicly auditable at `https://github.com/BrianV1981/aim-grammar`.
