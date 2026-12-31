/**
 * Keyboard layouts as data. A layout says which physical key (KeyboardEvent.code)
 * produces a character, and with which modifier. Fingers depend on the physical
 * key only, so every layout shares one finger map.
 */

export type Hand = 'left' | 'right';
export type Finger = 'pinky' | 'ring' | 'middle' | 'index' | 'thumb';
export type Modifier = 'ShiftLeft' | 'ShiftRight' | 'AltRight';

export interface KeyDef {
  readonly code: string;
  readonly base: string;
  readonly shift?: string;
  readonly altGr?: string;
  /** Characters on this key that need a following Space (dead keys). */
  readonly dead?: string;
}

export interface KeyboardLayout {
  readonly id: LayoutId;
  readonly name: string;
  /** BCP 47 tag, for the `lang` attribute of key labels. */
  readonly locale: string;
  /** Rows from the number row down to the row above the space bar. */
  readonly rows: readonly (readonly KeyDef[])[];
}

export interface Stroke {
  readonly code: string;
  readonly hand: Hand;
  readonly finger: Finger;
  readonly modifier: Modifier | null;
  readonly dead: boolean;
}

export const LAYOUT_IDS = ['us-qwerty', 'tr-q'] as const;
export type LayoutId = (typeof LAYOUT_IDS)[number];

const FINGERS: Readonly<Record<string, readonly [Hand, Finger]>> = {
  Backquote: ['left', 'pinky'],
  Digit1: ['left', 'pinky'],
  KeyQ: ['left', 'pinky'],
  KeyA: ['left', 'pinky'],
  KeyZ: ['left', 'pinky'],
  IntlBackslash: ['left', 'pinky'],
  Digit2: ['left', 'ring'],
  KeyW: ['left', 'ring'],
  KeyS: ['left', 'ring'],
  KeyX: ['left', 'ring'],
  Digit3: ['left', 'middle'],
  KeyE: ['left', 'middle'],
  KeyD: ['left', 'middle'],
  KeyC: ['left', 'middle'],
  Digit4: ['left', 'index'],
  Digit5: ['left', 'index'],
  KeyR: ['left', 'index'],
  KeyT: ['left', 'index'],
  KeyF: ['left', 'index'],
  KeyG: ['left', 'index'],
  KeyV: ['left', 'index'],
  KeyB: ['left', 'index'],
  Digit6: ['right', 'index'],
  Digit7: ['right', 'index'],
  KeyY: ['right', 'index'],
  KeyU: ['right', 'index'],
  KeyH: ['right', 'index'],
  KeyJ: ['right', 'index'],
  KeyN: ['right', 'index'],
  KeyM: ['right', 'index'],
  Digit8: ['right', 'middle'],
  KeyI: ['right', 'middle'],
  KeyK: ['right', 'middle'],
  Comma: ['right', 'middle'],
  Digit9: ['right', 'ring'],
  KeyO: ['right', 'ring'],
  KeyL: ['right', 'ring'],
  Period: ['right', 'ring'],
  Digit0: ['right', 'pinky'],
  Minus: ['right', 'pinky'],
  Equal: ['right', 'pinky'],
  KeyP: ['right', 'pinky'],
  BracketLeft: ['right', 'pinky'],
  BracketRight: ['right', 'pinky'],
  Semicolon: ['right', 'pinky'],
  Quote: ['right', 'pinky'],
  Backslash: ['right', 'pinky'],
  Slash: ['right', 'pinky'],
  Enter: ['right', 'pinky'],
  Space: ['right', 'thumb'],
};

export function fingerFor(code: string): { hand: Hand; finger: Finger } | null {
  const entry = FINGERS[code];
  return entry ? { hand: entry[0], finger: entry[1] } : null;
}

/** `aA` style shorthand: base, shift, altGr. */
function key(code: string, chars: string, dead?: string): KeyDef {
  const [base = '', shift, altGr] = Array.from(chars);
  return {
    code,
    base,
    ...(shift === undefined ? {} : { shift }),
    ...(altGr === undefined ? {} : { altGr }),
    ...(dead === undefined ? {} : { dead }),
  };
}

