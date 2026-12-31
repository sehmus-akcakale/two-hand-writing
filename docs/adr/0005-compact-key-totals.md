# 0005. One compact row of key totals per person

**Status:** accepted, 2026-12-31

**Context.** The keyboard heat map needs hits, misses and time per key. One attempt touches about 40 keys. One row per key means up to 9,300 row updates per second at peak; storing the detail with each attempt adds about 620 GB a year.

**Decision.** `key_totals` has one row per person and layout with a small JSON object. The API locks the row, adds the attempt's counts and writes it back in the same transaction as the attempt.

**Consequences.** Two attempts by the same person wait for each other, which hardly ever happens. Per-key history over time is not available. If we want it, daily snapshots are cheap.
