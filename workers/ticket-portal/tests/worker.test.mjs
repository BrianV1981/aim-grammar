import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildGithubIssueMarkdown,
  createWorkerHandler,
  scrubGithubMentions,
} from '../src/worker.js';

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
  TURNSTILE_HOSTNAMES: 'aim-grammar-tickets.aim-ecosystem.workers.dev',
  GITHUB_TOKEN: 'github_pat_test_dummy',
  RATE_LIMIT_MAX_PER_HOUR: '2',
};

test('GET / renders HTML portal with strict CSP and Turnstile sitekey', async () => {
  const worker = createWorkerHandler({ cacheImpl: createMemoryCache() });
  const res = await worker.fetch(new Request('https://aim-grammar-tickets.aim-ecosystem.workers.dev/'), BASE_ENV);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('0x4AAAAAAATESTSITEKEY'));
  assert.ok(html.includes('data-action="submit_ticket"'));
  assert.ok(res.headers.get('Content-Security-Policy')?.includes('challenges.cloudflare.com'));
  assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
});

test('GET /health reports readiness without exposing secrets', async () => {
  const worker = createWorkerHandler({ cacheImpl: createMemoryCache() });
  const res = await worker.fetch(new Request('https://aim-grammar-tickets.aim-ecosystem.workers.dev/health'), BASE_ENV);
  assert.equal(res.status, 200);
  const body = await res.text();
  assert.ok(!body.includes('TESTSECRET'));
  assert.ok(!body.includes('github_pat_test_dummy'));
  const json = JSON.parse(body);
  assert.equal(json.ok, true);
  assert.equal(json.turnstileConfigured, true);
  assert.equal(json.githubConfigured, true);
});

test('scrubGithubMentions neutralizes @mentions and cross-repo links', () => {
  const clean = scrubGithubMentions('Ping @torvalds and see other/repo#42 about email@example.com');
  assert.ok(clean.includes('`@torvalds`'));
  assert.ok(clean.includes('`other/repo#42`'));
  assert.ok(clean.includes('email@example.com'));
});

test('POST /api/tickets rejects honeypot, oversized body, wrong Turnstile hostname/action, and rate limits', async () => {
  const cache = createMemoryCache();
  const worker = createWorkerHandler({
    cacheImpl: cache,
    fetchImpl: async (url) => {
      if (String(url).includes('siteverify')) {
        return new Response(
          JSON.stringify({
            success: true,
            action: 'wrong_action',
            hostname: 'evil.example.com',
          }),
          { status: 200 },
        );
      }
      throw new Error('Should not reach GitHub');
    },
  });

  // 1. Oversized body (>14 KB)
  const bigRes = await worker.fetch(
    new Request('https://aim-grammar-tickets.aim-ecosystem.workers.dev/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Oversized', details: 'x'.repeat(15_000) }),
    }),
    BASE_ENV,
  );
  assert.equal(bigRes.status, 413);

  // 2. Honeypot field filled
  const hpRes = await worker.fetch(
    new Request('https://aim-grammar-tickets.aim-ecosystem.workers.dev/api/tickets', {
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

  // 3. Turnstile mismatch (wrong action/hostname) fails closed
  const tsRes = await worker.fetch(
    new Request('https://aim-grammar-tickets.aim-ecosystem.workers.dev/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' },
      body: JSON.stringify({
        title: 'Legit bug title',
        details: 'Some bug details here.',
        'cf-turnstile-response': 'tok-1',
      }),
    }),
    BASE_ENV,
  );
  assert.equal(tsRes.status, 403);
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
            hostname: 'aim-grammar-tickets.aim-ecosystem.workers.dev',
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
    new Request('https://aim-grammar-tickets.aim-ecosystem.workers.dev/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
      body: JSON.stringify({
        category: 'false_positive',
        version: '1.9.8',
        title: 'Wrong fix on grey @someone',
        flaggedText: 'grey',
        expectedFix: 'grey',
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
  assert.ok(capturedGhBody.title.includes('`@someone`'));
  assert.ok(capturedGhBody.body.includes('`@randomuser`'));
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
