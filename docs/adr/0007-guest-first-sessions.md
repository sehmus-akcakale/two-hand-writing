# 0007. Practise first, sign up later

**Status:** accepted, 2026-12-31

**Context.** Asking for an account before the first key press loses learners. Losing their progress afterwards is worse.

**Decision.** The first key press creates a guest: a user without an email, and a session cookie. Registering adds an email and password to the same user, so nothing has to be moved. Session tokens are random, stored as SHA-256 hashes, and last 30 days from the last renewal. That is longer than OWASP suggests for sensitive systems; there is no money or private content here, and a daily habit should not need a daily login.

`SameSite=Lax` instead of `Strict`: pages never read the cookie, and writes are checked separately.

**Rejected.** JWT: sessions could not be ended early. Valkey for sessions: losing the cache would lose guests' progress.

**Consequences.** Guests who have been away for 180 days are deleted with their data. Signing in to an existing account does not merge guest practice.
