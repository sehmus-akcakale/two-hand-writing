import { z } from 'zod';
import { loginSchema, meSchema, registerSchema } from '@thw/contracts';
import type { Register } from '@thw/contracts';
import { isUniqueViolation } from '../../platform/database.ts';
import type { Database, Queryable } from '../../platform/database.ts';
import { AppError } from '../../platform/errors.ts';
import { errorResponses } from '../../platform/http.ts';
import type { App } from '../../platform/http.ts';
import type { Metrics } from '../../platform/metrics.ts';
import type { RateLimits } from '../../platform/rate-limits.ts';
import { describePerson } from '../me/preferences.ts';
import type { PasswordHasher } from './passwords.ts';
import type { Sessions } from './sessions.ts';

interface Member {
  id: string;
  email: string;
  displayName: string | null;
  preferences: unknown;
}

const MEMBER_COLUMNS = 'id, email, display_name as "displayName", preferences';

export function registerAuthRoutes(
  app: App,
  deps: {
    db: Database;
    sessions: Sessions;
    passwords: PasswordHasher;
    limits: RateLimits;
    metrics: Metrics;
  },
): void {
  const { db, sessions, passwords, limits, metrics } = deps;

  app.post(
    '/v1/auth/register',
    {
      schema: {
        tags: ['auth'],
        summary: 'Create an account; a guest keeps their progress',
        body: registerSchema,
        response: { 201: meSchema, ...errorResponses },
      },
      preHandler: [limits.hook('register'), sessions.load],
    },
    async (request, reply) => {
      const guest = request.session;
      if (guest?.email) throw alreadySignedIn();
      // Asked first because hashing is expensive. The unique index decides.
      const taken = await db.query('select from users where email = $1', [request.body.email]);
      if (taken.rowCount) throw emailTaken();
      const passwordHash = await passwords.hash(request.body.password);

      const { member, token } = await db
        .transaction(async (client) => {
          const member = guest
            ? await upgradeGuest(client, guest.userId, request.body, passwordHash)
            : await createMember(client, request.body, passwordHash);
          return { member, token: await sessions.create(client, member.id) };
        })
        .catch((error: unknown) => {
          throw isUniqueViolation(error) ? emailTaken() : error;
        });
      sessions.setCookie(reply, token);
      metrics.registrations.inc();
      return reply.code(201).send(describePerson(member));
    },
  );

  app.post(
    '/v1/auth/login',
    {
      schema: {
        tags: ['auth'],
        summary: 'Sign in; practice done as a guest is not merged',
        body: loginSchema,
        response: { 200: meSchema, ...errorResponses },
      },
      preHandler: [limits.hook('login_address'), limits.hook('login_account'), sessions.load],
    },
    async (request, reply) => {
      const { email, password } = request.body;
      const { rows } = await db.query<Member & { passwordHash: string }>(
        `select ${MEMBER_COLUMNS}, password_hash as "passwordHash" from users where email = $1`,
        [email],
      );
      const member = rows[0];
      const isRight = await passwords.verify(password, member?.passwordHash ?? null);
      if (!member || !isRight) {
        metrics.logins.inc({ outcome: 'denied' });
        throw new AppError(401, 'invalid_login', 'Email or password is wrong.');
      }
      if (passwords.needsRehash(member.passwordHash)) {
        await db.query('update users set password_hash = $2 where id = $1 and password_hash = $3', [
          member.id,
          await passwords.hash(password),
          member.passwordHash,
        ]);
      }

      const token = await db.transaction(async (client) => {
        if (request.session) await sessions.remove(client, request.session);
        return sessions.create(client, member.id);
      });
      sessions.setCookie(reply, token);
      metrics.logins.inc({ outcome: 'ok' });
      return describePerson(member);
    },
  );

  app.post(
    '/v1/auth/logout',
    {
      schema: {
        tags: ['auth'],
        summary: 'End the session',
        response: { 204: z.undefined().describe('Signed out'), ...errorResponses },
      },
      preHandler: sessions.load,
    },
    async (request, reply) => {
      if (request.session) await sessions.remove(db, request.session);
      sessions.clearCookie(reply);
      return reply.code(204).send();
    },
  );
}

/** Same user, so progress stays where it is. The old session token ends here. */
async function upgradeGuest(
  client: Queryable,
  userId: string,
  account: Register,
  passwordHash: string,
): Promise<Member> {
  const { rows } = await client.query<Member>(
    `update users set email = $2, password_hash = $3, display_name = $4
     where id = $1 and email is null
     returning ${MEMBER_COLUMNS}`,
    [userId, account.email, passwordHash, account.displayName],
  );
  // The form was sent twice, and the other request was first.
  if (!rows[0]) throw alreadySignedIn();
  await client.query('delete from sessions where user_id = $1', [userId]);
  return rows[0];
}

async function createMember(
  client: Queryable,
  account: Register,
  passwordHash: string,
): Promise<Member> {
  const { rows } = await client.query<Member>(
    `insert into users (email, password_hash, display_name) values ($1, $2, $3)
     returning ${MEMBER_COLUMNS}`,
    [account.email, passwordHash, account.displayName],
  );
  if (!rows[0]) throw new Error('No account was created');
  return rows[0];
}

function emailTaken(): AppError {
  return new AppError(409, 'email_taken', 'There already is an account with this email.');
}

function alreadySignedIn(): AppError {
  return new AppError(409, 'already_signed_in', 'You already have an account. Sign out first.');
}
