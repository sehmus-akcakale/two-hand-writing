'use client';

import { useSyncExternalStore } from 'react';
import type { TypingModel } from '../typing/model.ts';
import styles from './practice.module.css';

/** Not a live region: numbers that change with every key would drown the rest. */
export function LiveStats({ model }: { model: TypingModel }) {
  const { getSnapshot } = model.session;
  const { wpm, accuracy, progress, started } = useSyncExternalStore(
    model.subscribe,
    getSnapshot,
    getSnapshot,
  );
  return (
    <dl className={styles.stats}>
      <div>
        <dt>Speed</dt>
        <dd>
          <b>{started ? Math.round(wpm) : 0}</b> wpm
        </dd>
      </div>
      <div>
        <dt>Accuracy</dt>
        <dd>
          <b>{Math.floor(accuracy)}</b>%
        </dd>
      </div>
      <div>
        <dt>Done</dt>
        <dd>
          <b>{Math.floor(progress * 100)}</b>%
        </dd>
      </div>
    </dl>
  );
}
