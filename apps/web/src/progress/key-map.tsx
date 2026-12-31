'use client';

import { LAYOUTS, strokeFor, type LayoutId } from '@thw/typing-engine';
import { useState } from 'react';
import { formatNumber, keyName } from '../shared/format.ts';
import type { KeySummary } from '../typing/key-stats.ts';
import { KEY_GAP, KEYBOARD_WIDTH, keysOf } from '../typing/keyboard-geometry.ts';
import styles from './chart.module.css';

/** With fewer presses, one slip would paint a key dark. */
const MIN_PRESSES = 10;

/** Upper ends of the steps, in percent. The last step has no end. */
const STEPS = [
  { below: 2, label: 'under 2%' },
  { below: 5, label: '2 to 5%' },
  { below: 10, label: '5 to 10%' },
  { below: Infinity, label: '10% and more' },
];

interface KeyTotal {
  chars: string[];
  presses: number;
  misses: number;
}

/** Where the mistakes happen, on the learner's own keyboard. */
export function KeyMap({ keys, layout }: { keys: readonly KeySummary[]; layout: LayoutId }) {
  const [active, setActive] = useState<string | null>(null);
  const totals = totalsByKey(keys, layout);
  const describe = (code: string): string => {
    const total = totals.get(code);
    if (!total) return 'Not typed yet';
    const names = total.chars.map(keyName).join(' ');
    if (total.presses < MIN_PRESSES)
      return `${names}: typed ${total.presses} times, too few to judge`;
    return `${names}: missed ${formatNumber(rateOf(total), 1)}% of ${formatNumber(total.presses)} times`;
  };

  return (
    <figure className={styles.keyMap}>
      <figcaption>
        <b>Mistakes per key</b>, {LAYOUTS[layout].name}
      </figcaption>
      <svg
        viewBox={`-0.05 -0.05 ${KEYBOARD_WIDTH + 0.05} 5.05`}
        role="img"
        aria-label="Keyboard with the share of mistakes for each key. The table below has every key."
        onPointerLeave={() => setActive(null)}
      >
        {keysOf[layout].map(({ code, x, y, width, def, label }) => {
          const total = totals.get(code);
          const known = total && total.presses >= MIN_PRESSES;
          const step = known ? STEPS.findIndex(({ below }) => rateOf(total) < below) : undefined;
          return (
            <g
              key={code}
              className={styles.key}
              data-step={step}
              data-active={active === code || undefined}
              onPointerEnter={() => setActive(code)}
            >
              <rect x={x} y={y} width={width - KEY_GAP} height={1 - KEY_GAP} rx={0.12} />
              <text x={x + (width - KEY_GAP) / 2} y={y + 0.59} data-word={label ? '' : undefined}>
                {label ?? def?.base}
              </text>
            </g>
          );
        })}
      </svg>
      <ul className={styles.legend} aria-hidden="true">
        {STEPS.map(({ label }, step) => (
          <li key={label} data-step={step}>
            {label}
          </li>
        ))}
        <li>too few to judge</li>
      </ul>
      <p className={styles.detail} aria-hidden="true">
        {active ? describe(active) : 'Point at a key to see its numbers.'}
      </p>
      <details className={styles.table}>
        <summary>Keys as a table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Character</th>
              <th scope="col">Typed</th>
              <th scope="col">Missed</th>
              <th scope="col">Seconds</th>
            </tr>
          </thead>
          <tbody>
            {[...keys]
              .sort((a, b) => b.missRate - a.missRate || b.presses - a.presses)
              .map((key) => (
                <tr key={key.key}>
                  <th scope="row">
                    <code>{keyName(key.key)}</code>
                  </th>
                  <td>{formatNumber(key.presses)}</td>
                  <td>{formatNumber(key.missRate * 100, 1, true)}%</td>
                  <td>{formatNumber(key.averageMs / 1_000, 2, true)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function rateOf({ presses, misses }: KeyTotal): number {
  return (misses / presses) * 100;
}

/** `a` and `A` share a key, so their numbers belong together here. */
function totalsByKey(keys: readonly KeySummary[], layout: LayoutId): Map<string, KeyTotal> {
  const totals = new Map<string, KeyTotal>();
  for (const key of keys) {
    const code = strokeFor(layout, key.key)?.code;
    if (!code) continue;
    const total = totals.get(code) ?? { chars: [], presses: 0, misses: 0 };
    total.chars.push(key.key);
    total.presses += key.presses;
    total.misses += key.misses;
    totals.set(code, total);
  }
  return totals;
}