const usQwerty: KeyboardLayout = {
  id: 'us-qwerty',
  name: 'US QWERTY',
  locale: 'en',
  rows: [
    [
      key('Backquote', '`~'),
      key('Digit1', '1!'),
      key('Digit2', '2@'),
      key('Digit3', '3#'),
      key('Digit4', '4$'),
      key('Digit5', '5%'),
      key('Digit6', '6^'),
      key('Digit7', '7&'),
      key('Digit8', '8*'),
      key('Digit9', '9('),
      key('Digit0', '0)'),
      key('Minus', '-_'),
      key('Equal', '=+'),
    ],
    [
      key('KeyQ', 'qQ'),
      key('KeyW', 'wW'),
      key('KeyE', 'eE'),
      key('KeyR', 'rR'),
      key('KeyT', 'tT'),
      key('KeyY', 'yY'),
      key('KeyU', 'uU'),
      key('KeyI', 'iI'),
      key('KeyO', 'oO'),
      key('KeyP', 'pP'),
      key('BracketLeft', '[{'),
      key('BracketRight', ']}'),
      key('Backslash', '\\|'),
    ],
    [
      key('KeyA', 'aA'),
      key('KeyS', 'sS'),
      key('KeyD', 'dD'),
      key('KeyF', 'fF'),
      key('KeyG', 'gG'),
      key('KeyH', 'hH'),
      key('KeyJ', 'jJ'),
      key('KeyK', 'kK'),
      key('KeyL', 'lL'),
      key('Semicolon', ';:'),
      key('Quote', '\'"'),
    ],
    [
      key('KeyZ', 'zZ'),
      key('KeyX', 'xX'),
      key('KeyC', 'cC'),
      key('KeyV', 'vV'),
      key('KeyB', 'bB'),
      key('KeyN', 'nN'),
      key('KeyM', 'mM'),
      key('Comma', ',<'),
      key('Period', '.>'),
      key('Slash', '/?'),
    ],
  ],
};

/** Turkish Q (ISO). Most brackets need AltGr; ^ ~ ` are dead keys on Windows. */
const turkishQ: KeyboardLayout = {
  id: 'tr-q',
  name: 'Turkish Q',
  locale: 'tr',
  rows: [
    [
      key('Backquote', '"é<'),
      key('Digit1', '1!>'),
      key('Digit2', "2'£"),
      key('Digit3', '3^#', '^'),
      key('Digit4', '4+$'),
      key('Digit5', '5%½'),
      key('Digit6', '6&'),
      key('Digit7', '7/{'),
      key('Digit8', '8(['),
      key('Digit9', '9)]'),
      key('Digit0', '0=}'),
      key('Minus', '*?\\'),
      key('Equal', '-_|'),
    ],
    [
      key('KeyQ', 'qQ@'),
      key('KeyW', 'wW'),
      key('KeyE', 'eE€'),
      key('KeyR', 'rR'),
      key('KeyT', 'tT₺'),
      key('KeyY', 'yY'),
      key('KeyU', 'uU'),
      key('KeyI', 'ıI'),
      key('KeyO', 'oO'),
      key('KeyP', 'pP'),
      key('BracketLeft', 'ğĞ¨', '¨'),
      key('BracketRight', 'üÜ~', '~'),
    ],
    [
      key('KeyA', 'aA'),
      key('KeyS', 'sS'),
      key('KeyD', 'dD'),
      key('KeyF', 'fF'),
      key('KeyG', 'gG'),
      key('KeyH', 'hH'),
      key('KeyJ', 'jJ'),
      key('KeyK', 'kK'),
      key('KeyL', 'lL'),
      key('Semicolon', 'şŞ´', '´'),
      key('Quote', 'iİ'),
      key('Backslash', ',;`', '`'),
    ],
    [
      key('IntlBackslash', '<>|'),
      key('KeyZ', 'zZ'),
      key('KeyX', 'xX'),
      key('KeyC', 'cC'),
      key('KeyV', 'vV'),
      key('KeyB', 'bB'),
      key('KeyN', 'nN'),
      key('KeyM', 'mM'),
      key('Comma', 'öÖ'),
      key('Period', 'çÇ'),
      key('Slash', '.:'),
    ],
  ],
};

export const LAYOUTS: Readonly<Record<LayoutId, KeyboardLayout>> = {
  'us-qwerty': usQwerty,
  'tr-q': turkishQ,
};

const strokeCache = new Map<LayoutId, Map<string, Stroke>>();

function strokesOf(id: LayoutId): Map<string, Stroke> {
  const cached = strokeCache.get(id);
  if (cached) return cached;

  const strokes = new Map<string, Stroke>([
    [' ', { code: 'Space', hand: 'right', finger: 'thumb', modifier: null, dead: false }],
    ['\n', { code: 'Enter', hand: 'right', finger: 'pinky', modifier: null, dead: false }],
  ]);
  const keys = LAYOUTS[id].rows.flat();
  // Plain keys first, then Shift, then AltGr: the easiest way to type a character wins.
  for (const level of ['base', 'shift', 'altGr'] as const) {
    for (const def of keys) {
      const ch = def[level];
      const position = fingerFor(def.code);
      if (!ch || !position || strokes.has(ch)) continue;
      // Shift is held by the hand that is not typing the letter.
      const shiftSide: Modifier = position.hand === 'left' ? 'ShiftRight' : 'ShiftLeft';
      strokes.set(ch, {
        code: def.code,
        ...position,
        modifier: level === 'base' ? null : level === 'shift' ? shiftSide : 'AltRight',
        dead: def.dead === ch,
      });
    }
  }
  strokeCache.set(id, strokes);
  return strokes;
}

/** How to type a character on a layout, or null when the layout can't produce it. */
export function strokeFor(id: LayoutId, ch: string): Stroke | null {
  return strokesOf(id).get(ch) ?? null;
}
