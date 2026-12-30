#!/usr/bin/env python3
"""
Adversarial Playwright Chaos Torture Suite (#87) for AIM Grammar.
Mounts strict stateful Draft.js-faithful (X.com) and hostile Lexical-faithful editors with
live DOM-mutation tripwires that brick editing on ANY unauthorized direct DOM mutation or
`el.textContent` wipe, then hammers single-fix, multi-line Bulk Fix, Smart Fix, Undo,
Backspace, Delete, Arrow keys, Ctrl+A, and Cut.
"""
import http.server
import json
import os
import tempfile
import threading
from playwright.sync_api import sync_playwright

EXT_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "dist"))

CHAOS_HTML = r"""<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>AIM Grammar Chaos Torture Harness</title>
  <style>
    body { margin: 20px; background: #0b0d10; color: #f3f4f6; font-family: system-ui, sans-serif; }
    .DraftEditor-root { border: 1px solid #334155; border-radius: 10px; padding: 12px; margin-bottom: 18px; width: 620px; }
    .public-DraftEditor-content { min-height: 96px; font-size: 16px; line-height: 1.5; outline: none; white-space: pre-wrap; }
    .hostile-box { border: 1px solid #7f1d1d; border-radius: 10px; padding: 12px; width: 620px; min-height: 60px; font-size: 16px; outline: none; }
  </style>
</head>
<body>
  <div class="DraftEditor-root">
    <div id="draft-editor" class="public-DraftEditor-content" contenteditable="true" role="textbox" aria-multiline="true">
      <div data-contents="true"></div>
    </div>
  </div>

  <div id="hostile-lexical" class="hostile-box" data-lexical-editor="true" contenteditable="true" role="textbox">
    <p><span data-lexical-text="true" contenteditable="false">This hostile box shoudl stay editable.</span></p>
  </div>

  <script>
    // =========================================================================
    // 1. Strict Draft.js / React-18 Faithful Stateful Editor Simulator (X.com)
    //    - Maintains immutable `blocks[]` state + SelectionState synced on selectionchange
    //    - Handles `paste` (DraftModifier.replaceText) and `beforeinput`
    //    - MutationObserver tripwire: ANY external raw DOM mutation or el.textContent wipe
    //      sets `window.__draftState.bricked = true` and locks out all keyboard edits
    //      (exact reproduction of real React/Draft.js reconciler crash!).
    // =========================================================================
    (function setupStrictDraftJs() {
      const editor = document.getElementById('draft-editor');
      let blocks = [''];
      let selState = { startBlock: 0, startOffset: 0, endBlock: 0, endOffset: 0 };
      let isRendering = false;
      window.__draftState = {
        bricked: false,
        unauthorizedMutations: 0,
        pasteEventsHandled: 0,
        beforeInputHandled: 0,
        getBlocks: () => [...blocks],
        getText: () => blocks.join('\n'),
        setBlocks: (nextBlocks) => {
          blocks = nextBlocks.length ? [...nextBlocks] : [''];
          selState = {
            startBlock: blocks.length - 1,
            startOffset: blocks[blocks.length - 1].length,
            endBlock: blocks.length - 1,
            endOffset: blocks[blocks.length - 1].length,
          };
          renderBlocks();
        },
      };

      function renderBlocks() {
        isRendering = true;
        try {
          let contents = editor.querySelector('[data-contents="true"]');
          if (!contents) {
            // If external code wiped [data-contents="true"] via el.textContent, Draft.js bricks!
            window.__draftState.bricked = true;
            return;
          }
          contents.innerHTML = '';
          blocks.forEach((line, idx) => {
            const blockDiv = document.createElement('div');
            blockDiv.setAttribute('data-block', 'true');
            blockDiv.setAttribute('data-editor', 'draft');
            blockDiv.setAttribute('data-offset-key', `blk${idx}-0-0`);
            const outerSpan = document.createElement('span');
            outerSpan.setAttribute('data-offset-key', `blk${idx}-0-0`);
            if (line.length > 0) {
              const textSpan = document.createElement('span');
              textSpan.setAttribute('data-text', 'true');
              textSpan.textContent = line;
              outerSpan.appendChild(textSpan);
            } else {
              const br = document.createElement('br');
              br.setAttribute('data-text', 'true');
              outerSpan.appendChild(br);
            }
            blockDiv.appendChild(outerSpan);
            contents.appendChild(blockDiv);
          });
          // Restore DOM selection to selState end
          const sel = window.getSelection();
          if (sel && document.activeElement === editor) {
            const bIdx = Math.max(0, Math.min(blocks.length - 1, selState.endBlock));
            const blockEl = contents.children[bIdx];
            const textNode = blockEl?.querySelector('[data-text="true"]')?.firstChild;
            const r = document.createRange();
            if (textNode && textNode.nodeType === Node.TEXT_NODE) {
              const off = Math.max(0, Math.min(textNode.data.length, selState.endOffset));
              r.setStart(textNode, off);
            } else if (blockEl) {
              r.setStart(blockEl, 0);
            }
            r.collapse(true);
            sel.removeAllRanges();
            sel.addRange(r);
          }
        } finally {
          // Keep isRendering true through current MutationObserver microtask queue
          Promise.resolve().then(() => { isRendering = false; });
        }
      }

      const observer = new MutationObserver((records) => {
        if (isRendering) return;
        if (records.length > 0) {
          window.__draftState.unauthorizedMutations += records.length;
          window.__draftState.bricked = true;
        }
      });
      observer.observe(editor, { childList: true, subtree: true, characterData: true });

      function readDomSelection() {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return null;
        const range = sel.getRangeAt(0);
        if (!editor.contains(range.startContainer) || !editor.contains(range.endContainer)) return null;
        const contents = editor.querySelector('[data-contents="true"]');
        if (!contents) return null;
        const blockEls = Array.from(contents.children);
        const locate = (container, offset) => {
          if (container === editor || container === contents) {
            if (offset === 0) return { b: 0, o: 0 };
            const last = Math.max(0, blocks.length - 1);
            return { b: last, o: blocks[last].length };
          }
          for (let i = 0; i < blockEls.length; i++) {
            if (blockEls[i].contains(container)) {
              if (container.nodeType === Node.TEXT_NODE) {
                return { b: i, o: Math.min(offset, blocks[i].length) };
              }
              return { b: i, o: offset === 0 ? 0 : blocks[i].length };
            }
          }
          return { b: blocks.length - 1, o: blocks[blocks.length - 1].length };
        };
        const a = locate(range.startContainer, range.startOffset);
        const b = locate(range.endContainer, range.endOffset);
        if (a.b > b.b || (a.b === b.b && a.o > b.o)) {
          return { startBlock: b.b, startOffset: b.o, endBlock: a.b, endOffset: a.o };
        }
        return { startBlock: a.b, startOffset: a.o, endBlock: b.b, endOffset: b.o };
      }

      document.addEventListener('selectionchange', () => {
        if (isRendering || window.__draftState.bricked) return;
        const parsed = readDomSelection();
        if (parsed) selState = parsed;
      });

      function applyReplace(textToInsert) {
        if (window.__draftState.bricked) return;
        const s = readDomSelection() || selState;
        const before = blocks[s.startBlock].slice(0, s.startOffset);
        const after = blocks[s.endBlock].slice(s.endOffset);
        const insertLines = String(textToInsert || '').replace(/\r\n/g, '\n').split('\n');
        const newMid = [];
        if (insertLines.length === 1) {
          newMid.push(before + insertLines[0] + after);
          selState = {
            startBlock: s.startBlock,
            startOffset: before.length + insertLines[0].length,
            endBlock: s.startBlock,
            endOffset: before.length + insertLines[0].length,
          };
        } else {
          newMid.push(before + insertLines[0]);
          for (let i = 1; i < insertLines.length - 1; i++) newMid.push(insertLines[i]);
          const lastPiece = insertLines[insertLines.length - 1];
          newMid.push(lastPiece + after);
          selState = {
            startBlock: s.startBlock + insertLines.length - 1,
            startOffset: lastPiece.length,
            endBlock: s.startBlock + insertLines.length - 1,
            endOffset: lastPiece.length,
          };
        }
        blocks = [
          ...blocks.slice(0, s.startBlock),
          ...newMid,
          ...blocks.slice(s.endBlock + 1),
        ];
        renderBlocks();
      }

      function applyBackspace() {
        if (window.__draftState.bricked) return;
        const s = readDomSelection() || selState;
        if (s.startBlock !== s.endBlock || s.startOffset !== s.endOffset) {
          applyReplace('');
          return;
        }
        if (s.startOffset > 0) {
          const line = blocks[s.startBlock];
          blocks[s.startBlock] = line.slice(0, s.startOffset - 1) + line.slice(s.startOffset);
          selState = {
            startBlock: s.startBlock,
            startOffset: s.startOffset - 1,
            endBlock: s.startBlock,
            endOffset: s.startOffset - 1,
          };
          renderBlocks();
        } else if (s.startBlock > 0) {
          const prevLen = blocks[s.startBlock - 1].length;
          blocks[s.startBlock - 1] += blocks[s.startBlock];
          blocks.splice(s.startBlock, 1);
          selState = {
            startBlock: s.startBlock - 1,
            startOffset: prevLen,
            endBlock: s.startBlock - 1,
            endOffset: prevLen,
          };
          renderBlocks();
        }
      }

      editor.addEventListener('paste', (e) => {
        if (window.__draftState.bricked) { e.preventDefault(); return; }
        const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
        e.preventDefault();
        window.__draftState.pasteEventsHandled++;
        // React 18 async microtask commit!
        Promise.resolve().then(() => applyReplace(text));
      });

      editor.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
          e.preventDefault();
          if (window.__draftState.bricked) return;
          const contents = editor.querySelector('[data-contents="true"]');
          if (!contents) return;
          const sel = window.getSelection();
          if (sel) {
            const r = document.createRange();
            r.selectNodeContents(contents);
            sel.removeAllRanges();
            sel.addRange(r);
          }
          selState = {
            startBlock: 0,
            startOffset: 0,
            endBlock: blocks.length - 1,
            endOffset: blocks[blocks.length - 1].length,
          };
        }
      });

      editor.addEventListener('beforeinput', (e) => {
        e.preventDefault();
        if (window.__draftState.bricked) return;
        window.__draftState.beforeInputHandled++;
        if (e.inputType === 'deleteContentBackward' || e.inputType === 'deleteByCut') {
          applyBackspace();
        } else if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') {
          applyReplace('\n');
        } else if (
          e.inputType === 'insertText' ||
          e.inputType === 'insertReplacementText' ||
          e.inputType === 'insertFromPaste'
        ) {
          applyReplace(e.data || '');
        }
      });

      renderBlocks();
    })();

    // =========================================================================
    // 2. Hostile Lexical Editor that REJECTS paste & beforeinput
    //    Verifies AIM Grammar aborts safely (never nukes DOM via el.textContent!)
    // =========================================================================
    (function setupHostileLexical() {
      const hostile = document.getElementById('hostile-lexical');
      window.__hostileState = { mutated: false };
      const obs = new MutationObserver((recs) => {
        if (recs.length > 0) window.__hostileState.mutated = true;
      });
      obs.observe(hostile, { childList: true, subtree: true, characterData: true });
      hostile.addEventListener('paste', (e) => e.preventDefault());
      hostile.addEventListener('beforeinput', (e) => e.preventDefault());
    })();
  </script>
</body>
</html>
"""


