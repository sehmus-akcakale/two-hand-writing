import type { z } from 'zod';
import type { Exercise } from '../core.ts';

export interface KindDefinition<Id extends string, Brief extends z.ZodType> {
  readonly id: Id;
  readonly label: string;
  /** What the learner reads before and while typing. */
  readonly brief: Brief;
  /**
   * For kinds whose brief already contains everything to type. The compiler
   * then builds the exercises, and `lesson.yaml` must not have any.
   */
  exercises?(brief: z.infer<Brief>): Exercise[];
}

export function defineKind<const Id extends string, Brief extends z.ZodType>(
  definition: KindDefinition<Id, Brief>,
): KindDefinition<Id, Brief> {
  return definition;
}
