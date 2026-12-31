import { expect, test } from '@playwright/test';

/** Promises the edge makes: see "Caching" and "Security" in docs/architecture.md. */

const PUBLIC_PAGES = [
  '/',
  '/learn',
  '/learn/two-sum',
  '/learn/two-sum?stage=fade',
  '/about',
  '/account',
  '/progress',
];

test('public pages are the same with and without a session', async ({ request }) => {
  const Cookie = 'thw=not-a-real-session; __Host-thw=not-a-real-session';
  for (const path of PUBLIC_PAGES) {
    const [first, second] = await Promise.all([
      request.get(path),
      request.get(path, { headers: { Cookie } }),
    ]);
    expect(first.status(), path).toBe(200);
    expect(first.headers()['set-cookie'], path).toBeUndefined();
    expect(second.headers()['set-cookie'], path).toBeUndefined();
    expect(await second.text(), path).toBe(await first.text());
  }
});

test('moving between pages neither redirects nor replaces the cached page', async ({ page }) => {
  const partial: string[] = [];
  page.on('response', (response) => {
    const headers = response.request().headers();
    if (!headers['rsc'] || !response.url().includes('/learn/')) return;
    partial.push(`${response.status()} ${response.headers()['content-type']}`);
  });
  await page.goto('/learn');
  await page.getByRole('link', { name: 'Valid Palindrome' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Valid Palindrome' })).toBeVisible();
  expect(new Set(partial)).toEqual(new Set(['200 text/x-component']));

  const whole = await page.request.get('/learn/valid-palindrome');
  expect(whole.headers()['content-type']).toContain('text/html');
});

test('only the stage and exercise of a lesson reach the page, checked', async ({ request }) => {
  const plain = await (await request.get('/learn/two-sum')).text();
  const odd = '/learn/two-sum?stage=<script>&exercise=../../etc&utm_source=x';
  expect(await (await request.get(odd)).text()).toBe(plain);
  const recall = await (await request.get('/learn/two-sum?stage=recall&utm_source=x')).text();
  expect(recall).toContain('The text is hidden.');
});

test('personal responses are never cached', async ({ request }) => {
  for (const path of ['/api/v1/me', '/api/v1/me/progress', '/api/v1/me/stats']) {
    const response = await request.get(path);
    expect(response.headers()['cache-control'], path).toMatch(/no-store/);
  }
});

test('internal endpoints are not reachable', async ({ request }) => {
  for (const path of ['/metrics', '/readyz', '/api/metrics', '/api/readyz', '/api/healthz']) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});

test('the request id is made by the edge and appears in errors', async ({ request }) => {
  const response = await request.get('/api/v1/lessons/no-such-lesson', {
    headers: { 'X-Request-Id': 'chosen-by-the-client' },
  });
  expect(response.status()).toBe(404);
  const id = response.headers()['x-request-id'];
  expect(id).toMatch(/^[0-9a-f]{32}$/);
  expect((await response.json()).error.requestId).toBe(id);
});

test('security headers are present', async ({ request }) => {
  const headers = (await request.get('/')).headers();
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-powered-by']).toBeUndefined();
  expect(headers['server'] ?? '').not.toMatch(/\d/);
});

test('writes from another site are refused', async ({ request }) => {
  const response = await request.post('/api/v1/auth/logout', {
    headers: { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.example' },
    data: {},
  });
  expect(response.status()).toBe(403);
});
