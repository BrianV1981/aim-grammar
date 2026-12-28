#!/usr/bin/env python3
"""
Track 5 (#51): Zero-Ollama In-Browser Neural Benchmarks (Tier 1 Chrome Built-In Gemini Nano
+ Tier 2 WebGPU / SIMD WASM SLMs inside real Chromium MV3 Offscreen Document).

Runs the real compiled MV3 extension (`apps/extension/dist`) in Playwright Chromium:
  1. Probes Tier 1 (`chrome_builtin` Gemini Nano Proofreader/Rewriter/LanguageModel) live.
     If available, runs JFLEG Stride 50 + Hostile Cat C/E; otherwise logs honest availability.
  2. Benchmarks Tier 2 zero-Ollama models inside `offscreen.html` + `offscreen.js`:
       - `vikasghodke/quietchip-grammar-coedit-small-onnx` (CoEdIT-Small, q8 SIMD WASM)
       - `onnx-community/SmolLM2-360M-Instruct-ONNX` (SmolLM2-360M-Instruct, WebGPU/WASM)
       - `onnx-community/Qwen2.5-0.5B-Instruct-ONNX` (Qwen2.5-0.5B-Instruct, WebGPU/WASM)
     For each model:
       a. One-time model download/cache warmup (`OFFSCREEN_PRELOAD`, `offlineOnly=False`)
       b. Enables CDP `Network` monitoring + strict `offlineOnly=True` lock
       c. Runs JFLEG Stride 50 + Hostile Cat C + (for causal SLMs) Cat E with `applyMinimalEditGuard`
       d. Verifies post-cache `0 B` external WAN egress under CDP
       e. Disposes pipeline (`OFFSCREEN_DISPOSE`) before next model
  3. Calls `benchmarks/score-inbrowser-results.mjs --score` to compute exact GLEU+, Edit F0.5,
     Cat C, and Cat E voice-retention metrics and persists `benchmarks/results/inbrowser-ai-results.json`.
"""

import argparse
import datetime
import json
import os
import subprocess
import sys
import tempfile
import time
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
EXT_PATH = os.path.join(ROOT, "apps", "extension", "dist")
RESULTS_DIR = os.path.join(ROOT, "benchmarks", "results")
SCORER = os.path.join(ROOT, "benchmarks", "score-inbrowser-results.mjs")

DEFAULT_MODELS = [
    {
        "tier": "Tier 0+2",
        "modelId": "vikasghodke/quietchip-grammar-coedit-small-onnx",
        "label": "CoEdIT-Small (q8 SIMD WASM)",
        "pipelineTask": "text2text-generation",
        "supportsRewrite": False,
    },
    {
        "tier": "Tier 0+2",
        "modelId": "Xenova/t5-base-grammar-correction",
        "label": "T5-Base Grammar (q8 SIMD WASM)",
        "pipelineTask": "text2text-generation",
        "supportsRewrite": False,
    },
    {
        "tier": "Tier 0+2",
        "modelId": "onnx-community/SmolLM2-360M-Instruct-ONNX",
        "label": "SmolLM2-360M-Instruct (In-Browser SLM)",
        "pipelineTask": "text-generation",
        "supportsRewrite": True,
    },
    {
        "tier": "Tier 0+2",
        "modelId": "onnx-community/Qwen2.5-0.5B-Instruct-ONNX",
        "label": "Qwen2.5-0.5B-Instruct (In-Browser SLM)",
        "pipelineTask": "text-generation",
        "supportsRewrite": True,
    },
]


def get_pkg_version() -> str:
    with open(os.path.join(ROOT, "package.json"), "r", encoding="utf-8") as f:
        return json.load(f).get("version", "1.1.0")


def send_offscreen_msg(driver_page, msg: dict, timeout_ms: int = 240_000):
    return driver_page.evaluate(
        """async ({ msg, timeoutMs }) => {
            return await new Promise((resolve, reject) => {
                const timer = setTimeout(() => reject(new Error(`Timeout after ${timeoutMs}ms for ${msg.type}`)), timeoutMs);
                chrome.runtime.sendMessage({ target: 'offscreen', ...msg }, (resp) => {
                    clearTimeout(timer);
                    const lastErr = chrome.runtime.lastError;
                    if (lastErr) {
                        reject(new Error(lastErr.message));
                        return;
                    }
                    resolve(resp);
                });
            });
        }""",
        {"msg": msg, "timeoutMs": timeout_ms},
    )


