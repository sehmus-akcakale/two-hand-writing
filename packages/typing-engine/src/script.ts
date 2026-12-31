/**
 * A Script is the text to type, split into cells the caret moves through.
 *
 * One cell is one grapheme cluster (what a reader sees as one character), so
 * accented letters, emoji and combining marks count once. The same function
 * runs in the browser and on the server, which is how the server knows how
 * many cells a finished attempt must contain.
 */

/** `code` fills in indentation and blank lines for the typist; `prose` does not. */
export type TextFormat = 'code' | 'prose';

export interface Cell {
  readonly index: number;
  readonly ch: string;
  /** Zero-based line number. */
  readonly line: number;
  /** Filled in automatically: the typist never presses a key for it. */
  readonly auto: boolean;
}

export interface ScriptLine {
  /** First cell of the line. */
  readonly start: number;
  /** One past the last cell of the line, including its newline cell. */
  readonly end: number;
}

export interface Script {
  readonly format: TextFormat;
  readonly text: string;
  readonly cells: readonly Cell[];
  readonly lines: readonly ScriptLine[];
  /** Number of cells the typist has to press a key for. */
  readonly typeableCount: number;
}

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function splitGraphemes(text: string): string[] {
  return Array.from(segmenter.segment(text), (part) => part.segment);
}

/** Canonical form used for hashing, display and comparison. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n+$/, '');
}

export function compileScript(rawText: string, format: TextFormat): Script {
  const text = normalizeText(rawText);
  const cells: Cell[] = [];
  const lines: ScriptLine[] = [];
  const sourceLines = text.split('\n');

  sourceLines.forEach((source, line) => {
    const start = cells.length;
    const isBlank = source.length === 0;
    let inIndent = format === 'code';

    for (const ch of splitGraphemes(source)) {
      if (ch !== ' ' && ch !== '\t') inIndent = false;
      cells.push({ index: cells.length, ch, line, auto: inIndent });
    }
    if (line < sourceLines.length - 1) {
      cells.push({ index: cells.length, ch: '\n', line, auto: format === 'code' && isBlank });
    }
    lines.push({ start, end: cells.length });
  });

  return {
    format,
    text,
    cells,
    lines,
    typeableCount: cells.reduce((total, cell) => total + (cell.auto ? 0 : 1), 0),
  };
}

/** Characters a typist may reasonably use for a typographic one. */
const EQUIVALENTS: Readonly<Record<string, string>> = {
  '\u2018': "'",
  '\u2019': "'",
  '\u201C': '"',
  '\u201D': '"',
  '\u00A0': ' ',
  '\u2013': '-',
  '\u2014': '-',
};

export function matches(expected: string, typed: string): boolean {
  if (expected === typed) return true;
  const normalized = typed.normalize('NFC');
  return expected === normalized || EQUIVALENTS[expected] === normalized;
}
