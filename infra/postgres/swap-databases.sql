-- Last step of a restore: thw_restored becomes thw, and the old one stays as
-- thw_before_restore. See "Restore" in docs/operations.md. Stop api and web first.
\set ON_ERROR_STOP on
select count(pg_terminate_backend(pid)) as "other sessions ended"
from pg_stat_activity
where datname in ('thw', 'thw_restored') and pid <> pg_backend_pid();
begin;
alter database thw rename to thw_before_restore;
alter database thw_restored rename to thw;
commit;
