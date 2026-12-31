# Agent and skill sources

Which Claude Code sub-agents and skills this project can take from public GitHub repositories, which ones were rejected, and how to update them.

- Vetted on 2026-12-31. Every link below is pinned to a commit.
- No script, hook, installer or package from any source was run.
- Every accepted file was read in full. The one exception is `react-best-practices/REFERENCE.md`, which was compared line by line with its rule files instead (see [Vetting checklist](#vetting-checklist)).

## What was installed

Decided on 2026-12-31 after reading the files a second time. Everything is unmodified upstream text.

| Installed in `.claude/` | From |
|---|---|
| Agents `nextjs-developer`, `backend-developer`, `postgres-pro`, `docker-expert`, `sre-engineer`, `security-auditor`, `accessibility-tester`, `test-automator` | VoltAgent, MIT |
| Agent `code-reviewer` | Anthropic, Apache-2.0 |
| Skills `frontend-design`, `webapp-testing` | Anthropic, Apache-2.0 |
| Skill `supabase-postgres-best-practices` | Supabase, MIT |

Shortlisted but **not** installed:

- `test-driven-development` tells an agent to delete any code written before its test. That could destroy someone's work. `test-automator`, the reserve, took its place.
- `react-best-practices` has no licence file, and one of its examples logs session cookies.

The sample reports inside these agents contain made-up numbers. Project rule, also in `CONTRIBUTING.md`: report only what was measured, and ignore the "context manager" step.

## Questions the review raised

1. **The seven VoltAgent agents are safe but generic.** Each tells the agent to "query context manager", which refers to [another agent in that collection](https://github.com/VoltAgent/awesome-claude-code-subagents/blob/bb1ae62123a2025aa66124393cca74157f5e15ac/categories/09-meta-orchestration/context-manager.md) that we would not have. Each also includes a sample completion message with made-up results, such as "achieving 98 Lighthouse score". An agent could copy that style and report numbers nobody measured. Recommended: add a line to the project `CLAUDE.md` saying agents report only results they measured and skip the context manager step.
2. **`react-best-practices` has no licence file upstream.** The owner declares MIT in two places but supplies no licence text or copyright line. This is the weakest licence position in the set.
3. **Nine roles were wanted and the limit was eight.** Test automation has no agent. It is covered by the `test-driven-development` and `webapp-testing` skills. The reserve is VoltAgent `test-automator`.

## Sources

Stars, last push and licence come from `curl -s https://api.github.com/repos/<owner>/<repo>`. Commit and commit date come from `git log -1 --format='%H %cI'` on a `--depth 1` clone.

| Repository | Stars | Last push | Commit reviewed | Commit date | Licence |
|---|---|---|---|---|---|
| [VoltAgent/awesome-claude-code-subagents](https://github.com/VoltAgent/awesome-claude-code-subagents) | 27,620 | 2026-12-21 | `bb1ae62123a2025aa66124393cca74157f5e15ac` | 2026-12-21 | [MIT](https://github.com/VoltAgent/awesome-claude-code-subagents/blob/bb1ae62123a2025aa66124393cca74157f5e15ac/LICENSE) |
| [anthropics/claude-plugins-official](https://github.com/anthropics/claude-plugins-official) | 51,006 | 2026-12-25 | `c9308d8f85c0dd11919e9c9620743e5246980241` | 2026-12-18 | [Apache-2.0](https://github.com/anthropics/claude-plugins-official/blob/c9308d8f85c0dd11919e9c9620743e5246980241/LICENSE) |
| [anthropics/skills](https://github.com/anthropics/skills) | 213,860 | 2026-12-22 | `719bc4d770751e89b8937629f83a2f87bcdef070` | 2026-12-22 | Per skill, no repository licence |
| [obra/superpowers](https://github.com/obra/superpowers) | 346,302 | 2026-12-31 | `522986dabe61efd8bee711a6ffe30df679cf6195` | 2026-12-11 | [MIT](https://github.com/obra/superpowers/blob/522986dabe61efd8bee711a6ffe30df679cf6195/LICENSE) |
| [supabase/agent-skills](https://github.com/supabase/agent-skills) | 3,320 | 2026-12-17 | `c9be0e931b7930f7d02126d04774d904c381e7d7` | 2026-10-02 | [MIT](https://github.com/supabase/agent-skills/blob/c9be0e931b7930f7d02126d04774d904c381e7d7/LICENSE) |
| [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | 36,576 | 2026-12-28 | `18e8440f8e9eebe072fe1617bf19af957e942a97` | 2026-12-11 | MIT declared, no licence file |

"Last push" covers every branch, so it can be later than the commit date on `main`.

## Accepted

### Sub-agents (8)

"Path last changed" comes from `https://api.github.com/repos/<owner>/<repo>/commits?path=<path>&sha=<commit>&per_page=1`. Tools and model are copied from each file's frontmatter.

| Name | Role | Upstream file | Licence | Bytes | Path last changed | Tools / model |
|---|---|---|---|---|---|---|
| `nextjs-developer` | Frontend | [VoltAgent, 02-language-specialists](https://github.com/VoltAgent/awesome-claude-code-subagents/blob/bb1ae62123a2025aa66124393cca74157f5e15ac/categories/02-language-specialists/nextjs-developer.md) | MIT | 6,626 | 2026-02-10 | Read, Write, Edit, Bash, Glob, Grep / sonnet |
| `backend-developer` | Backend and API | [VoltAgent, 01-core-development](https://github.com/VoltAgent/awesome-claude-code-subagents/blob/bb1ae62123a2025aa66124393cca74157f5e15ac/categories/01-core-development/backend-developer.md) | MIT | 6,682 | 2026-02-10 | Read, Write, Edit, Bash, Glob, Grep / sonnet |
| `postgres-pro` | PostgreSQL | [VoltAgent, 05-data-ai](https://github.com/VoltAgent/awesome-claude-code-subagents/blob/bb1ae62123a2025aa66124393cca74157f5e15ac/categories/05-data-ai/postgres-pro.md) | MIT | 6,537 | 2026-02-10 | Read, Write, Edit, Bash, Glob, Grep / sonnet |
| `docker-expert` | DevOps and Docker | [VoltAgent, 03-infrastructure](https://github.com/VoltAgent/awesome-claude-code-subagents/blob/bb1ae62123a2025aa66124393cca74157f5e15ac/categories/03-infrastructure/docker-expert.md) | MIT | 8,150 | 2026-02-14 | Read, Write, Edit, Bash, Glob, Grep / sonnet |
| `sre-engineer` | Observability and SRE | [VoltAgent, 03-infrastructure](https://github.com/VoltAgent/awesome-claude-code-subagents/blob/bb1ae62123a2025aa66124393cca74157f5e15ac/categories/03-infrastructure/sre-engineer.md) | MIT | 6,943 | 2026-02-10 | Read, Write, Edit, Bash, Glob, Grep / sonnet |
| `security-auditor` | Security review | [VoltAgent, 04-quality-security](https://github.com/VoltAgent/awesome-claude-code-subagents/blob/bb1ae62123a2025aa66124393cca74157f5e15ac/categories/04-quality-security/security-auditor.md) | MIT | 6,781 | 2026-06-12 | Read, Grep, Glob / inherit |
| `accessibility-tester` | Accessibility | [VoltAgent, 04-quality-security](https://github.com/VoltAgent/awesome-claude-code-subagents/blob/bb1ae62123a2025aa66124393cca74157f5e15ac/categories/04-quality-security/accessibility-tester.md) | MIT | 7,056 | 2026-02-10 | Read, Grep, Glob, Bash / haiku |
| `code-reviewer` | Code review | [Anthropic, plugins/feature-dev](https://github.com/anthropics/claude-plugins-official/blob/c9308d8f85c0dd11919e9c9620743e5246980241/plugins/feature-dev/agents/code-reviewer.md) | [Apache-2.0](https://github.com/anthropics/claude-plugins-official/blob/c9308d8f85c0dd11919e9c9620743e5246980241/plugins/feature-dev/LICENSE) | 2,994 | 2025-11-20 | Glob, Grep, LS, Read, NotebookRead, WebFetch, TodoWrite, WebSearch, KillShell, BashOutput / sonnet |

Why each was chosen, and what to watch for:

- **`nextjs-developer`**: covers the App Router, server components and Playwright. It targets "Next.js 14+" and lists FID as a goal. FID [is no longer a Core Web Vital](https://web.dev/articles/fid); use INP.
- **`backend-developer`**: covers Node.js, OpenAPI, Redis, Prometheus metrics and structured logs. It does not mention Fastify, and it leans towards microservices.
- **`postgres-pro`**: covers indexes, `EXPLAIN`, pooling, vacuum and partitioning. It leans towards replication and high availability, which we may not need at first.
- **`docker-expert`**: covers multi-stage builds, non-root users, health checks and Compose. It recommends Docker Hardened Images from `dhi.io`, so treat that as one vendor's option.
- **`sre-engineer`**: covers SLOs, error budgets and alert quality. It never names Prometheus, Grafana or Loki, so this is the weakest match to our stack. See `observability-engineer` under [Rejected](#rejected).
- **`security-auditor`**: it cannot write files or run commands. Much of it concerns organisational compliance (SOC 2, ISO 27001) rather than web application code.
- **`accessibility-tester`**: accessibility matters for a site that is all keyboard input. It cites WCAG 2.1 and 3.0 but not [WCAG 2.2, the current Recommendation](https://www.w3.org/TR/WCAG22/). It also says it will "implement solutions" while having no Write or Edit tool.
- **`code-reviewer`**: reports only findings it scores at 80 or more out of 100, and checks code against `CLAUDE.md`. It reviews `git diff` by default but has no Bash tool, so the caller must pass it the diff or the file list. `LS`, `NotebookRead`, `KillShell` and `BashOutput` are not in the current [tools reference](https://code.claude.com/docs/en/tools-reference.md). The documentation says an agent [usually fails to launch only when no listed tool resolves](https://code.claude.com/docs/en/sub-agents), so it should load. **Unverified**: this was not tested.

### Skills (5)

| Folder | Upstream folder | Licence | Files | Bytes | Path last changed |
|---|---|---|---|---|---|
| `frontend-design` | [anthropics/skills](https://github.com/anthropics/skills/tree/719bc4d770751e89b8937629f83a2f87bcdef070/skills/frontend-design) | [Apache-2.0](https://github.com/anthropics/skills/blob/719bc4d770751e89b8937629f83a2f87bcdef070/skills/frontend-design/LICENSE.txt) | 2 | 19,564 | 2026-09-03 |
| `webapp-testing` | [anthropics/skills](https://github.com/anthropics/skills/tree/719bc4d770751e89b8937629f83a2f87bcdef070/skills/webapp-testing) | [Apache-2.0](https://github.com/anthropics/skills/blob/719bc4d770751e89b8937629f83a2f87bcdef070/skills/webapp-testing/LICENSE.txt) | 6 | 22,394 | 2026-04-20 |
| `test-driven-development` | [obra/superpowers](https://github.com/obra/superpowers/tree/522986dabe61efd8bee711a6ffe30df679cf6195/skills/test-driven-development) | MIT | 2 | 17,846 | 2026-09-19 |
| `supabase-postgres-best-practices` | [supabase/agent-skills](https://github.com/supabase/agent-skills/tree/c9be0e931b7930f7d02126d04774d904c381e7d7/skills/supabase-postgres-best-practices) | MIT | 36 | 62,007 | 2026-07-30 |
| `react-best-practices` | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills/tree/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-best-practices) | MIT declared, no file | 76 | 230,401 | 2026-12-11 |

File counts and bytes are the upstream files only. Licence files we add beside them are not counted.

Why each was chosen, and what to watch for:

- **`frontend-design`**: design guidance that argues against generic layouts. Text only, no scripts.
- **`webapp-testing`**: drives a local site with Playwright.
  - It uses Python, not TypeScript. Anyone using it needs Python and the `playwright` package. Our committed end-to-end tests should still be Playwright in TypeScript.
  - It tells the agent not to read the source of its helper script, `scripts/with_server.py`, before running it. We read that script. It starts the server commands it is given through a shell, waits for a port, runs one command, then stops the servers. It opens no outside connections.
  - From reading the code (**not tested**): on Windows, stopping the shell may leave the server running. Server output is also captured and never read, so a very chatty server could hang.
  - Two examples write to `/mnt/user-data/outputs/`, which does not exist here.
- **`test-driven-development`**: covers writing a failing test first, then what makes a test worthwhile.
  - It is strict: code written before its test should be deleted and started again. Decide whether that applies to agents working here, because it can discard work.
  - It mentions `superpowers:writing-skills`, which we do not take.
- **`supabase-postgres-best-practices`**: 31 short SQL rules covering indexes, pooling, locking, pagination and row-level security. Correct these when using it:
  - `auth.uid()` and the roles `anon`, `authenticated` and `service_role` belong to Supabase and do not exist in plain PostgreSQL.
  - The row-level security example uses `set app.current_user_id`, which lasts for the whole session. With transaction pooling, that value can reach another user's request. Use `set local` inside a transaction.
  - It says UUIDv7 needs an extension. [PostgreSQL 18 has `uuidv7()` built in](https://www.postgresql.org/docs/18/functions-uuid.html).
  - It says named prepared statements fail with transaction pooling. PgBouncer supports them through [`max_prepared_statements`](https://www.pgbouncer.org/config.html).
- **`react-best-practices`**: 70 React and Next.js performance rules from Vercel.
  - **Do not copy the "correct" example in [`rules/server-after-nonblocking.md`](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-best-practices/rules/server-after-nonblocking.md).** It writes the `session-id` cookie to a log. With Loki collecting our logs, that would store usable session tokens. `REFERENCE.md` repeats it.
  - Some examples use `swr`, `better-all` and `lru-cache`. These are examples, not dependencies to add without a decision.
  - `REFERENCE.md` (108,261 bytes) repeats all the rules in one file.
  - Its `README.md` describes `pnpm` build commands and a `src/` folder that are not in the skill folder.

## Rejected

| Item | Reason | How far it was read |
|---|---|---|
| [wshobson/agents](https://github.com/wshobson/agents/tree/6bd882757248cbe78282d8625b61fec169bf3045) (MIT, 44,293 stars): `frontend-developer`, `backend-architect`, `observability-engineer`, `accessibility-expert`, `test-automator`, `security-auditor` | No `tools:` line, so each [inherits every tool, including connected MCP servers](https://code.claude.com/docs/en/sub-agents). 186 of its 199 agent files lack the line (`grep -L '^tools:' plugins/*/agents/*.md`). The content is good, see the note below. | Those six in full |
| wshobson/agents: `social-publishing-publisher`, `receipt-verifier` | Out of scope. Both tell the agent to run third-party packages with `npx`. | Relevant parts |
| [anthropics/claude-code](https://github.com/anthropics/claude-code/blob/705f5bd48dadf27760f57b10db3c4b70f8691dc7/LICENSE.md) | Not open source: "All rights reserved". The same kind of plugins are available under Apache-2.0 in `claude-plugins-official`. | Licence only |
| [`pr-review-toolkit` code-reviewer](https://github.com/anthropics/claude-plugins-official/blob/c9308d8f85c0dd11919e9c9620743e5246980241/plugins/pr-review-toolkit/agents/code-reviewer.md) (Apache-2.0) | No `tools:` line, so it inherits everything. The `feature-dev` version has a tool list. | In full |
| [VoltAgent `test-automator`](https://github.com/VoltAgent/awesome-claude-code-subagents/blob/bb1ae62123a2025aa66124393cca74157f5e15ac/categories/04-quality-security/test-automator.md) (MIT) | Limit of eight. **First reserve**: it passes every check. | In full |
| [grafana/skills](https://github.com/grafana/skills/tree/dabe5c7b560e7db1067efd0e9a62be3204cd18e8/skills/grafana-lgtm) `loki` and `prometheus` (Apache-2.0, 345 stars) | Limit of five. **Reserve**, and a good match for our stack. `loki` links to three reference files that are not in its folder, and its examples send data to Grafana Cloud. | Both in full |
| [vercel-labs `web-design-guidelines`](https://github.com/vercel-labs/agent-skills/tree/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/web-design-guidelines) | Limit of five. Its own frontmatter has no licence, and the repository has no licence file. | `SKILL.md` only |
| [`supabase` skill](https://github.com/supabase/agent-skills/tree/c9be0e931b7930f7d02126d04774d904c381e7d7/skills/supabase) | For the hosted Supabase platform, which we do not use. | Not read |
| [obra/superpowers](https://github.com/obra/superpowers/tree/522986dabe61efd8bee711a6ffe30df679cf6195/hooks) as a whole plugin | Installing the plugin also installs hooks. We take one text-only folder. | One skill folder |
| [Community-Access/accessibility-agents](https://github.com/Community-Access/accessibility-agents/tree/a538edc9edfb98cdd8bae96d6b79542874b478f7) (MIT, 484 stars) | Built around hooks (`hooks/guard.mjs`) and its own MCP server, across 746 files. Too much to vet for one role. | File list only |
| [trailofbits/skills](https://github.com/trailofbits/skills) (9,240 stars) | CC-BY-SA-4.0. Its share-alike terms add obligations to a public repository. | Metadata only |
| [anthropics/skills](https://github.com/anthropics/skills/tree/719bc4d770751e89b8937629f83a2f87bcdef070/skills) `docx`, `pdf`, `pptx`, `xlsx` | Not needed here. At this commit their licence files are Apache-2.0, not source-available. | Licence headings only |

Also seen but not assessed: [mattpocock/skills](https://github.com/mattpocock/skills), [microsoft/playwright](https://github.com/microsoft/playwright) and [vercel-labs/next-skills](https://github.com/vercel-labs/next-skills) (GitHub detects no licence on the last one).

**Note on `observability-engineer`.** The wshobson [`observability-engineer`](https://github.com/wshobson/agents/blob/6bd882757248cbe78282d8625b61fec169bf3045/plugins/observability-monitoring/agents/observability-engineer.md) fits this project better than `sre-engineer`. It names Prometheus, Grafana, Loki and OpenTelemetry, and it has neither the context manager step nor the made-up results. Its only failure is the missing `tools:` line. MIT allows us to add `tools: Read, Write, Edit, Bash, Glob, Grep` and record the change. That would be a modified copy, so it was left as a decision. The same applies to its short [`security-auditor`](https://github.com/wshobson/agents/blob/6bd882757248cbe78282d8625b61fec169bf3045/plugins/backend-development/agents/security-auditor.md), which is about web application security, with `tools: Read, Grep, Glob`.

## Vetting checklist

Each accepted item had to pass every line.

- [x] The repository exists, is not archived, and its commit is recorded.
- [x] The licence was read for the item itself, not just the repository. It allows redistribution in a public repository.
- [x] Every file was read in full, including bundled scripts. `REFERENCE.md` was compared with its rule files instead, as described below.
- [x] No instruction to send data anywhere, or to read secrets.
- [x] No instruction to disable permissions, hooks, sandboxing or safety checks.
- [x] No instruction to download and run remote code. The one `npx` command in the accepted set is an optional `npx svgo` example for shrinking SVG files.
- [x] No hidden or encoded text. A script checked for invisible and control characters, base64 strings over 80 characters, data URIs and HTML comments.
- [x] Agents have an explicit `tools:` list that suits the role.
- [x] No required MCP server or service we do not run.
- [x] The copy is byte-identical to upstream.

How the checks were made:

- **Text scan**: 131 files and 410,450 bytes, covering the accepted set plus `test-automator`. The only matches for command execution were in `with_server.py`, described above.
- **`REFERENCE.md`**: every line was looked up in the rule files. 401 of 3,810 lines had no exact match, and all 401 were read. They are headings, the contents list, introductions and reformatted links.
- **Copies**: for all 130 upstream files, `git hash-object --no-filters <copy>` equals `git rev-parse HEAD:<path>` in the clone.

What was not checked: the agents and skills have not been run, and earlier versions in each repository's history were not reviewed.

## Licence duties

- **MIT and Apache-2.0** both require the licence text to travel with the copy. Keep each `LICENSE` file beside what it covers.
- **Apache-2.0** also requires a notice in any file we change.
- **`react-best-practices`** has no text to carry. GitHub's licence endpoint returns 404 (`https://api.github.com/repos/vercel-labs/agent-skills/license`). MIT is declared in the [README](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/README.md) and in the [skill's frontmatter](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-best-practices/SKILL.md). Record this beside the copy, and do not write a copyright line on Vercel's behalf.

This is a reading of the licences, not legal advice.

## Updating later

Treat an update like a dependency upgrade: one item at a time, in its own pull request. Do not use an installer or a plugin marketplace, because those can add hooks and other files.

1. Clone into a new empty folder outside this repository:

   ```bash
   git clone --depth 1 --filter=blob:none --no-checkout https://github.com/<owner>/<repo>.git <new-folder>
   printf '%s\n' '/<path>/' '/LICENSE' | git -C <new-folder> sparse-checkout set --no-cone --stdin
   git -C <new-folder> checkout
   git -C <new-folder> log -1 --format='%H %cI'
   ```

   Pass the paths through stdin as shown. Git Bash on Windows rewrites arguments that start with `/`.

2. Compare with our copy: `git diff --no-index <our-copy> <new-folder>/<path>`.
3. Read every changed line, and read new files and scripts in full. Run the checklist again. Check the licence again too, because it can change.
4. Look closely at any change to `tools:`, `model:`, `hooks:`, `mcpServers:`, `permissionMode:` or `allowed-tools:`.
5. Copy the files, update the commit and size in this document, and mention the old and new commits in the commit message.

If we change a file locally, list the change here. Otherwise the next update will overwrite it.
