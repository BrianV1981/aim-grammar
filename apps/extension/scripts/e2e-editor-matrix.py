#!/usr/bin/env python3
"""
Phase F (#49): Automated Playwright Live Chromium MV3 Rich-Text Editor Battle-Hardening Matrix.

Verifies zero caret drift, intact native Ctrl+Z Undo, non-destructive inverse-span Undo
(preserving inline HTML formatting), viewport scroll underline alignment, and IME composition
safety across 5 modern web rich-text editor architectures:
  1. ProseMirror / TipTap
  2. Lexical
  3. Slate
  4. Scrollable multi-line contenteditable
  5. Shadow DOM nested composer
"""
import http.server
import json
import os
import tempfile
import threading
from playwright.sync_api import sync_playwright

EXT_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "dist"))

MATRIX_HTML = """<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>AIM Grammar — Rich-Text Editor Battle-Hardening Matrix</title>
  <style>
    body {
      margin: 0;
      padding: 24px;
      background: #0f172a;
      color: #e2e8f0;
      font: 15px/1.6 system-ui, -apple-system, sans-serif;
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      max-width: 1200px;
    }
    .card {
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 10px;
      padding: 14px;
    }
    .card h3 {
      margin: 0 0 8px 0;
      font-size: 13px;
      color: #34d399;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .editor {
      min-height: 76px;
      padding: 10px 12px;
      background: #0b1220;
      border: 1px solid #475569;
      border-radius: 8px;
      outline: none;
    }
    .editor p {
      margin: 0 0 6px 0;
    }
    .scroll-editor {
      height: 110px;
      overflow-y: auto;
      padding: 10px 12px;
      background: #0b1220;
      border: 1px solid #475569;
      border-radius: 8px;
      outline: none;
    }
    .scroll-editor p {
      margin: 0 0 10px 0;
    }
  </style>
</head>
<body>
  <div class="grid">
    <!-- 1. ProseMirror / TipTap -->
    <div class="card">
      <h3>1. ProseMirror / TipTap</h3>
      <div id="ed-prosemirror" class="editor ProseMirror tiptap" contenteditable="true" translate="no">
        <p>We <strong>shoudl</strong> ship this clean update today.</p>
        <p>Users will <em>recieve</em> instant offline feedback.</p>
      </div>
    </div>

    <!-- 2. Lexical -->
    <div class="card">
      <h3>2. Lexical</h3>
      <div id="ed-lexical" class="editor" data-lexical-editor="true" contenteditable="true" role="textbox">
        <p dir="ltr"><span data-lexical-text="true">Teams </span><strong data-lexical-text="true">shoudl</strong><span data-lexical-text="true"> never leak drafts to a cloud.</span></p>
        <p dir="ltr"><span data-lexical-text="true">They will </span><em data-lexical-text="true">recieve</em><span data-lexical-text="true"> zero upsells here.</span></p>
      </div>
    </div>

    <!-- 3. Slate -->
    <div class="card">
      <h3>3. Slate</h3>
      <div id="ed-slate" class="editor" data-slate-editor="true" data-slate-node="value" contenteditable="true" role="textbox">
        <div data-slate-node="element">
          <span data-slate-node="text"><span data-slate-leaf="true"><span data-slate-string="true">Writers </span></span></span>
          <span data-slate-node="text"><span data-slate-leaf="true"><strong data-slate-string="true">shoudl</strong></span></span>
          <span data-slate-node="text"><span data-slate-leaf="true"><span data-slate-string="true"> keep their own voice.</span></span></span>
        </div>
        <div data-slate-node="element">
          <span data-slate-node="text"><span data-slate-leaf="true"><span data-slate-string="true">They can </span></span></span>
          <span data-slate-node="text"><span data-slate-leaf="true"><em data-slate-string="true">recieve</em></span></span>
          <span data-slate-node="text"><span data-slate-leaf="true"><span data-slate-string="true"> local fixes in milliseconds.</span></span></span>
        </div>
      </div>
    </div>

    <!-- 4. Scrollable Multi-Line ContentEditable -->
    <div class="card">
      <h3>4. Scrollable Multi-Line ContentEditable</h3>
      <div id="ed-scroll" class="scroll-editor" contenteditable="true">
        <p id="scroll-top-line">Line one has a clear typo: definately fix it.</p>
        <p>Line two is completely clean filler text for viewport scrolling.</p>
        <p>Line three is completely clean filler text for viewport scrolling.</p>
        <p>Line four is completely clean filler text for viewport scrolling.</p>
        <p>Line five is completely clean filler text for viewport scrolling.</p>
        <p>Line six is completely clean filler text for viewport scrolling.</p>
        <p>Line seven is completely clean filler text for viewport scrolling.</p>
        <p>Line eight is completely clean filler text for viewport scrolling.</p>
        <p id="scroll-bot-line">Line nine has another typo: seperate the layers cleanly.</p>
      </div>
    </div>

    <!-- 5. Shadow DOM Nested Composer -->
    <div class="card">
      <h3>5. Shadow DOM Nested Composer</h3>
      <div id="ed-shadow-host"></div>
    </div>

    <!-- 6. IME Composition Safety -->
    <div class="card">
      <h3>6. IME Composition Safety</h3>
      <textarea id="ed-ime" rows="3" style="width:94%;background:#0b1220;color:#e2e8f0;border:1px solid #475569;border-radius:8px;padding:8px;"></textarea>
    </div>
  </div>

  <script>
    window.__beforeInputLog = [];
    for (const id of ['ed-prosemirror', 'ed-lexical', 'ed-slate']) {
      document.getElementById(id).addEventListener('beforeinput', (e) => {
        window.__beforeInputLog.push({ id, inputType: e.inputType, data: e.data });
      });
    }

    // Mount open Shadow DOM composer
    const host = document.getElementById('ed-shadow-host');
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        .shadow-ce {
          min-height: 76px;
          padding: 10px 12px;
          background: #0b1220;
          color: #e2e8f0;
          border: 1px solid #475569;
          border-radius: 8px;
          outline: none;
        }
        .shadow-ce p { margin: 0 0 6px 0; }
      </style>
      <div id="shadow-ce" class="shadow-ce" contenteditable="true">
        <p>Shadow editors <strong>shoudl</strong> stay connected safely.</p>
        <p>They also <em>recieve</em> pinpoint local fixes.</p>
      </div>
    `;
  </script>
</body>
</html>
"""


