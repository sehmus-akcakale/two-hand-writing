# 0001. One modular API in a TypeScript monorepo

**Status:** accepted, 2026-12-31

**Context.** The site must be ready for 2 million monthly users. The estimated peak is 58 to 232 result writes per second ([research 03](../research/03-platform-and-scale.md)), far below what one PostgreSQL server handles.

**Decision.** One stateless Fastify API, split into modules by folder, next to one Next.js web app. Everything is TypeScript in npm workspaces, so the typing engine and the request schemas are the same code in the browser and on the server.

**Rejected.** Microservices: they add network calls, deployments and failure modes without solving a problem we have. API routes inside Next.js: pages and API could not be scaled or fail separately. Go for the API: faster, but the engine and schemas would exist twice.

**Consequences.** Scaling means more copies of the same container. The thresholds for splitting something out are in [architecture.md](../architecture.md). TypeScript stays at 6.0 until typescript-eslint supports 7.
