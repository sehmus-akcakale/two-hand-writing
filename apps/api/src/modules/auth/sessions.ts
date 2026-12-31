import { createHash, randomBytes } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Database, Queryable } from '../../platform/database.ts';
import { AppError } from '../../platform/errors.ts';

/**
 * A session is a random token in a cookie. The database only has its SHA-256
 * hash, so a leaked backup does not contain anything that can sign in.
 */

const LIFETIME_DAYS = 30;
/** Renewed when at least a day has passed, not with every request. */
const RENEW_BELOW_DAYS = LIFETIME_DAYS - 1;

export interface Session {
  userId: string;
  tokenHash: Buffer;
  /** Null for guests. */
  email: string | null;
  displayName: string | null;
  /** As stored: read it with `readPreferences`. */
  preferences: unknown;
}

declare module 'fastify' {
  interface FastifyRequest {
    session: Session | null;
  }
}

export class Sessions {
  readonly #db: Database;
  readonly #cookieName: string;
  readonly #secure: boolean;

  constructor(db: Database, publicOrigin: string) {
    this.#db = db;
    this.#secure = publicOrigin.startsWith('https:');
    // Browsers accept the prefix only over HTTPS, for this exact host.
    this.#cookieName = this.#secure ? '__Host-thw' : 'thw';
  }

  /** Route hook: fills `request.session` when there is a valid cookie. */
  readonly load = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const token = request.cookies[this.#cookieName];
    if (token === undefined) return;
    const session = await this.#find(token);
    if (!session) {
      this.clearCookie(reply);
      return;
    }
    request.session = session;
    if (session.shouldRenew) await this.#renew(session.tokenHash, token, reply);
  };

  /** Route hook: like `load`, but answers 401 when nobody is signed in. */
  readonly require = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    await this.load(request, reply);
    currentSession(request);
  };

  /** A person without an account, created by the first attempt. */
  async createGuest(reply: FastifyReply): Promise<string> {
    const token = newToken();
    const { rows } = await this.#db.query<{ user_id: string }>(
      `with guest as (insert into users default values returning id)
       insert into sessions (token_hash, user_id, expires_at)
       select $1, id, now() + make_interval(days => $2) from guest
       returning user_id`,
      [hashOf(token), LIFETIME_DAYS],
    );
    const [guest] = rows;
    if (!guest) throw new Error('No guest was created');
    this.setCookie(reply, token);
    return guest.user_id;
  }

  /** Returns the token. Set the cookie once the transaction is committed. */
  async create(client: Queryable, userId: string): Promise<string> {
    const token = newToken();
    await client.query(
      `insert into sessions (token_hash, user_id, expires_at)
       values ($1, $2, now() + make_interval(days => $3))`,
      [hashOf(token), userId, LIFETIME_DAYS],
    );
    return token;
  }

  async remove(client: Queryable, session: Session): Promise<void> {
    await client.query('delete from sessions where token_hash = $1', [session.tokenHash]);
  }

  setCookie(reply: FastifyReply, token: string): void {
    reply.setCookie(this.#cookieName, token, {
      httpOnly: true,
      maxAge: LIFETIME_DAYS * 86_400,
      path: '/',
      sameSite: 'lax',
      secure: this.#secure,
    });
  }

  clearCookie(reply: FastifyReply): void {
    reply.clearCookie(this.#cookieName, {
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      secure: this.#secure,
    });
  }

  async #find(token: string): Promise<(Session & { shouldRenew: boolean }) | null> {
    if (!/^[\w-]{43}$/.test(token)) return null;
    const tokenHash = hashOf(token);
    const { rows } = await this.#db.query<Omit<Session, 'tokenHash'> & { shouldRenew: boolean }>(
      `select s.user_id as "userId", u.email, u.display_name as "displayName", u.preferences,
              s.expires_at < now() + make_interval(days => $2) as "shouldRenew"
       from sessions s join users u on u.id = s.user_id
       where s.token_hash = $1 and s.expires_at > now()`,
      [tokenHash, RENEW_BELOW_DAYS],
    );
    return rows[0] ? { ...rows[0], tokenHash } : null;
  }

  async #renew(tokenHash: Buffer, token: string, reply: FastifyReply): Promise<void> {
    await this.#db.query(
      `update sessions set expires_at = now() + make_interval(days => $2) where token_hash = $1`,
      [tokenHash, LIFETIME_DAYS],
    );
    this.setCookie(reply, token);
  }
}

export function currentSession(request: FastifyRequest): Session {
  if (!request.session) {
    throw new AppError(401, 'session_required', 'Start practising or sign in first.');
  }
  return request.session;
}

/** 256 random bits. */
function newToken(): string {
  return randomBytes(32).toString('base64url');
}

function hashOf(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}
