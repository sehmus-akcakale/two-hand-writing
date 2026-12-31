import { z } from 'zod';
import { defineKind } from './define.ts';

export const typingDrill = defineKind({
  id: 'typing-drill',
  label: 'Typing drill',
  brief: z.strictObject({
    /** What to pay attention to, one entry per tip. */
    technique: z.array(z.string().min(1).max(400)).min(1).max(6),
    /** Characters this drill trains. */
    focusKeys: z.array(z.string().min(1).max(4)).min(1).max(40),
    goal: z.string().min(1).max(200),
  }),
});
