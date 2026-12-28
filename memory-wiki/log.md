# aim-grammar — Memory Wiki Log

## 2026-12-28 — Session `723e1f7e-612b-4c7a-8ed6-c363953d0f86` (Initial Build → v0.3.0 EGM Hardening)
- Bootstrapped `aim-grammar` monorepo (`packages/core` + `apps/extension`) from empty repo (`75db5b3` → `57a0701`).
- Shipped **Phase 1 (`5142089`)**: Harper WASM linter, syntax masking, 1-click bulk spelling/safe fix, Grammar Tutor + Mistake Ledger + drills, Ollama/BYOK AI client, Chromium MV3 extension.
- Added **Windows 11 sync pipeline (`91ff5ec`)** (`npm run sync:win` → `C:\Users\kingb\aim-grammar-ext`).
- Shipped **Context Grammar Overhaul (`b05e3f2`)**: QWERTY/Damerau suggestion reranker, offline context rules, stray-semicolon healer, and structured Context AI diffing (`Alt+Shift+A` Smart Fix + Auto Context AI).
- Shipped **Phase 2 (`90fc7a7`, `9c2e442`)**: MV3 Offscreen Document local WebGPU/WASM neural GEC (`@huggingface/transformers`), word-level diff-to-issues, advisory-card 1-click fix/split, and floating `⚙` quick-settings deep-link.
- Shipped **`v0.2.0` (`57a75c2`, Issues `#1`–`#6`)**: Rich-editor `insertText` compat, selection-scoped Smart Fix/AI, Fast Mode hover-to-fix, red/green diff receipts, offline readability stats, single-source auto-versioning (`bump:win`), graceful reload banner, and `ⓘ` info bubbles on every setting.
- Ran 5-persona **EGM Goldfish Audit** (`egm-design`, `egm-codebase-details`, `egm-zoom-out`, `egm-inventive-catalyst`, `egm-comprehension`) and shipped **`v0.3.0` (`57a0701`, Issues `#7`–`#12`)** resolving all 7 Blockers, 10 Majors, and Nits (39/39 TDD tests passing, 0 open issues).

## 2026-12-28 — Session `e60ef046-31ce-4d5b-8bea-cd0994863be1` (AIM-Connect V4 UI Overhaul + Full Moat Roadmap v0.3.1 → v1.0.0)
- Shipped **`v0.3.1` (`170dbcc`)**: AIM-Connect V4 graphical overhaul (Emerald Matrix design system, 2-column Settings Cockpit with live search & flash highlight, live HUD preview, and 6 validated live `ColorTheme` schemes: `emerald`, `oled`, `light`, `navy`, `cyber`, `amber`).
- Shipped **`v0.3.2` (`35e889f`, `#13`)**: Fixed `isPrivilegedExtensionSender()` blocking `chrome-extension://<id>/dashboard.html` tab senders, added 4-attempt offscreen cold-start retry, and added Sovereign Hero (`"Own your stack. Don't rent a seat."`) + Buy Me a Coffee / GitHub / A.I.M. Ecosystem support card.
- Shipped **`v0.3.3` (`40cb882`)** & **`v0.3.4` (`ecbdfd0`)**: Instant `<50ms` floating pill rendering on focus/input, eager Harper WASM warmup, configurable `floatingBarPosition` (`bottom`/`above`/`auto`, default `bottom`), and pinned `q8` T5 neural GEC models to SIMD `wasm` with greedy decoding + repetition penalties + mandatory warmup self-test (eliminating Windows WebGPU INT8 repetition collapse).
- Shipped **`v0.3.5` (`fb3dbe8`, `#29`)**: Ported AIM-Connect signature Matrix scramble hover flicker (`scramble.ts`) and migrated to MV3 `options_ui` for Chrome/Brave Extension Details link.
- Authored competitive moat analysis (`MOAT_STRATEGY_AIM_GRAMMAR.md`) and phased roadmap (`PHASED_IMPLEMENTATION_PLAN.md`), opened & shipped all 16 tracked roadmap issues (`#14`–`#28`, plus `#13` & `#29` — 0 open issues):
  - **Phase A (`v0.4.0`, `a58cd0c`, `#14`–`#16`):** 5 Living Language offline packs, Per-Site Code-Switching Shield, and `Alt+Click` Slang/Urban Dictionary Decoder Lens.
  - **Phase B (`v0.5.0`, `f6f4e9f`, `#17`–`#19`):** Offline WordNet-aligned Micro-Thesaurus, Anti-AI-Slop Shield + local Voice DNA, and Local Tone & Craft Radar.
  - **Phase C (`v0.6.0`, `6de8299`, `#20`–`#21`):** Chrome Built-In AI (`chrome_builtin` Gemini Nano) + WebGPU Causal SLMs (`SmolLM2-360M`, `Qwen2.5-0.5B`) unlocking offline rewrites & tutor explanations.
  - **Phase D (`v0.7.0`, `aacc584`, `#22`–`#25`):** Local Slash Snippets, `.aim-pack.json` Style Cartridges, Verifiable `0 B` Privacy Firewall & Audit Log, Spaced-Repetition Rule Graduation & Weekly Writing Wrapped.
  - **Phase E (`v1.0.0`, `f3fe84c`, `69787f5`, `#26`–`#28`):** Modularized overlay (`overlayStyles.ts`, `overlayPosition.ts`), Firefox MV3 build (`dist-firefox/`), automated Playwright live Chromium E2E (`npm run test:e2e` passing), and VS Code, Obsidian & Tauri Desktop HUD scaffolds (65/65 unit tests + clean 5-workspace `tsc --noEmit`).
