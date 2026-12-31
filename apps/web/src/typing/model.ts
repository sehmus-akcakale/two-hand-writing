import {
  buildMask,
  CellState,
  compileScript,
  seededRandom,
  TypingSession,
  type ErrorPolicy,
  type Script,
  type Stage,
  type TextFormat,
} from '@thw/typing-engine';
import type { TokenClass } from '../shared/tokens.ts';

export interface SegmentData {
  lines: readonly [number, number];
  title: string;
  note: string;
}

/** What the browser needs to know about one text to type. */
export interface ExerciseData {
  id: string;
  label: string;
  format: TextFormat;
  language: string;
  direction: 'ltr' | 'rtl';
  text: string;
  revision: string;
  segments: readonly SegmentData[];
  /** One syntax class per UTF-16 unit of `text`, or null for plain text. */
  tokens: string | null;
  /**
   * Every line stands on its own, like in a word list, and has one segment. The
   * segment's title is then shown beside its line in every stage.
   */
  isList: boolean;
}

export interface TypingModelOptions {
  exercise: ExerciseData;
  stage: Stage;
  errorPolicy: ErrorPolicy;
  /** Changes which words are hidden in the gaps stage, and the order of a list. */
  seed: number;
}

/**
 * One attempt, prepared for display. The engine says what happened; this class
 * works out which lines have to be drawn again, so a key press updates one line
 * and not the whole text.
 */
export class TypingModel {
  readonly exercise: ExerciseData;
  readonly stage: Stage;
  readonly script: Script;
  readonly session: TypingSession;

  private readonly mask: Uint8Array;
  private readonly tokenOf: readonly TokenClass[] | null;
  private readonly versions: Uint32Array;
  private readonly segmentOfLine: Int16Array;
  private readonly listeners = new Set<() => void>();
  private previousCursor = 0;
  private lastTyped: string | null = null;

