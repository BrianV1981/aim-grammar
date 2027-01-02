import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildGithubIssueMarkdown,
  createWorkerHandler,
  formatInlineCodeSpan,
  scrubGithubMentions,
} from '../src/worker.js';

const PORTAL_HOST = 'aim-grammar-tickets.aim-ecosystem.workers.dev';
const PORTAL_ORIGIN = `https://${PORTAL_HOST}`;

function createMemoryCache() {
  const store = new Map();
  return {
    async match(req) {
      const val = store.get(req.url);
      return val ? new Response(val) : undefined;
    },
    async put(req, res) {
      store.set(req.url, await res.text());
    },
  };
}

const BASE_ENV = {
  GITHUB_OWNER: 'BrianV1981',
  GITHUB_REPO: 'aim-grammar',
  ISSUE_LABEL: 'community-report',
  TURNSTILE_SITEKEY: '0x4AAAAAAATESTSITEKEY',
  TURNSTILE_SECRET: '0x4AAAAAAATESTSECRET',
  TURNSTILE_HOSTNAMES: PORTAL_HOST,
  GITHUB_TOKEN: 'github_pat_test_dummy',
  RATE_LIMIT_MAX_PER_HOUR: '2',
};

test('GET / renders HTML portal with strict CSP and Turnstile sitekey', async () => {
  const worker = createWorkerHandler({ cacheImpl: createMemoryCache() });
  const res = await worker.fetch(new Request(`${PORTAL_ORIGIN}/`), BASE_ENV);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('0x4AAAAAAATESTSITEKEY'));
  assert.ok(html.includes('data-action="submit_ticket"'));
  assert.ok(res.headers.get('Content-Security-Policy')?.includes('challenges.cloudflare.com'));
  assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
});

test('GET /health reports readiness without exposing secrets', async () => {
  const worker = createWorkerHandler({ cacheImpl: createMemoryCache() });
  const res = await worker.fetch(new Request(`${PORTAL_ORIGIN}/health`), BASE_ENV);
  assert.equal(res.status, 200);
  const body = await res.text();
  assert.ok(!body.includes('TESTSECRET'));
  assert.ok(!body.includes('github_pat_test_dummy'));
  const json = JSON.parse(body);
  assert.equal(json.ok, true);
  assert.equal(json.turnstileConfigured, true);
  assert.equal(json.githubConfigured, true);
});

