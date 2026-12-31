import path from 'node:path';
import type { NextConfig } from 'next';

const isDevelopment = process.env.NODE_ENV === 'development';

/**
 * ADR 0006: pages are cached at the edge, so there is no nonce per request.
 * React needs `eval` for its error overlay in development only.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  },
];

const config: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
  transpilePackages: ['@thw/content-schema', '@thw/contracts', '@thw/typing-engine'],
  poweredByHeader: false,
  reactStrictMode: true,
  // nginx compresses responses; doing it here too would only cost CPU.
  compress: isDevelopment,
  devIndicators: false,
  // `next dev` would write an AGENTS.md into the repository on every start.
  agentRules: false,
  headers: () => Promise.resolve([{ source: '/:path*', headers: securityHeaders }]),
  // In production nginx routes /api/v1 to the API. Here the browser needs the same path.
  rewrites: () =>
    Promise.resolve(
      isDevelopment
        ? [
            {
              source: '/api/v1/:path*',
              destination: `${process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4100'}/v1/:path*`,
            },
          ]
        : [],
    ),
};

export default config;
