# Security, Privacy & MV3 Lifecycle Decisions

All invariants below were hardened during the v0.3.0 EGM audit remediation (`57a0701`, issues `#7`–`#12`):

## 1. Strict Privacy & Offline-Only Invariant
- `settings.offlineOnly === true` blocks **all** outbound HTTP requests, including Hugging Face downloads for uncached `local_browser` models (`env.allowRemoteModels = !offlineOnly` in `apps/extension/src/offscreen/index.ts`, plus cached-model checks in `apps/extension/src/background/index.ts`).
- Already-cached browser neural models and Harper WASM continue working offline.
- Sensitive fields (`password`, `email`, `search`, `cc-*` autocomplete, `data-aim-grammar-ignore="true"`) are strictly ignored by `findEditableRoot()`.

## 2. Privilege Separation & Secret Isolation
- `GET_CONTENT_STATE` and `SETTINGS_UPDATED` strip `ai.apiKey`, `ai.baseUrl`, and the cross-site `ledger` via `toContentScriptSettings()` before sending state to webpage content scripts.
- Privileged admin messages (`GET_STATE`, `UPDATE_SETTINGS`, `TOGGLE_SITE`, `REMOVE_FROM_DICTIONARY`, `PRELOAD_LOCAL_MODEL`, `GET_LOCAL_MODEL_STATUS`, `GET_DRILLS`, `RECORD_DRILL_OUTCOME`, `RESET_LEDGER`, `IMPORT_BACKUP`, `TEST_AI_CONNECTION`) reject any sender with `sender.tab` or non-extension origin (`isPrivilegedExtensionSender()`).
- `web_accessible_resources` is omitted from `manifest.json` (`harper.wasm` and `assets/ort/*` are extension-origin only), eliminating `<all_urls>` extension fingerprinting.
- Gemini sends its API key via the `x-goog-api-key` header (never URL query string).
- Custom LAN/self-hosted AI `baseUrl` values use MV3 `optional_host_permissions` requested dynamically on save/test.

## 3. Concurrency, Memory & MV3 Service Worker Resilience
- **WASM & Storage Mutexes:** `AimLinter` serializes `setup`, `setDialect`, `syncDictionary`, and `lint` behind an internal async queue with `try/finally` WASM `.free()` cleanup. `chrome.storage.local` read-modify-write cycles are serialized via `withStorageLock()` in `apps/extension/src/shared/storage.ts`.
- **Offscreen Lifecycle:** All neural pipeline loads and inference calls run through a single FIFO queue (`opQueue`), call `await prev.dispose()` before model switches (preventing GPU VRAM leaks), cache per-sentence outputs in a 128-entry LRU cache (capped at 15 dirty sentences/call), and auto-close via `chrome.offscreen.closeDocument()` after 4 minutes of inactivity.
- **SW Rehydration:** Cached model IDs persist in `chrome.storage.local` and live status persists in `chrome.storage.session` (plus direct `OFFSCREEN_GET_STATUS` queries when alive), so MV3 Service Worker eviction does not disable `Auto Context AI`.
- **Stale-Span Protection:** `applySingleSuggestion()` and `computeBulkFix()` verify `text.slice(span.start, span.end) === issue.problemText`; `content/index.ts` clears `activeIssues` immediately on `input` and aborts async AI responses if `activeEditor` or its text changed mid-flight.
