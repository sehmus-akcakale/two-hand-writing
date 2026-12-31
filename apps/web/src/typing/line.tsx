import { CellState, strokeFor, type LayoutId } from '@thw/typing-engine';
import { memo, useSyncExternalStore, type ReactNode } from 'react';
import { TOKEN_NAMES } from '../shared/tokens.ts';
import { EnterIcon, SpaceIcon } from './icons.tsx';
import type { TypingModel } from './model.ts';
import styles from './surface.module.css';

interface LineProps {
  model: TypingModel;
  line: number;
  layout: LayoutId;
  showNumber: boolean;
}

/**
 * One line of the text. It redraws only when its own version changes, which
 * keeps a key press as cheap in a long solution as in a short one.
 */
export const Line = memo(function Line({ model, line, layout, showNumber }: LineProps) {
  useSyncExternalStore(
    model.subscribe,
    () => model.lineVersion(line),
    () => 0,
  );
  const range = model.script.lines[line];
  if (!range) return null;
  const { cells } = model.script;
  let indent = range.start;
  while (cells[indent]?.auto && cells[indent]?.ch !== '\n') indent += 1;

  return (
    <div
      className={styles.line}
      data-noted={model.isInCurrentSegment(line) || undefined}
      style={{ '--indent': indent - range.start }}
    >
      {showNumber && <span className={styles.number}>{line + 1}</span>}
      {model.exercise.isList && (
        <span className={styles.cue} dir="auto">
          {model.titleOf(line)}
        </span>
      )}
      <span
        className={styles.text}
        lang={model.script.format === 'prose' ? model.exercise.language : undefined}
      >
        <span className={styles.indent}>{' '.repeat(indent - range.start)}</span>
        {drawCells(model, layout, indent, range.end)}
      </span>
    </div>
  );
});

function classOf(model: TypingModel, index: number): string {
  if (model.session.stateAt(index) === CellState.Pending) {
    return model.isHidden(index) ? 'hidden' : 'shadow';
  }
  const corrected = model.session.stateAt(index) === CellState.Corrected ? ' corrected' : '';
  return `typed ${TOKEN_NAMES[model.tokenAt(index)]}${corrected}`;
}

/** Neighbours that look the same share one element. */
function drawCells(model: TypingModel, layout: LayoutId, start: number, end: number): ReactNode[] {
  const { cells } = model.script;
  const finished = model.session.getSnapshot().finished;
  const cursor = finished ? -1 : model.cursor;
  const drawn: ReactNode[] = [];

  let runStart = start;
  let runClass = '';
  let run = '';
  const flush = () => {
    if (run) {
      drawn.push(
        <span key={runStart} className={classNames(runClass)}>
          {run}
        </span>,
      );
    }
    run = '';
  };

  for (let index = start; index < end; index += 1) {
    const ch = cells[index]?.ch ?? '';
    const isBreak = ch === '\n';
    if (index === cursor) {
      flush();
      drawn.push(
        <CurrentCell key={`caret-${index}`} model={model} layout={layout} index={index} />,
      );
      continue;
    }
    if (isBreak) continue;
    if (model.session.stateAt(index) === CellState.Wrong) {
      flush();
      drawn.push(
        <WrongCell
          key={index}
          expected={model.isMasked(index) ? PLACEHOLDER : ch}
          typed={model.session.wrongCharAt(index) ?? ch}
        />,
      );
      continue;
    }
    const nextClass = classOf(model, index);
    if (nextClass !== runClass || !run) {
      flush();
      runStart = index;
      runClass = nextClass;
    }
    run += nextClass === 'hidden' ? PLACEHOLDER : ch;
  }
  flush();
  // At the very end the caret waits after the last cell until mistakes are fixed.
  if (cursor >= cells.length && end === cells.length) {
    drawn.push(<span key="caret-end" className={styles.end} data-caret="" />);
  }
  return drawn;
}

/** Transparent, with a dash drawn under it. Never the hidden letter itself. */
const PLACEHOLDER = '_';

function classNames(names: string): string {
  return names
    .split(' ')
    .map((name) => styles[name])
    .filter(Boolean)
    .join(' ');
}

/** The expected character keeps its place, so a wide mistake moves nothing. */
function WrongCell({ expected, typed }: { expected: string; typed: string }) {
  return (
    <span className={styles.wrong}>
      <span className={styles.space}>{expected}</span>
      <span className={styles.over}>{typed === ' ' ? <SpaceIcon /> : typed}</span>
    </span>
  );
}

interface CurrentCellProps {
  model: TypingModel;
  layout: LayoutId;
  index: number;
}

function CurrentCell({ model, layout, index }: CurrentCellProps) {
  const ch = model.script.cells[index]?.ch ?? '';
  const refused = model.getRefusedKey();
  const isBreak = ch === '\n';
  return (
    <span
      className={isBreak ? styles.end : classNames(classOf(model, index))}
      data-caret=""
      data-hand={caretHand(model.getNextChar(), layout)}
      data-refused={refused === null ? undefined : ''}
    >
      {isBreak ? <EnterIcon className={styles.enter} /> : model.isHidden(index) ? PLACEHOLDER : ch}
      {refused !== null && (
        <span className={styles.flag}>
          {refused === '\n' ? <EnterIcon /> : refused === ' ' ? <SpaceIcon /> : refused}
        </span>
      )}
    </span>
  );
}

/** Shift with the other hand needs both hands, so the caret shows both colours. */
function caretHand(next: string | null, layout: LayoutId): 'left' | 'right' | 'both' | undefined {
  const stroke = next === null ? null : strokeFor(layout, next);
  if (!stroke) return undefined;
  if (stroke.modifier === null) return stroke.hand;
  const modifierHand = stroke.modifier === 'ShiftLeft' ? 'left' : 'right';
  return modifierHand === stroke.hand ? stroke.hand : 'both';
}