class MatrixHandler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(MATRIX_HTML.encode("utf-8"))

    def log_message(self, *args):
        pass


def wait_for_underlines(page, min_count=1, timeout_ms=4000):
    elapsed = 0
    while elapsed < timeout_ms:
        count = page.evaluate(
            "() => (document.getElementById('aim-grammar-root')?.shadowRoot?.querySelectorAll('.ag-underline') || []).length"
        )
        if count >= min_count:
            return count
        page.wait_for_timeout(120)
        elapsed += 120
    return 0


def verify_rich_editor(page, name, get_editor_js, bold_selector, italic_selector):
    """
    Runs full single-fix + zero caret drift + native Ctrl+Z + bulk-fix + inverse-span Undo
    against a rich-text editor element (light DOM or Shadow DOM).
    """
    # Focus editor and trigger lint
    page.evaluate(
        f"""() => {{
          const el = {get_editor_js};
          el.focus();
          el.dispatchEvent(new FocusEvent('focusin', {{ bubbles: true, composed: true }}));
        }}"""
    )
    underlines = wait_for_underlines(page, min_count=2)
    assert underlines >= 2, f"[{name}] Expected >=2 underlines, got {underlines}"

    # 1. Trigger 1-click single fix on the FIRST underline ("shoudl" -> "should")
    page.evaluate(
        """() => {
          const root = document.getElementById('aim-grammar-root').shadowRoot;
          const firstMark = root.querySelector('.ag-underline');
          firstMark.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        }"""
    )
    page.wait_for_timeout(200)
    page.evaluate(
        """() => {
          const root = document.getElementById('aim-grammar-root').shadowRoot;
          const sug = root.querySelector('.ag-popover .ag-chip');
          if (!sug) throw new Error('Popover suggestion button missing');
          sug.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        }"""
    )
    page.wait_for_timeout(350)

    state_after_single = page.evaluate(
        f"""() => {{
          const el = {get_editor_js};
          const rootNode = el.getRootNode();
          const sel = (rootNode instanceof ShadowRoot && typeof rootNode.getSelection === 'function')
            ? rootNode.getSelection()
            : window.getSelection();
          let caretWord = '';
          let caretOffset = -1;
          if (sel && sel.rangeCount > 0) {{
            const r = sel.getRangeAt(0);
            caretWord = (r.startContainer.textContent || '').trim();
            caretOffset = r.startOffset;
          }}
          return {{
            text: el.innerText,
            boldText: el.querySelector('{bold_selector}')?.textContent || '',
            caretWord,
            caretOffset,
            isCollapsed: sel ? sel.isCollapsed : false,
          }};
        }}"""
    )
    assert "should" in state_after_single["text"] and "shoudl" not in state_after_single["text"], (
        f"[{name}] Single fix did not replace 'shoudl': {state_after_single}"
    )
    assert state_after_single["boldText"] == "should", (
        f"[{name}] Single fix broke inline bold formatting: {state_after_single}"
    )
    assert state_after_single["isCollapsed"] and "should" in state_after_single["caretWord"], (
        f"[{name}] Caret drifted after single fix: {state_after_single}"
    )

    # 2. Verify native Ctrl+Z restores "shoudl" cleanly
    page.keyboard.press("Control+z")
    page.wait_for_timeout(300)
    text_after_ctrlz = page.evaluate(f"() => ({get_editor_js}).innerText")
    assert "shoudl" in text_after_ctrlz, (
        f"[{name}] Native Ctrl+Z did not restore 'shoudl': {text_after_ctrlz!r}"
    )

    # Re-wait for both underlines after Ctrl+Z
    underlines = wait_for_underlines(page, min_count=2)
    assert underlines >= 2, f"[{name}] Expected >=2 underlines after Ctrl+Z, got {underlines}"

    # 3. Click 1-click Bulk Fix ("Fix 2 Typos")
    page.evaluate(
        """() => {
          const root = document.getElementById('aim-grammar-root').shadowRoot;
          const btn = root.querySelector('.ag-bar .ag-btn.spelling') || root.querySelector('.ag-bar .ag-btn.primary');
          if (!btn) throw new Error('Bulk fix button missing');
          btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        }"""
    )
    page.wait_for_timeout(450)

    state_after_bulk = page.evaluate(
        f"""() => {{
          const el = {get_editor_js};
          return {{
            text: el.innerText,
            boldText: el.querySelector('{bold_selector}')?.textContent || '',
            italicText: el.querySelector('{italic_selector}')?.textContent || '',
          }};
        }}"""
    )
    assert "should" in state_after_bulk["text"] and "receive" in state_after_bulk["text"], (
        f"[{name}] Bulk fix missed typos: {state_after_bulk}"
    )
    assert state_after_bulk["boldText"] == "should" and state_after_bulk["italicText"] == "receive", (
        f"[{name}] Bulk fix destroyed inline rich-text tags: {state_after_bulk}"
    )

    # 4. Click AIM Grammar's non-destructive inverse-span Undo button on the toast
    page.evaluate(
        """() => {
          const root = document.getElementById('aim-grammar-root').shadowRoot;
          const undoBtn = root.querySelector('.ag-toast button.primary');
          if (!undoBtn) throw new Error('Undo toast button missing');
          undoBtn.click();
        }"""
    )
    page.wait_for_timeout(350)

    state_after_undo = page.evaluate(
        f"""() => {{
          const el = {get_editor_js};
          return {{
            text: el.innerText,
            boldText: el.querySelector('{bold_selector}')?.textContent || '',
            italicText: el.querySelector('{italic_selector}')?.textContent || '',
          }};
        }}"""
    )
    assert "shoudl" in state_after_undo["text"] and "recieve" in state_after_undo["text"], (
        f"[{name}] Inverse-span Undo failed to restore both words: {state_after_undo}"
    )
    assert state_after_undo["boldText"] == "shoudl" and state_after_undo["italicText"] == "recieve", (
        f"[{name}] Inverse-span Undo destroyed rich-text formatting: {state_after_undo}"
    )
    print(f"  [PASS] {name}: single-fix, zero caret drift, native Ctrl+Z, bulk-fix & inverse-span Undo")


