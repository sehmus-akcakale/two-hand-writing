import { IDLE_CAP_MS, accuracyPercent, consistencyPercent, wordsPerMinute } from './metrics.ts';
import type { KeyStats } from './metrics.ts';
import { matches, splitGraphemes } from './script.ts';
import type { Script } from './script.ts';

/**
 * `stop`: the caret waits until the right key is pressed.
 * `advance`: the caret moves on and the mistake has to be fixed with Backspace
 * before the line can be left.
 *
 * Either way a finished attempt contains no mistakes, so its length is known.
 */
export type ErrorPolicy = 'stop' | 'advance';

export const CellState = {
  Pending: 0,
  Correct: 1,
  /** Typed correctly after at least one mistake. */
  Corrected: 2,
  /** Still wrong. Only possible with the `advance` policy. */
  Wrong: 3,
} as const;
export type CellState = (typeof CellState)[keyof typeof CellState];

/** Misses on one hidden cell before it is shown, so nobody gets stuck. */
const MISSES_BEFORE_REVEAL = 2;

/**
 * With `advance`, the caret stops this many cells after the first open mistake.
 * One skipped key misaligns everything after it, and going back stays short.
 */
export const MAX_CELLS_PAST_MISTAKE = 8;

export interface SessionOptions {
  errorPolicy?: ErrorPolicy;
}

export interface SessionSnapshot {
  readonly version: number;
  readonly cursor: number;
  readonly started: boolean;
  readonly finished: boolean;
  /** The last key was refused: fix the mistake before going on. */
  readonly blocked: boolean;
  /** Wrong cells that still need fixing. Always 0 with the `stop` policy. */
  readonly openMistakes: number;
  readonly correct: number;
  readonly incorrect: number;
  readonly hintsUsed: number;
  readonly durationMs: number;
  readonly wpm: number;
  readonly rawWpm: number;
  readonly accuracy: number;
  readonly consistency: number;
  /** Typed share of the text, 0 to 1. */
  readonly progress: number;
}

/** What the browser reports when an exercise is finished. */
export interface SessionResult {
  durationMs: number;
  correct: number;
  incorrect: number;
  hintsUsed: number;
  consistency: number;
  keyStats: KeyStats;
}

/**
 * State machine for one attempt. It never reads a clock: callers pass the time
 * in, which keeps it deterministic in tests and usable on the server.
 */
export class TypingSession {
  readonly script: Script;
  readonly errorPolicy: ErrorPolicy;

  private readonly states: Uint8Array;
  private readonly missesAt: Uint16Array;
  private readonly revealed: Uint8Array;
  private readonly keyStats: KeyStats = Object.create(null) as KeyStats;
  private readonly typed = new Map<number, string>();
  /** Key presses in each second of typing time. */
  private readonly perSecond: number[] = [];
  private readonly listeners = new Set<() => void>();

  private cursor = 0;
  private correct = 0;
  private incorrect = 0;
  private openMistakes = 0;
  private hintsUsed = 0;
  private durationMs = 0;
  private lastKeyAt: number | null = null;
  private blocked = false;
  private cached: SessionSnapshot;
  private version = 0;

  constructor(script: Script, options: SessionOptions = {}) {
    this.script = script;
    this.errorPolicy = options.errorPolicy ?? 'stop';
    this.states = new Uint8Array(script.cells.length);
    this.missesAt = new Uint16Array(script.cells.length);
    this.revealed = new Uint8Array(script.cells.length);
    this.skipAuto();
    this.cached = this.buildSnapshot();
  }

  /** Text from a key press, a dead-key sequence or an IME commit. */
  insert(text: string, at: number): void {
    let changed = false;
    for (const ch of splitGraphemes(text.replace(/\r\n?/g, '\n'))) {
      if (this.isFinished()) break;
      this.press(ch, at);
      changed = true;
    }
    if (changed) this.commit();
  }

  /** Clears the waiting error, or steps back one typed cell. */
  backspace(at: number): void {
    if (this.isFinished()) return;
    const wasBlocked = this.blocked;
    this.blocked = false;
    if (wasBlocked && this.openMistakes === 0) {
      this.commit();
      return;
    }
    let target = this.cursor - 1;
    while (target >= 0 && this.script.cells[target]?.auto) target -= 1;
    if (target < 0) return;

    this.tick(at);
    if (this.states[target] === CellState.Wrong) this.openMistakes -= 1;
    this.typed.delete(target);
    for (let i = target; i < this.cursor; i += 1) this.states[i] = CellState.Pending;
    this.cursor = target;
    this.commit();
  }

  /** Shows the hidden word at the caret. Returns false when nothing was hidden. */
  hint(isHidden: (index: number) => boolean): boolean {
    if (this.isFinished()) return false;
    const { cells } = this.script;
    let end = this.cursor;
    const wordLike = (ch: string | undefined) => ch !== undefined && /[\p{L}\p{N}\p{M}_]/u.test(ch);
    if (wordLike(cells[end]?.ch)) {
      while (wordLike(cells[end]?.ch)) end += 1;
    } else {
      end += 1;
    }
    let shown = false;
    for (let i = this.cursor; i < end; i += 1) {
      if (isHidden(i) && !this.revealed[i]) {
        this.revealed[i] = 1;
        shown = true;
      }
    }
    if (shown) {
      this.hintsUsed += 1;
      this.commit();
    }
    return shown;
  }