def read_js_heap_mb(cdp_session) -> float:
    try:
        metrics = cdp_session.send("Performance.getMetrics").get("metrics", [])
        for m in metrics:
            if m.get("name") == "JSHeapUsedSize":
                return round(float(m.get("value", 0)) / (1024 * 1024), 2)
    except Exception:
        pass
    return 0.0


def main() -> int:
    parser = argparse.ArgumentParser(description="Run Zero-Ollama In-Browser AI Benchmarks (#51)")
    parser.add_argument(
        "--models",
        default="all",
        help="Comma-separated substring filter of models to run (default: all)",
    )
    parser.add_argument(
        "--output",
        default=os.path.join(RESULTS_DIR, "inbrowser-ai-results.json"),
        help="Output JSON path",
    )
    parser.add_argument(
        "--merge-existing",
        action="store_true",
        help="Preserve previously measured models not in --models when updating output JSON",
    )
    args = parser.parse_args()

    if not os.path.exists(os.path.join(EXT_PATH, "manifest.json")):
        print("ERROR: apps/extension/dist missing. Run `npm run build` first.")
        return 1

    os.makedirs(RESULTS_DIR, exist_ok=True)
    selected_models = DEFAULT_MODELS
    if args.models != "all":
        tokens = [t.strip().lower() for t in args.models.split(",") if t.strip()]
        selected_models = [
            m for m in DEFAULT_MODELS if any(tok in m["modelId"].lower() or tok in m["label"].lower() for tok in tokens)
        ]

    started_at = datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")

    with tempfile.TemporaryDirectory(prefix="aim-bench-inbrowser-") as tmpdir:
        prep_path = os.path.join(tmpdir, "prep.json")
        raw_path = os.path.join(tmpdir, "raw.json")
        profile_dir = os.path.join(tmpdir, "chrome-profile")

        # 1. Prepare Tier 0 baseline outputs + Voice DNA via Node scorer
        subprocess.run(["node", SCORER, "--prepare", prep_path], check=True)
        with open(prep_path, "r", encoding="utf-8") as f:
            prep = json.load(f)

        raw_out = {
            "startedAt": started_at,
            "version": get_pkg_version(),
            "environment": {},
            "tier1ChromeBuiltin": {},
            "models": [],
        }

        with sync_playwright() as p:
            context = p.chromium.launch_persistent_context(
                profile_dir,
                headless=False,
                args=[
                    "--headless=new",
                    f"--disable-extensions-except={EXT_PATH}",
                    f"--load-extension={EXT_PATH}",
                    "--no-sandbox",
                    "--enable-unsafe-webgpu",
                    "--ignore-gpu-blocklist",
                ],
                viewport={"width": 1280, "height": 800},
            )

            # Locate extension ID via MV3 service worker
            sw = context.service_workers[0] if context.service_workers else context.wait_for_event("serviceworker", timeout=15_000)
            ext_id = sw.url.split("/")[2]

            # Open real MV3 offscreen.html (hosts Transformers.js + chromeBuiltin.ts) + dashboard.html driver
            offscreen_page = context.new_page()
            offscreen_page.goto(f"chrome-extension://{ext_id}/offscreen.html", wait_until="domcontentloaded")
            offscreen_page.wait_for_timeout(400)

            driver_page = context.new_page()
            driver_page.goto(f"chrome-extension://{ext_id}/dashboard.html", wait_until="domcontentloaded")
            driver_page.wait_for_timeout(400)

            # Collect browser/WebGPU capability facts
            env_info = offscreen_page.evaluate(
                """async () => {
                    let webgpuAdapter = false;
                    let hardwareWebgpu = false;
                    let adapterArch = '';
                    let adapterVendor = '';
                    try {
                        if (navigator.gpu && typeof navigator.gpu.requestAdapter === 'function') {
                            const ad = await navigator.gpu.requestAdapter();
                            webgpuAdapter = Boolean(ad);
                            if (ad) {
                                adapterArch = ad.info?.architecture || '';
                                adapterVendor = ad.info?.vendor || '';
                                const meta = [adapterVendor, adapterArch, ad.info?.device || '', ad.info?.description || ''].join(' ');
                                hardwareWebgpu = !ad.isFallbackAdapter && !/(swiftshader|llvmpipe|softpipe|basic render|warp)/i.test(meta);
                            }
                        }
                    } catch {}
                    return {
                        userAgent: navigator.userAgent,
                        hardwareConcurrency: navigator.hardwareConcurrency || 0,
                        webgpuAdapterAvailable: webgpuAdapter,
                        hardwareWebgpuAvailable: hardwareWebgpu,
                        webgpuAdapterVendor: adapterVendor,
                        webgpuAdapterArchitecture: adapterArch,
                    };
                }"""
            )
            raw_out["environment"] = env_info
            print(
                f"[inbrowser] Chromium env: WebGPU={env_info['webgpuAdapterAvailable']} "
                f"(hardware={env_info['hardwareWebgpuAvailable']}, arch={env_info['webgpuAdapterArchitecture'] or 'none'}), "
                f"UA={env_info['userAgent']}"
            )

            # Attach CDP session to offscreen page for heap + post-cache network auditing
            cdp = context.new_cdp_session(offscreen_page)
            cdp.send("Performance.enable")
            cdp.send("Network.enable")

            audit_active = {"on": False}
            audit_reqs = []
            audit_bytes = {"total": 0}

            def on_cdp_request(params):
                if not audit_active["on"]:
                    return
                req = params.get("request", {})
                url = str(req.get("url", ""))
                if url.startswith(("http://", "https://")) and not url.startswith(("http://127.0.0.1", "http://localhost")):
                    post_data = req.get("postData") or ""
                    audit_reqs.append(url)
                    audit_bytes["total"] += len(url.encode("utf-8")) + len(post_data.encode("utf-8"))

            cdp.on("Network.requestWillBeSent", on_cdp_request)

            # Also track Playwright context-level requests during post-cache audit
            def on_ctx_request(req):
                if not audit_active["on"]:
                    return
                url = req.url
                if url.startswith(("http://", "https://")) and not url.startswith(("http://127.0.0.1", "http://localhost")):
                    if url not in audit_reqs:
                        audit_reqs.append(url)
                        post = req.post_data or ""
                        audit_bytes["total"] += len(url.encode("utf-8")) + len(post.encode("utf-8"))

            context.on("request", on_ctx_request)

            # ---------------------------------------------------------------
            # Phase 1: Probe Tier 1 (Chrome Built-In AI — Gemini Nano)
            # ---------------------------------------------------------------
            t1_resp = send_offscreen_msg(driver_page, {"type": "OFFSCREEN_CHROME_BUILTIN_STATUS"}, timeout_ms=15_000)
            t1_status = t1_resp.get("data", {}) if isinstance(t1_resp, dict) else {}
            print(f"[Tier 1] Chrome Built-In Gemini Nano live probe: {t1_status}")

            if t1_status.get("available"):
                # Run full Tier 1 benchmark live if Chrome Built-In Gemini Nano is actually available
                audit_reqs.clear()
                audit_bytes["total"] = 0
                audit_active["on"] = True
                peak_heap = read_js_heap_mb(cdp)
                t1_jfleg = []
                for idx, item in enumerate(prep["jflegStride50"]):
                    t0 = time.perf_counter()
                    r = send_offscreen_msg(
                        driver_page,
                        {
                            "type": "OFFSCREEN_CHROME_BUILTIN_PROOFREAD",
                            "text": item["tier0Text"],
                            "offlineOnly": True,
                        },
                        timeout_ms=60_000,
                    )
                    ms = round((time.perf_counter() - t0) * 1000.0, 2)
                    hyp = r.get("data", {}).get("correctedText", item["tier0Text"]) if r.get("ok") else item["tier0Text"]
                    t1_jfleg.append({"hypothesis": hyp, "latencyMs": ms, "tier0Ms": item["tier0Ms"]})
                    peak_heap = max(peak_heap, read_js_heap_mb(cdp))

                t1_catc = []
                for item in prep["catC"]:
                    t0 = time.perf_counter()
                    r = send_offscreen_msg(
                        driver_page,
                        {
                            "type": "OFFSCREEN_CHROME_BUILTIN_PROOFREAD",
                            "text": item["tier0Text"],
                            "offlineOnly": True,
                        },
                        timeout_ms=60_000,
                    )
                    ms = round((time.perf_counter() - t0) * 1000.0, 2)
                    out_txt = r.get("data", {}).get("correctedText", item["tier0Text"]) if r.get("ok") else item["tier0Text"]
                    t1_catc.append({"id": item["id"], "output": out_txt, "latencyMs": ms})

                t1_cate = []
                for item in prep["catE"]:
                    r = send_offscreen_msg(
                        driver_page,
                        {
                            "type": "OFFSCREEN_CHROME_BUILTIN_REWRITE",
                            "text": item["text"],
                            "preset": "minimal_voice_lock",
                            "offlineOnly": True,
                            "voiceDna": prep["voiceDna"],
                        },
                        timeout_ms=60_000,
                    )
                    out_txt = r.get("data", {}).get("rewrittenText", item["text"]) if r.get("ok") else item["text"]
                    t1_cate.append({"id": item["id"], "output": out_txt})

                audit_active["on"] = False
                raw_out["tier1ChromeBuiltin"] = {
                    "status": "measured",
                    "probe": t1_status,
                }
                raw_out["models"].append(
                    {
                        "tier": "Tier 0+1",
                        "modelId": "chrome_builtin/gemini-nano",
                        "label": "Chrome Built-In AI (Gemini Nano)",
                        "pipelineTask": "chrome-builtin",
                        "status": "completed",
                        "device": "on-device-chrome",
                        "coldLoadMs": 0,
                        "peakHeapMB": peak_heap,
                        "postCacheNetworkAudit": {
                            "offlineOnlyLocked": True,
                            "externalRequests": len(audit_reqs),
                            "externalBytesSent": audit_bytes["total"],
                            "verdict": "PASS_ZERO_BYTES" if audit_bytes["total"] == 0 else "FAIL_EGRESS",
                        },
                        "jfleg": t1_jfleg,
                        "catC": t1_catc,
                        "catE": t1_cate,
                    }
                )
            else:
                raw_out["tier1ChromeBuiltin"] = {
                    "status": "unavailable_in_chromium_binary",
                    "probe": t1_status,
                    "note": (
                        "Open-source Playwright Chromium does not bundle Google's proprietary "
                        "Optimization Guide / Gemini Nano weights. Per zero-fabrication policy, "
                        "Tier 1 accuracy is reported honestly as unavailable in this test binary."
                    ),
                }

            # ---------------------------------------------------------------
            # Phase 2: Benchmark Tier 2 In-Browser Models (Zero-Ollama)
            # ---------------------------------------------------------------
            for m in selected_models:
                model_id = m["modelId"]
                print(f"\n[Tier 2] Preloading {m['label']} ({model_id}) inside MV3 offscreen...")
                audit_active["on"] = False

                t_load = time.perf_counter()
                preload_resp = send_offscreen_msg(
                    driver_page,
                    {"type": "OFFSCREEN_PRELOAD", "modelId": model_id, "offlineOnly": False},
                    timeout_ms=360_000,
                )
                cold_load_ms = round((time.perf_counter() - t_load) * 1000.0, 2)

                if not isinstance(preload_resp, dict) or not preload_resp.get("ok"):
                    err_msg = preload_resp.get("error", "unknown preload error") if isinstance(preload_resp, dict) else str(preload_resp)
                    print(f"  [WARN] Preload failed for {model_id}: {err_msg}")
                    raw_out["models"].append(
                        {
                            "tier": m["tier"],
                            "modelId": model_id,
                            "label": m["label"],
                            "pipelineTask": m["pipelineTask"],
                            "status": "error",
                            "reason": err_msg,
                        }
                    )
                    continue

                device = preload_resp.get("data", {}).get("device", "wasm")
                peak_heap = read_js_heap_mb(cdp)
                print(f"  Preloaded on {device.upper()} in {cold_load_ms} ms (heap={peak_heap} MB). Locking offlineOnly=True + CDP 0 B audit...")

                # Lock strict post-cache 0 B WAN egress audit
                audit_reqs.clear()
                audit_bytes["total"] = 0
                audit_active["on"] = True

                jfleg_runs = []
                for idx, item in enumerate(prep["jflegStride50"]):
                    t0 = time.perf_counter()
                    r = send_offscreen_msg(
                        driver_page,
                        {
                            "type": "OFFSCREEN_CORRECT_TEXT",
                            "modelId": model_id,
                            "text": item["tier0Text"],
                            "mode": "grammar",
                            "offlineOnly": True,
                            "syntaxMasking": True,
                        },
                        timeout_ms=120_000,
                    )
                    ms = round((time.perf_counter() - t0) * 1000.0, 2)
                    hyp = r.get("data", {}).get("correctedText", item["tier0Text"]) if r.get("ok") else item["tier0Text"]
                    jfleg_runs.append({"hypothesis": hyp, "latencyMs": ms, "tier0Ms": item["tier0Ms"]})
                    peak_heap = max(peak_heap, read_js_heap_mb(cdp))
                    if (idx + 1) % 10 == 0:
                        print(f"    JFLEG {idx + 1}/50 (last={ms}ms, heap={peak_heap}MB, wanBytes={audit_bytes['total']} B)")

                catc_runs = []
                for item in prep["catC"]:
                    t0 = time.perf_counter()
                    r = send_offscreen_msg(
                        driver_page,
                        {
                            "type": "OFFSCREEN_CORRECT_TEXT",
                            "modelId": model_id,
                            "text": item["tier0Text"],
                            "mode": "grammar",
                            "offlineOnly": True,
                            "syntaxMasking": True,
                        },
                        timeout_ms=120_000,
                    )
                    ms = round((time.perf_counter() - t0) * 1000.0, 2)
                    out_txt = r.get("data", {}).get("correctedText", item["tier0Text"]) if r.get("ok") else item["tier0Text"]
                    catc_runs.append({"id": item["id"], "output": out_txt, "latencyMs": ms})
                    peak_heap = max(peak_heap, read_js_heap_mb(cdp))

                cate_runs = None
                if m["supportsRewrite"]:
                    cate_runs = []
                    for item in prep["catE"]:
                        r = send_offscreen_msg(
                            driver_page,
                            {
                                "type": "OFFSCREEN_REWRITE_TEXT",
                                "modelId": model_id,
                                "text": item["text"],
                                "preset": "minimal_voice_lock",
                                "offlineOnly": True,
                                "voiceDna": prep["voiceDna"],
                            },
                            timeout_ms=120_000,
                        )
                        out_txt = r.get("data", {}).get("rewrittenText", item["text"]) if r.get("ok") else item["text"]
                        cate_runs.append({"id": item["id"], "output": out_txt})
                        peak_heap = max(peak_heap, read_js_heap_mb(cdp))

                audit_active["on"] = False
                post_cache_audit = {
                    "offlineOnlyLocked": True,
                    "externalRequests": len(audit_reqs),
                    "externalBytesSent": audit_bytes["total"],
                    "verdict": "PASS_ZERO_BYTES" if audit_bytes["total"] == 0 else "FAIL_EGRESS",
                }
                print(
                    f"  Completed {m['label']}: peakHeap={peak_heap}MB, postCacheWAN={post_cache_audit['externalBytesSent']} B ({post_cache_audit['verdict']})"
                )

                raw_out["models"].append(
                    {
                        "tier": m["tier"],
                        "modelId": model_id,
                        "label": m["label"],
                        "pipelineTask": m["pipelineTask"],
                        "status": "completed",
                        "device": device,
                        "coldLoadMs": cold_load_ms,
                        "peakHeapMB": peak_heap,
                        "postCacheNetworkAudit": post_cache_audit,
                        "jfleg": jfleg_runs,
                        "catC": catc_runs,
                        "catE": cate_runs,
                    }
                )

                # Dispose pipeline before next model so peak heap stays isolated
                send_offscreen_msg(driver_page, {"type": "OFFSCREEN_DISPOSE"}, timeout_ms=30_000)
                offscreen_page.wait_for_timeout(300)

            context.close()

        with open(raw_path, "w", encoding="utf-8") as f:
            json.dump(raw_out, f, indent=2)

        existing_models = []
        if args.merge_existing and os.path.exists(args.output):
            with open(args.output, "r", encoding="utf-8") as ef:
                existing_models = json.load(ef).get("models", [])

        subprocess.run(["node", SCORER, "--score", raw_path, args.output], check=True)

        if args.merge_existing and existing_models:
            with open(args.output, "r", encoding="utf-8") as nf:
                scored = json.load(nf)
            fresh_ids = {m["modelId"] for m in scored.get("models", [])}
            for old_m in existing_models:
                if old_m.get("modelId") not in fresh_ids:
                    scored["models"].append(old_m)
            with open(args.output, "w", encoding="utf-8") as nf:
                json.dump(scored, nf, indent=2)
                nf.write("\n")

    return 0


if __name__ == "__main__":
    sys.exit(main())
