import type { z } from 'zod';

export interface KindDefinition<Id extends string, Brief extends z.ZodType> {
  readonly id: Id;
  readonly label: string;
  /** What the learner reads before and while typing. */
  readonly brief: Brief;
}

export function defineKind<const Id extends string, Brief extends z.ZodType>(
  definition: KindDefinition<Id, Brief>,
): KindDefinition<Id, Brief> {
  return definition;
}
