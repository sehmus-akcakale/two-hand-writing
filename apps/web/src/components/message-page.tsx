import type { ReactNode } from 'react';
import styles from './page.module.css';

/** A page with one thing to say. */
export function MessagePage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={styles.message}>
      <h1>{title}</h1>
      {children}
    </div>
  );
}
