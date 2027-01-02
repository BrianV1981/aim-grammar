/**
 * AIM Grammar — Zero-Account Anonymous Ticketing Portal (Cloudflare Worker)
 *
 * Lets any AIM Grammar user report bugs, false positives, or typo packs without
 * needing a GitHub account. Protects BrianV1981/aim-grammar with:
 *   1. Cloudflare Turnstile server-side siteverify (action + hostname allowlist)
 *   2. Per-IP hourly rate limiting (hashed IP via Cache API — zero raw IP storage)
 *   3. Strict 14 KB body limit + honeypot check
 *   4. @mention & cross-repo reference scrubbing
 *   5. Scoped GitHub Issues: Read & Write secret (never exposed to clients)
 */

const MAX_BODY_BYTES = 14_000;
const MAX_TITLE_CHARS = 160;
const MAX_FIELD_CHARS = 8_000;
const EXPECTED_ACTION = 'submit_ticket';
const ALLOWED_CATEGORIES = new Set(['bug', 'false_positive', 'typo_pack', 'feature']);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripControlChars(str) {
  return String(str ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

/**
 * Neutralizes GitHub @mentions and cross-repo issue references using zero-width
 * spaces (\u200B) so anonymous reports can never spam-ping unrelated GitHub users
 * or repositories — and never toggle backtick parity inside Markdown code spans.
 */
export function scrubGithubMentions(text) {
  return stripControlChars(text)
    .replace(/(^|[^A-Za-z0-9_])@([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?)/g, '$1@\u200B$2')
    .replace(/\b([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)\b/g, '$1/\u200B$2#\u200B$3');
}

/**
 * Formats a single-line inline CommonMark code span using an N+1 backtick fence
 * after collapsing newlines and neutralizing mentions/cross-repo references.
 */
export function formatInlineCodeSpan(text, maxLen = 200) {
  const cleaned = scrubGithubMentions(text).replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
  if (!cleaned) return '';
  let maxRun = 0;
  for (const m of cleaned.matchAll(/`+/g)) {
    if (m[0].length > maxRun) maxRun = m[0].length;
  }
  const fence = '`'.repeat(maxRun + 1);
  const pad = cleaned.startsWith('`') || cleaned.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${cleaned}${pad}${fence}`;
}

async function readBoundedText(request, maxBytes) {
  const clHeader = request.headers.get('content-length');
  if (clHeader) {
    const declared = Number.parseInt(clHeader, 10);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new PayloadTooLargeError();
    }
  }
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new PayloadTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

class PayloadTooLargeError extends Error {
  constructor() {
    super('Request body exceeds maximum allowed size.');
    this.name = 'PayloadTooLargeError';
  }
}

async function sha256Hex(input) {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function checkAndIncrementRateLimit(clientIp, maxPerHour, cacheImpl) {
  const cache = cacheImpl ?? (typeof caches !== 'undefined' ? caches.default : null);
  if (!cache || maxPerHour <= 0) return { allowed: true, remaining: maxPerHour };

  const hourBucket = Math.floor(Date.now() / 3_600_000);
  const ipHash = await sha256Hex(`${clientIp}:${hourBucket}`);
  const cacheKey = new Request(`https://rate-limit.internal/${ipHash}`);
  const existing = await cache.match(cacheKey);
  let count = 0;
  if (existing) {
    const parsed = Number.parseInt(await existing.text(), 10);
    if (Number.isFinite(parsed) && parsed > 0) count = parsed;
  }

  if (count >= maxPerHour) {
    return { allowed: false, remaining: 0 };
  }

  const nextCount = count + 1;
  await cache.put(
    cacheKey,
    new Response(String(nextCount), {
      headers: {
        'Content-Type': 'text/plain',
        'Cache-Control': 'public, max-age=3600',
      },
    }),
  );
  return { allowed: true, remaining: Math.max(0, maxPerHour - nextCount) };
}

export async function verifyTurnstileToken({
  token,
  secret,
  clientIp,
  expectedHostnames,
  fetchImpl = fetch,
}) {
  if (
    typeof token !== 'string' ||
    token.length === 0 ||
    token.length > 2048 ||
    typeof secret !== 'string' ||
    !secret.trim() ||
    expectedHostnames.size === 0
  ) {
    return { ok: false, reason: 'invalid_token_or_config' };
  }

  try {
    const form = new URLSearchParams({
      secret,
      response: token,
    });
    if (clientIp) form.set('remoteip', clientIp);

    const res = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body: form,
    });
    if (!res.ok) {
      return { ok: false, reason: `siteverify_http_${res.status}` };
    }
    const result = await res.json();
    if (
      result?.success !== true ||
      result?.action !== EXPECTED_ACTION ||
      !expectedHostnames.has(String(result?.hostname || '').toLowerCase())
    ) {
      return { ok: false, reason: 'turnstile_mismatch' };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: 'siteverify_error' };
  }
}

export function buildGithubIssueMarkdown(payload) {
  const categoryLabels = {
    bug: 'Bug / Unexpected Behavior',
    false_positive: 'False Positive / Wrong Suggestion',
    typo_pack: 'Zero-PII Typo Pack Contribution',
    feature: 'Feature Request / UX Idea',
  };
  const catLabel = categoryLabels[payload.category] || 'Bug / Unexpected Behavior';
  const lines = [
    `### AIM Grammar Community Ticket (${catLabel})`,
    '',
  ];
  const safeVersion = payload.version ? formatInlineCodeSpan(payload.version, 32) : '';
  if (safeVersion) {
    lines.push(`- **Extension Version:** ${safeVersion}`);
  }
  const safeFlagged = payload.flaggedText ? formatInlineCodeSpan(payload.flaggedText, 200) : '';
  if (safeFlagged) {
    lines.push(`- **Flagged Text:** ${safeFlagged}`);
  }
  const safeRule = payload.ruleId ? formatInlineCodeSpan(payload.ruleId, 80) : '';
  if (safeRule) {
    lines.push(`- **Rule:** ${safeRule}`);
  }
  const safeExpected = payload.expectedFix ? formatInlineCodeSpan(payload.expectedFix, 200) : '';
  if (safeExpected) {
    lines.push(`- **Expected Fix:** ${safeExpected}`);
  }
  const safeSuggestions = payload.suggestions
    ? scrubGithubMentions(payload.suggestions).replace(/[\r\n]+/g, ' ').trim().slice(0, 300)
    : '';
  if (safeSuggestions) {
    lines.push(`- **Suggestions Shown:** ${safeSuggestions}`);
  }
  const safeDetails = payload.details
    ? scrubGithubMentions(payload.details).trim().slice(0, MAX_FIELD_CHARS)
    : '';
  if (safeDetails) {
    lines.push('', '#### Details', '', safeDetails);
  }
  lines.push(
    '',
    '---',
    '_Submitted anonymously (no GitHub account required) via **aim-grammar-tickets.aim-ecosystem.workers.dev** · Verified by Cloudflare Turnstile._',
  );
  return lines.join('\n');
}

function renderPortalHtml(sitekey, repoSlug) {
  const safeSitekey = escapeHtml(sitekey || '');
  const safeRepo = escapeHtml(repoSlug);
  const turnstileScript = safeSitekey
    ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>'
    : '';
  const turnstileWidget = safeSitekey
    ? `<div class="cf-turnstile" id="ts-widget" data-sitekey="${safeSitekey}" data-action="${EXPECTED_ACTION}" data-theme="dark"></div>`
    : '<div class="notice warn">Turnstile sitekey is not configured yet on this deployment.</div>';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AIM Grammar — Anonymous Ticket Portal</title>
  ${turnstileScript}
  <style>
    :root {
      color-scheme: dark;
      --bg: #070a0d;
      --card: #0e141b;
      --input: #090e13;
      --border: #1e2c3a;
      --accent: #00ffa3;
      --accent-fg: #05110b;
      --text: #e6f1ee;
      --muted: #8fa39e;
      --danger: #ff6b6b;
      --warn: #fbbf24;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: radial-gradient(circle at top right, rgba(0,255,163,0.08), transparent 45%), var(--bg);
      color: var(--text);
      padding: 28px 16px 48px;
    }
    .wrap { max-width: 720px; margin: 0 auto; }
    .badge {
      display: inline-flex; align-items: center; gap: 8px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase;
      color: var(--accent); background: rgba(0,255,163,0.08);
      border: 1px solid rgba(0,255,163,0.28); padding: 4px 10px; border-radius: 999px;
    }
    h1 { margin: 12px 0 6px; font-size: 26px; letter-spacing: -0.02em; }
    .sub { color: var(--muted); font-size: 14px; line-height: 1.55; margin: 0 0 20px; }
    .card {
      background: var(--card); border: 1px solid var(--border);
      border-radius: 14px; padding: 20px; display: flex; flex-direction: column; gap: 14px;
      box-shadow: 0 20px 50px rgba(0,0,0,0.45);
    }
    .privacy-box {
      background: rgba(0,255,163,0.06); border: 1px solid rgba(0,255,163,0.22);
      border-radius: 10px; padding: 11px 13px; font-size: 12.5px; line-height: 1.5; color: var(--muted);
    }
    .privacy-box strong { color: var(--text); }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    @media (max-width: 620px) { .grid { grid-template-columns: 1fr; } }
    label {
      display: flex; flex-direction: column; gap: 6px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted);
    }
    input, select, textarea {
      width: 100%; border-radius: 9px; border: 1px solid var(--border);
      background: var(--input); color: var(--text);
      padding: 10px 12px; font-size: 13.5px; font-family: inherit;
    }
    textarea { min-height: 130px; resize: vertical; line-height: 1.5; }
    input:focus, select:focus, textarea:focus {
      outline: none; border-color: var(--accent); box-shadow: 0 0 0 2px rgba(0,255,163,0.16);
    }
    .hp-field { position: absolute; left: -9999px; width: 1px; height: 1px; opacity: 0; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-top: 4px; }
    button {
      border: none; border-radius: 9px; padding: 11px 18px; cursor: pointer;
      background: var(--accent); color: var(--accent-fg);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase;
    }
    button:disabled { opacity: 0.55; cursor: not-allowed; }
    .notice {
      padding: 11px 13px; border-radius: 9px; font-size: 13px; line-height: 1.5; display: none;
    }
    .notice.ok { display: block; background: rgba(0,255,163,0.1); border: 1px solid rgba(0,255,163,0.35); color: var(--text); }
    .notice.err { display: block; background: rgba(255,107,107,0.1); border: 1px solid rgba(255,107,107,0.35); color: #ffd4d4; }
    .notice.warn { display: block; background: rgba(251,191,36,0.1); border: 1px solid rgba(251,191,36,0.35); color: #fde68a; }
    a { color: var(--accent); }
    footer { margin-top: 18px; text-align: center; font-size: 12px; color: var(--muted); }
  </style>
</head>
<body>
  <div class="wrap">
    <span class="badge">AIM GRAMMAR // ZERO-ACCOUNT TICKETS</span>
    <h1>Submit Feedback Without a GitHub Account</h1>
    <p class="sub">
      Report a wrong correction, bug, or Zero-PII typo pack straight into
      <a href="https://github.com/${safeRepo}/issues" target="_blank" rel="noreferrer">${safeRepo}</a>
      — no sign-in required.
    </p>

    <form class="card" id="ticket-form">
      <div class="privacy-box">
        <strong>Privacy Check Before You Submit:</strong> Submitted tickets become public GitHub issues on
        <code>${safeRepo}</code>. Review every field below and remove any personal names, emails, or private draft sentences.
      </div>

      <div class="grid">
        <label>
          Category
          <select id="category" name="category">
            <option value="false_positive">False Positive / Wrong Suggestion</option>
            <option value="bug">Bug / Unexpected Behavior</option>
            <option value="typo_pack">Zero-PII Typo Pack Contribution</option>
            <option value="feature">Feature Request / UX Idea</option>
          </select>
        </label>
        <label>
          AIM Grammar Version (Optional)
          <input id="version" name="version" maxlength="32" placeholder="e.g. 1.9.8" />
        </label>
      </div>

      <label>
        Short Title *
        <input id="title" name="title" required minlength="5" maxlength="160" placeholder="e.g. Fix Safe rewrote 'grey' to 'grew'" />
      </label>

      <div class="grid">
        <label>
          Flagged Text (Optional)
          <input id="flaggedText" name="flaggedText" maxlength="200" placeholder="e.g. grey" />
        </label>
        <label>
          Expected Fix (Optional)
          <input id="expectedFix" name="expectedFix" maxlength="200" placeholder="e.g. keep 'grey'" />
        </label>
      </div>

      <div class="grid">
        <label>
          Rule ID (Optional)
          <input id="ruleId" name="ruleId" maxlength="80" placeholder="e.g. SpellCheck" />
        </label>
        <label>
          Suggestions Shown (Optional)
          <input id="suggestions" name="suggestions" maxlength="300" placeholder="e.g. grew, gray" />
        </label>
      </div>

      <label>
        Details / Context *
        <textarea id="details" name="details" required maxlength="8000" placeholder="Describe what happened or paste your scrubbed report here."></textarea>
      </label>

      <input class="hp-field" type="text" id="website" name="website" tabindex="-1" autocomplete="off" />

      <div class="actions">
        <div>${turnstileWidget}</div>
        <button type="submit" id="submit-btn">SUBMIT TICKET</button>
      </div>

      <div id="status" class="notice" role="status"></div>
    </form>

    <footer>
      100% open-source · Rate-limited &amp; Turnstile-protected ·
      <a href="https://github.com/${safeRepo}/issues/new" target="_blank" rel="noreferrer">Prefer opening directly with your own GitHub account?</a>
    </footer>
  </div>

  <script>
    (function () {
      const qs = new URLSearchParams(window.location.search);
      const setVal = (id, key) => {
        const val = qs.get(key);
        if (val) {
          const el = document.getElementById(id);
          if (el) el.value = val;
        }
      };
      setVal('category', 'category');
      setVal('version', 'version');
      setVal('title', 'title');
      setVal('flaggedText', 'flagged');
      setVal('expectedFix', 'expected');
      setVal('ruleId', 'rule');
      setVal('suggestions', 'suggestions');
      setVal('details', 'details');
      if (!document.getElementById('details').value && qs.get('body')) {
        document.getElementById('details').value = qs.get('body');
      }

      const form = document.getElementById('ticket-form');
      const statusEl = document.getElementById('status');
      const btn = document.getElementById('submit-btn');

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        statusEl.className = 'notice';
        statusEl.textContent = '';

        const tsInput = form.querySelector('input[name="cf-turnstile-response"]');
        const token = tsInput ? tsInput.value : '';
        if (!token) {
          statusEl.className = 'notice err';
          statusEl.textContent = 'Please complete the human verification check first.';
          return;
        }

        btn.disabled = true;
        btn.textContent = 'SUBMITTING…';
        try {
          const res = await fetch('/api/tickets', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              category: document.getElementById('category').value,
              version: document.getElementById('version').value.trim(),
              title: document.getElementById('title').value.trim(),
              flaggedText: document.getElementById('flaggedText').value.trim(),
              expectedFix: document.getElementById('expectedFix').value.trim(),
              ruleId: document.getElementById('ruleId').value.trim(),
              suggestions: document.getElementById('suggestions').value.trim(),
              details: document.getElementById('details').value.trim(),
              website: document.getElementById('website').value,
              'cf-turnstile-response': token,
            }),
          });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            throw new Error(data.error || ('Submission failed (' + res.status + ')'));
          }
          statusEl.className = 'notice ok';
          statusEl.replaceChildren(
            document.createTextNode('Ticket created! Thank you for helping improve AIM Grammar: '),
          );
          const a = document.createElement('a');
          a.href = data.issueUrl;
          a.target = '_blank';
          a.rel = 'noreferrer';
          a.textContent = 'View GitHub Issue #' + data.issueNumber + ' →';
          statusEl.appendChild(a);
          form.reset();
        } catch (err) {
          statusEl.className = 'notice err';
          statusEl.textContent = err instanceof Error ? err.message : 'Unable to submit ticket.';
        } finally {
          btn.disabled = false;
          btn.textContent = 'SUBMIT TICKET';
          if (window.turnstile && typeof window.turnstile.reset === 'function') {
            window.turnstile.reset();
          }
        }
      });
    })();
  </script>
