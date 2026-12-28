# AIM Grammar — Store Listing Metadata & Privacy Policy

This document holds the reproducible store listing copy, permission justifications, visual asset map, and Privacy Policy for Chrome Web Store (`.zip`), Firefox Add-ons / AMO (`.xpi`), VS Code Marketplace (`.vsix`), and Obsidian Community Plugins.

---

## 1. Store Listing Copy

- **Title:** AIM Grammar — Free Local-First Grammar Checker & Writing Tutor
- **Short Summary (≤132 chars):** Free, 100% local-first grammar checker, 1-click bulk fixer, Anti-AI-Slop Shield, and Grammar Tutor. Zero paywalls, 0 bytes sent.
- **Category:** Productivity / Writing Assistant
- **License:** MIT (`https://github.com/BrianV1981/aim-grammar/blob/main/LICENSE`)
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

| Permission | Justification |
|-----------|---------------|
| `storage` | Persists user preferences, personal dictionary, Slash Snippets, Style Cartridges, Mistake Ledger, and the local Privacy Firewall ring buffer locally in `chrome.storage.local`. |
| `activeTab` | Allows popup quick actions and diagnostics on the currently active tab when invoked by the user. |
| `offscreen` *(Chromium only; stripped in Firefox MV3)* | Hosts local in-browser WebGPU/WASM neural models (`@huggingface/transformers`) and Chrome Built-In AI (`LanguageModel`) in an isolated extension document without injecting model runtimes into web pages. |
| `host_permissions` (`localhost`, `127.0.0.1`, `api.openai.com`, `generativelanguage.googleapis.com`, `api.anthropic.com`, `huggingface.co`) | Used **strictly on explicit opt-in**: loopback hosts for local Ollama/LM Studio, `huggingface.co` only when the user clicks Download for an on-device neural model, and cloud AI APIs only when the user disables Offline-Only mode and supplies their own API key. |

---

## 3. Store Screenshots & Visual Proof Assets

All store screenshots are reproducible from live Chromium MV3 runs:
- `benchmarks/screenshots/01-dashboard-cockpit.png` — AIM-Connect V4 Settings Cockpit & 6 Live Color Themes
- `benchmarks/screenshots/02-privacy-firewall-zero-bytes.png` — Verifiable `0 B` Privacy Firewall & Audit Log
- `benchmarks/screenshots/03-live-messy-typing-before.png` — Live Webpage Underlines & Floating Pill
- `benchmarks/screenshots/04-live-bulk-fix-after.png` — 1-Click Bulk Fix + Non-Destructive Undo Toast
- `benchmarks/screenshots/05-live-hostile-code-masking.png` — Zero False Positives on Technical Code & Markdown

---

## 4. Privacy Policy

**Effective Date:** 2026-12-28  
**Data Controller:** AIM Grammar Open-Source Project (`https://github.com/BrianV1981/aim-grammar`)

1. **Zero Data Collection by Default:** AIM Grammar operates 100% locally on your device in Offline-Only mode. Zero keystrokes, drafts, URLs, analytics, crash reports, or telemetry bytes are transmitted to any external server (`0 B` verified via Chrome DevTools Protocol network audits).
2. **Local-Only Storage:** Settings, personal dictionary entries, Slash Snippets, Style Cartridges, Mistake Ledger records, and Privacy Firewall logs are stored exclusively on your device via browser/editor local storage and can be exported or deleted at any time.
3. **Opt-In Local & BYOK Cloud AI:** If you explicitly disable Offline-Only mode and configure a third-party API key (OpenAI, Google Gemini, Anthropic, or a custom endpoint), only the text you submit for an AI action is sent directly from your browser to that provider under their privacy policy. AIM Grammar operates no proxy server and never sees your API keys or text.
4. **Open-Source Verification:** All source code, build scripts, and release packages (`SHA256SUMS.txt`) are MIT-licensed and publicly auditable at `https://github.com/BrianV1981/aim-grammar`.
