#!/usr/bin/env python3
"""Automated live Chromium MV3 Playwright E2E smoke test for AIM Grammar."""
import http.server
import os
import sys
import tempfile
import threading
from playwright.sync_api import sync_playwright

EXT_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "dist"))


class TestPageHandler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        self.wfile.write(
            b"""<!doctype html><html><body style="margin:0;height:100vh;display:flex;flex-direction:column;justify-content:flex-end;background:#111;">
            <div style="padding:12px;"><textarea id="t" rows="3" style="width:90%;font-size:15px;"></textarea></div>
            </body></html>"""
        )

    def log_message(self, *args):
        pass


def main():
    srv = http.server.HTTPServer(("127.0.0.1", 0), TestPageHandler)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    try:
        with tempfile.TemporaryDirectory() as user_data:
            with sync_playwright() as p:
                ctx = p.chromium.launch_persistent_context(
                    user_data,
                    headless=False,
                    args=[
                        "--headless=new",
                        f"--disable-extensions-except={EXT_PATH}",
                        f"--load-extension={EXT_PATH}",
                    ],
                )
                sw = (
                    ctx.service_workers[0]
                    if ctx.service_workers
                    else ctx.wait_for_event("serviceworker", timeout=10000)
                )
                ext_id = sw.url.split("/")[2]

                # 1. Dashboard loads cleanly with 0 errors + all 6 themes + privacy firewall 0 B
                dash = ctx.new_page()
                dash_errors = []
                dash.on("pageerror", lambda e: dash_errors.append(str(e)))
                dash.goto(f"chrome-extension://{ext_id}/dashboard.html#appearance")
                dash.wait_for_timeout(700)
                assert dash.locator("#theme-swatch-grid .theme-option-card").count() == 6
                assert "0 B" in (dash.locator("#rail-privacy-badge").text_content() or "")
                assert not dash_errors, f"Dashboard errors: {dash_errors}"

                # 2. Content script: bottom-anchored pill + Harper typo fix + Undo
                page = ctx.new_page()
                page_errors = []
                page.on("pageerror", lambda e: page_errors.append(str(e)))
                page.goto(f"http://127.0.0.1:{port}/")
                page.wait_for_timeout(400)

                ta = page.locator("#t")
                ta.click()
                ta.type("I shoudl fix this big typo.")
                page.wait_for_timeout(1600)

                bar_text = page.evaluate(
                    "document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-bar').textContent"
                )
                assert "typo" in bar_text.lower(), f"Expected typo badge, got: {bar_text}"

                # Click 1-click Fix Typo button
                page.evaluate(
                    "document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-btn.spelling').dispatchEvent(new MouseEvent('mousedown', {bubbles:true}))"
                )
                page.wait_for_timeout(400)
                fixed_val = ta.input_value()
                assert "should" in fixed_val, f"Expected fixed 'should', got: {fixed_val}"

                # 3. Slash snippet /today expansion
                ta.fill("")
                ta.type("Date: /today")
                page.keyboard.press("Space")
                page.wait_for_timeout(200)
                snip_val = ta.input_value()
                assert "/today" not in snip_val and "-" in snip_val, f"Snippet did not expand: {snip_val}"

                # 4. Live cross-tab theme sync from Dashboard
                dash.locator('[data-theme-option="cyber"]').click()
                dash.wait_for_timeout(400)
                tab_theme = page.evaluate(
                    "document.getElementById('aim-grammar-root').getAttribute('data-theme')"
                )
                assert tab_theme == "cyber", f"Expected live cyber theme sync, got: {tab_theme}"
                assert not page_errors, f"Page errors: {page_errors}"

                with open(os.path.join(os.path.dirname(__file__), "..", "package.json"), "r", encoding="utf-8") as vf:
                    import json as _json
                    ext_ver = _json.load(vf).get("version", "unknown")
                print(f"[e2e-smoke] ALL ASSERTIONS PASSED (v{ext_ver} live Chromium E2E)")
                ctx.close()
    finally:
        srv.shutdown()


if __name__ == "__main__":
    main()
