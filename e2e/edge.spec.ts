import { expect, test } from '@playwright/test';

/** Promises the edge makes: see "Caching" and "Security" in docs/architecture.md. */

const PUBLIC_PAGES = ['/', '/learn', '/learn/two-sum', '/about'];

test('public pages are the same with and without a session', async ({ playwright, baseURL }) => {
  const plain = await playwright.request.newContext({ baseURL: baseURL! });
  const withCookie = await playwright.request.newContext({
    baseURL: baseURL!,
    extraHTTPHeaders: { Cookie: 'thw=not-a-real-session; __Host-thw=not-a-real-session' },
  });
  for (const path of PUBLIC_PAGES) {
    const [first, second] = await Promise.all([plain.get(path), withCookie.get(path)]);
    expect(first.status(), path).toBe(200);
    expect(first.headers()['set-cookie'], path).toBeUndefined();
    expect(await second.text(), path).toBe(await first.text());
  }
});

test('a navigation request cannot replace the cached page', async ({ request }) => {
  const path = '/learn/valid-palindrome';
  const partial = await request.get(path, { headers: { RSC: '1' } });
  expect(partial.headers()['content-type']).toContain('text/x-component');
  const page = await request.get(path);
  expect(page.headers()['content-type']).toContain('text/html');
});

test('personal responses are never cached', async ({ request }) => {
  for (const path of ['/api/v1/me', '/progress', '/account']) {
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
