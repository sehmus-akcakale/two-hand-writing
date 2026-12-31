'use client';

import { strokeFor, type Hand, type LayoutId, type Script } from '@thw/typing-engine';
import { useEffect, useMemo, useRef } from 'react';
import type { TypingModel } from './model.ts';
import styles from './hand-track.module.css';

/**
 * The text as a score for two hands: left on the upper staff, right on the
 * lower one. It fills with colour as the text is typed, so it is also the
 * progress bar. When words are hidden, the part ahead does not show its hands.
 */
export function HandTrack({ model, layout }: { model: TypingModel; layout: LayoutId }) {
  const played = useRef<SVGSVGElement>(null);
  const { left, right } = useMemo(() => handPaths(model.script, layout), [model.script, layout]);
  const total = model.script.cells.length;
  const secret = model.stage !== 'shadow';

  // Written straight to the element: React has nothing else to update here.
  useEffect(() => {
    const show = () => {
      const { progress } = model.session.getSnapshot();
      played.current?.style.setProperty('--rest', `${(1 - progress) * 100}%`);
    };
    show();
    return model.subscribe(show);
  }, [model]);

  const viewBox = `0 0 ${total} 10`;
  return (
    <div className={styles.track} aria-hidden="true">
      <svg viewBox={viewBox} preserveAspectRatio="none" className={styles.ahead}>
        <path
          d={secret ? `M0 0h${total}v4.5H0z` : left}
          className={secret ? styles.plain : styles.left}
        />
        <path
          d={secret ? `M0 5.5h${total}V10H0z` : right}
          className={secret ? styles.plain : styles.right}
        />
      </svg>
      <svg ref={played} viewBox={viewBox} preserveAspectRatio="none" className={styles.played}>
        <path d={left} className={styles.left} />
        <path d={right} className={styles.right} />
      </svg>
    </div>
  );
}

function handPaths(script: Script, layout: LayoutId): Record<Hand, string> {
  const runs: Record<Hand, string> = { left: '', right: '' };
  const open: Record<Hand, number | null> = { left: null, right: null };
  const close = (hand: Hand, at: number) => {
    const from = open[hand];
    if (from === null) return;
    runs[hand] += `M${from} ${hand === 'left' ? 0 : 5.5}h${at - from}v4.5h${from - at}z`;
    open[hand] = null;
  };
  for (const cell of script.cells) {
    const stroke = cell.auto ? null : strokeFor(layout, cell.ch);
    const busy = {
      left: stroke?.hand === 'left' || stroke?.modifier === 'ShiftLeft',
      right:
        stroke?.hand === 'right' ||
        stroke?.modifier === 'ShiftRight' ||
        stroke?.modifier === 'AltRight',
    };
    for (const hand of ['left', 'right'] as const) {
      if (busy[hand]) open[hand] ??= cell.index;
      else close(hand, cell.index);
    }
  }
  close('left', script.cells.length);
  close('right', script.cells.length);
  return runs;
}