  constructor({ exercise, stage, errorPolicy, seed }: TypingModelOptions) {
    // In a fixed order, each word would give the next one away.
    if (exercise.isList && stage !== 'shadow') exercise = shuffleList(exercise, seed);
    this.exercise = exercise;
    this.stage = stage;
    this.script = compileScript(exercise.text, exercise.format);
    this.session = new TypingSession(this.script, { errorPolicy });
    this.mask = buildMask(this.script, stage, seed);
    this.versions = new Uint32Array(this.script.lines.length);
    this.tokenOf = exercise.tokens ? tokensPerCell(this.script, exercise.tokens) : null;

    this.segmentOfLine = new Int16Array(this.script.lines.length).fill(-1);
    exercise.segments.forEach(({ lines: [from, to] }, index) => {
      this.segmentOfLine.fill(index, from - 1, to);
    });

    this.previousCursor = this.session.getSnapshot().cursor;
    this.session.subscribe(() => this.markChangedLines());
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  insert(text: string, at: number): void {
    // Some keyboards produce a no-break space while a modifier is still held.
    const typed = text.replaceAll('\u00a0', ' ');
    this.lastTyped = Array.from(typed).at(-1) ?? null;
    this.session.insert(typed, at);
  }

  backspace(at: number): void {
    this.lastTyped = null;
    this.session.backspace(at);
  }

  /** Deletes back to the start of the word, like Ctrl+Backspace in an editor. */
  deleteWord(at: number): void {
    this.lastTyped = null;
    const { cells } = this.script;
    const isWord = (index: number) => /[\p{L}\p{N}\p{M}_]/u.test(cells[index]?.ch ?? '');
    const isSpace = (index: number) => /\s/.test(cells[index]?.ch ?? '');
    let target = this.cursor;
    while (target > 0 && isSpace(target - 1)) target -= 1;
    if (target > 0) {
      const word = isWord(target - 1);
      while (target > 0 && isWord(target - 1) === word && !isSpace(target - 1)) target -= 1;
    }
    let before = -1;
    // Filled-in cells are skipped by the engine, so stop when nothing moves.
    while (this.cursor > target && this.session.getSnapshot().version !== before) {
      before = this.session.getSnapshot().version;
      this.session.backspace(at);
    }
  }

  /** Shows the hidden word at the caret. */
  hint(): boolean {
    return this.session.hint((index) => this.mask[index] === 1);
  }

  get cursor(): number {
    return this.session.getSnapshot().cursor;
  }

  get currentLine(): number {
    const { cells, lines } = this.script;
    return cells[this.cursor]?.line ?? lines.length - 1;
  }

  /** Index of the note for the line with the caret, or -1. */
  readonly getSegment = (): number => this.segmentOfLine[this.currentLine] ?? -1;

  /** Title of the note for a line, or an empty text. */
  titleOf(line: number): string {
    return this.exercise.segments[this.segmentOfLine[line] ?? -1]?.title ?? '';
  }

  isInCurrentSegment(line: number): boolean {
    const segment = this.getSegment();
    return segment >= 0 && this.segmentOfLine[line] === segment;
  }

  lineVersion(line: number): number {
    return this.versions[line] ?? 0;
  }

  /** The learner has to remember this cell, and has not been shown it yet. */
  isMasked(index: number): boolean {
    return this.mask[index] === 1 && !this.session.isRevealed(index);
  }

  /** Masked and not typed yet: draw a placeholder. */
  isHidden(index: number): boolean {
    return this.isMasked(index) && this.session.stateAt(index) === CellState.Pending;
  }

  tokenAt(index: number): TokenClass {
    return this.tokenOf?.[index] ?? '0';
  }

  /** The next character, unless showing it would give the answer away. */
  readonly getNextChar = (): string | null => {
    const index = this.cursor;
    return this.isHidden(index) ? null : (this.script.cells[index]?.ch ?? null);
  };

  /**
   * The key that was refused at the caret, or null when the last one was
   * accepted. Mistakes the caret has already passed are drawn in the text.
   */
  readonly getRefusedKey = (): string | null => {
    const { blocked, openMistakes } = this.session.getSnapshot();
    return blocked && openMistakes === 0 ? this.lastTyped : null;
  };

  /** The line as a screen reader should say it, without giving hidden words away. */
  spokenLine(line: number): string {
    const range = this.script.lines[line];
    if (!range) return '';
    if (this.stage === 'recall') return '';
    let spoken = '';
    let inGap = false;
    for (let i = range.start; i < range.end; i += 1) {
      const ch = this.script.cells[i]?.ch ?? '';
      if (ch === '\n') continue;
      const hidden = this.mask[i] === 1;
      if (!hidden) spoken += inGap ? ` ${ch}` : ch;
      else if (!inGap) spoken += ' blank';
      inGap = hidden;
    }
    return spoken.trim();
  }

  private markChangedLines(): void {
    const { cells, lines } = this.script;
    const cursor = this.cursor;
    const lineOf = (index: number) => cells[index]?.line ?? lines.length - 1;
    const from = lineOf(Math.min(this.previousCursor, cursor));
    const to = lineOf(Math.max(this.previousCursor, cursor));
    for (let line = from; line <= to; line += 1) this.touch(line);

    const oldSegment = this.segmentOfLine[lineOf(this.previousCursor)] ?? -1;
    const newSegment = this.segmentOfLine[lineOf(cursor)] ?? -1;
    if (oldSegment !== newSegment) {
      this.segmentOfLine.forEach((segment, line) => {
        if (segment >= 0 && (segment === oldSegment || segment === newSegment)) this.touch(line);
      });
    }
    this.previousCursor = cursor;
    for (const listener of this.listeners) listener();
  }

  private touch(line: number): void {
    this.versions[line] = (this.versions[line] ?? 0) + 1;
  }
}

/** The same lines with their titles and notes, in another order. */
export function shuffleList(exercise: ExerciseData, seed: number): ExerciseData {
  const random = seededRandom(seed);
  const items = exercise.text
    .split('\n')
    .map((text, line) => ({
      text,
      segment: exercise.segments.find(({ lines: [from] }) => from === line + 1),
      order: random(),
    }))
    .sort((a, b) => a.order - b.order);
  return {
    ...exercise,
    text: items.map(({ text }) => text).join('\n'),
    segments: items.flatMap(({ segment }, line) =>
      segment ? [{ ...segment, lines: [line + 1, line + 1] as const }] : [],
    ),
  };
}

/** Cells are graphemes and token classes are UTF-16 units: line them up once. */
function tokensPerCell(script: Script, tokens: string): TokenClass[] {
  let offset = 0;
  return script.cells.map((cell) => {
    const token = (tokens[offset] ?? '0') as TokenClass;
    offset += cell.ch.length;
    return token;
  });
}