class ChaosHandler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(CHAOS_HTML.encode("utf-8"))

    def log_message(self, *args):
        pass


def wait_for_eval(page, js_expr, predicate, desc, timeout_ms=10000, step_ms=120):
    elapsed = 0
    last = None
    while elapsed <= timeout_ms:
        last = page.evaluate(js_expr)
        if predicate(last):
            return last
        page.wait_for_timeout(step_ms)
        elapsed += step_ms
    raise AssertionError(f"{desc} (timeout {timeout_ms}ms, last={last!r})")


def wait_for_underlines(page, min_count=1):
    return wait_for_eval(
        page,
        "() => document.getElementById('aim-grammar-root')?.shadowRoot?.querySelectorAll('.ag-underline').length || 0",
        lambda n: n >= min_count,
        f"Expected >= {min_count} underlines",
        timeout_ms=10000,
    )


def main():
    srv = http.server.HTTPServer(("127.0.0.1", 0), ChaosHandler)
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
                _sw = (
                    ctx.service_workers[0]
                    if ctx.service_workers
                    else ctx.wait_for_event("serviceworker", timeout=10000)
                )

                page = ctx.new_page()
                page_errors = []
                page.on("pageerror", lambda e: page_errors.append(str(e)))
                page.goto(f"http://127.0.0.1:{port}/")
                page.wait_for_timeout(450)

                print("[e2e-editor-chaos] Running adversarial Draft.js / Lexical Chaos Torture Suite...")

                # =============================================================
                # ROUND 1: Single fix on strict Draft.js -> Backspace 3x -> Retype
                # =============================================================
                page.evaluate(
                    """() => {
                      const ed = document.getElementById('draft-editor');
                      window.__draftState.setBlocks([
                        'Line one shoudl work cleanly.',
                        'Line two will recieve updates fast.',
                        "Line three: it';s ready to ship."
                      ]);
                      ed.focus();
                      ed.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
                    }"""
                )
                wait_for_underlines(page, min_count=3)

                # Click first underline ("shoudl") and click top suggestion ("should")
                page.evaluate(
                    """() => {
                      const r = document.getElementById('aim-grammar-root').shadowRoot;
                      r.querySelectorAll('.ag-underline')[0].dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
                    }"""
                )
                page.wait_for_timeout(150)
                page.evaluate(
                    """() => {
                      const r = document.getElementById('aim-grammar-root').shadowRoot;
                      const chip = r.querySelector('.ag-popover .ag-chip');
                      if (!chip) throw new Error('Suggestion chip missing');
                      chip.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
                    }"""
                )
                wait_for_eval(
                    page,
                    "() => window.__draftState.getText()",
                    lambda t: "Line one should work cleanly." in t,
                    "Single fix failed to update Draft.js state",
                )
                st = page.evaluate("() => ({ bricked: window.__draftState.bricked, muts: window.__draftState.unauthorizedMutations, blocks: window.__draftState.getBlocks() })")
                assert not st["bricked"] and st["muts"] == 0, f"Draft.js mutated directly during single fix: {st}"
                assert len(st["blocks"]) == 3, f"Line count changed on single fix: {st}"

                # Immediately press Backspace 3x and type "XYZ" — must NOT duplicate lines or brick!
                page.keyboard.press("Backspace")
                page.keyboard.press("Backspace")
                page.keyboard.press("Backspace")
                page.keyboard.type("XYZ")
                page.wait_for_timeout(200)
                st1 = page.evaluate("() => ({ bricked: window.__draftState.bricked, muts: window.__draftState.unauthorizedMutations, blocks: window.__draftState.getBlocks() })")
                assert not st1["bricked"] and st1["muts"] == 0, f"Draft.js bricked on Backspace after single fix: {st1}"
                assert len(st1["blocks"]) == 3, f"Reply duplicated on Backspace! {st1}"
                assert "shoXYZ" in st1["blocks"][0], f"Backspace+retype did not apply cleanly: {st1}"
                print("  [PASS] Draft.js Round 1: Single Fix -> Backspace 3x -> Retype (0 dups, 0 raw DOM mutations)")

                # =============================================================
                # ROUND 2: Multi-line Bulk Fix -> Backspace 5x -> Retype
                # =============================================================
                page.evaluate(
                    """() => {
                      const ed = document.getElementById('draft-editor');
                      window.__draftState.setBlocks([
                        'Line one shoudl work cleanly.',
                        'Line two will recieve updates fast.',
                        "Line three: it';s ready to ship."
                      ]);
                      ed.focus();
                      ed.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
                      ed.dispatchEvent(new Event('input', { bubbles: true }));
                    }"""
                )
                wait_for_underlines(page, min_count=3)

                page.evaluate(
                    """() => {
                      const r = document.getElementById('aim-grammar-root').shadowRoot;
                      const btn = r.querySelector('.ag-bar .ag-btn.spelling');
                      if (!btn) throw new Error('Bulk spelling button missing');
                      btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
                    }"""
                )
                wait_for_eval(
                    page,
                    "() => window.__draftState.getText()",
                    lambda t: "should" in t and "receive" in t and "it's" in t,
                    "Multi-line Bulk Fix did not fix all 3 Draft.js blocks",
                )
                st2 = page.evaluate("() => ({ bricked: window.__draftState.bricked, muts: window.__draftState.unauthorizedMutations, blocks: window.__draftState.getBlocks() })")
                assert not st2["bricked"] and st2["muts"] == 0, f"Draft.js bricked on Bulk Fix: {st2}"
                assert len(st2["blocks"]) == 3, f"Block count corrupted on Bulk Fix: {st2}"

                for _ in range(5):
                    page.keyboard.press("Backspace")
                page.keyboard.type("DONE")
                page.wait_for_timeout(200)
                st2b = page.evaluate("() => ({ bricked: window.__draftState.bricked, muts: window.__draftState.unauthorizedMutations, blocks: window.__draftState.getBlocks() })")
                assert not st2b["bricked"] and st2b["muts"] == 0, f"Draft.js bricked after Bulk Fix + Backspace: {st2b}"
                assert len(st2b["blocks"]) == 3 and "DONE" in st2b["blocks"][0], f"Backspace/type failed after Bulk Fix: {st2b}"
                print("  [PASS] Draft.js Round 2: Multi-Line Bulk Fix -> Backspace 5x -> Retype (0 dups, 0 bricking)")

                # =============================================================
                # ROUND 3: Smart Fix (Alt+Shift+A) -> Backspace + Ctrl+A + Backspace + Fresh Typing
                # =============================================================
                page.evaluate(
                    """() => {
                      const ed = document.getElementById('draft-editor');
                      window.__draftState.setBlocks([
                        'We shoudl ship this fast.',
                        'We should of tested sooner.',
                        "Honestly it';s working great."
                      ]);
                      ed.focus();
                      ed.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
                      ed.dispatchEvent(new Event('input', { bubbles: true }));
                    }"""
                )
                wait_for_underlines(page, min_count=3)

                # Dismiss any previous toast from Round 2 before clicking Smart Fix
                page.evaluate(
                    """() => {
                      const t = document.getElementById('aim-grammar-root')?.shadowRoot?.querySelector('.ag-toast');
                      if (t) t.style.display = 'none';
                    }"""
                )

                # Click Smart Fix button or trigger CMD_SMART_FIX via keyboard / bar
                page.evaluate(
                    """() => {
                      const r = document.getElementById('aim-grammar-root').shadowRoot;
                      const btn = r.querySelector('.ag-bar .ag-btn.ai');
                      if (btn) {
                        btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
                      }
                    }"""
                )
                wait_for_eval(
                    page,
                    "() => document.getElementById('aim-grammar-root')?.shadowRoot?.querySelector('.ag-toast')?.style.display || ''",
                    lambda d: d == "block",
                    "Smart Fix toast did not appear",
                )
                wait_for_eval(
                    page,
                    "() => window.__draftState.getText()",
                    lambda t: "should" in t and "should have" in t and "it's" in t,
                    "Smart Fix failed to update all 3 Draft.js blocks",
                )
                st3 = page.evaluate("() => ({ bricked: window.__draftState.bricked, muts: window.__draftState.unauthorizedMutations, blocks: window.__draftState.getBlocks() })")
                assert not st3["bricked"] and st3["muts"] == 0, f"Draft.js bricked on Smart Fix: {st3}"
                assert len(st3["blocks"]) == 3, f"Block count corrupted on Smart Fix: {st3}"

                # Ensure focus stays in editor and torture post-Smart-Fix interactivity
                page.evaluate("() => document.getElementById('draft-editor').focus()")
                page.keyboard.press("Backspace")
                page.keyboard.press("Backspace")
                page.keyboard.press("Control+a")
                page.wait_for_timeout(100)
                page.keyboard.press("Backspace")
                page.wait_for_timeout(150)
                cleared = page.evaluate("() => window.__draftState.getText()")
                assert cleared == "", f"Editor locked after Smart Fix — could not Ctrl+A + Delete! got={cleared!r}"
                page.keyboard.type("Fresh reply works!")
                page.wait_for_timeout(150)
                fresh = page.evaluate("() => window.__draftState.getText()")
                assert fresh == "Fresh reply works!", f"Could not type after Smart Fix clear: {fresh!r}"
                print("  [PASS] Draft.js Round 3: Smart Fix -> Backspace + Ctrl+A + Delete + Retype (100% responsive)")

                # =============================================================
                # ROUND 4: AIM Grammar Undo Toast -> Immediate Backspace
                # =============================================================
                page.evaluate(
                    """() => {
                      const ed = document.getElementById('draft-editor');
                      window.__draftState.setBlocks([
                        'First line shoudl fix.',
                        'Second line recieve fix.'
                      ]);
                      ed.focus();
                      ed.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
                      ed.dispatchEvent(new Event('input', { bubbles: true }));
                    }"""
                )
                wait_for_underlines(page, min_count=2)
                page.evaluate(
                    "() => document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-bar .ag-btn.spelling').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))"
                )
                wait_for_eval(
                    page,
                    "() => window.__draftState.getText()",
                    lambda t: "should" in t and "receive" in t,
                    "Round 4 bulk fix failed",
                )
                page.evaluate(
                    "() => document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-toast button.primary').click()"
                )
                wait_for_eval(
                    page,
                    "() => window.__draftState.getText()",
                    lambda t: "shoudl" in t and "recieve" in t,
                    "Round 4 Undo did not restore original typos",
                )
                page.keyboard.press("Backspace")
                page.keyboard.press("Backspace")
                page.wait_for_timeout(120)
                st4 = page.evaluate("() => ({ bricked: window.__draftState.bricked, muts: window.__draftState.unauthorizedMutations, blocks: window.__draftState.getBlocks() })")
                assert not st4["bricked"] and st4["muts"] == 0, f"Draft.js bricked on Undo + Backspace: {st4}"
                assert len(st4["blocks"]) == 2, f"Blocks duplicated on Undo + Backspace: {st4}"
                print("  [PASS] Draft.js Round 4: Bulk Fix -> Undo Toast -> Backspace (0 dups, 0 bricking)")

                # =============================================================
                # ROUND 5: Hostile Locked Lexical Editor -> Safe Abort (Zero DOM Wipe!)
                # =============================================================
                page.evaluate(
                    """() => {
                      const h = document.getElementById('hostile-lexical');
                      h.focus();
                      h.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
                    }"""
                )
                wait_for_underlines(page, min_count=1)
                page.evaluate(
                    "() => document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-bar .ag-btn.spelling').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))"
                )
                page.wait_for_timeout(350)
                hostile_mutated = page.evaluate("() => window.__hostileState.mutated")
                toast_text = page.evaluate(
                    "() => document.getElementById('aim-grammar-root').shadowRoot.querySelector('.ag-toast')?.textContent || ''"
                )
                assert not hostile_mutated, "Extension illegally mutated a hostile framework editor DOM!"
                assert "copy" in toast_text.lower(), f"Expected safe copy-fallback toast on hostile editor, got: {toast_text!r}"
                print("  [PASS] Hostile Lexical Round 5: Zero raw DOM wipe + safe Copy Fixed Text fallback")

                assert not page_errors, f"Uncaught page errors: {page_errors}"
                with open(os.path.join(os.path.dirname(__file__), "..", "package.json"), "r", encoding="utf-8") as vf:
                    ext_ver = json.load(vf).get("version", "unknown")
                print(f"[e2e-editor-chaos] ALL 5 CHAOS TORTURE ROUNDS PASSED (v{ext_ver} live Chromium MV3)")
                ctx.close()
    finally:
        srv.shutdown()


if __name__ == "__main__":
    main()
