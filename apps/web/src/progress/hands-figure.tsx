import type { Hand } from '@thw/typing-engine';
import { formatAccuracy, formatNumber } from '../shared/format.ts';
import { summarizeHands, type KeySummary } from '../typing/key-stats.ts';
import styles from './chart.module.css';

/** Left grows to the left and right to the right, like the hands themselves. */
export function HandsFigure({ keys }: { keys: readonly KeySummary[] }) {
  const hands = summarizeHands(keys);
  const timeOf = (hand: Hand) => {
    const own = keys.filter((key) => key.hand === hand);
    const hits = own.reduce((sum, key) => sum + key.presses - key.misses, 0);
    const total = own.reduce((sum, key) => sum + key.averageMs * (key.presses - key.misses), 0);
    return hits === 0 ? 0 : total / hits / 1_000;
  };
  const mistakesOf = (hand: Hand) =>
    hands[hand].presses === 0 ? 0 : (hands[hand].misses / hands[hand].presses) * 100;

  const rows = [
    {
      label: 'Mistakes in 100 keys',
      left: mistakesOf('left'),
      right: mistakesOf('right'),
      show: (value: number) => formatNumber(value, 1, true),
    },
    {
      label: 'Seconds per key',
      left: timeOf('left'),
      right: timeOf('right'),
      show: (value: number) => formatNumber(value, 2, true),
    },
    {
      label: 'Keys typed',
      left: hands.left.presses,
      right: hands.right.presses,
      show: (value: number) => formatNumber(value),
    },
  ];

  return (
    <figure className={styles.hands}>
      <figcaption>
        <b>Left against right</b>
      </figcaption>
      <div className={styles.accuracy}>
        {(['left', 'right'] as const).map((hand) => (
          <p key={hand} data-hand={hand}>
            <span>{hand === 'left' ? 'Left hand' : 'Right hand'}</span>
            <b>
              {hands[hand].accuracy === null ? 'No keys' : formatAccuracy(hands[hand].accuracy)}
            </b>
            <span>accuracy</span>
          </p>
        ))}
      </div>
      <table className={styles.butterfly}>
        <thead className="visually-hidden">
          <tr>
            <th scope="col">Measure</th>
            <th scope="col">Left hand</th>
            <th scope="col">Right hand</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, left, right, show }) => {
            const longest = Math.max(left, right) || 1;
            return (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td data-hand="left" style={{ '--share': left / longest }}>
                  <span>{show(left)}</span>
                </td>
                <td data-hand="right" style={{ '--share': right / longest }}>
                  <span>{show(right)}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </figure>
  );
}
