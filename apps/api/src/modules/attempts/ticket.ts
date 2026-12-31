import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { errorPolicySchema, kindSchema, layoutSchema, stageSchema } from '@thw/contracts';

/**
 * What the server has to remember between start and finish, carried by the
 * browser and signed so that it can't be changed. See ADR 0004.
 */
const ticketSchema = z.strictObject({
  id: z.uuid(),
  userId: z.uuid(),
  revisionId: z.int(),
  exerciseId: z.int(),
  kind: kindSchema,
  length: z.int().positive(),
  stage: stageSchema,
  layout: layoutSchema,
  errorPolicy: errorPolicySchema,
  issuedAt: z.int(),
});
export type Ticket = z.infer<typeof ticketSchema>;

export const TICKET_LIFETIME_MS = 24 * 3_600_000;

export function signTicket(ticket: Ticket, secrets: readonly string[]): string {
  const [current] = secrets;
  if (!current) throw new Error('No ticket secret');
  const payload = Buffer.from(JSON.stringify(ticket)).toString('base64url');
  return `${payload}.${signature(payload, current)}`;
}

/** Null for anything this server did not sign. */
export function verifyTicket(token: string, secrets: readonly string[]): Ticket | null {
  const [payload, given, ...rest] = token.split('.');
  if (!payload || !given || rest.length > 0) return null;
  // Every secret is tried, so the time taken doesn't tell which one matched.
  const isSigned = secrets
    .map((secret) => isEqual(given, signature(payload, secret)))
    .includes(true);
  if (!isSigned) return null;

  // Signed by us, but perhaps by a version with other fields.
  const ticket = ticketSchema.safeParse(
    JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')),
  );
  return ticket.success ? ticket.data : null;
}

function signature(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

function isEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
