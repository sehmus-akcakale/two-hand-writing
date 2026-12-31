import { fingerFor, LAYOUTS, type Hand, type KeyDef, type LayoutId } from '@thw/typing-engine';

/** Drawn in key units: a letter key is 1 wide and 1 high. */
export const KEY_GAP = 0.09;
/** The space between the two hands, along T-Y, G-H and B-N. */
const SEAM = 0.42;
export const KEYBOARD_WIDTH = 15 + SEAM;
export const KEYBOARD_ROWS = 5;

export interface PlacedKey {
  code: string;
  x: number;
  y: number;
  width: number;
  hand: Hand | null;
  def?: KeyDef;
  label?: string;
}

function placeKeys(layoutId: LayoutId): PlacedKey[] {
  const { rows } = LAYOUTS[layoutId];
  const isIso = rows[3]?.[0]?.code === 'IntlBackslash';
  const starts = [0, 1.5, 1.75, isIso ? 1.25 : 2.25];
  const placed: PlacedKey[] = [];

  rows.forEach((row, y) => {
    let x = starts[y] ?? 0;
    for (const def of row) {
      const hand = fingerFor(def.code)?.hand ?? null;
      const width = def.code === 'Backslash' && !isIso ? 1.5 : 1;
      placed.push({ code: def.code, x: x + (hand === 'right' ? SEAM : 0), y, width, hand, def });
      x += width;
    }
    if (y === 2) {
      placed.push({ code: 'Enter', x: x + SEAM, y, width: 15 - x, hand: 'right', label: 'Enter' });
    }
    if (y === 3) {
      const shift = { y, label: 'Shift' };
      placed.push(
        { code: 'ShiftLeft', x: 0, width: starts[3] ?? 0, hand: 'left', ...shift },
        { code: 'ShiftRight', x: x + SEAM, width: 15 - x, hand: 'right', ...shift },
      );
    }
  });
  placed.push({ code: 'Space', x: 3.75, y: 4, width: 6.25 + SEAM, hand: null, label: 'Space' });
  if (rows.flat().some((def) => def.altGr)) {
    placed.push({
      code: 'AltRight',
      x: 10 + SEAM,
      y: 4,
      width: 1.5,
      hand: 'right',
      label: 'AltGr',
    });
  }
  return placed;
}

export const keysOf: Record<LayoutId, PlacedKey[]> = {
  'us-qwerty': placeKeys('us-qwerty'),
  'tr-q': placeKeys('tr-q'),
};
