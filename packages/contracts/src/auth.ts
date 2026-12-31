import { z } from 'zod';

export const emailSchema = z.email().max(254).toLowerCase();
export const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(128, 'Use at most 128 characters');

/** Registering while practising as a guest keeps the guest's progress. */
export const registerSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema,
  displayName: z.string().trim().min(1).max(40),
});
export type Register = z.infer<typeof registerSchema>;

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export type Login = z.infer<typeof loginSchema>;