  stateAt(index: number): CellState {
    return (this.states[index] ?? CellState.Pending) as CellState;
  }

  /** The wrong character typed at a cell, while it is still wrong. */
  wrongCharAt(index: number): string | null {
    return this.typed.get(index) ?? null;
  }

  hadMistakeAt(index: number): boolean {
    return (this.missesAt[index] ?? 0) > 0;
  }

  isRevealed(index: number): boolean {
    return this.revealed[index] === 1;
  }

  result(): SessionResult {
    const keyStats: KeyStats = {};
    for (const [key, stat] of Object.entries(this.keyStats)) {
      keyStats[key] = { ...stat, totalMs: Math.round(stat.totalMs) };
    }
    return {
      durationMs: Math.round(this.durationMs),
      correct: this.correct,
      incorrect: this.incorrect,
      hintsUsed: this.hintsUsed,
      consistency: this.consistency(),
      keyStats,
    };
  }

  /** Stable between changes, so it works with React's useSyncExternalStore. */
  readonly getSnapshot = (): SessionSnapshot => this.cached;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private press(typed: string, at: number): void {
    const cell = this.script.cells[this.cursor];
    const mustRepair =
      this.openMistakes > 0 &&
      (!cell ||
        cell.ch === '\n' ||
        this.cursor - Math.min(...this.typed.keys()) >= MAX_CELLS_PAST_MISTAKE);
    if (!cell || mustRepair) {
      this.blocked = true;
      return;
    }
    const gap = this.tick(at);
    const second = Math.floor(this.durationMs / 1_000);
    while (this.perSecond.length <= second) this.perSecond.push(0);
    this.perSecond[second] = (this.perSecond[second] ?? 0) + 1;
    const stat = (this.keyStats[cell.ch] ??= { hits: 0, misses: 0, totalMs: 0 });

    if (matches(cell.ch, typed)) {
      stat.hits += 1;
      stat.totalMs += gap;
      this.correct += 1;
      this.blocked = false;
      this.states[cell.index] = this.missesAt[cell.index] ? CellState.Corrected : CellState.Correct;
      this.cursor += 1;
      this.skipAuto();
      return;
    }

    stat.misses += 1;
    this.incorrect += 1;
    const misses = (this.missesAt[cell.index] ?? 0) + 1;
    this.missesAt[cell.index] = misses;
    if (misses >= MISSES_BEFORE_REVEAL) this.revealed[cell.index] = 1;

    // Line breaks keep the shadow and the typed text aligned, so a mistake
    // there never moves the caret, whatever the policy.
    const breaksLine = cell.ch === '\n' || typed === '\n';
    if (this.errorPolicy === 'stop' || breaksLine) {
      this.blocked = true;
      return;
    }
    this.blocked = false;
    this.states[cell.index] = CellState.Wrong;
    this.typed.set(cell.index, typed);
    this.openMistakes += 1;
    this.cursor += 1;
    this.skipAuto();
  }

  /** Adds the time since the last key, capped so that breaks don't count. */
  private tick(at: number): number {
    const gap =
      this.lastKeyAt === null ? 0 : Math.min(Math.max(at - this.lastKeyAt, 0), IDLE_CAP_MS);
    this.lastKeyAt = at;
    this.durationMs += gap;
    return gap;
  }

  private skipAuto(): void {
    while (this.script.cells[this.cursor]?.auto) {
      this.states[this.cursor] = CellState.Correct;
      this.cursor += 1;
    }
  }

  private isFinished(): boolean {
    return this.cursor >= this.script.cells.length && this.openMistakes === 0;
  }

  /** The last second is usually incomplete, so it is left out. */
  private consistency(): number {
    return consistencyPercent(this.perSecond.slice(0, -1));
  }

  private buildSnapshot(): SessionSnapshot {
    const total = this.script.cells.length;
    return {
      version: this.version,
      cursor: this.cursor,
      started: this.lastKeyAt !== null,
      finished: this.isFinished(),
      blocked: this.blocked,
      openMistakes: this.openMistakes,
      correct: this.correct,
      incorrect: this.incorrect,
      hintsUsed: this.hintsUsed,
      durationMs: this.durationMs,
      wpm: wordsPerMinute(this.typedCells(), this.durationMs),
      rawWpm: wordsPerMinute(this.correct + this.incorrect, this.durationMs),
      accuracy: accuracyPercent(this.correct, this.incorrect),
      consistency: this.consistency(),
      progress: total === 0 ? 1 : this.cursor / total,
    };
  }

  /** Correct cells the typist produced, without filled-in ones. */
  private typedCells(): number {
    let total = 0;
    for (let i = 0; i < this.cursor; i += 1) {
      if (!this.script.cells[i]?.auto && this.states[i] !== CellState.Wrong) total += 1;
    }
    return total;
  }

  private commit(): void {
    this.version += 1;
    this.cached = this.buildSnapshot();
    for (const listener of this.listeners) listener();
  }
}
