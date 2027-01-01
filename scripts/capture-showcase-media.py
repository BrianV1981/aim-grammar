#!/usr/bin/env python3
"""
Captures fresh live @2x screenshots and an animated walkthrough GIF of AIM Grammar
for README.md & documentation using real Chromium + the built MV3 extension,
the standalone Interactive Playground, and the Desktop Hotkey HUD UI.
"""
from __future__ import annotations

import functools
import http.server
import io
import os
import socketserver
import tempfile
import threading
import time
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parents[1]
EXT_DIST = REPO_ROOT / "apps" / "extension" / "dist"
DESKTOP_DIST = REPO_ROOT / "apps" / "desktop" / "dist"
DEMO_DIR = REPO_ROOT / "docs" / "demo"
OUT_DIR = REPO_ROOT / "docs" / "assets"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:
        pass


class QuietThreadingServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def start_static_server(directory: Path) -> tuple[socketserver.ThreadingTCPServer, int]:
    handler = functools.partial(QuietHandler, directory=str(directory))
    server = QuietThreadingServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, port


def get_extension_id(context) -> str:
    sws = context.service_workers
    if not sws:
        sw = context.wait_for_event("serviceworker", timeout=15000)
        sws = [sw]
    for sw in sws:
        if sw.url.startswith("chrome-extension://"):
            return sw.url.split("/")[2]
    raise RuntimeError("Could not resolve MV3 extension service worker ID")


