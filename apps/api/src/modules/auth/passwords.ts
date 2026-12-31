import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Gate } from './gate.ts';

/** OWASP's minimum for argon2id. Raising it upgrades hashes at the next login. */
const CURRENT = { memory: 19_456, passes: 2, parallelism: 1 };
const SALT_BYTES = 16;
const HASH_BYTES = 32;

interface Parameters {
  memory: number;
  passes: number;
  parallelism: number;
}

const argon2Async = promisify(argon2);

export class PasswordHasher {
  /** Each hash takes 19 MiB and a thread for about 50 ms. */
  readonly #gate: Gate;

  constructor(gate = new Gate(4, 100)) {
    this.#gate = gate;
  }

  /** PHC string: $argon2id$v=19$m=...,t=...,p=...$salt$hash */
  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES);
    const hash = await this.#derive(password, salt, CURRENT, HASH_BYTES);
    const { memory, passes, parallelism } = CURRENT;
    return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${encode(salt)}$${encode(hash)}`;
  }

  /**
   * `stored` is null when the account does not exist. That takes just as long,
   * so the response time does not tell which emails are registered.
   */
  async verify(password: string, stored: string | null): Promise<boolean> {
    if (stored === null) {
      await this.#derive(password, randomBytes(SALT_BYTES), CURRENT, HASH_BYTES);
      return false;
    }
    const { salt, hash, ...parameters } = parse(stored);
    const candidate = await this.#derive(password, salt, parameters, hash.length);
    return timingSafeEqual(candidate, hash);
  }

  needsRehash(stored: string): boolean {
    const { memory, passes, parallelism } = parse(stored);
    return (
      memory !== CURRENT.memory || passes !== CURRENT.passes || parallelism !== CURRENT.parallelism
    );
  }

  #derive(password: string, salt: Buffer, parameters: Parameters, length: number): Promise<Buffer> {
    return this.#gate.run(() =>
      argon2Async('argon2id', {
        // Keyboards differ in how they produce accented letters.
        message: password.normalize('NFKC'),
        nonce: salt,
        tagLength: length,
        ...parameters,
      }),
    );
  }
}

/** The PHC format uses base64 without padding. */
function encode(bytes: Buffer): string {
  return bytes.toString('base64').replace(/=+$/, '');
}

function parse(stored: string): Parameters & { salt: Buffer; hash: Buffer } {
  const match =
    /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/.exec(stored);
  const [, memory, passes, parallelism, salt, hash] = match ?? [];
  if (!salt || !hash) throw new Error('Unreadable password hash');
  return {
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
    salt: Buffer.from(salt, 'base64'),
    hash: Buffer.from(hash, 'base64'),
  };
}
