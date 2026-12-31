/** For the container's health check: exits 0 when the API is ready. */
const url = `http://127.0.0.1:${process.env.PORT || '4000'}/readyz`;

try {
  const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
  process.exitCode = response.ok ? 0 : 1;
} catch {
  process.exitCode = 1;
}

export {};
