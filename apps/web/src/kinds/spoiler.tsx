'use client';

import { createContext, use, type ReactNode } from 'react';
import type { Stage } from '@thw/typing-engine';
import styles from './brief.module.css';

export const StageContext = createContext<Stage>('shadow');

/**
 * Open while the learner copies. Once words are hidden, the answer is one
 * deliberate click away, so nobody reads it by accident.
 */
export function Spoiler({ label, children }: { label: string; children: ReactNode }) {
  const stage = use(StageContext);
  if (stage === 'shadow') return children;
  return (
    <details className={styles.spoiler}>
      <summary>{label}</summary>
      {children}
    </details>
  );
}
