// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  compileReadingCompanionGlossary,
  mergeSettings,
  parseReadingCompanionGlossaryJson,
  toContentScriptSettings,
} from '@aim-grammar/core';
import {
  READING_COMPANION_HIGHLIGHT_NAME,
  ReadingCompanionPageHighlighter,
} from '../src/content/readingCompanionHighlighter.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');
const glossaryJsonText = readFileSync(
  resolve(repoRoot, 'packages/core/reading-companion/historical_glossary_v1.json'),
  'utf8',
);

describe('Phase I.5 (#133): CSS.highlights Read-Only Webpage Highlighter, 4-Host Lazy Gate & Privacy Firewall', () => {
  const originalCSS = (globalThis as Record<string, unknown>).CSS;
  const originalStaticRange = (globalThis as Record<string, unknown>).StaticRange;
  const originalHighlight = (globalThis as Record<string, unknown>).Highlight;
  const originalChrome = (globalThis as Record<string, unknown>).chrome;
  const originalFetch = globalThis.fetch;

  let highlightRegistry: Map<string, { ranges: Array<{ startContainer: Node; startOffset: number; endOffset: number }> }>;

  beforeEach(() => {
    document.body.innerHTML = '';
    highlightRegistry = new Map();

    class MockStaticRange {
      startContainer: Node;
      startOffset: number;
      endContainer: Node;
      endOffset: number;
      collapsed: boolean;
      constructor(init: {
        startContainer: Node;
        startOffset: number;
        endContainer: Node;
        endOffset: number;
      }) {
        this.startContainer = init.startContainer;
        this.startOffset = init.startOffset;
        this.endContainer = init.endContainer;
        this.endOffset = init.endOffset;
        this.collapsed =
          init.startContainer === init.endContainer && init.startOffset === init.endOffset;
      }
    }

    class MockHighlight {
      ranges: Array<{ startContainer: Node; startOffset: number; endOffset: number }>;
      constructor(...ranges: Array<{ startContainer: Node; startOffset: number; endOffset: number }>) {
        this.ranges = ranges;
      }
    }

    (globalThis as Record<string, unknown>).StaticRange = MockStaticRange;
    (globalThis as Record<string, unknown>).Highlight = MockHighlight;
    (globalThis as Record<string, unknown>).CSS = {
      highlights: highlightRegistry,
    };
  });

  afterEach(() => {
    (globalThis as Record<string, unknown>).CSS = originalCSS;
    (globalThis as Record<string, unknown>).StaticRange = originalStaticRange;
    (globalThis as Record<string, unknown>).Highlight = originalHighlight;
    (globalThis as Record<string, unknown>).chrome = originalChrome;
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('Guardrail 4.1: adds ZERO new permissions or upfront host_permissions to manifest.json', () => {
    const manifest = JSON.parse(
      readFileSync(resolve(repoRoot, 'apps/extension/public/manifest.json'), 'utf8'),
    ) as {
      permissions?: string[];
      host_permissions?: string[];
    };
    expect(manifest.permissions).toEqual([
      'storage',
      'activeTab',
      'offscreen',
      'unlimitedStorage',
    ]);
    expect(manifest.host_permissions).toEqual([
      'http://localhost/*',
      'http://127.0.0.1/*',
      'https://huggingface.co/*',
      'https://*.hf.co/*',
    ]);
  });

  it('Guardrail 4.2 & 4.3: stays dormant by default, performs ZERO DOM mutations via CSS.highlights + StaticRange on a 150,000-word book HTML page in <50ms slices, skips code/inputs, and auto-locks under examSafeMode', async () => {
    const pack = parseReadingCompanionGlossaryJson(glossaryJsonText);
    const compiledGlossary = compileReadingCompanionGlossary(pack);
    let loadCalls = 0;

    // Build a 150,000+ word single-page classic literature DOM + excluded editable/code/hidden nodes
    const chapterParagraph =
      'Forsooth, methinks the apothecary and the gaoler tarried betimes near the wainscot while ordinary modern readers followed every clear contemporary sentence without interruption. ';
    // 25 words per sentence * 30 = 750 words per <p>; 205 paragraphs = ~153,750 words
    const bigParaText = chapterParagraph.repeat(30);
    const article = document.createElement('article');
    for (let i = 0; i < 205; i++) {
      const p = document.createElement('p');
      p.textContent = bigParaText;
      article.appendChild(p);
    }

    const excludedWrap = document.createElement('div');
    excludedWrap.innerHTML = `
      <textarea id="ed-ta">Forsooth methinks betimes</textarea>
      <div id="ed-ce" contenteditable="true">Forsooth methinks betimes</div>
      <pre><code>const forsooth = "methinks betimes";</code></pre>
      <div hidden>Forsooth hidden methinks</div>
      <div style="display:none">Forsooth display-none methinks</div>
    `;
    document.body.append(article, excludedWrap);

    const htmlBefore = document.body.innerHTML;
    let domMutationCount = 0;
    const observer = new MutationObserver((mutations) => {
      domMutationCount += mutations.length;
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });

    const highlighter = new ReadingCompanionPageHighlighter({
      loadGlossary: async () => {
        loadCalls++;
        return compiledGlossary;
      },
      onOpenGloss: () => {},
      onCloseUnpinnedGloss: () => {},
      isOverlayEvent: () => false,
    });

    // 1. Default settings ('off', pageHighlighter: false) -> 0 glossary loads, 0 highlights, 0 DOM mutations
    await highlighter.sync(toContentScriptSettings(DEFAULT_SETTINGS), 'standardebooks.org');
    expect(loadCalls).toBe(0);
    expect(highlightRegistry.has(READING_COMPANION_HIGHLIGHT_NAME)).toBe(false);
    expect(domMutationCount).toBe(0);

    // 2. Density 'many' but page highlighter NOT opted-in on news site -> still 0 loads & 0 highlights
    const densityOnly = toContentScriptSettings(
      mergeSettings({
        readingCompanionDensity: 'many',
        readingCompanionPageHighlighter: false,
        readingCompanionSites: { 'standardebooks.org': true },
      }),
    );
    await highlighter.sync(densityOnly, 'news.ycombinator.com');
    expect(loadCalls).toBe(0);
    expect(highlightRegistry.has(READING_COMPANION_HIGHLIGHT_NAME)).toBe(false);

    // 3. Opted-in domain ('standardebooks.org') -> chunked idle slices highlight terms with 0 DOM mutations
    await highlighter.sync(densityOnly, 'standardebooks.org');
    for (let tick = 0; tick < 60; tick++) {
      await new Promise((r) => setTimeout(r, 5));
      if (highlightRegistry.has(READING_COMPANION_HIGHLIGHT_NAME)) {
        // Wait until slice queue settles
      }
    }

    expect(loadCalls).toBe(1);
    const stats = highlighter.getStats();
    expect(stats.active).toBe(true);
    expect(stats.totalHighlights).toBeGreaterThan(0);
    expect(stats.lastSliceMaxMs).toBeLessThan(50);

    // Zero DOM text-node wrapping or mutations
    expect(domMutationCount).toBe(0);
    expect(document.body.innerHTML).toBe(htmlBefore);

    const registered = highlightRegistry.get(READING_COMPANION_HIGHLIGHT_NAME);
    expect(registered).toBeTruthy();
    for (const rng of registered!.ranges) {
      const parentEl = rng.startContainer.parentElement;
      expect(parentEl?.tagName).toBe('P');
    }

    // 4. Enabling Academic Exam-Safe Lock immediately disables & clears CSS.highlights
    const examLocked = toContentScriptSettings(
      mergeSettings({
        readingCompanionDensity: 'many',
        readingCompanionSites: { 'standardebooks.org': true },
        examSafeMode: true,
      }),
    );
    await highlighter.sync(examLocked, 'standardebooks.org');
    expect(highlighter.getStats().active).toBe(false);
    expect(highlightRegistry.has(READING_COMPANION_HIGHLIGHT_NAME)).toBe(false);
    expect(domMutationCount).toBe(0);

    observer.disconnect();
    highlighter.disable();
  });

  it('Guardrail 5 & Gate 4: enforces 0-fetch cold-boot gate in background, Vocabulary Bank roundtrip, and Privacy Firewall block on external glossary packs', async () => {
    const memStore: Record<string, unknown> = {};
    const extOrigin = 'chrome-extension://testext/';
    (globalThis as Record<string, unknown>).chrome = {
      runtime: {
        id: 'testext',
        getURL: (p: string) => `${extOrigin}${p}`,
        getManifest: () => ({ version: '1.9.9' }),
      },
      storage: {
        local: {
          get: async (key: string | string[]) => {
            if (typeof key === 'string') return { [key]: memStore[key] };
            const out: Record<string, unknown> = {};
            for (const k of key) out[k] = memStore[k];
            return out;
          },
          set: async (obj: Record<string, unknown>) => {
            Object.assign(memStore, obj);
          },
        },
      },
      tabs: {
        query: async () => [],
        sendMessage: async () => {},
      },
    };

    let glossaryAssetFetches = 0;
    let externalUrlFetches = 0;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('assets/reading-companion/historical_glossary_v1.json')) {
        glossaryAssetFetches++;
        return new Response(glossaryJsonText, { status: 200 });
      }
      externalUrlFetches++;
      return new Response(glossaryJsonText, { status: 200 });
    }) as typeof fetch;

    const { handleExtensionRequest } = await import('../src/background/index.js');
    const adminSender = { id: 'testext', url: `${extOrigin}dashboard.html` };
    const contentSender = {
      id: 'testext',
      url: 'https://standardebooks.org/ebooks/book',
      tab: { id: 1, url: 'https://standardebooks.org/ebooks/book' } as chrome.tabs.Tab,
    };

    // 1. Default 'off' -> 0 fetches
    const offRes = (await handleExtensionRequest(
      { type: 'GET_READING_COMPANION_GLOSSARY' },
      contentSender,
    )) as { pack: unknown };
    expect(offRes.pack).toBeNull();
    expect(glossaryAssetFetches).toBe(0);

    // 2. External glossary fetch blocked for content scripts, Offline-Only, and Exam-Safe
    await expect(
      handleExtensionRequest(
        { type: 'FETCH_EXTERNAL_GLOSSARY_PACK', url: 'https://example.org/ext.json' },
        contentSender,
      ),
    ).rejects.toThrow(/Unauthorized sender/);

    await handleExtensionRequest(
      { type: 'UPDATE_SETTINGS', settings: { offlineOnly: true, examSafeMode: false } },
      adminSender,
    );
    await expect(
      handleExtensionRequest(
        { type: 'FETCH_EXTERNAL_GLOSSARY_PACK', url: 'https://example.org/ext.json' },
        adminSender,
      ),
    ).rejects.toThrow(/Offline-Only/);
    expect(externalUrlFetches).toBe(0);

    await handleExtensionRequest(
      { type: 'UPDATE_SETTINGS', settings: { offlineOnly: false, examSafeMode: true } },
      adminSender,
    );
    await expect(
      handleExtensionRequest(
        { type: 'FETCH_EXTERNAL_GLOSSARY_PACK', url: 'https://example.org/ext.json' },
        adminSender,
      ),
    ).rejects.toThrow(/Exam-Safe/);
    expect(externalUrlFetches).toBe(0);

    // Also verify GET_READING_COMPANION_GLOSSARY returns null with 0 fetches while Exam-Safe is ON
    await handleExtensionRequest(
      { type: 'UPDATE_SETTINGS', settings: { readingCompanionDensity: 'medium' } },
      adminSender,
    );
    const examBlockedRes = (await handleExtensionRequest(
      { type: 'GET_READING_COMPANION_GLOSSARY' },
      contentSender,
    )) as { pack: unknown };
    expect(examBlockedRes.pack).toBeNull();
    expect(glossaryAssetFetches).toBe(0);

    // 3. Turn Exam-Safe OFF -> lazy glossary loads once, Vocabulary Bank saves, and opt-in external fetch logs in Privacy Firewall
    await handleExtensionRequest(
      { type: 'UPDATE_SETTINGS', settings: { examSafeMode: false, offlineOnly: false } },
      adminSender,
    );
    const activeRes = (await handleExtensionRequest(
      { type: 'GET_READING_COMPANION_GLOSSARY' },
      contentSender,
    )) as { pack: { entries: unknown[] } | null };
    expect(activeRes.pack?.entries.length).toBeGreaterThanOrEqual(800);
    expect(glossaryAssetFetches).toBe(1);

    const savedState = (await handleExtensionRequest(
      {
        type: 'SAVE_VOCABULARY_WORD',
        entry: {
          word: 'forsooth',
          surfaceWord: 'Forsooth',
          pos: 'adv',
          gloss: 'In truth; indeed; certainly.',
          synonyms: ['indeed', 'truly'],
          era: 'early_modern',
          eraNote: 'Common in Early Modern literature',
          sourceHost: 'standardebooks.org',
        },
      },
      contentSender,
    )) as { settings: { savedVocabularyWords: string[] } };
    expect(savedState.settings.savedVocabularyWords).toEqual(['forsooth']);

    const extPackRes = (await handleExtensionRequest(
      { type: 'FETCH_EXTERNAL_GLOSSARY_PACK', url: 'https://example.org/ext.json' },
      adminSender,
    )) as { packId: string; entryCount: number };
    expect(extPackRes.packId).toBe('historical_glossary_v1');
    expect(externalUrlFetches).toBe(1);

    const privacy = (await handleExtensionRequest(
      { type: 'GET_PRIVACY_AUDIT' },
      adminSender,
    )) as { audit: { totalExternalBytes: number; events: Array<{ action: string }> } };
    expect(privacy.audit.totalExternalBytes).toBeGreaterThan(0);
    expect(privacy.audit.events[0]?.action).toBe('external_glossary_fetch');
  });
});
