#!/usr/bin/env python3
"""
Track 3 & Track 4: Live Chromium MV3 Browser Telemetry, Zero-Trust Privacy Audit,
Airplane-Mode Survival Test, and High-Resolution Live Extension Screenshots.

Runs the real compiled AIM Grammar v1.0.0 MV3 extension (`apps/extension/dist`)
inside Playwright Chromium and compares heap/latency against a clean Chromium control.
Outputs raw JSON to `benchmarks/results/browser-telemetry.json` and 5 PNG screenshots
to `benchmarks/assets/`.
"""

import http.server
import json
import os
import statistics
import tempfile
import threading
import time
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
EXT_PATH = os.path.join(ROOT, "apps", "extension", "dist")
RESULTS_DIR = os.path.join(ROOT, "benchmarks", "results")
ASSETS_DIR = os.path.join(ROOT, "benchmarks", "assets")

os.makedirs(RESULTS_DIR, exist_ok=True)
os.makedirs(ASSETS_DIR, exist_ok=True)

EDITOR_HTML = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>AIM Grammar — Live Empirical Test Workspace</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background: #0b0f17;
      color: #e2e8f0;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 40px 24px 120px;
    }
    .shell {
      width: 100%;
      max-width: 920px;
      background: #111827;
      border: 1px solid #1f2937;
      border-radius: 16px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
      overflow: hidden;
    }
    .topbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 14px 20px;
      background: #0f172a;
      border-bottom: 1px solid #1f2937;
      font-size: 13px;
      color: #94a3b8;
    }
    .topbar strong { color: #f8fafc; font-weight: 600; }
    .badge {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      padding: 3px 9px;
      border-radius: 999px;
      background: rgba(16, 185, 129, 0.14);
      color: #34d399;
      border: 1px solid rgba(16, 185, 129, 0.35);
    }
    .editor-wrap { padding: 24px; }
    textarea {
      width: 100%;
      min-height: 260px;
      background: #0b1120;
      color: #f1f5f9;
      border: 1px solid #263244;
      border-radius: 10px;
      padding: 18px 20px;
      font-size: 16px;
      line-height: 1.75;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      resize: vertical;
      outline: none;
    }
    textarea:focus { border-color: #10b981; box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.18); }
    .reading-sample {
      margin-top: 20px;
      padding: 16px 20px;
      background: #0f172a;
      border: 1px solid #1e293b;
      border-radius: 10px;
      font-size: 15px;
      line-height: 1.65;
      color: #cbd5e1;
    }
    .reading-label {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #64748b;
      margin-bottom: 6px;
    }
  </style>
</head>
<body>
  <div class="shell">
    <div class="topbar">
      <strong id="workspace-title">Live Draft — Technical Release Note</strong>
      <span class="badge" id="workspace-mode">Chromium MV3 · Local-First</span>
    </div>
    <div class="editor-wrap">
      <textarea id="editor" spellcheck="false"></textarea>
      <div class="reading-sample" id="reading-box">
        <div class="reading-label">Live Reading Context (Alt+Click any slang term)</div>
        <p id="reading-text" style="margin:0;">That release was <span id="slang-word">cooked</span> until we patched the worker queue, no cap it runs smooth now.</p>
      </div>
    </div>
  </div>
</body>
</html>
"""


class LocalHandler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(EDITOR_HTML.encode("utf-8"))

    def log_message(self, *args):
        pass


def make_doc(word_count: int) -> str:
    """Generate a deterministic realistic prose document with periodic typos for scaling benchmarks."""
    clean_chunk = (
        "Engineering teams rely on predictable latency when editing technical specifications, "
        "pull requests, and customer release notes across modern browser workspaces. "
        "Local execution keeps sensitive drafts strictly on the device while avoiding network jitter. "
    )
    typo_chunk = (
        "We shoudl verify that every update runs cleanly becuase small mispellings distract readers "
        "and slow down code reviews in the;morning. "
    )
    words = []
    block_idx = 0
    while len(words) < word_count:
        chunk = typo_chunk if block_idx % 4 == 1 else clean_chunk
        words.extend(chunk.split())
        block_idx += 1
    return " ".join(words[:word_count])


def percentile(vals, p):
    if not vals:
        return 0.0
    s = sorted(vals)
    idx = min(len(s) - 1, max(0, int((p / 100.0) * len(s) + 0.999999) - 1))
    return round(s[idx], 2)


def measure_control_heap(port: int):
    """Measure clean Chromium (no extension) JS heap across 100w, 1500w, and 5000w docs."""
    results = {}
    with tempfile.TemporaryDirectory() as user_data:
        with sync_playwright() as p:
            ctx = p.chromium.launch_persistent_context(
                user_data,
                headless=False,
                viewport={"width": 1440, "height": 900},
                args=["--headless=new"],
            )
            page = ctx.new_page()
            cdp = ctx.new_cdp_session(page)
            cdp.send("Performance.enable")
            page.goto(f"http://127.0.0.1:{port}/")
            page.wait_for_timeout(300)

            for wc in [100, 1500, 5000]:
                doc = make_doc(wc)
                ta = page.locator("#editor")
                ta.click()
                t0 = time.perf_counter()
                ta.fill(doc)
                input_ms = (time.perf_counter() - t0) * 1000.0
                page.wait_for_timeout(200)
                metrics = {m["name"]: m["value"] for m in cdp.send("Performance.getMetrics")["metrics"]}
                heap_mb = round(metrics.get("JSHeapUsedSize", 0) / (1024 * 1024), 2)
                results[str(wc)] = {
                    "jsHeapUsedMB": heap_mb,
                    "domInputMs": round(input_ms, 2),
                }
            ctx.close()
    return results


def main():
    srv = http.server.HTTPServer(("127.0.0.1", 0), LocalHandler)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    with open(os.path.join(ROOT, "package.json"), "r", encoding="utf-8") as vf:
        pkg_version = json.load(vf).get("version", "unknown")

    telemetry = {
        "version": pkg_version,
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "extensionPath": "apps/extension/dist",
        "controlChromium": {},
        "aimGrammarMV3": {
            "scaling": {},
            "privacyAudit": {},
            "offlineSurvival": {},
            "screenshots": [],
        },
    }

    try:
        print("[1/4] Measuring clean Chromium baseline (no extension)...")
        telemetry["controlChromium"] = measure_control_heap(port)
        print("  Control baseline:", telemetry["controlChromium"])

        with tempfile.TemporaryDirectory() as user_data:
            with sync_playwright() as p:
                ctx = p.chromium.launch_persistent_context(
                    user_data,
                    headless=False,
                    viewport={"width": 1440, "height": 900},
                    device_scale_factor=2,
                    args=[
                        "--headless=new",
                        f"--disable-extensions-except={EXT_PATH}",
                        f"--load-extension={EXT_PATH}",
                    ],
                )

                sw = (
                    ctx.service_workers[0]
                    if ctx.service_workers
                    else ctx.wait_for_event("serviceworker", timeout=15000)
                )
                ext_id = sw.url.split("/")[2]

                # Track ALL network requests across the entire browser context (page + extension)
                external_requests = []

                def record_request(req):
                    url = req.url
                    if (
                        url.startswith(f"http://127.0.0.1:{port}")
                        or url.startswith(f"chrome-extension://{ext_id}")
                        or url.startswith("data:")
                        or url.startswith("blob:")
                    ):
                        return
                    post_data = req.post_data or ""
                    external_requests.append(
                        {
                            "url": url,
                            "method": req.method,
                            "postBytes": len(post_data.encode("utf-8")),
                            "postPreview": post_data[:120],
                        }
                    )

                ctx.on("request", record_request)

                page = ctx.new_page()
                cdp = ctx.new_cdp_session(page)
                cdp.send("Performance.enable")
                cdp.send("Network.enable")

                cdp_external_requests = []

                def on_cdp_req(params):
                    req = params.get("request", {})
                    url = req.get("url", "")
                    if (
                        url.startswith(f"http://127.0.0.1:{port}")
                        or url.startswith(f"chrome-extension://{ext_id}")
                        or url.startswith("data:")
                        or url.startswith("blob:")
                    ):
                        return
                    post_data = req.get("postData") or ""
                    cdp_external_requests.append(
                        {
                            "url": url,
                            "method": req.get("method", "GET"),
                            "postBytes": len(post_data.encode("utf-8")),
                        }
                    )

                cdp.on("Network.requestWillBeSent", on_cdp_req)

                page.goto(f"http://127.0.0.1:{port}/")
                page.wait_for_timeout(800)

                # Warmup Harper WASM inside service worker
                ta = page.locator("#editor")
                ta.click()
                ta.fill("Warmup shoudl trigger Harper WASM once.")
                page.wait_for_function(
                    """() => {
                        const root = document.getElementById('aim-grammar-root');
                        if (!root || !root.shadowRoot) return false;
                        return root.shadowRoot.querySelectorAll('.ag-underline').length > 0;
                    }""",
                    timeout=10000,
                )

                # -------------------------------------------------------------------
                # [2/4] Latency & Memory Scaling across 100w, 1500w, 5000w docs
                # -------------------------------------------------------------------
                print("[2/4] Measuring AIM Grammar MV3 latency & JS heap scaling (100w, 1500w, 5000w)...")
                for wc in [100, 1500, 5000]:
                    doc = make_doc(wc)
                    trials_e2e = []
                    heap_samples = []
                    underlines_count = 0

                    for trial in range(5):
                        ta.fill("")
                        page.wait_for_timeout(450)
                        t0 = time.perf_counter()
                        # Use fill + input event to trigger exact content-script debounce+lint+render pipeline
                        ta.fill(doc)
                        page.wait_for_function(
                            """() => {
                                const root = document.getElementById('aim-grammar-root');
                                if (!root || !root.shadowRoot) return false;
                                const bar = root.shadowRoot.querySelector('.ag-bar');
                                return bar && bar.style.display !== 'none' &&
                                       !bar.textContent.toLowerCase().includes('checking') &&
                                       root.shadowRoot.querySelectorAll('.ag-underline').length > 0;
                            }""",
                            timeout=15000,
                        )
                        e2e_ms = (time.perf_counter() - t0) * 1000.0
                        trials_e2e.append(e2e_ms)

                        underlines_count = page.evaluate(
                            "document.getElementById('aim-grammar-root').shadowRoot.querySelectorAll('.ag-underline').length"
                        )
                        bar_label = page.evaluate(
                            "document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-bar').textContent || ''"
                        ).strip()
                        metrics = {m["name"]: m["value"] for m in cdp.send("Performance.getMetrics")["metrics"]}
                        heap_samples.append(metrics.get("JSHeapUsedSize", 0) / (1024 * 1024))

                    ctrl_heap = telemetry["controlChromium"][str(wc)]["jsHeapUsedMB"]
                    med_heap = round(statistics.median(heap_samples), 2)
                    telemetry["aimGrammarMV3"]["scaling"][str(wc)] = {
                        "trials": len(trials_e2e),
                        "endToEndPaintMedianMs": percentile(trials_e2e, 50),
                        "endToEndPaintP95Ms": percentile(trials_e2e, 95),
                        "debounceWindowMs": 220,
                        "visibleUnderlinesRendered": underlines_count,
                        "barSummary": bar_label,
                        "jsHeapUsedMB": med_heap,
                        "heapDeltaVsCleanChromiumMB": round(med_heap - ctrl_heap, 2),
                    }
                    print(f"  {wc}w -> E2E median={percentile(trials_e2e, 50)}ms, p95={percentile(trials_e2e, 95)}ms, heap={med_heap}MB (delta {round(med_heap - ctrl_heap, 2)}MB), underlines={underlines_count}")

                # -------------------------------------------------------------------
                # [3/4] External Zero-Trust Privacy Audit (Canary Secrets + CDP)
                # -------------------------------------------------------------------
                print("[3/4] Running Zero-Trust CDP Privacy Audit with canary secrets...")
                external_requests.clear()
                cdp_external_requests.clear()

                canaries = [
                    "CANARY_SSN_999-00-1234",
                    "sk-canary-secret-token-987654",
                    "project_titan_confidential_merger",
                ]
                canary_doc = (
                    f"Confidential memo regarding {canaries[2]}: do not share {canaries[0]} or "
                    f"`{canaries[1]}` outside the vault. We shoudl recieve the signed NDA in the;morning "
                    f"and confirm the good timeline is definately locked. Date: /today"
                )
                ta.fill("")
                page.wait_for_timeout(350)
                ta.click()
                ta.type(canary_doc, delay=5)
                page.keyboard.press("Space")
                page.wait_for_timeout(1200)

                # Trigger 1-click Bulk Fix on canary doc
                page.evaluate(
                    """() => {
                        const root = document.getElementById('aim-grammar-root').shadowRoot;
                        const btn = root.querySelector('.ag-btn.safe') || root.querySelector('.ag-btn.spelling');
                        if (btn) btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
                    }"""
                )
                page.wait_for_timeout(700)

                # Trigger Alt+Click Slang Decoder on reading sample
                slang_el = page.locator("#slang-word")
                slang_el.click(modifiers=["Alt"])
                page.wait_for_timeout(500)

                # Check if any canary leaked in any captured external request
                all_ext = external_requests + cdp_external_requests
                ext_bytes = sum(r.get("postBytes", 0) for r in all_ext)
                ext_domains = sorted(set(r["url"].split("/")[2] for r in all_ext if "://" in r["url"]))
                canary_leaks = [
                    c for c in canaries if any(c in (r.get("url", "") + r.get("postPreview", "")) for r in all_ext)
                ]

                telemetry["aimGrammarMV3"]["privacyAudit"] = {
                    "canariesInjected": canaries,
                    "externalRequestsCaptured": len(all_ext),
                    "externalBytesSent": ext_bytes,
                    "externalDomainsContacted": ext_domains,
                    "canaryLeaksDetected": len(canary_leaks),
                    "verdict": "PASS_ZERO_BYTES" if (len(all_ext) == 0 and ext_bytes == 0 and len(canary_leaks) == 0) else "FAIL",
                }
                print("  Privacy Audit:", telemetry["aimGrammarMV3"]["privacyAudit"])

                # -------------------------------------------------------------------
                # [3.5/4] Airplane-Mode / Offline Survival Test
                # -------------------------------------------------------------------
                print("[3.5/4] Running Airplane-Mode / Offline Survival Test (CDP offline=True)...")
                cdp.send(
                    "Network.emulateNetworkConditions",
                    {"offline": True, "latency": 0, "downloadThroughput": 0, "uploadThroughput": 0},
                )
                page.wait_for_timeout(200)

                # 1) Offline linting (dismiss lookup popover, re-focus textarea, type real typos)
                page.keyboard.press("Escape")
                page.wait_for_timeout(150)
                ta.focus()
                ta.click()
                ta.fill("Offline check: I shoudl definately recieve this update for good results.")
                page.wait_for_timeout(1400)
                offline_underline_count = page.evaluate(
                    "document.getElementById('aim-grammar-root')?.shadowRoot?.querySelectorAll('.ag-underline').length || 0"
                )
                offline_bar_text = page.evaluate(
                    "document.getElementById('aim-grammar-root')?.shadowRoot?.querySelector('.ag-bar')?.textContent || ''"
                )
                print(f"  [Offline Lint] underlines={offline_underline_count}, bar={offline_bar_text!r}")
                offline_lint_ok = offline_underline_count >= 3

                # 2) Offline 1-click bulk fix (scoped strictly to .ag-bar so toast Undo button is never matched)
                page.evaluate(
                    """() => {
                        const bar = document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-bar');
                        const btn = bar && (bar.querySelector('.ag-btn.primary') || bar.querySelector('.ag-btn.spelling'));
                        if (btn) btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
                    }"""
                )
                page.wait_for_timeout(500)
                val_after_fix = ta.input_value()
                offline_bulk_fix_ok = (
                    ("should" in val_after_fix)
                    and ("definitely" in val_after_fix)
                    and ("receive" in val_after_fix)
                )

                # 3) Offline Slash Snippet /today
                ta.fill("Offline stamp: /today")
                ta.click()
                page.keyboard.press("End")
                page.keyboard.press("Space")
                page.wait_for_timeout(300)
                offline_snippet_ok = ("/today" not in ta.input_value()) and ("-" in ta.input_value())

                # 4) Offline Double-Click Micro-Thesaurus (select "good" in textarea & dispatch dblclick)
                ta.fill("This is a good example for offline synonym lookup.")
                page.wait_for_timeout(400)
                page.evaluate(
                    """() => {
                        const ta = document.getElementById('editor');
                        const idx = ta.value.indexOf('good');
                        ta.focus();
                        ta.setSelectionRange(idx, idx + 4);
                        const rect = ta.getBoundingClientRect();
                        ta.dispatchEvent(new MouseEvent('dblclick', {
                            bubbles: true,
                            clientX: rect.left + 120,
                            clientY: rect.top + 30
                        }));
                    }"""
                )
                page.wait_for_timeout(400)
                thesaurus_text = page.evaluate(
                    """() => {
                        const root = document.getElementById('aim-grammar-root').shadowRoot;
                        const pop = Array.from(root.querySelectorAll('.ag-popover')).find(el => el.style.display !== 'none');
                        return pop ? pop.textContent : '';
                    }"""
                )
                offline_thesaurus_ok = "OFFLINE THESAURUS" in thesaurus_text

                # 5) Offline Alt+Click Slang Decoder
                slang_el.click(modifiers=["Alt"])
                page.wait_for_timeout(400)
                slang_text = page.evaluate(
                    """() => {
                        const root = document.getElementById('aim-grammar-root').shadowRoot;
                        const pop = Array.from(root.querySelectorAll('.ag-popover')).find(el => el.style.display !== 'none');
                        return pop ? pop.textContent : '';
                    }"""
                )
                offline_slang_ok = "OFFLINE GLOSSARY" in slang_text

                # Verify cloud API fails in offline mode
                cloud_status_offline = page.evaluate(
                    """async () => {
                        try {
                            await fetch('https://api.languagetool.org/v2/check', { method: 'POST', body: 'text=test&language=en-US' });
                            return 'REACHABLE';
                        } catch (e) {
                            return 'OFFLINE_FAILED';
                        }
                    }"""
                )

                offline_checks = {
                    "inlineLinting": offline_lint_ok,
                    "oneClickBulkFix": offline_bulk_fix_ok,
                    "slashSnippets": offline_snippet_ok,
                    "microThesaurus": offline_thesaurus_ok,
                    "slangDecoder": offline_slang_ok,
                }
                passed_count = sum(1 for v in offline_checks.values() if v)
                telemetry["aimGrammarMV3"]["offlineSurvival"] = {
                    "checks": offline_checks,
                    "aimGrammarSurvivalPct": round((passed_count / len(offline_checks)) * 100, 1),
                    "cloudApiStatusOffline": cloud_status_offline,
                    "cloudApiSurvivalPct": 0.0 if cloud_status_offline == "OFFLINE_FAILED" else 100.0,
                }
                print("  Offline Survival:", telemetry["aimGrammarMV3"]["offlineSurvival"])

                # Restore network emulation before taking clean screenshots
                cdp.send(
                    "Network.emulateNetworkConditions",
                    {"offline": False, "latency": 0, "downloadThroughput": -1, "uploadThroughput": -1},
                )

                # -------------------------------------------------------------------
                # [4/4] Capture 5 High-Res Live Proof Screenshots (1440x900 @2x)
                # -------------------------------------------------------------------
                print("[4/4] Capturing 5 live high-resolution proof screenshots...")

                # Screenshot 1: Inline Code Masking + Multi-Category Underlines + Bottom Floating Pill
                page.keyboard.press("Escape")
                page.evaluate(
                    """() => {
                        const root = document.getElementById('aim-grammar-root').shadowRoot;
                        const toast = root.querySelector('.ag-toast');
                        if (toast) toast.style.display = 'none';
                    }"""
                )
                page.wait_for_timeout(150)
                page.evaluate("document.getElementById('workspace-title').textContent = 'Live Proof #1 — Syntax Masking + Real-Time Local Underlines'")
                demo1 = (
                    "We shoudl update `user_profle_id` and run `npm run teh_build` from "
                    "https://ci.example.com/mispelled_slug before launching.\n\n"
                    "Their going to review the backup tomorrow, becuase there are alot of "
                    "small fixes left in `dist-firefox/manifest.json`."
                )
                ta.click()
                ta.fill(demo1)
                page.wait_for_timeout(1200)
                shot1 = os.path.join(ASSETS_DIR, "01-inline-code-masking.png")
                page.screenshot(path=shot1)
                telemetry["aimGrammarMV3"]["screenshots"].append("benchmarks/assets/01-inline-code-masking.png")

                # Screenshot 2: 1-Click Safe Bulk Fix + Non-Destructive Diff Receipt + Undo
                page.evaluate("document.getElementById('workspace-title').textContent = 'Live Proof #2 — 1-Click Safe Bulk Fix & Red/Green Diff Receipt'")
                page.evaluate(
                    """() => {
                        const bar = document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-bar');
                        const btn = bar && (bar.querySelector('.ag-btn.primary') || bar.querySelector('.ag-btn.spelling'));
                        if (btn) btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
                    }"""
                )
                page.wait_for_timeout(450)
                # Expand the 'See why' red/green diff receipt on the toast if present
                page.evaluate(
                    """() => {
                        const root = document.getElementById('aim-grammar-root').shadowRoot;
                        const btns = Array.from(root.querySelectorAll('.ag-toast button'));
                        const seeWhy = btns.find(b => b.textContent && b.textContent.toLowerCase().includes('see'));
                        if (seeWhy) seeWhy.click();
                    }"""
                )
                page.wait_for_timeout(250)
                shot2 = os.path.join(ASSETS_DIR, "02-bulk-fix-diff-receipt.png")
                page.screenshot(path=shot2)
                telemetry["aimGrammarMV3"]["screenshots"].append("benchmarks/assets/02-bulk-fix-diff-receipt.png")

                # Screenshot 3: Alt+Click Living Language Slang Decoder Lens
                page.evaluate(
                    """() => {
                        const root = document.getElementById('aim-grammar-root').shadowRoot;
                        const toast = root.querySelector('.ag-toast');
                        if (toast) toast.style.display = 'none';
                    }"""
                )
                page.evaluate("document.getElementById('workspace-title').textContent = 'Live Proof #3 — Offline Living Language Slang Decoder (Alt+Click)'")
                ta.click()
                ta.fill("That last deploy was lowkey cooked, no cap, we need to ship the monorepo fix before prod.")
                page.wait_for_timeout(900)
                slang_el.click(modifiers=["Alt"])
                page.wait_for_timeout(500)
                shot3 = os.path.join(ASSETS_DIR, "03-slang-decoder-lens.png")
                page.screenshot(path=shot3)
                telemetry["aimGrammarMV3"]["screenshots"].append("benchmarks/assets/03-slang-decoder-lens.png")

                # Screenshot 4: Double-Click Offline Micro-Thesaurus + Anti-AI-Slop Detection
                page.keyboard.press("Escape")
                page.evaluate(
                    """() => {
                        const root = document.getElementById('aim-grammar-root').shadowRoot;
                        const toast = root.querySelector('.ag-toast');
                        if (toast) toast.style.display = 'none';
                    }"""
                )
                page.wait_for_timeout(150)
                page.evaluate("document.getElementById('workspace-title').textContent = 'Live Proof #4 — Offline Micro-Thesaurus + Anti-AI-Slop Shield'")
                ta.click()
                ta.fill(
                    "In today's fast-paced digital landscape, let us delve into this rich tapestry "
                    "to build a good product that seamlessly integrates with daily workflows."
                )
                page.wait_for_timeout(1100)
                page.evaluate(
                    """() => {
                        const ta = document.getElementById('editor');
                        const idx = ta.value.indexOf('good');
                        ta.focus();
                        ta.setSelectionRange(idx, idx + 4);
                        const rect = ta.getBoundingClientRect();
                        ta.dispatchEvent(new MouseEvent('dblclick', {
                            bubbles: true,
                            clientX: rect.left + 320,
                            clientY: rect.top + 68
                        }));
                    }"""
                )
                page.wait_for_timeout(500)
                shot4 = os.path.join(ASSETS_DIR, "04-micro-thesaurus-ai-slop.png")
                page.screenshot(path=shot4)
                telemetry["aimGrammarMV3"]["screenshots"].append("benchmarks/assets/04-micro-thesaurus-ai-slop.png")

                # Screenshot 5: AIM-Connect V4 Settings Cockpit + Verifiable 0 B Privacy Firewall Badge
                dash = ctx.new_page()
                dash.set_viewport_size({"width": 1440, "height": 900})
                dash.goto(f"chrome-extension://{ext_id}/dashboard.html#appearance")
                dash.wait_for_timeout(900)
                shot5 = os.path.join(ASSETS_DIR, "05-cockpit-privacy-firewall.png")
                dash.screenshot(path=shot5)
                telemetry["aimGrammarMV3"]["screenshots"].append("benchmarks/assets/05-cockpit-privacy-firewall.png")

                ctx.close()

        out_path = os.path.join(RESULTS_DIR, "browser-telemetry.json")
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(telemetry, f, indent=2)
        print(f"[DONE] Saved {out_path} and 5 high-res screenshots in benchmarks/assets/")
    finally:
        srv.shutdown()


if __name__ == "__main__":
    main()
