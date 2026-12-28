# Security, Privacy & MV3 Lifecycle Decisions

All invariants below were established in v0.3.0 (`57a0701`, issues `#7`–`#12`) and extended through v1.0.2 (`35e889f` → `dabd9af`, issues `#13`–`#45`):

## 1. Strict Privacy, Offline-Only Invariant & Verifiable Firewall
- `settings.offlineOnly === true` blocks **all** external WAN HTTP requests while permitting 100% local/on-device execution (`#39`):
  - **Blocked:** Hugging Face downloads for uncached `local_browser` models, opt-in live `api.urbandictionary.com` lookups, cloud BYOK (`gemini`, `anthropic`), and any non-loopback `ollama`/`openai_compatible` URL.
  - **Allowed (0 B WAN egress):** Tier 0 Harper WASM + offline lexicons/thesaurus, Tier 1 on-device `chrome_builtin` (Gemini Nano), already-cached Tier 2 models, and loopback Tier 3 `ollama`/`openai_compatible` (`localhost` / `127.0.0.1` / `::1`, checked via `isLoopbackUrl()` / `isLocalOnlyAIProvider()` in `packages/core/src/ai.ts`).
- **Verifiable Privacy Firewall (`apps/extension/src/shared/privacyLog.ts`, `#37`):** Bounded 100-event ring buffer using exact **UTF-8 byte length** (`utf8ByteLength()`) across **all 7 outbound paths** (`LOOKUP_SLANG`, `runConfiguredContextAI`, `FIX_ADVISORY_ISSUE`, `REWRITE_TEXT`, `EXPLAIN_ISSUE_AI`, `PRELOAD_LOCAL_MODEL`, `TEST_AI_CONNECTION`); loopback hosts log as `local_server_ai` with `0 B` added to `totalExternalBytes`.
- Unused `https://api.dictionaryapi.dev/*` host permission was removed from `manifest.json` (`#37`).
- Sensitive fields (`password`, `email`, `search`, `cc-*` autocomplete, `data-aim-grammar-ignore="true"`) are strictly ignored by `findEditableRoot()`.
- Slang/dictionary popovers render strictly via `textContent` (XSS-safe against untrusted external definitions).

## 2. Privilege Separation & Secret Isolation
- `GET_CONTENT_STATE` and `SETTINGS_UPDATED` strip `ai.apiKey`, `ai.baseUrl`, and the cross-site `ledger` via `toContentScriptSettings()` before sending state to webpage content scripts.
- **Extension Tab Sender Authorization (`#13`, `35e889f`):** `chrome.runtime.openOptionsPage()` and `chrome.tabs.create({ url: 'chrome-extension://<id>/dashboard.html' })` populate `sender.tab` in Chrome MV3. Therefore `isPrivilegedExtensionSender()` authorizes senders by verifying `sender.id === chrome.runtime.id` AND `sender.url.startsWith(extensionOrigin)` (rejecting webpage tabs and foreign extensions — never blindly rejecting `if (sender.tab)`).
- `web_accessible_resources` is omitted from `manifest.json` (`harper.wasm` and `assets/ort/*` are extension-origin only), eliminating `<all_urls>` extension fingerprinting.
- `manifest.json` uses MV3 `options_ui: { page: "dashboard.html", open_in_tab: true }` (`#29`) so **Extension options** reliably appears on Chrome/Brave's Extension Details page.
- Gemini sends its API key via the `x-goog-api-key` header (never URL query string).
- Custom LAN/self-hosted AI `baseUrl` values use MV3 `optional_host_permissions` requested dynamically on save/test.

## 3. Concurrency, Neural Stability & MV3 Service Worker Resilience
- **WASM & Storage Mutexes:** `AimLinter` serializes `setup`, `setDialect`, `syncDictionary`, and `lint` behind an internal async queue with `try/finally` WASM `.free()` cleanup. `chrome.storage.local` read-modify-write cycles are serialized via `withStorageLock()` in `apps/extension/src/shared/storage.ts`. Eager Harper warmup in `GET_CONTENT_STATE` is guarded by `typeof process === 'undefined'` so Node/Vitest never invokes browser-extension `fetch`.
- **Offscreen Lifecycle, Firefox Guard & Cold-Start Retry:** All neural pipeline loads and inference calls run through a single FIFO queue (`opQueue`), call `await prev.dispose()` before model switches (preventing GPU VRAM leaks), cache per-sentence outputs in a 128-entry LRU cache (capped at 15 dirty sentences/call), and auto-close via `chrome.offscreen.closeDocument()` after 4 minutes of inactivity. `callOffscreen()` retries up to 4 times during cold offscreen boot. `ensureOffscreenDocument()` guards `chrome.offscreen?.createDocument` (`#44`) so Firefox MV3 returns a clean user-facing error instead of `TypeError`.
- **ONNX WebGPU INT8 T5 Workaround (`ecbdfd0`):** Quantized `q8` T5 merged decoders (`CoEdIT Small`, `T5-Base`, `Grammar Synthesis`) collapse into token repetition loops (`"this this this..."`) on Windows Dawn/D3D12 WebGPU EP. `offscreen/index.ts` pins `q8` T5 models to `device: 'wasm'` with `num_beams: 1`, `repetition_penalty: 1.15`, `no_repeat_ngram_size: 3`, mandatory warmup self-test, and `isDegenerateNeuralOutput()` rejection. Modern causal SLMs (`SmolLM2-360M`, `Qwen2.5-0.5B`) use WebGPU `q4f16` with automatic WASM `q4` fallback + self-test.
- **SW Rehydration:** Cached model IDs persist in `chrome.storage.local` and live status persists in `chrome.storage.session` (plus direct `OFFSCREEN_GET_STATUS` queries when alive), so MV3 Service Worker eviction does not disable `Auto Context AI`.
- **Stale-Span Protection:** `applySingleSuggestion()` and `computeBulkFix()` verify `text.slice(span.start, span.end) === issue.problemText`; `content/index.ts` clears `activeIssues` immediately on `input` and aborts async AI responses if `activeEditor` or its text changed mid-flight.
