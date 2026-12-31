import type { Stage } from '@thw/typing-engine';

/** The engine says `fade`; people read "Gaps". */
export const STAGE_LABELS: Record<Stage, string> = {
  shadow: 'Shadow',
  fade: 'Gaps',
  recall: 'Recall',
};

export const STAGE_HINTS: Record<Stage, string> = {
  shadow: 'Everything is visible. Type over it.',
  fade: 'About half the words are hidden. Fill them in.',
  recall: 'Nothing is visible. Type it from memory.',
};
