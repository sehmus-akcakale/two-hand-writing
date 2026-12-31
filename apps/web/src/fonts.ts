import localFont from 'next/font/local';

/*
 * Atkinson Hyperlegible keeps I, l, 1, O and 0 apart, which matters more here
 * than anywhere. The files come from @fontsource-variable and are served by us.
 *
 * The Latin files are preloaded. The extended ones hold Turkish and other
 * European letters; the browser fetches them when a page uses such a letter.
 * next/font only accepts values written in place, so the range appears twice.
 */
const next = localFont({
  src: '../../../node_modules/@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2',
  weight: '200 800',
  variable: '--font-next',
});
const nextExt = localFont({
  src: '../../../node_modules/@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-ext-wght-normal.woff2',
  weight: '200 800',
  variable: '--font-next-ext',
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+100-130, U+132-151, U+154-17F, U+1E80-1EF3' }],
});
const code = localFont({
  src: '../../../node_modules/@fontsource-variable/atkinson-hyperlegible-mono/files/atkinson-hyperlegible-mono-latin-wght-normal.woff2',
  weight: '200 800',
  variable: '--font-code',
  adjustFontFallback: false,
});
const codeExt = localFont({
  src: '../../../node_modules/@fontsource-variable/atkinson-hyperlegible-mono/files/atkinson-hyperlegible-mono-latin-ext-wght-normal.woff2',
  weight: '200 800',
  variable: '--font-code-ext',
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+100-130, U+132-151, U+154-17F, U+1E80-1EF3' }],
});

export const fontVariables = [next, nextExt, code, codeExt].map((font) => font.variable).join(' ');
