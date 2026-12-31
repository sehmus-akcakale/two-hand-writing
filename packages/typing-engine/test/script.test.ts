import { describe, expect, it } from 'vitest';
import { compileScript, matches, normalizeText } from '../src/index.ts';

describe('normalizeText', () => {
  it('unifies newlines, trims line ends and composes accents', () => {
    expect(normalizeText('a  \r\nb\r\n\r\n')).toBe('a\nb');
    expect(normalizeText('e\u0301')).toBe('\u00e9');
  });
});

describe('compileScript', () => {
  it('fills in indentation and blank lines for code', () => {
    const script = compileScript('if x:\n    y\n\nz', 'code');
    const auto = script.cells.filter((cell) => cell.auto).map((cell) => cell.ch);
    expect(auto).toEqual([' ', ' ', ' ', ' ', '\n']);
    // "if x:" + Enter + "y" + Enter + "z"
    expect(script.typeableCount).toBe(9);
  });

  it('keeps every character typeable for prose', () => {
    const script = compileScript('  a\n\nb', 'prose');
    expect(script.typeableCount).toBe(script.cells.length);
  });

  it('treats a grapheme cluster as one cell', () => {
    expect(compileScript('👩‍💻a', 'prose').cells.map((cell) => cell.ch)).toEqual(['👩‍💻', 'a']);
  });

  it('records line boundaries', () => {
    expect(compileScript('ab\nc', 'code').lines).toEqual([
      { start: 0, end: 3 },
      { start: 3, end: 4 },
    ]);
  });
});

describe('matches', () => {
  it('accepts plain quotes and spaces for typographic ones, not the reverse', () => {
    expect(matches('\u2019', "'")).toBe(true);
    expect(matches("'", '\u2019')).toBe(false);
  });
  it('accepts a decomposed accent', () => {
    expect(matches('\u00e9', 'e\u0301')).toBe(true);
  });
  it('is case sensitive', () => {
    expect(matches('a', 'A')).toBe(false);
  });
});
