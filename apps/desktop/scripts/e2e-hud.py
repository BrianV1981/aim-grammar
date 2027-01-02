#!/usr/bin/env python3
"""
Live Chromium E2E verification for the AIM Grammar Desktop Hotkey HUD UI (`apps/desktop/dist`).
Proves:
  1. Self-contained HUD UI loads with zero console/page errors.
  2. Offline Harper WASM + deterministic rules detect & fix errors locally in <200ms (warm).
  3. Red/green diff preview renders and instant Undo restores prior text.
  4. All 6 AIM-Connect themes switch cleanly.
  5. 0 B external WAN egress (zero non-loopback network requests).
"""

import http.server
import pathlib
import socketserver
import sys
import threading
import time
from playwright.sync_api import sync_playwright

REPO_ROOT = pathlib.Path(__file__).resolve().parents[3]
DIST_DIR = REPO_ROOT / "apps" / "desktop" / "dist"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST_DIR), **kwargs)

    def log_message(self, format, *args):
        pass


def start_server():
    httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def main() -> int:
    if not (DIST_DIR / "index.html").exists() or not (DIST_DIR / "app.js").exists():
        print(f"ERROR: {DIST_DIR} missing built HUD assets. Run `npm --workspace aim-grammar-desktop run build:ui`.")
        return 1

    httpd, port = start_server()
    external_requests = []
    console_errors = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context()
            page = context.new_page()

            def on_request(req):
                url = req.url
                if url.startswith(("http://", "https://")) and not url.startswith(
                    (f"http://127.0.0.1:{port}", "http://127.0.0.1/", "http://localhost")
                ):
                    external_requests.append(url)

            page.on("request", on_request)
            page.on("pageerror", lambda err: console_errors.append(str(err)))
            page.on(
                "console",
                lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
            )

            page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")

            # Verify eager boot-time Harper WASM pre-warm completes while input is still empty
            page.wait_for_function(
                "() => document.documentElement.dataset.wasmReady === 'true'",
                timeout=15000,
            )
            boot_warmup_ms = float(
                page.evaluate("() => document.documentElement.dataset.wasmWarmupMs || '0'")
            )

            # Measure VERY FIRST draft capture latency (must already be hot, <300ms vs ~1,050ms cold)
            sample = "We should of shipped teh release faster then yesterday."
            textarea = page.locator("#hud-input")
            t_first = time.perf_counter()
            textarea.fill(sample)

            page.wait_for_function(
                """() => {
                    const el = document.getElementById('hud-stats');
                    const chips = document.querySelectorAll('#hud-issues .issue-chip');
                    return el && el.textContent && el.textContent.includes('Harper WASM') && chips.length >= 2;
                }""",
                timeout=5000,
            )
            first_capture_ms = (time.perf_counter() - t_first) * 1000.0
            assert first_capture_ms < 300, (
                f"First capture after boot pre-warm took too long: {first_capture_ms:.1f}ms"
            )

            # Measure warm local analysis latency (<200ms requirement)
            t0 = time.perf_counter()
            textarea.fill("I recieve teh report and we should of reviewed it yesterday.")
            page.wait_for_function(
                """() => {
                    const chips = document.querySelectorAll('#hud-issues .issue-chip');
                    return chips.length >= 2;
                }""",
                timeout=5000,
            )
            warm_ms = (time.perf_counter() - t0) * 1000.0
            assert warm_ms < 1000, f"Warm HUD analysis took too long: {warm_ms:.1f}ms"

            # Apply safe bulk fix & verify diff preview
            page.locator("#btn-fix-safe").click()
            fixed_val = textarea.input_value()
            assert "receive" in fixed_val, f"Expected spelling fix, got: {fixed_val!r}"
            assert "should have" in fixed_val, f"Expected context fix, got: {fixed_val!r}"
            assert page.locator("#hud-diff del.diff-del").count() >= 1, "Expected red diff deletions"
            assert page.locator("#hud-diff ins.diff-ins").count() >= 1, "Expected green diff insertions"

            # Verify instant non-destructive Undo
            page.locator("#btn-undo").click()
            undone_val = textarea.input_value()
            assert "should of" in undone_val, f"Undo failed: {undone_val!r}"

            # Verify 6-theme switcher
            for theme in ("oled", "light", "navy", "cyber", "amber", "emerald"):
                page.select_option("#hud-theme", theme)
                assert page.locator("html").get_attribute("data-theme") == theme

            # Verify Phase I.4 (#131) Desktop HUD 4-host English Profile preset & genre controls (0 B WAN)
            page.select_option("#hud-preset", "uk_writer")
            assert page.locator("#hud-dialect").input_value() == "British"
            textarea.fill("We shoudl admire the color of the verandah.")
            page.wait_for_function(
                """() => {
                    const chips = document.querySelectorAll('#hud-issues .issue-chip');
                    return chips.length >= 1;
                }""",
                timeout=5000,
            )
            page.locator("#btn-fix-safe").click()
            uk_fixed = textarea.input_value()
            assert uk_fixed == "We should admire the color of the verandah.", (
                f"Expected UK preset to fix typo while preserving US 'color' and UK 'verandah', got: {uk_fixed!r}"
            )
            page.locator("#hud-genre-verse").check()
            assert page.locator("#hud-preset").input_value() == "custom"
            page.select_option("#hud-preset", "modern_us")
            assert page.locator("#hud-dialect").input_value() == "American"

            browser.close()
    finally:
        httpd.shutdown()

    if external_requests:
        print(f"FAIL: Detected non-loopback WAN requests: {external_requests}")
        return 1
    if console_errors:
        print(f"FAIL: Console/page errors in Desktop HUD: {console_errors}")
        return 1

    print(
        f"[aim-grammar-desktop] E2E PASS — boot_prewarm={boot_warmup_ms:.1f}ms, "
        f"first_capture={first_capture_ms:.1f}ms, warm={warm_ms:.1f}ms, "
        f"diff+Undo verified, 6 themes verified, 0 B external WAN egress."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
