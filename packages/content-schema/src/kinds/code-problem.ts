import { z } from 'zod';
import { defineKind } from './define.ts';

/** Text fields accept `inline code` in backticks and nothing else. */
const line = z.string().min(1).max(600);

export const codeProblem = defineKind({
  id: 'code-problem',
  label: 'Coding problem',
  brief: z.strictObject({
    /** The task, one entry per paragraph, in our own words. */
    problem: z.array(line).min(1).max(6),
    examples: z
      .array(
        z.strictObject({
          input: z.string().min(1).max(300),
          output: z.string().min(1).max(300),
          explanation: line.optional(),
        }),
      )
      .min(1)
      .max(4),
    constraints: z.array(z.string().min(1).max(160)).max(8),
    pattern: z.string().min(1).max(60),
    /** The idea behind the solution, one entry per step. */
    approach: z.array(line).min(1).max(6),
    complexity: z.strictObject({
      time: z.string().min(1).max(60),
      space: z.string().min(1).max(60),
      why: line,
    }),
    pitfalls: z.array(line).max(4).default([]),
  }),
});
