# 0004. Signed tickets and attempts partitioned by UUIDv7

**Status:** accepted, 2026-12-31

**Context.** Finishing an attempt must be safe to retry on bad connections, must not trust the browser's clock, and writes up to 4 million rows a day. PostgreSQL requires the partition key in every unique constraint, and a normal table cannot become a partitioned one later.

**Decision.** Starting an attempt returns a ticket signed with HMAC-SHA256. It holds the attempt id, user, exercise revision and start time. Nothing about the attempt is stored until it is finished. The id is a UUIDv7 made by the server, so it contains the time. The `attempts` table uses it as the only primary key and as the range partition key, one partition per month.

**Rejected.** Saving a row at start: twice the writes, and most abandoned attempts are worthless. `(id, started_at)` as the key: works, but carries the time twice.

**Consequences.** A missing partition would reject writes, so the API creates partitions three months ahead and an alert watches the margin. Secrets rotate by listing the new one first; tickets are valid for 24 hours.
