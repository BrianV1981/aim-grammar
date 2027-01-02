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
            b"""<!doctype html><html><body style="margin:0;height:100vh;display:flex;flex-direction:column;justify-content:flex-end;background:#111;color:#eee;">
            <p id="classic-prose" style="padding:16px;font-size:16px;">Forsooth, methinks the apothecary tarried betimes near the wainscot.</p>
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

                # 0. #98 Codified Extension Details 'Extension options' link opens dashboard.html
                details_page = ctx.new_page()
                details_page.goto(f"chrome://extensions/?id={ext_id}")
                details_page.wait_for_timeout(500)
                with ctx.expect_page(timeout=8000) as opt_page_info:
                    opt_clicked = details_page.evaluate(
                        """() => {
                          function findRow(root) {
                            const direct = root.querySelector('#extensionsOptions');
                            if (direct) return direct;
                            for (const el of root.querySelectorAll('*')) {
                              if (el.shadowRoot) {
                                const hit = findRow(el.shadowRoot);
                                if (hit) return hit;
                              }
                            }
                            return null;
                          }
                          const row = findRow(document);
                          if (!row || row.hidden) return false;
                          row.click();
                          return true;
                        }"""
                    )
                assert opt_clicked, "chrome://extensions Details page missing visible 'Extension options' link"
                opt_page = opt_page_info.value
                opt_page.wait_for_load_state("domcontentloaded")
                assert f"chrome-extension://{ext_id}/dashboard.html" in opt_page.url, (
                    f"Extension options opened wrong URL: {opt_page.url}"
                )
                opt_page.close()
                details_page.close()

                # 1. Dashboard loads cleanly with 0 errors + all 6 themes + privacy firewall 0 B
                dash = ctx.new_page()
                dash_errors = []
                dash.on("pageerror", lambda e: dash_errors.append(str(e)))
                dash.goto(f"chrome-extension://{ext_id}/dashboard.html#appearance")
                dash.wait_for_timeout(700)
                assert dash.locator("#theme-swatch-grid .theme-option-card").count() == 6
                assert "0 B" in (dash.locator("#rail-privacy-badge").text_content() or "")
                assert not dash_errors, f"Dashboard errors: {dash_errors}"

                # 1b. #98 Dashboard Live Preview zero-shift hover & Quiet Mode isolation in Compact Capsule
                dash.locator("#appearance-quiet-mode").evaluate(
                    "el => { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); }"
                )
                dash.wait_for_timeout(200)
                prev_before = dash.evaluate(
                    """() => {
                      const b = document.getElementById('live-preview-bar');
                      const badge = b.querySelector('.preview-count-badge').getBoundingClientRect();
                      const spark = b.querySelector('.preview-icon-circle.spark').getBoundingClientRect();
                      const drag = b.querySelector('.preview-drag-handle').getBoundingClientRect();
                      return {
                        badge: { left: badge.left, top: badge.top, width: badge.width, height: badge.height },
                        spark: { left: spark.left, top: spark.top },
                        drag: { left: drag.left, top: drag.top },
                      };
                    }"""
                )
                dash.mouse.move(
                    prev_before["badge"]["left"] + prev_before["badge"]["width"] / 2,
                    prev_before["badge"]["top"] + prev_before["badge"]["height"] / 2,
                )
                dash.wait_for_timeout(200)
                prev_after = dash.evaluate(
                    """() => {
                      const b = document.getElementById('live-preview-bar');
                      const badge = b.querySelector('.preview-count-badge').getBoundingClientRect();
                      const spark = b.querySelector('.preview-icon-circle.spark').getBoundingClientRect();
                      const drag = b.querySelector('.preview-drag-handle').getBoundingClientRect();
                      const visibleStd = Array.from(b.querySelectorAll('.preview-std-ctrl')).filter(
                        el => getComputedStyle(el).display !== 'none'
                      ).length;
                      const visibleEye = Array.from(b.querySelectorAll('.preview-eye-btn')).filter(
                        el => getComputedStyle(el).display !== 'none'
                      ).length;
                      return {
                        badge: { left: badge.left, top: badge.top },
                        spark: { left: spark.left, top: spark.top },
                        drag: { left: drag.left, top: drag.top },
                        visibleStd,
                        visibleEye,
                      };
                    }"""
                )
                for key in ("badge", "spark", "drag"):
                    assert abs(prev_after[key]["left"] - prev_before[key]["left"]) <= 0.5, (
                        f"Preview {key} shifted X on hover: before={prev_before[key]} after={prev_after[key]}"
                    )
                    assert abs(prev_after[key]["top"] - prev_before[key]["top"]) <= 0.5, (
                        f"Preview {key} shifted Y on hover: before={prev_before[key]} after={prev_after[key]}"
                    )
                assert prev_after["visibleStd"] == 0, f"Quiet Mode leaked std controls into Compact Capsule preview: {prev_after}"
                assert prev_after["visibleEye"] == 1, f"Expected exactly 1 hover eye button in preview, got: {prev_after}"
                dash.locator("#appearance-quiet-mode").evaluate(
                    "el => { el.checked = false; el.dispatchEvent(new Event('change', { bubbles: true })); }"
                )
                dash.wait_for_timeout(200)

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

                # 2b. #98 Live in-page Compact Capsule zero-shift hover check (both quietMode=False and quietMode=True)
                for qmode in (False, True):
                    dash.locator("#appearance-quiet-mode").evaluate(
                        f"el => {{ el.checked = {'true' if qmode else 'false'}; el.dispatchEvent(new Event('change', {{ bubbles: true }})); }}"
                    )
                    page.wait_for_timeout(300)
                    page.mouse.move(4, 4)
                    page.wait_for_timeout(150)
                    inpage_before = page.evaluate(
                        """() => {
                          const r = document.getElementById('aim-grammar-root').shadowRoot;
                          const b = r.querySelector('.ag-bar');
                          const pill = b.querySelector('.ag-count-pill').getBoundingClientRect();
                          const spark = b.querySelector('.aim-spark').getBoundingClientRect();
                          const drag = b.querySelector('.ag-drag-handle').getBoundingClientRect();
                          return {
                            anchorSide: b.getAttribute('data-anchor-side'),
                            pill: { left: pill.left, top: pill.top, width: pill.width, height: pill.height },
                            spark: { left: spark.left, top: spark.top },
                            drag: { left: drag.left, top: drag.top },
                          };
                        }"""
                    )
                    assert inpage_before["anchorSide"] == "right", f"Expected right anchor: {inpage_before}"
                    page.mouse.move(
                        inpage_before["pill"]["left"] + inpage_before["pill"]["width"] / 2,
                        inpage_before["pill"]["top"] + inpage_before["pill"]["height"] / 2,
                    )
                    page.wait_for_timeout(200)
                    inpage_after = page.evaluate(
                        """() => {
                          const r = document.getElementById('aim-grammar-root').shadowRoot;
                          const b = r.querySelector('.ag-bar');
                          const pill = b.querySelector('.ag-count-pill').getBoundingClientRect();
                          const spark = b.querySelector('.aim-spark').getBoundingClientRect();
                          const drag = b.querySelector('.ag-drag-handle').getBoundingClientRect();
                          const visibleStd = Array.from(b.querySelectorAll('.ag-std-ctrl')).filter(
                            el => getComputedStyle(el).display !== 'none'
                          ).length;
                          const visibleHover = Array.from(b.querySelectorAll('.ag-hover-ctrl')).filter(
                            el => getComputedStyle(el).display !== 'none'
                          ).length;
                          return {
                            pill: { left: pill.left, top: pill.top },
                            spark: { left: spark.left, top: spark.top },
                            drag: { left: drag.left, top: drag.top },
                            visibleStd,
                            visibleHover,
                          };
                        }"""
                    )
                    for key in ("pill", "spark", "drag"):
                        assert abs(inpage_after[key]["left"] - inpage_before[key]["left"]) <= 0.5, (
                            f"In-page {key} (quiet={qmode}) shifted X on hover: before={inpage_before[key]} after={inpage_after[key]}"
                        )
                        assert abs(inpage_after[key]["top"] - inpage_before[key]["top"]) <= 0.5, (
                            f"In-page {key} (quiet={qmode}) shifted Y on hover: before={inpage_before[key]} after={inpage_after[key]}"
                        )
                    assert inpage_after["visibleStd"] == 0, f"Quiet Mode (quiet={qmode}) leaked std controls into capsule: {inpage_after}"
                    assert inpage_after["visibleHover"] == 2, f"Expected Power + Hide hover controls (2), got: {inpage_after}"
                dash.locator("#appearance-quiet-mode").evaluate(
                    "el => { el.checked = false; el.dispatchEvent(new Event('change', { bubbles: true })); }"
                )
                page.wait_for_timeout(200)

                # 2c. #115 Clicking a red underline pins the suggestion popover; clicking outside auto-closes it
                mark_clicked = page.evaluate(
                    """() => {
                      const r = document.getElementById('aim-grammar-root').shadowRoot;
                      const mark = r.querySelector('.ag-underline');
                      if (!mark) return false;
                      mark.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
                      return r.querySelector('.ag-popover')?.style.display === 'block';
                    }"""
                )
                assert mark_clicked, "Expected clicking red underline to open suggestion popover"
                still_open_inside = page.evaluate(
                    """() => {
                      const r = document.getElementById('aim-grammar-root').shadowRoot;
                      const pop = r.querySelector('.ag-popover');
                      pop.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
                      return pop.style.display === 'block';
                    }"""
                )
                assert still_open_inside, "Expected clicking inside suggestion popover to keep it open"
                page.mouse.click(5, 5)
                page.wait_for_timeout(150)
                closed_outside = page.evaluate(
                    "document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-popover')?.style.display === 'none'"
                )
                assert closed_outside, "Expected clicking outside suggestion popover to auto-close it (#115)"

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

                # 8. #133 Live CSS.highlights Read-Only Webpage Reading Companion + Gloss Card + Vocab Bank + Exam-Safe Lock
                prose_html_before = page.evaluate("document.getElementById('classic-prose').outerHTML")
                assert page.evaluate("CSS.highlights.has('aim-reading-companion')") is False, (
                    "Expected CSS.highlights('aim-reading-companion') off by default"
                )
                dash.evaluate(
                    """() => {
                      document.querySelector('[data-tab="prefs"]').click();
                      const d = document.getElementById('pref-reading-density');
                      d.value = 'many';
                      d.dispatchEvent(new Event('change', { bubbles: true }));
                      const h = document.getElementById('pref-reading-page-highlighter');
                      h.checked = true;
                      h.dispatchEvent(new Event('change', { bubbles: true }));
                    }"""
                )
                hl_size = wait_for_eval(
                    page,
                    "() => CSS.highlights.get('aim-reading-companion')?.size || 0",
                    lambda n: n >= 4,
                    "Expected live CSS.highlights('aim-reading-companion') ranges on classic-prose",
                    timeout_ms=8000,
                )
                assert hl_size >= 4, f"Expected >=4 historical highlights, got {hl_size}"
                assert page.evaluate("document.getElementById('classic-prose').outerHTML") == prose_html_before, (
                    "Reading Companion mutated host webpage DOM!"
                )

                # Click highlighted word 'Forsooth' -> opens Gloss Card -> Save to Vocabulary Bank
                forsooth_pt = page.evaluate(
                    """() => {
                      const p = document.getElementById('classic-prose');
                      const r = document.createRange();
                      r.setStart(p.firstChild, 0);
                      r.setEnd(p.firstChild, 8);
                      const b = r.getBoundingClientRect();
                      return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
                    }"""
                )
                page.mouse.click(forsooth_pt["x"], forsooth_pt["y"])
                gloss_text = wait_for_eval(
                    page,
                    "() => { const pops = document.getElementById('aim-grammar-root')?.shadowRoot?.querySelectorAll('.ag-popover') || []; return pops[1]?.style.display === 'block' ? (pops[1].textContent || '') : ''; }",
                    lambda t: "forsooth" in t.lower() and "save to vocabulary bank" in t.lower(),
                    "Expected Reading Companion Gloss Card on click",
                    timeout_ms=5000,
                )
                assert "companion" in gloss_text.lower(), f"Missing Companion badge in Gloss Card: {gloss_text}"
                page.evaluate(
                    """() => {
                      const pops = document.getElementById('aim-grammar-root').shadowRoot.querySelectorAll('.ag-popover');
                      const btn = Array.from(pops[1].querySelectorAll('button')).find(b => b.textContent.includes('Save to Vocabulary Bank'));
                      btn.click();
                    }"""
                )
                wait_for_eval(
                    page,
                    "() => { const pops = document.getElementById('aim-grammar-root')?.shadowRoot?.querySelectorAll('.ag-popover') || []; return pops[1]?.textContent || ''; }",
                    lambda t: "saved in vocab bank" in t.lower(),
                    "Expected Save to Vocabulary Bank confirmation",
                    timeout_ms=5000,
                )

                # Flipping Academic Exam-Safe Lock ON immediately clears CSS.highlights
                dash.evaluate(
                    """() => {
                      document.querySelector('[data-tab="ai"]').click();
                      const ex = document.getElementById('ai-exam-safe');
                      ex.checked = true;
                      ex.dispatchEvent(new Event('change', { bubbles: true }));
                    }"""
                )
                wait_for_eval(
                    page,
                    "() => CSS.highlights.has('aim-reading-companion')",
                    lambda has_hl: has_hl is False,
                    "Expected Exam-Safe Lock to clear CSS.highlights('aim-reading-companion')",
                    timeout_ms=5000,
                )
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
