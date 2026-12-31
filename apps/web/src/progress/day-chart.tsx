'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatDate } from '../shared/format.ts';
import styles from './chart.module.css';
import { niceTicks, scaleLinear } from './scale.ts';

interface Point {
  /** ISO date. */
  date: string;
  value: number;
}

interface DayChartProps {
  title: string;
  unit: string;
  points: readonly Point[];
  format(value: number): string;
  from?: number;
  to?: number;
  target?: { value: number; label: string };
}

const HEIGHT = 220;
const MARGIN = { top: 16, right: 16, bottom: 28, left: 44 };

/**
 * One measure over time. Speed and accuracy get a chart each: two scales in one
 * picture would suggest a relation that is not there.
 */
export function DayChart({ title, unit, points, format, from, to, target }: DayChartProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    if (!frame.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(260, Math.round(entry.contentRect.width)));
    });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  const values = [...points.map((point) => point.value), ...(target ? [target.value] : [])];
  const ticks = niceTicks(from ?? Math.min(...values), to ?? Math.max(...values, 1));
  const top = to ?? ticks.at(-1) ?? 1;
  const times = points.map((point) => Date.parse(point.date));
  const x = scaleLinear(
    [times[0] ?? 0, times.at(-1) ?? 1],
    [MARGIN.left + 6, width - MARGIN.right - 6],
  );
  const y = scaleLinear([ticks[0] ?? 0, top], [HEIGHT - MARGIN.bottom, MARGIN.top]);
  const placed = points.map((point, index) => ({
    ...point,
    x: x(times[index] ?? 0),
    y: y(point.value),
  }));
  const last = placed.at(-1);
  const shown = active === null ? undefined : placed[active];
  if (!last) return null;

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const at = event.clientX - event.currentTarget.getBoundingClientRect().left;
    let nearest = 0;
    placed.forEach((point, index) => {
      if (Math.abs(point.x - at) < Math.abs((placed[nearest]?.x ?? 0) - at)) nearest = index;
    });
    setActive(nearest);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    setActive((index) =>
      Math.min(placed.length - 1, Math.max(0, (index ?? placed.length - 1) + step)),
    );
  };

  return (
    <figure className={styles.figure}>
      <figcaption>
        <span>
          <b>{title}</b> in {unit}
        </span>
        {target && <span className={styles.targetLabel}>{target.label}</span>}
      </figcaption>
      <div ref={frame} className={styles.frame}>
        <svg
          width={width}
          height={HEIGHT}
          viewBox={`0 0 ${width} ${HEIGHT}`}
          role="img"
          aria-label={`${title} in ${unit}, ${points.length} days. Latest: ${format(last.value)}. The table below has every day.`}
          tabIndex={0}
          onPointerMove={onPointerMove}
          onPointerLeave={() => setActive(null)}
          onBlur={() => setActive(null)}
          onKeyDown={onKeyDown}
        >
          {ticks
            .filter((tick) => tick <= top)
            .map((tick) => (
              <g key={tick}>
                <line
                  x1={MARGIN.left}
                  x2={width - MARGIN.right}
                  y1={y(tick)}
                  y2={y(tick)}
                  className={styles.grid}
                />
                <text x={MARGIN.left - 10} y={y(tick)} className={styles.tickY}>
                  {tick}
                </text>
              </g>
            ))}
          {target && (
            <line
              x1={MARGIN.left}
              x2={width - MARGIN.right}
              y1={y(target.value)}
              y2={y(target.value)}
              className={styles.target}
            />
          )}
          <text x={placed[0]?.x} y={HEIGHT - 6} className={styles.tickStart}>
            {formatDate(points[0]?.date ?? '')}
          </text>
          {placed.length > 1 && (
            <text x={last.x} y={HEIGHT - 6} className={styles.tickEnd}>
              {formatDate(last.date)}
            </text>
          )}
          <path
            d={placed.map((point, index) => `${index ? 'L' : 'M'}${point.x} ${point.y}`).join('')}
            className={styles.line}
          />
          {shown && (
            <line
              x1={shown.x}
              x2={shown.x}
              y1={MARGIN.top}
              y2={HEIGHT - MARGIN.bottom}
              className={styles.cross}
            />
          )}
          <circle cx={(shown ?? last).x} cy={(shown ?? last).y} r={5} className={styles.dot} />
        </svg>
        <p
          className={styles.tip}
          style={{ left: Math.min(Math.max((shown ?? last).x, 70), width - 70) }}
          hidden={!shown}
        >
          <b>{shown && format(shown.value)}</b>
          <span>{shown && formatDate(shown.date)}</span>
        </p>
      </div>
      <details className={styles.table}>
        <summary>{title} as a table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">{title}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.date}>
                <th scope="row">{formatDate(point.date)}</th>
                <td>{format(point.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
