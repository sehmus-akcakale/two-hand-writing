# 0006. Render pages on request and cache them at the edge

**Status:** accepted, 2026-12-31

**Context.** Public pages are the same for everyone and make up most page traffic. Next.js can cache pages itself, but each copy would keep its own cache on disk, while our containers are read-only and there are several of them.

**Decision.** `web` renders on request and stores nothing. nginx caches public pages for 60 seconds, serves the old copy while it refreshes, and keeps serving it if `web` is down. Cookies are removed before the request reaches `web`, so a cached page cannot contain personal data. The browser loads `/me` afterwards.

**Content-Security-Policy.** Per-request nonces would make every page uncacheable, so inline scripts stay allowed. Every other directive is strict, there are no third-party scripts, and raw HTML is banned by lint. Revisit this before showing users' own text to other users.

**Consequences.** Signed-in users see the signed-out header for a moment. A new lesson can take a minute to appear.
