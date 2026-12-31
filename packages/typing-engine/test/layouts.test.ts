import { describe, expect, it } from 'vitest';
import { LAYOUTS, LAYOUT_IDS, fingerFor, strokeFor } from '../src/index.ts';

const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));

describe.each(LAYOUT_IDS)('%s', (id) => {
  it('can type every printable ASCII character and Enter', () => {
    const missing = [...ASCII, '\n'].filter((ch) => strokeFor(id, ch) === null);
    expect(missing).toEqual([]);
  });

  it('has a finger for every key and no key twice', () => {
    const codes = LAYOUTS[id].rows.flat().map((def) => def.code);
    expect(codes.filter((code) => fingerFor(code) === null)).toEqual([]);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe('strokeFor', () => {
  it('uses the opposite hand for Shift', () => {
    expect(strokeFor('us-qwerty', 'A')).toMatchObject({ hand: 'left', modifier: 'ShiftRight' });
    expect(strokeFor('us-qwerty', '(')).toMatchObject({ hand: 'right', modifier: 'ShiftLeft' });
  });

  it('knows AltGr and dead keys on Turkish Q', () => {
    expect(strokeFor('tr-q', '{')).toMatchObject({
      code: 'Digit7',
      modifier: 'AltRight',
      dead: false,
    });
    expect(strokeFor('tr-q', '^')).toMatchObject({ code: 'Digit3', dead: true });
    expect(strokeFor('tr-q', 'i')).toMatchObject({ code: 'Quote', modifier: null });
  });

  it('returns null for a character the layout does not have', () => {
    expect(strokeFor('us-qwerty', 'ğ')).toBeNull();
  });
});
