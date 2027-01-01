#!/usr/bin/env python3
"""
Generates Chrome Web Store & Microsoft Edge Add-ons compliant 24-bit RGB (no alpha)
visual assets into `docs/store-assets/`:
  - 5x exact 1280x800 RGB PNG screenshots resized cleanly from `benchmarks/assets/01..05*.png`
  - 440x280 RGB PNG Small Promo Tile (AIM-Connect V4 Emerald Matrix design)
  - 1400x560 RGB PNG Marquee Promo Tile (AIM-Connect V4 Emerald Matrix design)
"""

import base64
import pathlib
from PIL import Image
from playwright.sync_api import sync_playwright

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC_ASSETS = REPO_ROOT / "benchmarks" / "assets"
SHOWCASE_ASSETS = REPO_ROOT / "docs" / "assets"
OUT_DIR = REPO_ROOT / "docs" / "store-assets"
ICON_PATH = (
    REPO_ROOT / "apps" / "extension" / "dist" / "assets" / "icon-128.png"
    if (REPO_ROOT / "apps" / "extension" / "dist" / "assets" / "icon-128.png").exists()
    else REPO_ROOT / "apps" / "desktop" / "src-tauri" / "icons" / "128x128.png"
)

SCREENSHOTS = [
    (SRC_ASSETS / "01-inline-code-masking.png", "01-inline-code-masking-1280x800.png"),
    (SRC_ASSETS / "02-bulk-fix-diff-receipt.png", "02-bulk-fix-diff-receipt-1280x800.png"),
    (SRC_ASSETS / "03-slang-decoder-lens.png", "03-slang-decoder-lens-1280x800.png"),
    (SRC_ASSETS / "04-micro-thesaurus-ai-slop.png", "04-micro-thesaurus-ai-slop-1280x800.png"),
    (SHOWCASE_ASSETS / "07-cockpit-appearance-themes.png", "05-cockpit-privacy-firewall-1280x800.png"),
]


def icon_data_uri() -> str:
    raw = ICON_PATH.read_bytes()
    return "data:image/png;base64," + base64.b64encode(raw).decode("ascii")


def small_promo_html(icon_uri: str) -> str:
    return f"""<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    width: 440px; height: 280px; overflow: hidden;
    background: radial-gradient(circle at 82% 18%, rgba(0, 255, 163, 0.20), transparent 56%),
                radial-gradient(circle at 12% 92%, rgba(16, 185, 129, 0.14), transparent 50%),
                #050a08;
    color: #f3f4f6;
    font-family: "DejaVu Sans", "Liberation Sans", -apple-system, BlinkMacSystemFont, sans-serif;
    position: relative;
    display: flex; flex-direction: column; justify-content: space-between;
    padding: 22px 24px 20px;
  }}
  .grid {{
    position: absolute; inset: 0;
    background-image:
      linear-gradient(rgba(0, 255, 163, 0.05) 1px, transparent 1px),
      linear-gradient(90deg, rgba(0, 255, 163, 0.05) 1px, transparent 1px);
    background-size: 28px 28px;
    pointer-events: none;
  }}
  .frame {{
    position: absolute; inset: 8px;
    border: 1px solid rgba(0, 255, 163, 0.24);
    border-radius: 12px;
    pointer-events: none;
  }}
  .top {{
    position: relative; z-index: 2;
    display: flex; align-items: center; gap: 12px;
  }}
  .icon {{
    width: 44px; height: 44px; border-radius: 10px;
    border: 1px solid rgba(0, 255, 163, 0.45);
    box-shadow: 0 0 18px rgba(0, 255, 163, 0.28);
  }}
  .brand {{
    font-family: "DejaVu Sans Mono", monospace;
    font-size: 21px; font-weight: 800; letter-spacing: 0.03em; color: #ffffff;
  }}
  .brand span {{ color: #00ffa3; }}
  .tag {{
    font-family: "DejaVu Sans Mono", monospace;
    font-size: 10px; color: #6ee7b7; letter-spacing: 0.08em; text-transform: uppercase;
    margin-top: 2px;
  }}
  .hero {{
    position: relative; z-index: 2;
    margin-top: 4px;
  }}
  h1 {{
    font-size: 23px; line-height: 1.18; font-weight: 800; color: #f8fafc;
    letter-spacing: -0.02em;
  }}
  h1 em {{
    font-style: normal; color: #00ffa3;
  }}
  p {{
    margin-top: 8px; font-size: 12.5px; line-height: 1.4; color: #9ca3af;
  }}
  .pills {{
    position: relative; z-index: 2;
    display: flex; gap: 7px; flex-wrap: nowrap;
  }}
  .pill {{
    font-family: "DejaVu Sans Mono", monospace;
    font-size: 10px; font-weight: 700;
    padding: 5px 8px; border-radius: 6px;
    background: rgba(0, 255, 163, 0.11);
    border: 1px solid rgba(0, 255, 163, 0.36);
    color: #6ee7b7;
    white-space: nowrap;
  }}
  .pill.solid {{
    background: #00ffa3; color: #04110b; border-color: #00ffa3;
  }}
</style>
</head>
<body>
  <div class="grid"></div>
  <div class="frame"></div>
  <div class="top">
    <img class="icon" src="{icon_uri}" alt="AIM Grammar" />
    <div>
      <div class="brand">AIM<span>GRAMMAR</span></div>
      <div class="tag">Local-First · Rust WASM · Apache-2.0</div>
    </div>
  </div>
  <div class="hero">
    <h1>Own your words.<br/><em>Zero cloud. Zero paywall.</em></h1>
    <p>1-click grammar fixes, code masking, Anti-AI-Slop Shield, and Grammar Tutor — 100% on-device.</p>
  </div>
  <div class="pills">
    <span class="pill solid">0 B WAN</span>
    <span class="pill">4.3ms LOCAL</span>
    <span class="pill">0% CODE CORRUPT</span>
    <span class="pill">$0 FOREVER</span>
  </div>
</body>
</html>"""


