# AIM Grammar — System-Wide Desktop Hotkey HUD (`apps/desktop`)

Native **Tauri v2** system-tray binary bringing AIM Grammar's offline Harper WASM + 29 deterministic context rules + Anti-AI-Slop Shield + Tone Radar + optional local loopback Ollama polish to **any native desktop application** (Slack, Discord, Microsoft Word, Outlook, Apple Notes, Terminal, IDEs) with **`0 B` WAN egress**.

## Key Capabilities
- **Global Hotkey (`Alt+Shift+G`):** Captures current clipboard text while snapshotting your prior clipboard (`aim-grammar-hud-core::ClipboardSession`), opens the frameless always-on-top HUD, and lets you fix & restore cleanly.
- **Native System Tray:** Runs unobtrusively in the OS tray with left-click toggle, `Capture & Check Clipboard`, and close-to-tray behavior.
- **Eager Boot Pre-Warm & `<25ms` Warm Local Analysis:** Compiles and JIT-warms Harper WASM (`dist/app.js`) silently while hidden in the tray (`~1.0s` background boot), delivering **`~60 ms` first `Alt+Shift+G` capture** and **`~19 ms` warm** local analysis with incremental paragraph caching, red/green word-level diff preview, non-destructive `Undo` (`Ctrl+Z`), and all 6 AIM-Connect V4 themes.
- **Strict `0 B` WAN Firewall:** Enforced at three layers — Tauri CSP (`connect-src http://127.0.0.1:* http://localhost:*`), Rust `is_loopback_endpoint()`, and TypeScript `isDesktopEndpointAllowed()`.

## Local Development & Compilation
```bash
# Build @aim-grammar/core and the self-contained Desktop HUD UI + icons
npm --workspace @aim-grammar/core run build
npm --workspace aim-grammar-desktop run build

# Run pure-Rust clipboard & egress firewall unit tests (no GUI headers required)
cargo test --manifest-path apps/desktop/src-tauri/hud-core/Cargo.toml

# Run live Chromium HUD UI E2E verification (0 B WAN audit)
python3 apps/desktop/scripts/e2e-hud.py

# Compile native OS installer (.deb / .msi / .exe / .dmg)
cd apps/desktop && npx @tauri-apps/cli@2 build
```

> **Linux prerequisite:** Compiling the full Tauri WebKit binary on Ubuntu/Debian requires:
> `sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libxdo-dev libssl-dev`
> Multi-OS native installers (`.deb`, `.msi`, `.exe`, `.dmg`) are built automatically via `.github/workflows/desktop.yml`.