def verify_scrollable_editor(page):
    """Verifies underline alignment tracks scrollTop within <= 6px before and after scrolling."""
    page.evaluate(
        """() => {
          const el = document.getElementById('ed-scroll');
          el.scrollTop = 0;
          el.focus();
          el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        }"""
    )
    underlines = wait_for_underlines(page, min_count=1)
    assert underlines == 1, f"[Scrollable] Expected 1 visible underline at top, got {underlines}"

    top_delta = page.evaluate(
        """() => {
          const mark = document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-underline');
          const p = document.getElementById('scroll-top-line');
          const r = document.createRange();
          const t = p.firstChild;
          const idx = t.data.indexOf('definately');
          r.setStart(t, idx);
          r.setEnd(t, idx + 'definately'.length);
          const textRect = r.getBoundingClientRect();
          const markRect = mark.getBoundingClientRect();
          return {
            topDelta: Math.abs(markRect.bottom - textRect.bottom),
            leftDelta: Math.abs(markRect.left - textRect.left),
          };
        }"""
    )
    assert top_delta["topDelta"] <= 6 and top_delta["leftDelta"] <= 6, (
        f"[Scrollable] Top underline misaligned: {top_delta}"
    )

    # Scroll to bottom and verify underline tracks line 9 accurately
    page.evaluate(
        """() => {
          const el = document.getElementById('ed-scroll');
          el.scrollTop = el.scrollHeight;
          el.dispatchEvent(new Event('scroll', { bubbles: true }));
        }"""
    )
    page.wait_for_timeout(350)

    bot_delta = page.evaluate(
        """() => {
          const marks = Array.from(document.getElementById('aim-grammar-root').shadowRoot.querySelectorAll('.ag-underline'));
          if (marks.length !== 1) return { count: marks.length, topDelta: 999, leftDelta: 999 };
          const p = document.getElementById('scroll-bot-line');
          const r = document.createRange();
          const t = p.firstChild;
          const idx = t.data.indexOf('seperate');
          r.setStart(t, idx);
          r.setEnd(t, idx + 'seperate'.length);
          const textRect = r.getBoundingClientRect();
          const markRect = marks[0].getBoundingClientRect();
          return {
            count: marks.length,
            topDelta: Math.abs(markRect.bottom - textRect.bottom),
            leftDelta: Math.abs(markRect.left - textRect.left),
          };
        }"""
    )
    assert bot_delta["count"] == 1 and bot_delta["topDelta"] <= 6 and bot_delta["leftDelta"] <= 6, (
        f"[Scrollable] Scrolled bottom underline misaligned: {bot_delta}"
    )
    print(
        f"  [PASS] Scrollable Multi-Line ContentEditable: viewport-clipped underline alignment "
        f"(top Δ={top_delta['topDelta']:.1f}px, scrolled Δ={bot_delta['topDelta']:.1f}px)"
    )


