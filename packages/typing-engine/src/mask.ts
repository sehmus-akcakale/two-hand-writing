import type { Script } from './script.ts';

/**
 * Learning stages, in order. Each one shows less of the text, so the learner
 * moves from copying to remembering.
 */
export const STAGES = ['shadow', 'fade', 'recall'] as const;
export type Stage = (typeof STAGES)[number];

/** Share of words hidden in the `fade` stage. */
export const FADE_RATIO = 0.5;

/** Small seeded generator (mulberry32): the same seed gives the same numbers. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * Returns one flag per cell: 1 when the shadow text is hidden there.
 *
 * `fade` hides about half of the words but keeps each first letter as a cue.
 * `recall` hides everything that has to be typed.
 */
export function buildMask(script: Script, stage: Stage, seed = 1): Uint8Array {
  const mask = new Uint8Array(script.cells.length);
  if (stage === 'shadow') return mask;

  if (stage === 'recall') {
    for (const cell of script.cells) mask[cell.index] = cell.auto || cell.ch === '\n' ? 0 : 1;
    return mask;
  }

  const random = seededRandom(seed);
  const isWord = (ch: string) => /[\p{L}\p{N}\p{M}_]/u.test(ch);
  let index = 0;
  while (index < script.cells.length) {
    const cell = script.cells[index];
    if (!cell || !isWord(cell.ch)) {
      index += 1;
      continue;
    }
    let end = index;
    while (end < script.cells.length && isWord(script.cells[end]?.ch ?? '')) end += 1;
    if (end - index > 1 && random() < FADE_RATIO) mask.fill(1, index + 1, end);
    index = end;
  }
  return mask;
}