test('GRAM-037: scrubGithubMentions & formatInlineCodeSpan neutralize @mentions, cross-repo refs, and backtick breakouts without breaking enclosing code spans', () => {
  const clean = scrubGithubMentions(
    'Ping @torvalds, ``@linus, `code @octocat`, and see other/repo#42 about email@example.com',
  );
  assert.ok(!/(^|[^A-Za-z0-9_])@(?:torvalds|linus|octocat)\b/.test(clean));
  assert.ok(!/\bother\/repo#42\b/.test(clean));
  assert.ok(clean.includes('@\u200Btorvalds'));
  assert.ok(clean.includes('@\u200Blinus'));
  assert.ok(clean.includes('@\u200Boctocat'));
  assert.ok(clean.includes('other/\u200Brepo#\u200B42'));
  assert.ok(clean.includes('email@example.com'));

  // PoC: code-span breakout with inner backticks, mentions, cross-repo links, and newlines
  const md = buildGithubIssueMarkdown({
    category: 'false_positive',
    version: '1.9.8` @evil',
    flaggedText: 'hello @torvalds world',
    ruleId: 'SpellCheck',
    expectedFix: 'ping org/repo#1 `here`\nnew line',
    details: 'Inside ``@torvalds and `code @octocat`',
  });
  assert.ok(!/(^|[^A-Za-z0-9_])@(?:torvalds|evil|octocat)\b/.test(md));
  assert.ok(!/\borg\/repo#1\b/.test(md));
  assert.ok(md.includes('Flagged Text:** `hello @\u200Btorvalds world`'));
  assert.ok(md.includes('Expected Fix:** ``ping org/\u200Brepo#\u200B1 `here` new line``'));
  assert.ok(md.includes(PORTAL_HOST));

  assert.equal(formatInlineCodeSpan('`leading`'), '`` `leading` ``');
});

test('POST /api/tickets rejects honeypot, oversized body, and wrong Turnstile hostname/action without burning legitimate IP rate-limit quota', async () => {
  const cache = createMemoryCache();
  let turnstileShouldPass = false;
  const worker = createWorkerHandler({
    cacheImpl: cache,
    fetchImpl: async (url) => {
      if (String(url).includes('siteverify')) {
        return new Response(
          JSON.stringify(
            turnstileShouldPass
              ? { success: true, action: 'submit_ticket', hostname: PORTAL_HOST }
              : { success: true, action: 'wrong_action', hostname: 'evil.example.com' },
          ),
          { status: 200 },
        );
      }
      if (String(url) === 'https://api.github.com/repos/BrianV1981/aim-grammar/issues') {
        return new Response(
          JSON.stringify({
            number: 1001,
            html_url: 'https://github.com/BrianV1981/aim-grammar/issues/1001',
          }),
          { status: 201 },
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  });

  // 1. Oversized body (>14 KB)
  const bigRes = await worker.fetch(
    new Request(`${PORTAL_ORIGIN}/api/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Oversized', details: 'x'.repeat(15_000) }),
    }),
    BASE_ENV,
  );
  assert.equal(bigRes.status, 413);

  // 2. Honeypot field filled
  const hpRes = await worker.fetch(
    new Request(`${PORTAL_ORIGIN}/api/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Bot spam',
        details: 'Buy cheap links now',
        website: 'http://spam.example',
        'cf-turnstile-response': 'tok',
      }),
    }),
    BASE_ENV,
  );
  assert.equal(hpRes.status, 403);

  // 3. Three failed Turnstile requests from same IP must NOT burn the 2/hr quota (GRAM-037)
  for (let i = 0; i < 3; i++) {
    const tsRes = await worker.fetch(
      new Request(`${PORTAL_ORIGIN}/api/tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' },
        body: JSON.stringify({
          title: 'Legit bug title',
          details: 'Some bug details here.',
          'cf-turnstile-response': `bad-tok-${i}`,
        }),
      }),
      BASE_ENV,
    );
    assert.equal(tsRes.status, 403);
  }

  // Subsequent verified submission from the exact same IP must still succeed (201)
  turnstileShouldPass = true;
  const okRes = await worker.fetch(
    new Request(`${PORTAL_ORIGIN}/api/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' },
      body: JSON.stringify({
        title: 'Legit bug title',
        details: 'Some bug details here.',
        'cf-turnstile-response': 'good-tok',
      }),
    }),
    BASE_ENV,
  );
  assert.equal(okRes.status, 201);
});

test('POST /api/tickets verifies Turnstile, scrubs mentions, creates GitHub issue, and enforces hourly rate limit', async () => {
  const cache = createMemoryCache();
  let capturedGhBody = null;
  let capturedGhHeaders = null;

  const worker = createWorkerHandler({
    cacheImpl: cache,
    fetchImpl: async (url, init) => {
      if (String(url).includes('siteverify')) {
        return new Response(
          JSON.stringify({
            success: true,
            action: 'submit_ticket',
            hostname: PORTAL_HOST,
          }),
          { status: 200 },
        );
      }
      if (String(url) === 'https://api.github.com/repos/BrianV1981/aim-grammar/issues') {
        capturedGhHeaders = init?.headers;
        capturedGhBody = JSON.parse(String(init?.body ?? '{}'));
        return new Response(
          JSON.stringify({
            number: 999,
            html_url: 'https://github.com/BrianV1981/aim-grammar/issues/999',
          }),
          { status: 201 },
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  });

  const makeReq = (ip = '198.51.100.7') =>
    new Request(`${PORTAL_ORIGIN}/api/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
      body: JSON.stringify({
        category: 'false_positive',
        version: '1.9.8',
        title: 'Wrong fix on grey @someone',
        flaggedText: 'grey @torvalds',
        expectedFix: 'grey org/repo#1',
        ruleId: 'SpellCheck',
        details: 'Please ask @randomuser why grey changed to grew.',
        'cf-turnstile-response': 'valid-token',
      }),
    });

  const res1 = await worker.fetch(makeReq(), BASE_ENV);
  assert.equal(res1.status, 201);
  const json1 = await res1.json();
  assert.equal(json1.ok, true);
  assert.equal(json1.issueNumber, 999);
  assert.equal(json1.issueUrl, 'https://github.com/BrianV1981/aim-grammar/issues/999');
  assert.ok(capturedGhBody.title.includes('@\u200Bsomeone'));
  assert.ok(capturedGhBody.body.includes('@\u200Brandomuser'));
  assert.ok(capturedGhBody.body.includes('@\u200Btorvalds'));
  assert.ok(capturedGhBody.body.includes('org/\u200Brepo#\u200B1'));
  assert.deepEqual(capturedGhBody.labels, ['community-report', 'bug']);
  assert.equal(capturedGhHeaders.Authorization, 'Bearer github_pat_test_dummy');

  // 2nd request within limit succeeds
  const res2 = await worker.fetch(makeReq(), BASE_ENV);
  assert.equal(res2.status, 201);

  // 3rd request from same IP exceeds RATE_LIMIT_MAX_PER_HOUR=2 -> 429
  const res3 = await worker.fetch(makeReq(), BASE_ENV);
  assert.equal(res3.status, 429);

  // Markdown builder smoke check
  const md = buildGithubIssueMarkdown({
    category: 'typo_pack',
    details: 'shoudl -> should',
  });
  assert.ok(md.includes('Zero-PII Typo Pack Contribution'));
});

test('#137 (BUG-24): collapses title/suggestions newlines and omits control-char-only fields instead of emitting empty backtick spans', async () => {
  const cache = createMemoryCache();
  let capturedGhBody = null;

  const worker = createWorkerHandler({
    cacheImpl: cache,
    fetchImpl: async (url, init) => {
      if (String(url).includes('siteverify')) {
        return new Response(
          JSON.stringify({
            success: true,
            action: 'submit_ticket',
            hostname: PORTAL_HOST,
          }),
          { status: 200 },
        );
      }
      if (String(url) === 'https://api.github.com/repos/BrianV1981/aim-grammar/issues') {
        capturedGhBody = JSON.parse(String(init?.body ?? '{}'));
        return new Response(
          JSON.stringify({
            number: 1002,
            html_url: 'https://github.com/BrianV1981/aim-grammar/issues/1002',
          }),
          { status: 201 },
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  });

  assert.equal(formatInlineCodeSpan('\x01\x02'), '');

  const res = await worker.fetch(
    new Request(`${PORTAL_ORIGIN}/api/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.88' },
      body: JSON.stringify({
        category: 'false_positive',
        version: '\x01\x02',
        title: 'Line1\nLine2 @BrianV1981',
        flaggedText: '\x01\x02',
        suggestions: 'foo\n\n### InjectedSection @admin',
        details: 'Repro details for control-char and newline hardening.',
        'cf-turnstile-response': 'valid-token',
      }),
    }),
    BASE_ENV,
  );

  assert.equal(res.status, 201);
  assert.ok(!capturedGhBody.title.includes('\n'));
  assert.ok(!capturedGhBody.title.includes('\r'));
  assert.equal(capturedGhBody.title, '[Community] Line1 Line2 @\u200BBrianV1981');
  assert.ok(!capturedGhBody.body.includes('Flagged Text:'));
  assert.ok(!capturedGhBody.body.includes('Extension Version:'));
  assert.ok(!capturedGhBody.body.includes('``'));
  assert.ok(!/^###\s+InjectedSection/m.test(capturedGhBody.body));
  assert.ok(capturedGhBody.body.includes('Suggestions Shown:** foo ### InjectedSection @\u200Badmin'));
});