def marquee_promo_html(icon_uri: str) -> str:
    return f"""<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    width: 1400px; height: 560px; overflow: hidden;
    background: radial-gradient(circle at 76% 24%, rgba(0, 255, 163, 0.18), transparent 48%),
                radial-gradient(circle at 14% 88%, rgba(16, 185, 129, 0.14), transparent 45%),
                #050a08;
    color: #f3f4f6;
    font-family: "DejaVu Sans", "Liberation Sans", -apple-system, BlinkMacSystemFont, sans-serif;
    position: relative;
    display: flex; align-items: center; justify-content: space-between;
    padding: 46px 58px;
    gap: 44px;
  }}
  .grid {{
    position: absolute; inset: 0;
    background-image:
      linear-gradient(rgba(0, 255, 163, 0.045) 1px, transparent 1px),
      linear-gradient(90deg, rgba(0, 255, 163, 0.045) 1px, transparent 1px);
    background-size: 36px 36px;
    pointer-events: none;
  }}
  .frame {{
    position: absolute; inset: 14px;
    border: 1px solid rgba(0, 255, 163, 0.22);
    border-radius: 18px;
    pointer-events: none;
  }}
  .left {{
    position: relative; z-index: 2;
    width: 670px; display: flex; flex-direction: column; gap: 20px;
  }}
  .brand-row {{
    display: flex; align-items: center; gap: 16px;
  }}
  .icon {{
    width: 62px; height: 62px; border-radius: 14px;
    border: 1.5px solid rgba(0, 255, 163, 0.5);
    box-shadow: 0 0 28px rgba(0, 255, 163, 0.30);
  }}
  .brand {{
    font-family: "DejaVu Sans Mono", monospace;
    font-size: 30px; font-weight: 800; letter-spacing: 0.03em; color: #ffffff;
  }}
  .brand span {{ color: #00ffa3; }}
  .eyebrow {{
    font-family: "DejaVu Sans Mono", monospace;
    font-size: 12.5px; color: #6ee7b7; letter-spacing: 0.09em; text-transform: uppercase;
    margin-top: 3px;
  }}
  h1 {{
    font-size: 48px; line-height: 1.12; font-weight: 800; letter-spacing: -0.025em;
    color: #f8fafc;
  }}
  h1 em {{ font-style: normal; color: #00ffa3; }}
  .sub {{
    font-size: 18px; line-height: 1.5; color: #9ca3af; max-width: 620px;
  }}
  .stats {{
    display: flex; gap: 14px; margin-top: 6px;
  }}
  .stat {{
    background: rgba(10, 18, 15, 0.92);
    border: 1px solid rgba(0, 255, 163, 0.30);
    border-radius: 12px;
    padding: 12px 16px;
    min-width: 142px;
  }}
  .stat-val {{
    font-family: "DejaVu Sans Mono", monospace;
    font-size: 22px; font-weight: 800; color: #00ffa3;
  }}
  .stat-lbl {{
    font-size: 11.5px; color: #9ca3af; margin-top: 3px;
  }}
  .right {{
    position: relative; z-index: 2;
    width: 560px;
    background: #0a100e;
    border: 1px solid rgba(0, 255, 163, 0.38);
    border-radius: 16px;
    box-shadow: 0 28px 65px rgba(0, 0, 0, 0.78), 0 0 40px rgba(0, 255, 163, 0.12);
    overflow: hidden;
  }}
  .bar-top {{
    display: flex; justify-content: space-between; align-items: center;
    padding: 13px 18px;
    background: #060b09;
    border-bottom: 1px solid rgba(0, 255, 163, 0.18);
    font-family: "DejaVu Sans Mono", monospace;
    font-size: 12px; color: #9ca3af;
  }}
  .dots {{ display: flex; gap: 6px; }}
  .dot {{ width: 9px; height: 9px; border-radius: 50%; background: #1f2937; }}
  .dot.g {{ background: #00ffa3; }}
  .zero-badge {{
    background: rgba(0, 255, 163, 0.14); color: #00ffa3;
    border: 1px solid rgba(0, 255, 163, 0.42);
    border-radius: 999px; padding: 3px 10px; font-weight: 700; font-size: 11px;
  }}
  .editor {{
    padding: 22px 22px 18px;
    font-size: 16.5px; line-height: 1.72; color: #e5e7eb;
  }}
  .code {{
    font-family: "DejaVu Sans Mono", monospace; font-size: 14px;
    background: rgba(255, 255, 255, 0.06); color: #93c5fd;
    padding: 2px 6px; border-radius: 5px;
    border: 1px solid rgba(147, 197, 253, 0.22);
  }}
  .err {{ border-bottom: 2.5px solid #ef4444; padding-bottom: 1px; }}
  .warn {{ border-bottom: 2.5px solid #f59e0b; padding-bottom: 1px; }}
  .slop {{ border-bottom: 2.5px dashed #38bdf8; padding-bottom: 1px; }}
  .diff-card {{
    margin: 0 20px 18px;
    background: #060b09;
    border: 1px solid rgba(0, 255, 163, 0.30);
    border-radius: 10px;
    padding: 13px 15px;
    font-family: "DejaVu Sans Mono", monospace;
    font-size: 12.5px; line-height: 1.55;
  }}
  .del {{ background: rgba(239, 68, 68, 0.22); color: #fca5a5; text-decoration: line-through; padding: 1px 4px; border-radius: 3px; }}
  .ins {{ background: rgba(0, 255, 163, 0.18); color: #6ee7b7; font-weight: 700; padding: 1px 4px; border-radius: 3px; }}
  .hud-pill {{
    margin: 0 20px 20px;
    display: flex; align-items: center; justify-content: space-between;
    background: #040807;
    border: 1px solid rgba(0, 255, 163, 0.45);
    border-radius: 10px;
    padding: 10px 14px;
    font-family: "DejaVu Sans Mono", monospace;
    font-size: 12px;
  }}
  .btn-primary {{
    background: #00ffa3; color: #03120b; font-weight: 800;
    padding: 6px 12px; border-radius: 7px;
  }}
  .btn-ghost {{
    color: #9ca3af; padding: 5px 8px;
    border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 7px;
  }}
</style>
</head>
<body>
  <div class="grid"></div>
  <div class="frame"></div>
  <div class="left">
    <div class="brand-row">
      <img class="icon" src="{icon_uri}" alt="AIM Grammar" />
      <div>
        <div class="brand">AIM<span>GRAMMAR</span></div>
        <div class="eyebrow">Zero-Daemon Local-First Grammar &amp; Writing Tutor</div>
      </div>
    </div>
    <h1>Own your stack.<br/><em>Don't rent a seat.</em></h1>
    <p class="sub">
      Free, Apache-2.0 open-source grammar checker running 100% locally in WebAssembly.
      Code-safe syntax masking, 1-click Bulk Fix, Anti-AI-Slop Shield, Living Language packs, and verifiable 0 B privacy.
    </p>
    <div class="stats">
      <div class="stat">
        <div class="stat-val">0 B</div>
        <div class="stat-lbl">External WAN Egress</div>
      </div>
      <div class="stat">
        <div class="stat-val">4.3 ms</div>
        <div class="stat-lbl">Offline WASM Latency</div>
      </div>
      <div class="stat">
        <div class="stat-val">0 / 20</div>
        <div class="stat-lbl">Code/CLI Corruptions</div>
      </div>
      <div class="stat">
        <div class="stat-val">$0 / yr</div>
        <div class="stat-lbl">Apache-2.0 · Zero Paywalls</div>
      </div>
    </div>
  </div>
  <div class="right">
    <div class="bar-top">
      <div class="dots"><span class="dot g"></span><span class="dot"></span><span class="dot"></span></div>
      <span>LIVE COMPOSER · LOCAL WASM</span>
      <span class="zero-badge">FIREWALL: 0 B SENT</span>
    </div>
    <div class="editor">
      Before merging, run <span class="code">npm run teh_build</span> and verify
      <span class="code">user_profle_id</span>. We <span class="warn">should of</span> shipped
      <span class="err">teh</span> patch <span class="err">alot</span> earlier instead of letting AI
      <span class="slop">delve into</span> boilerplate.
    </div>
    <div class="diff-card">
      <div style="color:#6ee7b7;font-weight:700;margin-bottom:5px;">1-CLICK SAFE FIX · CODE SPANS 100% PROTECTED</div>
      <span class="del">should of</span> → <span class="ins">should have</span> &nbsp;·&nbsp;
      <span class="del">teh</span> → <span class="ins">the</span> &nbsp;·&nbsp;
      <span class="del">alot</span> → <span class="ins">a lot</span><br/>
      <span style="color:#93c5fd;">✓ Skipped:</span> <code>npm run teh_build</code>, <code>user_profle_id</code>
    </div>
    <div class="hud-pill">
      <span style="color:#6ee7b7;font-weight:700;">● 4 ISSUES · 7.7ms</span>
      <div style="display:flex;gap:8px;align-items:center;">
        <span class="btn-primary">Fix Safe (3)</span>
        <span class="btn-ghost">Tutor</span>
        <span class="btn-ghost">Undo</span>
      </div>
    </div>
  </div>
</body>
</html>"""


