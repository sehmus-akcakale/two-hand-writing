'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogoMark } from './icons.tsx';
import styles from './site.module.css';

const PAGES = [
  { href: '/learn', label: 'Lessons' },
  { href: '/progress', label: 'Progress' },
  { href: '/about', label: 'About' },
  // The same for everyone: the page is cached, so it can't show a name here.
  { href: '/account', label: 'Account' },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.brand} prefetch={false}>
        <LogoMark />
        <span className={styles.brandName}>Two-Hand Writing</span>
      </Link>
      <nav className={styles.nav} aria-label="Main">
        <ul>
          {PAGES.map(({ href, label }) => (
            <li key={href}>
              <Link
                href={href}
                prefetch={false}
                aria-current={
                  pathname === href ? 'page' : pathname.startsWith(`${href}/`) ? 'true' : undefined
                }
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
