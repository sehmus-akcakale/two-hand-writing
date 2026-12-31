import type { KindId, Lesson, LessonOfKind } from '@thw/content-schema';
import type { ComponentType } from 'react';
import { CodeProblemBrief } from './code-problem.tsx';
import { TypingDrillBrief } from './typing-drill.tsx';

export interface BriefProps<Kind extends KindId> {
  brief: LessonOfKind<Kind>['brief'];
}

export interface KindView<Kind extends KindId> {
  /** What the learner reads next to the text. Rendered on the server. */
  Brief: ComponentType<BriefProps<Kind>>;
  /**
   * What to offer first after a pass: the next `stage` of the same text, or the
   * next `exercise`. Drills are for the fingers, there is nothing to remember.
   */
  afterPass: 'stage' | 'exercise';
}

/**
 * One entry per kind in packages/content-schema/src/kinds. TypeScript reports a
 * missing one. The type import keeps the schemas out of the browser.
 */
export const kinds: { [Kind in KindId]: KindView<Kind> } = {
  'typing-drill': { Brief: TypingDrillBrief, afterPass: 'exercise' },
  'code-problem': { Brief: CodeProblemBrief, afterPass: 'stage' },
};

export function LessonBrief({ lesson }: { lesson: Lesson }) {
  // The kind and its brief belong together, which TypeScript can't follow here.
  const Brief = kinds[lesson.kind].Brief as ComponentType<{ brief: Lesson['brief'] }>;
  return <Brief brief={lesson.brief} />;
}
