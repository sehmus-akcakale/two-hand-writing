'use client';

import {
  LAYOUTS,
  strokeFor,
  type Finger,
  type Hand,
  type LayoutId,
  type Stroke,
} from '@thw/typing-engine';
import { memo, useSyncExternalStore, type ReactNode } from 'react';
import { HandGuide } from './hand-guide.tsx';
import {
  KEY_GAP,
  KEYBOARD_ROWS,
  KEYBOARD_WIDTH,
  keysOf,
  type PlacedKey,
} from './keyboard-geometry.ts';
import styles from './keyboard.module.css';
import type { TypingModel } from './model.ts';
import type { PressedKeys } from './pressed-keys.ts';

const RATIO = KEYBOARD_WIDTH / KEYBOARD_ROWS;

interface KeyboardProps {
  model: TypingModel;
  layout: LayoutId;
  pressed: PressedKeys;
}

/**
 * Shows the next key and the finger for it, never while the next character is
 * hidden. Screen readers skip it: they hear the text itself.
 *
 * The keys that matter now are drawn on top of a keyboard that never changes.
 * Browsers lay out all text of an SVG again when one part of it changes, which
 * made this the slowest part of a key press.
 */
export function Keyboard({ model, layout, pressed }: KeyboardProps) {
  const next = useSyncExternalStore(model.subscribe, model.getNextChar, model.getNextChar);
  const down = useSyncExternalStore(pressed.subscribe, pressed.get, pressed.get);
  const stroke = next === null ? null : strokeFor(layout, next);
  const guide = describeStroke(stroke);

  return (
    <div className={styles.keyboard} style={{ '--ratio': RATIO }} aria-hidden="true">
      <HandGuide hand="left" {...guide.left} />
      <div className={styles.board} style={{ aspectRatio: RATIO }}>
        <RestingKeys layout={layout} />
        <Board layout={layout}>
          {keysOf[layout].map((key) => {
            const isTarget = stroke?.code === key.code;
            const isModifier = stroke?.modifier === key.code;
            const isDown = down.has(key.code);
            if (!isTarget && !isModifier && !isDown) return null;
            return (
              <Key
                key={key.code}
                placed={key}
                // Space is pressed with the right thumb in this course.
                active={isTarget ? stroke.hand : isModifier ? key.hand : null}
                activeLabel={isTarget && key.def ? next : null}
                down={isDown}
              />
            );
          })}
        </Board>
      </div>
      <HandGuide hand="right" {...guide.right} />
    </div>
  );
}

const RestingKeys = memo(function RestingKeys({ layout }: { layout: LayoutId }) {
  return (
    <Board layout={layout}>
      {keysOf[layout].map((key) => (
        <Key key={key.code} placed={key} active={null} activeLabel={null} down={false} />
      ))}
    </Board>
  );
});

function Board({ layout, children }: { layout: LayoutId; children: ReactNode }) {
  return (
    <svg
      className={styles.keys}
      viewBox={`0 0 ${KEYBOARD_WIDTH} ${KEYBOARD_ROWS}`}
      lang={LAYOUTS[layout].locale}
      focusable="false"
    >
      {children}
    </svg>
  );
}

interface KeyProps {
  placed: PlacedKey;
  active: Hand | null;
  activeLabel: string | null;
  down: boolean;
}

const Key = memo(function Key({ placed, active, activeLabel, down }: KeyProps) {
  const { x, y, width, hand, def, label, code } = placed;
  const middle = x + (width - KEY_GAP) / 2;
  const isLetter = def?.shift !== undefined && def.base.toUpperCase() === def.shift;
  const isTurkishI = def?.base === 'i' || def?.base === 'ı';
  return (
    <g
      className={styles.key}
      data-hand={hand ?? undefined}
      data-active={active ?? undefined}
      data-down={down || undefined}
    >
      <rect x={x} y={y} width={width - KEY_GAP} height={1 - KEY_GAP} rx={0.13} />
      {label && (
        <text x={middle} y={y + 0.56} className={styles.word}>
          {label}
        </text>
      )}
      {def && activeLabel !== null && (
        <text x={middle} y={y + 0.62} className={styles.main}>
          {activeLabel}
        </text>
      )}
      {def && activeLabel === null && (
        <>
          {def.shift && !isLetter && !isTurkishI ? (
            <>
              <text x={x + 0.28} y={y + 0.4} className={styles.small}>
                {def.shift}
              </text>
              <text x={x + 0.28} y={y + 0.77} className={styles.small}>
                {def.base}
              </text>
            </>
          ) : (
            <text x={x + 0.36} y={y + 0.58} className={styles.main}>
              {def.base}
            </text>
          )}
          {def.altGr && (
            <text x={x + width - KEY_GAP - 0.24} y={y + 0.77} className={styles.small}>
              {def.altGr}
            </text>
          )}
        </>
      )}
      {(code === 'KeyF' || code === 'KeyJ') && (
        <path d={`M${middle - 0.15} ${y + 0.8}h0.3`} className={styles.bump} />
      )}
    </g>
  );
});

interface HandInstruction {
  finger: Finger | null;
  holding: Finger | null;
  text: string;
}

const FINGER_NAMES: Record<Finger, string> = {
  pinky: 'Pinky',
  ring: 'Ring finger',
  middle: 'Middle finger',
  index: 'Index finger',
  thumb: 'Thumb',
};

/** What each hand has to do for one character. */
export function describeStroke(stroke: Stroke | null): Record<Hand, HandInstruction> {
  const guide: Record<Hand, HandInstruction> = {
    left: { finger: null, holding: null, text: '' },
    right: { finger: null, holding: null, text: '' },
  };
  if (!stroke) return guide;
  guide[stroke.hand] = {
    finger: stroke.finger,
    holding: null,
    text: FINGER_NAMES[stroke.finger] + (stroke.dead ? ', then Space' : ''),
  };
  const shift: HandInstruction = { finger: null, holding: 'pinky', text: 'Hold Shift' };
  if (stroke.modifier === 'ShiftLeft') guide.left = shift;
  if (stroke.modifier === 'ShiftRight') guide.right = shift;
  if (stroke.modifier === 'AltRight') {
    guide.right =
      stroke.hand === 'right'
        ? {
            finger: stroke.finger,
            holding: 'thumb',
            text: `Hold AltGr, ${FINGER_NAMES[stroke.finger].toLowerCase()}`,
          }
        : { finger: null, holding: 'thumb', text: 'Hold AltGr' };
  }
  return guide;
}
