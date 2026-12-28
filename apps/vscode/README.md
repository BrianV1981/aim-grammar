# AIM Grammar for VS Code

Free, 100% local-first grammar checker, 1-click bulk fixer, Anti-AI-Slop Shield, and Living Language packs for Markdown, plain text, and Git commit messages.

Powered by [`@aim-grammar/core`](https://github.com/BrianV1981/aim-grammar) (Rust/WASM Harper engine + context rules + syntax masking). Zero cloud telemetry, zero paywalls.

## Commands
- `AIM Grammar: Fix All Typos in Document` (`aimGrammar.fixTypos`)
- `AIM Grammar: Fix All Safe Grammar & Spelling` (`aimGrammar.fixAllSafe`)
- `AIM Grammar: Add Word to Personal Dictionary` (`aimGrammar.addWord`)

## Settings
- `aimGrammar.dialect`: `American` | `British` | `Canadian` | `Australian` | `Indian`
- `aimGrammar.antiAiSlop`: Flag robotic AI clichés (`delve`, `tapestry`, `leverage`, etc.)
- `aimGrammar.enabledLexiconPacks`: Living Language packs (`internet_slang`, `gaming`, `dev_ai`, `finance_crypto`, `trades_ops`)
- `aimGrammar.personalDictionary`: Custom allowlisted terms