def save_rgb_png(img: Image.Image, dest: pathlib.Path, size: tuple[int, int]) -> None:
    if img.size != size:
        img = img.resize(size, Image.Resampling.LANCZOS)
    if img.mode != "RGB":
        bg = Image.new("RGB", size, (5, 10, 8))
        if img.mode == "RGBA":
            bg.paste(img, mask=img.split()[3])
            img = bg
        else:
            img = img.convert("RGB")
    img.save(dest, format="PNG", optimize=True)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Resize all 5 live screenshots to exact 1280x800 24-bit RGB PNG (zero alpha)
    for src, dst_name in SCREENSHOTS:
        if not src.exists():
            raise FileNotFoundError(f"Missing source screenshot: {src}")
        with Image.open(src) as im:
            save_rgb_png(im, OUT_DIR / dst_name, (1280, 800))

    # 2. Render Small (440x280) & Marquee (1400x560) Promo Tiles via headless Chromium -> RGB PNG
    icon_uri = icon_data_uri()
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        for name, width, height, html in [
            ("small-promo-440x280.png", 440, 280, small_promo_html(icon_uri)),
            ("marquee-promo-1400x560.png", 1400, 560, marquee_promo_html(icon_uri)),
        ]:
            page = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=1)
            page.set_content(html, wait_until="load")
            tmp_path = OUT_DIR / f".tmp-{name}"
            page.screenshot(path=str(tmp_path), type="png", omit_background=False)
            page.close()
            with Image.open(tmp_path) as im:
                save_rgb_png(im, OUT_DIR / name, (width, height))
            tmp_path.unlink()
        browser.close()

    print(f"[store-assets] Rendered 7 RGB store assets into {OUT_DIR}:")
    for p in sorted(OUT_DIR.glob("*.png")):
        with Image.open(p) as im:
            print(f"  - {p.name}: {im.size[0]}x{im.size[1]} {im.mode} ({p.stat().st_size:,} B)")


if __name__ == "__main__":
    main()
