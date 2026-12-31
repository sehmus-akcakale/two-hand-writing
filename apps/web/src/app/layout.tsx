import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Telemetry } from '../client/telemetry.tsx';
import { SiteHeader } from '../components/site-header.tsx';
import styles from '../components/site.module.css';
import { fontVariables } from '../fonts.ts';
import { readEnv } from '../server/env.ts';
import { REPOSITORY_URL, SITE_DESCRIPTION, SITE_NAME } from '../shared/site.ts';
import '../styles/tokens.css';
import '../styles/global.css';

/** ADR 0006: every page is rendered on request. The edge caches, we don't. */
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(readEnv().publicOrigin),
    title: {
      default: `${SITE_NAME}: practise typing on what you want to learn`,
      template: `%s | ${SITE_NAME}`,
    },
    description: SITE_DESCRIPTION,
    applicationName: SITE_NAME,
    openGraph: { siteName: SITE_NAME, type: 'website', locale: 'en' },
  };
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fcfdff' },
    { media: '(prefers-color-scheme: dark)', color: '#101b30' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The theme script changes this element before React sees it.
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <head>
        {/* Blocking on purpose: it sets the theme before the first paint. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/theme.js" />
      </head>
      <body>
        <a href="#main" className={styles.skip}>
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" className={styles.main} tabIndex={-1}>
          {children}
        </main>
        <footer className={styles.footer}>
          <p>Not affiliated with LeetCode. All explanations and solutions are our own.</p>
          <ul>
            <li>
              <Link href="/about" prefetch={false}>
                How it works and what it can do
              </Link>
            </li>
            <li>
              <a href={REPOSITORY_URL}>Source code and corrections</a>
            </li>
          </ul>
        </footer>
        <Telemetry />
      </body>
    </html>
  );
}
