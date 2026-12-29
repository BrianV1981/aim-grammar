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
            <div style="padding:12px;display:flex;gap:8px;align-items:center;">
              <input id="zip" name="zip" type="text" placeholder="ZIP" style="width:80px;font-size:14px;" />
              <textarea id="t" rows="3" style="width:90%;font-size:15px;"></textarea>
            </div>
            </body></html>"""
        )

    def log_message(self, *args):
        pass


def wait_for_eval(page, js_expr, predicate, description, timeout_ms=10000, step_ms=120):
    elapsed = 0
    last_val = None
    while elapsed <= timeout_ms:
        last_val = page.evaluate(js_expr)
        if predicate(last_val):
            return last_val
        page.wait_for_timeout(step_ms)
        elapsed += step_ms
    raise AssertionError(f"{description} (timed out after {timeout_ms}ms, last={last_val!r})")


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

                bar_text = wait_for_eval(
                    page,
                    "() => document.getElementById('aim-grammar-root')?.shadowRoot?.querySelector('.ag-bar')?.textContent || ''",
                    lambda t: "checking" not in t.lower() and "typo" in t.lower(),
                    "Expected typo badge after Harper WASM lint completed",
                    timeout_ms=10000,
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

                # 5. #61 Eyeball Quick-Hide Toggle + Restore Pip + Alt+Shift+H (zero state loss)
                ta.fill("")
                ta.click()
                ta.type("I shoudl verify eyeball hide toggle.")

                eye_visible = wait_for_eval(
                    page,
                    "() => { const r = document.getElementById('aim-grammar-root')?.shadowRoot; const bar = r?.querySelector('.ag-bar'); return Boolean(bar && bar.style.display !== 'none' && !(bar.textContent || '').toLowerCase().includes('checking') && r.querySelector('.ag-eye-btn')); }",
                    bool,
                    "Expected Eyeball hide button on visible .ag-bar",
                    timeout_ms=8000,
                )
                assert eye_visible, "Expected Eyeball hide button on .ag-bar"

                # Click Eyeball to collapse into corner restore pip
                page.evaluate(
                    "document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-eye-btn').dispatchEvent(new MouseEvent('mousedown', {bubbles:true}))"
                )
                page.wait_for_timeout(250)
                hidden_state = page.evaluate(
                    """() => {
                      const r = document.getElementById('aim-grammar-root').shadowRoot;
                      return {
                        barDisplay: r.querySelector('.ag-bar').style.display,
                        pipDisplay: r.querySelector('.ag-restore-pip').style.display,
                        underlines: r.querySelectorAll('.ag-underline').length,
                      };
                    }"""
                )
                assert hidden_state["barDisplay"] == "none", f"Bar did not hide: {hidden_state}"
                assert hidden_state["pipDisplay"] == "inline-flex", f"Restore pip missing: {hidden_state}"
                assert hidden_state["underlines"] == 0, f"Underlines not cleared when hidden: {hidden_state}"

                # Click corner restore pip -> underlines & bar come back with zero state loss
                page.evaluate(
                    "document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-restore-pip').dispatchEvent(new MouseEvent('mousedown', {bubbles:true}))"
                )
                restored_state = wait_for_eval(
                    page,
                    """() => {
                      const r = document.getElementById('aim-grammar-root').shadowRoot;
                      return {
                        barDisplay: r.querySelector('.ag-bar').style.display,
                        pipDisplay: r.querySelector('.ag-restore-pip').style.display,
                        underlines: r.querySelectorAll('.ag-underline').length,
                      };
                    }""",
                    lambda s: s["barDisplay"] == "flex" and s["pipDisplay"] == "none" and s["underlines"] >= 1,
                    "Expected bar and underlines to restore from corner pip",
                    timeout_ms=6000,
                )
                assert restored_state["barDisplay"] == "flex", f"Bar did not restore: {restored_state}"
                assert restored_state["pipDisplay"] == "none", f"Restore pip still shown: {restored_state}"
                assert restored_state["underlines"] >= 1, f"Underlines lost on restore: {restored_state}"
                assert ta.input_value() == "I shoudl verify eyeball hide toggle.", "Editor text mutated during hide/restore"

                # Alt+Shift+H toggles hide and restore cleanly
                page.keyboard.press("Alt+Shift+H")
                page.wait_for_timeout(200)
                assert page.evaluate(
                    "document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-restore-pip').style.display"
                ) == "inline-flex", "Alt+Shift+H did not hide overlay"
                page.keyboard.press("Alt+Shift+H")
                page.wait_for_timeout(250)
                assert page.evaluate(
                    "document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-bar').style.display"
                ) == "flex", "Second Alt+Shift+H did not restore overlay"

                # 6. #61 Stealth Density, Scale, Idle Opacity & Quiet Mode live sync from Dashboard
                dash.select_option("#appearance-hud-density", "stealth")
                dash.evaluate(
                    """() => {
                      const s = document.getElementById('appearance-hud-scale');
                      s.value = '80';
                      s.dispatchEvent(new Event('change', { bubbles: true }));
                      const o = document.getElementById('appearance-hud-opacity');
                      o.value = '35';
                      o.dispatchEvent(new Event('change', { bubbles: true }));
                    }"""
                )
                dash.locator("#appearance-quiet-mode").evaluate(
                    "el => { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); }"
                )
                dash.wait_for_timeout(500)

                stealth_attrs = page.evaluate(
                    """() => {
                      const b = document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-bar');
                      return {
                        density: b.getAttribute('data-density'),
                        transparent: b.getAttribute('data-transparent-bg'),
                        quietDot: b.getAttribute('data-quiet-dot'),
                        scale: b.style.getPropertyValue('--ag-bar-scale'),
                        opacity: b.style.getPropertyValue('--ag-bar-idle-opacity'),
                      };
                    }"""
                )
                assert stealth_attrs["density"] == "stealth", f"Stealth sync failed: {stealth_attrs}"
                assert stealth_attrs["transparent"] == "true", f"Transparent bg sync failed: {stealth_attrs}"
                assert stealth_attrs["quietDot"] == "true", f"Quiet dot sync failed: {stealth_attrs}"
                assert stealth_attrs["scale"] == "0.8", f"Scale sync failed: {stealth_attrs}"
                assert stealth_attrs["opacity"] == "0.35", f"Opacity sync failed: {stealth_attrs}"

                # Quiet mode auto-hides bar when text is clean
                ta.fill("This sentence is completely clean.")
                quiet_clean_display = wait_for_eval(
                    page,
                    "() => document.getElementById('aim-grammar-root')?.shadowRoot?.querySelector('.ag-bar')?.style.display || ''",
                    lambda d: d == "none",
                    "Quiet mode did not hide clean bar",
                    timeout_ms=6000,
                )
                assert quiet_clean_display == "none", f"Quiet mode did not hide clean bar: {quiet_clean_display}"

                # 7. #61 Smart Compact-Form Auto-Skip stays dormant on 80px ZIP input until Alt+Shift+H summons it
                dash.locator("#appearance-quiet-mode").evaluate(
                    "el => { el.checked = false; el.dispatchEvent(new Event('change', { bubbles: true })); }"
                )
                dash.wait_for_timeout(300)
                zip_input = page.locator("#zip")
                zip_input.click()
                zip_input.fill("shoudl")
                page.wait_for_timeout(600)
                skipped_bar = page.evaluate(
                    "document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-bar').style.display"
                )
                assert skipped_bar == "none", f"Expected compact ZIP field to stay dormant, got: {skipped_bar}"
                # Press Alt+Shift+H to explicitly summon AIM Grammar on the compact input
                page.keyboard.press("Alt+Shift+H")
                summoned_bar = wait_for_eval(
                    page,
                    "() => document.getElementById('aim-grammar-root')?.shadowRoot?.querySelector('.ag-bar')?.style.display || ''",
                    lambda d: d == "flex",
                    "Alt+Shift+H failed to summon on compact input",
                    timeout_ms=6000,
                )
                assert summoned_bar == "flex", f"Alt+Shift+H failed to summon on compact input: {summoned_bar}"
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