</body>
</html>`;
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export function createWorkerHandler({ fetchImpl = fetch, cacheImpl } = {}) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      const owner = env.GITHUB_OWNER || 'BrianV1981';
      const repo = env.GITHUB_REPO || 'aim-grammar';
      const repoSlug = `${owner}/${repo}`;

      if (request.method === 'GET' && url.pathname === '/health') {
        return jsonResponse({
          ok: true,
          service: 'aim-grammar-tickets',
          repo: repoSlug,
          turnstileConfigured: Boolean(env.TURNSTILE_SITEKEY && env.TURNSTILE_SECRET),
          githubConfigured: Boolean(env.GITHUB_TOKEN),
        });
      }

      if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
        return new Response(renderPortalHtml(env.TURNSTILE_SITEKEY || '', repoSlug), {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'X-Frame-Options': 'DENY',
            'Referrer-Policy': 'no-referrer',
            'Content-Security-Policy':
              "default-src 'none'; script-src 'unsafe-inline' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none';",
          },
        });
      }

      if (request.method === 'POST' && url.pathname === '/api/tickets') {
        const requestId = crypto.randomUUID();
        let rawBody;
        try {
          rawBody = await readBoundedText(request, MAX_BODY_BYTES);
        } catch (err) {
          if (err instanceof PayloadTooLargeError) {
            return jsonResponse({ ok: false, error: 'Ticket payload is too large (max 14 KB).' }, 413);
          }
          return jsonResponse({ ok: false, error: 'Invalid request stream.' }, 400);
        }

        let data;
        try {
          data = JSON.parse(rawBody);
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON payload.' }, 400);
        }

        // Silent honeypot rejection for automated spam scripts
        if (typeof data?.website === 'string' && data.website.trim().length > 0) {
          console.log(JSON.stringify({ event: 'honeypot_blocked', requestId }));
          return jsonResponse({ ok: false, error: 'Verification failed.' }, 403);
        }

        const title = stripControlChars(String(data?.title ?? ''))
          .replace(/[\r\n]+/g, ' ')
          .trim();
        const details = stripControlChars(String(data?.details ?? '')).trim();
        const category = ALLOWED_CATEGORIES.has(data?.category) ? data.category : 'bug';

        if (title.length < 5 || title.length > MAX_TITLE_CHARS) {
          return jsonResponse(
            { ok: false, error: `Title must be between 5 and ${MAX_TITLE_CHARS} characters.` },
            400,
          );
        }
        if (details.length < 5 || details.length > MAX_FIELD_CHARS) {
          return jsonResponse(
            { ok: false, error: `Details must be between 5 and ${MAX_FIELD_CHARS} characters.` },
            400,
          );
        }

        const clientIp =
          request.headers.get('CF-Connecting-IP') ||
          request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
          'unknown';

        const expectedHostnames = new Set(
          String(env.TURNSTILE_HOSTNAMES ?? '')
            .split(',')
            .map((h) => h.trim().toLowerCase())
            .filter(Boolean),
        );

        const ts = await verifyTurnstileToken({
          token: data?.['cf-turnstile-response'],
          secret: env.TURNSTILE_SECRET,
          clientIp: clientIp !== 'unknown' ? clientIp : undefined,
          expectedHostnames,
          fetchImpl,
        });

        if (!ts.ok) {
          console.log(JSON.stringify({ event: 'turnstile_rejected', requestId, reason: ts.reason }));
          return jsonResponse(
            { ok: false, error: 'Human verification failed. Please retry the verification widget.' },
            403,
          );
        }

        const maxPerHour = Number.parseInt(String(env.RATE_LIMIT_MAX_PER_HOUR ?? '5'), 10) || 5;
        const rate = await checkAndIncrementRateLimit(clientIp, maxPerHour, cacheImpl);
        if (!rate.allowed) {
          console.log(JSON.stringify({ event: 'rate_limited', requestId }));
          return jsonResponse(
            { ok: false, error: 'Too many tickets from this network. Please try again in an hour.' },
            429,
          );
        }

        if (!env.GITHUB_TOKEN) {
          console.error(JSON.stringify({ event: 'missing_github_token', requestId }));
          return jsonResponse(
            { ok: false, error: 'Ticketing portal is not configured yet. Please open an issue on GitHub.' },
            503,
          );
        }

        const safeTitle = scrubGithubMentions(`[Community] ${title}`)
          .replace(/[\r\n]+/g, ' ')
          .trim()
          .slice(0, 180);
        const markdownBody = buildGithubIssueMarkdown({
          category,
          version: String(data?.version ?? '').trim(),
          flaggedText: String(data?.flaggedText ?? '').trim(),
          ruleId: String(data?.ruleId ?? '').trim(),
          expectedFix: String(data?.expectedFix ?? '').trim(),
          suggestions: String(data?.suggestions ?? '').trim(),
          details,
        });

        const labels = [env.ISSUE_LABEL || 'community-report'];
        if (category === 'bug' || category === 'false_positive') labels.push('bug');
        else if (category === 'feature') labels.push('enhancement');

        try {
          const ghRes = await fetchImpl(`https://api.github.com/repos/${owner}/${repo}/issues`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${env.GITHUB_TOKEN}`,
              Accept: 'application/vnd.github+json',
              'Content-Type': 'application/json',
              'User-Agent': 'aim-grammar-tickets/1.0',
              'X-GitHub-Api-Version': '2022-11-28',
            },
            signal: AbortSignal.timeout(10_000),
            body: JSON.stringify({
              title: safeTitle,
              body: markdownBody,
              labels,
            }),
          });

          if (!ghRes.ok) {
            console.error(
              JSON.stringify({ event: 'github_api_error', requestId, status: ghRes.status }),
            );
            return jsonResponse(
              { ok: false, error: 'Upstream GitHub rejected the ticket. Please try again shortly.' },
              502,
            );
          }

          const created = await ghRes.json();
          console.log(
            JSON.stringify({
              event: 'ticket_created',
              requestId,
              issueNumber: created.number,
              category,
            }),
          );
          return jsonResponse(
            {
              ok: true,
              issueNumber: created.number,
              issueUrl: created.html_url,
            },
            201,
          );
        } catch (err) {
          console.error(
            JSON.stringify({
              event: 'github_fetch_failed',
              requestId,
              error: err instanceof Error ? err.message : String(err),
            }),
          );
          return jsonResponse({ ok: false, error: 'Failed to reach GitHub API.' }, 502);
        }
      }

      return jsonResponse({ ok: false, error: 'Not found' }, 404);
    },
  };
}

export default createWorkerHandler();
