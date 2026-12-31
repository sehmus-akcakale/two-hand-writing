import { describe, expect, it } from 'vitest';
import { Gate } from '../src/modules/auth/gate.ts';
import { PasswordHasher } from '../src/modules/auth/passwords.ts';

describe('PasswordHasher', () => {
  const passwords = new PasswordHasher();

  it('accepts the right password only, whatever way accents were typed', async () => {
    const stored = await passwords.hash('Şifre çok gizli');
    expect(await passwords.verify('Şifre çok gizli'.normalize('NFD'), stored)).toBe(true);
    expect(await passwords.verify('Sifre cok gizli', stored)).toBe(false);
    expect(passwords.needsRehash(stored)).toBe(false);
    expect(await passwords.hash('Şifre çok gizli')).not.toBe(stored);
  });

  it('does the same work when there is no account', async () => {
    const stored = await passwords.hash('some password');
    const time = async (hash: string | null) => {
      const start = performance.now();
      for (let i = 0; i < 5; i += 1) await passwords.verify('wrong password', hash);
      return performance.now() - start;
    };
    const known = await time(stored);
    const unknown = await time(null);
    expect(unknown).toBeGreaterThan(known / 3);
    expect(await passwords.verify('some password', null)).toBe(false);
  });
});

describe('Gate', () => {
  it('limits running jobs, keeps the order and refuses when too many wait', async () => {
    const gate = new Gate(2, 3);
    const finish: (() => void)[] = [];
    const started: number[] = [];
    const run = (id: number) =>
      gate.run(() => {
        started.push(id);
        return new Promise<void>((resolve) => finish.push(resolve));
      });

    const jobs = [1, 2, 3, 4, 5].map(run);
    await expect(run(6)).rejects.toMatchObject({ status: 503, code: 'busy' });
    expect(started).toEqual([1, 2]);
    for (let i = 0; i < 5; i += 1) {
      finish[i]!();
      await new Promise((resolve) => setImmediate(resolve));
    }
    await Promise.all(jobs);
    expect(started).toEqual([1, 2, 3, 4, 5]);
  });

  it('frees the place of a job that fails', async () => {
    const gate = new Gate(1, 0);
    await expect(gate.run(() => Promise.reject(new Error('no')))).rejects.toThrow('no');
    await expect(gate.run(() => Promise.resolve('yes'))).resolves.toBe('yes');
  });
});
