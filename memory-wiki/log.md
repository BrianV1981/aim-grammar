# aim-grammar — Memory Wiki Log

## 2026-12-28 — Session `723e1f7e-612b-4c7a-8ed6-c363953d0f86` (Initial Build → v0.3.0 EGM Hardening)
- Bootstrapped `aim-grammar` monorepo (`packages/core` + `apps/extension`) from empty repo (`75db5b3` → `57a0701`).
- Shipped **Phase 1 (`5142089`)**: Harper WASM linter, syntax masking, 1-click bulk spelling/safe fix, Grammar Tutor + Mistake Ledger + drills, Ollama/BYOK AI client, Chromium MV3 extension.
- Added **Windows 11 sync pipeline (`91ff5ec`)** (`npm run sync:win` → `C:\Users\kingb\aim-grammar-ext`).
- Shipped **Context Grammar Overhaul (`b05e3f2`)**: QWERTY/Damerau suggestion reranker, offline context rules, stray-semicolon healer, and structured Context AI diffing (`Alt+Shift+A` Smart Fix + Auto Context AI).
- Shipped **Phase 2 (`90fc7a7`, `9c2e442`)**: MV3 Offscreen Document local WebGPU/WASM neural GEC (`@huggingface/transformers`), word-level diff-to-issues, advisory-card 1-click fix/split, and floating `⚙` quick-settings deep-link.
- Shipped **`v0.2.0` (`57a75c2`, Issues `#1`–`#6`)**: Rich-editor `insertText` compat, selection-scoped Smart Fix/AI, Fast Mode hover-to-fix, red/green diff receipts, offline readability stats, single-source auto-versioning (`bump:win`), graceful reload banner, and `ⓘ` info bubbles on every setting.
- Ran 5-persona **EGM Goldfish Audit** (`egm-design`, `egm-codebase-details`, `egm-zoom-out`, `egm-inventive-catalyst`, `egm-comprehension`) and shipped **`v0.3.0` (`57a0701`, Issues `#7`–`#12`)** resolving all 7 Blockers, 10 Majors, and Nits (39/39 TDD tests passing, 0 open issues).