def verify_ime_composition_safety(page):
    """Verifies active IME composition is never interrupted by Slash Snippets or DOM mutation."""
    ta = page.locator("#ed-ime")
    ta.click()
    ta.fill("Draft /today")
    page.evaluate(
        """() => {
          const el = document.getElementById('ed-ime');
          el.setSelectionRange(el.value.length, el.value.length);
          el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '/today' }));
          el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
        }"""
    )
    page.wait_for_timeout(200)
    val_during = ta.input_value()
    assert val_during == "Draft /today", f"[IME] Composition was mutated prematurely: {val_during!r}"

    page.evaluate(
        """() => {
          const el = document.getElementById('ed-ime');
          el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '/today' }));
        }"""
    )
    page.keyboard.press("Space")
    page.wait_for_timeout(200)
    val_after = ta.input_value()
    assert "/today" not in val_after and "-" in val_after, (
        f"[IME] Snippet did not resume cleanly after compositionend: {val_after!r}"
    )
    print("  [PASS] IME Composition Safety: zero premature mutation during compositionstart..compositionend")


def main():
    srv = http.server.HTTPServer(("127.0.0.1", 0), MatrixHandler)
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
                if not ctx.service_workers:
                    ctx.wait_for_event("serviceworker", timeout=10000)

                page = ctx.new_page()
                page.set_viewport_size({"width": 1280, "height": 900})
                page_errors = []
                page.on("pageerror", lambda e: page_errors.append(str(e)))
                page.goto(f"http://127.0.0.1:{port}/")
                page.wait_for_timeout(600)

                print("[e2e-editor-matrix] Running 5-engine rich-text battle-hardening matrix...")
                verify_rich_editor(
                    page,
                    "ProseMirror/TipTap",
                    "document.getElementById('ed-prosemirror')",
                    "strong",
                    "em",
                )
                verify_rich_editor(
                    page,
                    "Lexical",
                    "document.getElementById('ed-lexical')",
                    "strong[data-lexical-text]",
                    "em[data-lexical-text]",
                )
                verify_rich_editor(
                    page,
                    "Slate",
                    "document.getElementById('ed-slate')",
                    "strong[data-slate-string]",
                    "em[data-slate-string]",
                )
                verify_scrollable_editor(page)
                verify_rich_editor(
                    page,
                    "Shadow DOM Nested Composer",
                    "document.getElementById('ed-shadow-host').shadowRoot.getElementById('shadow-ce')",
                    "strong",
                    "em",
                )
                verify_ime_composition_safety(page)

                # Verify real beforeinput events fired for ProseMirror, Lexical, and Slate
                bi_log = page.evaluate("() => window.__beforeInputLog")
                ids_seen = {entry["id"] for entry in bi_log}
                for expected_id in ("ed-prosemirror", "ed-lexical", "ed-slate"):
                    assert expected_id in ids_seen, (
                        f"Expected trusted beforeinput event for {expected_id}, saw: {ids_seen}"
                    )

                assert not page_errors, f"Unhandled page errors: {page_errors}"

                with open(os.path.join(os.path.dirname(__file__), "..", "package.json"), "r", encoding="utf-8") as vf:
                    ext_ver = json.load(vf).get("version", "unknown")
                print(
                    f"[e2e-editor-matrix] ALL 5 EDITOR ENGINES + IME PASSED (v{ext_ver} live Chromium MV3)"
                )
                ctx.close()
    finally:
        srv.shutdown()


if __name__ == "__main__":
    main()
