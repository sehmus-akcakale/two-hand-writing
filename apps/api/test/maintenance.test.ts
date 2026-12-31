import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMaintenance } from '../src/modules/maintenance/maintenance.ts';
import { metricValue, startTestApp, Visitor } from './support/app.ts';
import type { TestApp } from './support/app.ts';
import { SETUP_TIMEOUT_MS } from './support/database.ts';

let test: TestApp;
beforeAll(async () => {
  test = await startTestApp();
}, SETUP_TIMEOUT_MS);
afterAll(() => test.close());

const maintenance = () =>
  createMaintenance({ db: test.db, metrics: test.metrics, log: test.app.log });
const partitionsAhead = () => metricValue(test.metrics, 'thw_attempt_partitions_ahead');
const sql = (text: string) => test.database.admin.query(text);

/** Drops the newest partition and returns its name. */
async function dropNewestPartition(): Promise<string> {
  const { rows } = await sql(
    `select inhrelid::regclass::text as name from pg_inherits
     where inhparent = 'attempts'::regclass order by 1 desc limit 1`,
  );
  await sql(`drop table ${rows[0].name}`);
  return rows[0].name;
}

describe('maintenance', () => {
  it('creates missing partitions with the rights of the restricted role', async () => {
    const name = await dropNewestPartition();
    await maintenance().run();
    expect(await partitionsAhead()).toBe(3);
    expect((await sql(`select to_regclass('${name}') as name`)).rows[0].name).toBe(name);
  });

  it('leaves the work to the copy that holds the lock but still reports', async () => {
    const holder = await test.db.pool.connect();
    await holder.query('select pg_advisory_lock(7417002)');
    await dropNewestPartition();
    await maintenance().run();
    expect(await partitionsAhead()).toBe(2);
    await holder.query('select pg_advisory_unlock(7417002)');
    holder.release();
    await maintenance().run();
    expect(await partitionsAhead()).toBe(3);
  });

  it('deletes expired sessions and guests who have been away for 180 days', async () => {
    const visitors: Record<string, Visitor> = {};
    for (const name of ['away', 'recent', 'stillSignedIn', 'member']) {
      visitors[name] = new Visitor(test.app);
      if (name === 'member') {
        await visitors[name].post('/v1/auth/register', {
          email: 'member@example.org',
          password: 'long enough password',
          displayName: 'Ada',
        });
      } else {
        await visitors[name].practise();
      }
    }
    const change = (visitor: Visitor, days: number, expired: boolean) =>
      test.database.admin.query(
        `with s as (
           update sessions set expires_at = now() + $3::interval
           where token_hash = sha256(convert_to($1, 'UTF8')) returning user_id)
         update users set last_active_on = current_date - $2::integer where id in (select user_id from s)`,
        [visitor.cookie!.split('=')[1], days, expired ? '-1 day' : '10 days'],
      );
    await change(visitors.away!, 181, true);
    await change(visitors.recent!, 179, true);
    await change(visitors.stillSignedIn!, 400, false);
    await change(visitors.member!, 400, true);

    await maintenance().run();
    const { rows } = await sql(
      `select (current_date - last_active_on) as days, email from users order by days, email`,
    );
    expect(rows).toEqual([
      { days: 179, email: null },
      { days: 400, email: 'member@example.org' },
      { days: 400, email: null },
    ]);
    expect((await sql('select from sessions')).rowCount).toBe(1);
    // The practice of the deleted guest is gone, the others' is not.
    expect((await sql('select from attempts')).rowCount).toBe(2);
  });

  it('logs a failure and goes on', async () => {
    await sql('revoke execute on function ensure_attempt_partitions(integer) from thw_app');
    await maintenance().run();
    await sql('grant execute on function ensure_attempt_partitions(integer) to thw_app');
    expect(test.log.join('')).toContain('maintenance failed');
    expect(await partitionsAhead()).toBe(3);
  });

  it('stops before its first run', async () => {
    const own = maintenance();
    own.start();
    await own.stop();
  });
});
