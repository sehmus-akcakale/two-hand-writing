-- Two-Hand Writing: first schema. Rationale: docs/architecture.md and docs/adr/.
-- Runs as the owner role. The API connects as thw_app, which can only read and
-- write rows.

do $$
begin
  if not exists (select from pg_roles where rolname = 'thw_app') then
    create role thw_app nologin;
  end if;
end $$;

create type stage as enum ('shadow', 'fade', 'recall');
create type keyboard_layout as enum ('us-qwerty', 'tr-q');
create type error_policy as enum ('stop', 'advance');

-- Content -------------------------------------------------------------------
-- Written only by the import job. Slugs are permanent; integer ids keep the
-- attempts table small.

create table packs (
  id text primary key,
  title text not null,
  description text not null,
  license text not null,
  attribution text not null,
  position integer not null,
  updated_at timestamptz not null default now()
);

create table lessons (
  id integer generated always as identity primary key,
  slug text not null unique,
  pack_id text not null references packs (id),
  position integer not null,
  kind text not null,
  title text not null,
  summary text not null,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  tags text[] not null,
  revision text not null,
  document jsonb not null,
  retired_at timestamptz,
  updated_at timestamptz not null default now()
);
create index lessons_pack_position_idx on lessons (pack_id, position);

create table exercises (
  id integer generated always as identity primary key,
  lesson_id integer not null references lessons (id),
  key text not null,
  position integer not null,
  label text not null,
  language text not null,
  retired_at timestamptz,
  unique (lesson_id, key)
);

-- Every text that was ever published, so an old attempt can be traced to it.
create table exercise_revisions (
  id integer generated always as identity primary key,
  exercise_id integer not null references exercises (id),
  revision text not null,
  length integer not null check (length > 0),
  created_at timestamptz not null default now(),
  unique (exercise_id, revision)
);
alter table exercises add column current_revision_id integer references exercise_revisions (id);

create table content_imports (
  id integer generated always as identity primary key,
  catalog_revision text not null,
  git_commit text,
  lessons integer not null,
  imported_at timestamptz not null default now()
);

-- People --------------------------------------------------------------------

create table users (
  id uuid primary key default uuidv7(),
  email text unique check (email = lower(email)),
  password_hash text,
  display_name text,
  preferences jsonb not null default '{}',
  created_at timestamptz not null default now(),
  last_active_on date not null default current_date,
  -- A guest has neither, a member has both.
  check ((email is null) = (password_hash is null))
);
create index users_idle_guests_idx on users (last_active_on) where email is null;

create table sessions (
  token_hash bytea primary key,
  user_id uuid not null references users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index sessions_user_idx on sessions (user_id);
create index sessions_expiry_idx on sessions (expires_at);

-- Practice ------------------------------------------------------------------
-- The id is a UUIDv7 made by the API, so it carries the start time. It is both
-- the primary key and the partition key: retries stay unique everywhere.

create table attempts (
  id uuid primary key,
  user_id uuid not null references users (id) on delete cascade,
  revision_id integer not null references exercise_revisions (id),
  stage stage not null,
  layout keyboard_layout not null,
  error_policy error_policy not null,
  passed boolean not null,
  hints_used smallint not null,
  duration_ms integer not null check (duration_ms > 0),
  correct integer not null,
  incorrect integer not null,
  wpm real not null,
  accuracy real not null,
  consistency real not null,
  finished_at timestamptz not null default now()
) partition by range (id);
create index attempts_user_idx on attempts (user_id, id desc);

create table exercise_progress (
  user_id uuid not null references users (id) on delete cascade,
  exercise_id integer not null references exercises (id),
  -- Personal bests belong to one text. They restart when the text changes.
  revision_id integer not null references exercise_revisions (id),
  attempts integer not null,
  best_wpm real not null,
  best_accuracy real not null,
  stage_passed stage,
  next_stage stage not null,
  review_streak smallint not null default 0,
  review_due_at timestamptz,
  last_attempt_at timestamptz not null,
  primary key (user_id, exercise_id)
) with (fillfactor = 85);

-- One small row per person and layout instead of one row per key:
-- {"a": [hits, misses, total_ms]}. See ADR 0005.
create table key_totals (
  user_id uuid not null references users (id) on delete cascade,
  layout keyboard_layout not null,
  keys jsonb not null default '{}',
  primary key (user_id, layout)
) with (fillfactor = 70);

create table daily_activity (
  user_id uuid not null references users (id) on delete cascade,
  day date not null,
  attempts integer not null,
  characters integer not null,
  duration_ms bigint not null,
  correct integer not null,
  incorrect integer not null,
  primary key (user_id, day)
) with (fillfactor = 85);

-- Partitions ----------------------------------------------------------------

-- Smallest UUIDv7 for a moment: 48 bits of milliseconds, then zeros.
create function uuidv7_floor(moment timestamptz) returns uuid
language sql immutable strict parallel safe as $$
  select (lpad(to_hex((extract(epoch from moment) * 1000)::bigint), 12, '0') || repeat('0', 20))::uuid
$$;

-- Creates monthly partitions from last month to `months_ahead`. The API calls
-- it on a timer; it runs with the owner's rights so the API needs none.
create function ensure_attempt_partitions(months_ahead integer default 3) returns integer
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  month_start timestamptz;
  partition_name text;
  created integer := 0;
begin
  for month_start in
    select generate_series(
      date_trunc('month', now(), 'UTC') - interval '1 month',
      date_trunc('month', now(), 'UTC') + make_interval(months => least(months_ahead, 24)),
      interval '1 month', 'UTC')
  loop
    partition_name := 'attempts_' || to_char(month_start at time zone 'UTC', 'YYYY_MM');
    if to_regclass('public.' || partition_name) is null then
      execute format(
        'create table public.%I partition of public.attempts for values from (%L) to (%L)',
        partition_name,
        public.uuidv7_floor(month_start),
        public.uuidv7_floor(date_add(month_start, interval '1 month', 'UTC')));
      created := created + 1;
    end if;
  end loop;
  return created;
end $$;
select ensure_attempt_partitions();

-- Rights --------------------------------------------------------------------

revoke all on function ensure_attempt_partitions(integer) from public;
grant execute on function ensure_attempt_partitions(integer) to thw_app;
grant usage on schema public to thw_app;
grant select on packs, lessons, exercises, exercise_revisions, content_imports to thw_app;
grant select, insert, update, delete on users, sessions to thw_app;
grant select, insert on attempts to thw_app;
grant select, insert, update on exercise_progress, key_totals, daily_activity to thw_app;
