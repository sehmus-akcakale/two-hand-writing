import type { KindId, Lesson, LessonOfKind } from '@thw/content-schema';
import type { ComponentType } from 'react';
import { CodeProblemBrief } from './code-problem.tsx';
import { TypingDrillBrief } from './typing-drill.tsx';
import { VocabularyBrief } from './vocabulary.tsx';

export interface BriefProps<Kind extends KindId> {
  brief: LessonOfKind<Kind>['brief'];
}

/**
 * What to offer first after a pass.
 *
 * - `stage`: the next stage. The exercises are versions of the same thing, for
 *   example one solution in three languages.
 * - `exercise`: the next exercise. Drills are for the fingers, there is nothing
 *   to remember.
 * - `stage-then-exercise`: all stages, and then the next exercise.
 */
export type AfterPass = 'stage' | 'exercise' | 'stage-then-exercise';

export interface KindView<Kind extends KindId> {
  /** What the learner reads next to the text. Rendered on the server. */
  Brief: ComponentType<BriefProps<Kind>>;
  afterPass: AfterPass;
  /** See `ExerciseData.isList`. */
  isList: boolean;
}

/**
 * One entry per kind in packages/content-schema/src/kinds. TypeScript reports a
 * missing one. The type import keeps the schemas out of the browser.
 */
export const kinds: { [Kind in KindId]: KindView<Kind> } = {
  'typing-drill': { Brief: TypingDrillBrief, afterPass: 'exercise', isList: false },
  'code-problem': { Brief: CodeProblemBrief, afterPass: 'stage', isList: false },
  vocabulary: { Brief: VocabularyBrief, afterPass: 'stage-then-exercise', isList: true },
};

export function LessonBrief({ lesson }: { lesson: Lesson }) {
  // The kind and its brief belong together, which TypeScript can't follow here.
  const Brief = kinds[lesson.kind].Brief as ComponentType<{ brief: Lesson['brief'] }>;
  return <Brief brief={lesson.brief} />;
}