def capture_gif_frames(browser, demo_url: str, out_gif: Path) -> None:
    page = browser.new_page(viewport={"width": 1160, "height": 720}, device_scale_factor=1)
    page.goto(demo_url, wait_until="networkidle")
    page.wait_for_timeout(300)

    frames: list[Image.Image] = []
    durations: list[int] = []

    def snap(ms: int) -> None:
        png_bytes = page.screenshot(type="png")
        img = Image.open(io.BytesIO(png_bytes)).convert("RGB")
        frames.append(img.quantize(colors=128, method=Image.Quantize.MEDIANCUT))
        durations.append(ms)

    # 1. Messy Typing with open Fast Mode popover
    snap(1600)

    # 2. Switch to Tutor Mode to expand grammar lesson
    page.click("#btn-mode")
    page.wait_for_timeout(200)
    snap(1700)

    # 3. Click Fix Safe -> Red/Green Undo Diff Receipt + Cadence boost
    page.click("#btn-fix-safe")
    page.wait_for_timeout(250)
    snap(1900)

    # 4. Eyeball Quick-Hide -> Clean distraction-free mode + corner restore pip
    page.click("#btn-eyeball")
    page.wait_for_timeout(250)
    snap(1500)

    # 5. Restore pill + Code & CLI Masking scenario
    page.click("#restore-pip")
    page.wait_for_timeout(150)
    page.click('button:has-text("Code & CLI Masking")')
    page.wait_for_timeout(200)
    page.locator(".tok").first.click()
    page.wait_for_timeout(200)
    snap(1800)

    # 6. Anti-AI-Slop & Cadence before -> after
    page.click('button:has-text("Anti-AI-Slop & Cadence")')
    page.wait_for_timeout(200)
    snap(1500)
    page.click("#btn-fix-safe")
    page.wait_for_timeout(250)
    snap(1800)

    # 7. Exam-Safe Lock + Live SHA-256 Receipt
    page.click('button:has-text("Exam-Safe Lock + Receipt")')
    page.wait_for_timeout(200)
    page.click("#btn-fix-safe")
    page.wait_for_timeout(250)
    snap(1900)

    # 8. Spanish Pack + Cyber Amethyst theme
    page.locator("#theme-bar .theme-dot").nth(4).click()
    page.click('button:has-text("Spanish Pack (ES)")')
    page.wait_for_timeout(200)
    snap(1400)
    page.click("#btn-fix-safe")
    page.wait_for_timeout(250)
    snap(1900)

    frames[0].save(
        out_gif,
        save_all=True,
        append_images=frames[1:],
        duration=durations,
        loop=0,
        optimize=True,
    )
    page.close()


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    demo_srv, demo_port = start_static_server(DEMO_DIR)
    desktop_srv, desktop_port = start_static_server(DESKTOP_DIST)
    demo_url = f"http://127.0.0.1:{demo_port}/index.html"
    desktop_url = f"http://127.0.0.1:{desktop_port}/index.html"

    try:
        with sync_playwright() as p:
            # 1. Interactive Playground @2x screenshot + Animated GIF
            browser = p.chromium.launch(headless=True)
            page = browser.new_page(viewport={"width": 1240, "height": 780}, device_scale_factor=2)
            page.goto(demo_url, wait_until="networkidle")
            page.click("#btn-mode")
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT_DIR / "01-interactive-playground.png"))
            page.close()

            capture_gif_frames(browser, demo_url, OUT_DIR / "aim-grammar-demo.gif")

            # 2. Desktop Hotkey HUD @2x screenshot (real offline Harper WASM, warm pass)
            hud_page = browser.new_page(viewport={"width": 860, "height": 340}, device_scale_factor=2)
            hud_page.goto(desktop_url, wait_until="networkidle")
            hud_page.wait_for_function(
                "() => document.body.innerText.includes('Harper WASM') || document.body.innerText.includes('Ready') || document.querySelector('textarea') !== null",
                timeout=20000,
            )
            textarea = hud_page.locator("textarea").first
            textarea.fill("Warmup pass for Harper WASM.")
            hud_page.wait_for_timeout(1200)
            textarea.fill(
                "Hi team, we received zero comp;laints after launch! Thankyou — we should of shipped `kubectl --dry-run=client` sooner. Every developer loves fast tools. Short sentences add punch."
            )
            hud_page.wait_for_timeout(700)
            hud_page.screenshot(path=str(OUT_DIR / "05-desktop-hotkey-hud.png"))
            hud_page.close()
            browser.close()

            # 3. Live Chromium MV3 Extension Cockpit Screenshots (User Guide, Exam-Safe, Cartridges+i18n)
            with tempfile.TemporaryDirectory() as user_data_dir:
                ctx = p.chromium.launch_persistent_context(
                    user_data_dir,
                    headless=False,
                    viewport={"width": 1280, "height": 840},
                    device_scale_factor=2,
                    args=[
                        "--headless=new",
                        f"--disable-extensions-except={EXT_DIST}",
                        f"--load-extension={EXT_DIST}",
                        "--no-sandbox",
                    ],
                )
                try:
                    ext_id = get_extension_id(ctx)
                    dash = ctx.new_page()
                    dash.goto(f"chrome-extension://{ext_id}/dashboard.html#guide", wait_until="networkidle")
                    dash.wait_for_timeout(500)
                    # Click one underlined token in the in-app User Guide sandbox to show live tip
                    tok = dash.locator("#guide-sandbox-text .guide-tok-err").first
                    if tok.count() > 0:
                        tok.click()
                        dash.wait_for_timeout(200)
                    dash.screenshot(path=str(OUT_DIR / "02-cockpit-user-guide.png"))

                    # Exam-Safe Lock & Privacy Firewall tab
                    dash.click('button.settings-rail-btn[data-tab="ai"]')
                    dash.wait_for_timeout(850)
                    exam_card = dash.locator('[data-setting-card="examSafe"]')
                    if exam_card.count() > 0:
                        exam_card.scroll_into_view_if_needed()
                        dash.wait_for_timeout(250)
                    dash.screenshot(path=str(OUT_DIR / "03-cockpit-exam-safe.png"))

                    # Curated Style Cartridges & Multilingual Packs tab
                    dash.click('button.settings-rail-btn[data-tab="prefs"]')
                    dash.wait_for_timeout(850)
                    ml_card = dash.locator('[data-setting-card="multilingualPacks"]')
                    if ml_card.count() > 0:
                        ml_card.scroll_into_view_if_needed()
                        dash.wait_for_timeout(250)
                    dash.screenshot(path=str(OUT_DIR / "04-cockpit-cartridges-i18n.png"))

                    # 6. Appearance & Themes + Live Floating HUD Preview
                    dash.click('button.settings-rail-btn[data-tab="appearance"]')
                    dash.wait_for_timeout(900)
                    dash.screenshot(path=str(OUT_DIR / "07-cockpit-appearance-themes.png"))

                    # 7. Data Sovereignty & Voluntary Zero-PII Typo Sharing + Personal Typo Memory
                    # Use the real UI Teach form to seed 4 clean lowercase demo typo pairs so both cards render live
                    dash.click('button.settings-rail-btn[data-tab="prefs"]')
                    dash.wait_for_timeout(850)
                    for typo_from, typo_to in [("shoudl", "should"), ("teh", "the"), ("recieve", "receive"), ("alot", "a lot")]:
                        dash.fill("#input-typo-from", typo_from)
                        dash.fill("#input-typo-to", typo_to)
                        dash.click("#btn-add-typo-fix")
                        dash.wait_for_timeout(180)
                    sov_card = dash.locator('[data-setting-card="anonymousContrib"]')
                    if sov_card.count() > 0:
                        sov_card.scroll_into_view_if_needed()
                        dash.wait_for_timeout(300)
                    dash.screenshot(path=str(OUT_DIR / "08-cockpit-sovereignty-macros.png"))

                    # 8. Live Promotional Shot: Serve over 127.0.0.1 HTTP so MV3 content script attaches live!
                    promo_dir = Path(user_data_dir) / "promo_site"
                    promo_dir.mkdir(exist_ok=True)
                    (promo_dir / "promo.html").write_text(
                        """<!doctype html><html><head><meta charset="utf-8" /><style>
                        body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
                               background: radial-gradient(circle at 20% 20%, #091c15 0%, #050709 65%); font-family: system-ui, -apple-system, sans-serif; color: #f3f4f6; }
                        .card { width: 720px; background: #0b0f13; border: 1px solid rgba(0,255,163,0.28); border-radius: 16px;
                                padding: 22px 24px 16px; box-shadow: 0 24px 60px rgba(0,0,0,0.65); }
                        .hdr { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
                        .hdr strong { font-size: 13px; letter-spacing: 0.08em; color: #00ffa3; font-family: ui-monospace, monospace; }
                        .hdr span { font-size: 11px; color: #94a3b8; font-family: ui-monospace, monospace; }
                        textarea { width: 100%; box-sizing: border-box; min-height: 158px; background: #06090c; color: #f8fafc;
                                   border: 1px solid rgba(255,255,255,0.12); border-radius: 12px; padding: 16px; font-size: 16px;
                                   line-height: 1.65; resize: none; outline: none; font-family: system-ui, -apple-system, sans-serif; }
                        .toolbar { display: flex; align-items: center; justify-content: space-between; margin-top: 12px; padding-top: 10px;
                                   border-top: 1px solid rgba(255,255,255,0.08); color: #94a3b8; font-size: 11px; font-family: ui-monospace, monospace; }
                        .icons { display: flex; gap: 14px; }
                        .send { background: #00ffa3; color: #030705; font-weight: 700; border: none; border-radius: 999px;
                                padding: 7px 18px; font-size: 13px; }
                        </style></head><body>
                        <div class="card">
                          <div class="hdr"><strong>AIM GRAMMAR · LIVE COMPOSER DEMO</strong><span>0 B EXTERNAL · LOCAL WASM</span></div>
                          <textarea id="promo-ta"></textarea>
                          <div class="toolbar"><div class="icons"><span>EMOJI</span><span>ATTACH</span><span>GIF</span><span>CODE</span></div><button class="send">Post</button></div>
                        </div></body></html>""",
                        encoding="utf-8",
                    )
                    promo_srv, promo_port = start_static_server(promo_dir)
                    try:
                        promo_page = ctx.new_page()
                        promo_page.set_viewport_size({"width": 1160, "height": 700})
                        promo_page.goto(f"http://127.0.0.1:{promo_port}/promo.html", wait_until="networkidle")
                        promo_page.wait_for_timeout(400)
                        promo_ta = promo_page.locator("#promo-ta")
                        promo_ta.click()
                        promo_ta.type("He has the data on paper, it';s true.\nWe shoudl ship this update sooner then expected.\nZero keylogging, zero cloud accounts.")
                        promo_page.wait_for_function(
                            "() => (document.getElementById('aim-grammar-root')?.shadowRoot?.querySelectorAll('.ag-underline').length || 0) >= 2",
                            timeout=12000,
                        )
                        promo_page.wait_for_timeout(300)
                        # Open first underline popover ("it';s" -> "it's") alongside the inside-bottom-right capsule
                        promo_page.evaluate(
                            """() => {
                              const r = document.getElementById('aim-grammar-root')?.shadowRoot;
                              const mark = r?.querySelector('.ag-underline');
                              if (mark) mark.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
                            }"""
                        )
                        promo_page.wait_for_timeout(350)
                        promo_page.screenshot(path=str(OUT_DIR / "06-live-compact-capsule.png"))
                        promo_page.close()
                    finally:
                        promo_srv.shutdown()
                    dash.close()
                finally:
                    ctx.close()
    finally:
        demo_srv.shutdown()
        desktop_srv.shutdown()

    for f in sorted(OUT_DIR.iterdir()):
        size_kb = f.stat().st_size / 1024
        print(f"[showcase] Captured {f.name} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
