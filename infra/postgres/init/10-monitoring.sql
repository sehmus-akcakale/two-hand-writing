-- Runs once, when the data volume is created. The tables belong to apps/api/migrations.

create extension if not exists pg_stat_statements;

-- Read-only access to statistics, for postgres-exporter.
\set monitor_password `cat /run/secrets/postgres_monitor_password`
create role thw_monitor login password :'monitor_password' connection limit 5;
grant pg_monitor to thw_monitor;
