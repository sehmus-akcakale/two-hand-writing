import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Reads the real tokens, so changing a colour runs through these checks. */
const css = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
const colors = new Map(
  [...css.matchAll(/--([\w-]+): light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\)/g)].map(
    ([, name, light, dark]) => [name, { light, dark }],
  ),
);

type Theme = 'light' | 'dark';

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string, theme: Theme): number {
  const [first, second] = [a, b].map((name) => {
    const color = colors.get(name)?.[theme];
    if (!color) throw new Error(`--${name} is missing in tokens.css`);
    return luminance(color);
  }) as [number, number];
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

const TEXT = 4.5;
const SHAPE = 3;

describe.each(['light', 'dark'] as const)('contrast in the %s theme', (theme) => {
  it.each([
    ['ink', 'surface', TEXT],
    ['ink', 'paper', TEXT],
    ['muted', 'surface', TEXT],
    ['muted', 'paper', TEXT],
    ['shadow', 'surface', TEXT],
    ['error', 'surface', TEXT],
    ['error', 'paper', TEXT],
    ['left', 'surface', TEXT],
    ['right', 'surface', TEXT],
    ['edge', 'paper', SHAPE],
    ['edge', 'surface', SHAPE],
  ])('%s on %s is at least %d', (front, back, needed) => {
    expect(contrast(front, back, theme)).toBeGreaterThanOrEqual(needed);
  });

  it.each(['ink', 'syntax-keyword', 'syntax-string', 'syntax-literal'])(
    'typed text in %s stands out from the shadow text',
    (color) => {
      expect(contrast(color, 'shadow', theme)).toBeGreaterThanOrEqual(3);
      expect(contrast(color, 'surface', theme)).toBeGreaterThanOrEqual(TEXT);
    },
  );
});
