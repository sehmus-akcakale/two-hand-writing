import type { Finger, Hand } from '@thw/typing-engine';
import { memo } from 'react';
import styles from './keyboard.module.css';

/** A left hand seen from above: tip and base of each finger. */
const FINGERS: Record<Finger, string> = {
  pinky: 'M0.62 2.95V1.95',
  ring: 'M1.42 2.75V1.12',
  middle: 'M2.22 2.7V0.78',
  index: 'M3.02 2.75V1.1',
  thumb: 'M3 3.65 4.05 2.8',
};

interface HandGuideProps {
  hand: Hand;
  finger: Finger | null;
  /** Keeps a modifier down while `finger` types. */
  holding: Finger | null;
  text: string;
}

export const HandGuide = memo(function HandGuide({ hand, finger, holding, text }: HandGuideProps) {
  return (
    <div className={styles.hand} data-hand={hand}>
      <svg viewBox="0 0 4.7 4.35" focusable="false">
        {/* The right hand is the left one in a mirror. */}
        <g transform={hand === 'right' ? 'translate(4.7 0) scale(-1 1)' : undefined}>
          <path
            d="M0.62 2.95v0.3M1.42 2.75v0.5M2.22 2.7v0.5M3.02 2.75v0.4"
            className={styles.finger}
          />
          <rect x="0.26" y="2.75" width="3.12" height="1.5" rx="0.62" className={styles.palm} />
          {Object.entries(FINGERS).map(([name, path]) => (
            <path
              key={name}
              d={path}
              className={styles.finger}
              data-active={name === finger || name === holding || undefined}
            />
          ))}
        </g>
      </svg>
      <span className={styles.instruction}>{text}</span>
    </div>
  );
});
