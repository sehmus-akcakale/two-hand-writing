-- After a new password file: makes PostgreSQL use it. See "Change a secret" in
-- docs/operations.md. The password of thw_app is set by the migrate job.
-- Keeps the passwords out of the server's log, also when something fails.
set log_min_duration_statement = -1;
set log_min_error_statement = panic;
\set owner_password `cat /run/secrets/postgres_owner_password`
\set monitor_password `cat /run/secrets/postgres_monitor_password`
alter role thw_owner password :'owner_password';
alter role thw_monitor password :'monitor_password';
