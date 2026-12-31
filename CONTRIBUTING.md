# Contributing

## Set up

You need Node 24, Docker, Python 3 and a JDK (the last two only for checking solutions).

```bash
npm ci --ignore-scripts
npm run setup          # creates .env and local secrets
docker compose up -d --build
```

The site is at http://localhost:8080.

## Before you open a pull request

```bash
npm run check          # formatting, lint, types and unit tests
npm run content:verify # when you changed content
```

## Rules

- **Say why.** A decision that would surprise a later reader gets a short record in `docs/adr/`.
- **Commit messages** follow [Conventional Commits](https://www.conventionalcommits.org/): `feat(engine): ...`, `fix(api): ...`, `docs: ...`.
- **Report only what you measured.** No estimated numbers presented as results, in code, documents or pull requests.
- **Applied migrations never change.** Add a new file.
- **Never log** passwords, cookies, tickets, emails, request bodies or typed text.
- **Content is original.** See [docs/adding-content.md](docs/adding-content.md).

## Working with AI agents

`.claude/` holds sub-agents and skills copied unmodified from public repositories. Their origin, commits and licences are in [docs/research/04-agent-and-skill-sources.md](docs/research/04-agent-and-skill-sources.md). When you use them here:

- The rules above apply to them too. Some contain sample reports with invented numbers; those are not a model to follow.
- There is no "context manager" agent. Start from [docs/architecture.md](docs/architecture.md) instead.
- Never let an agent delete existing code or data to satisfy a process rule.

## Reporting a problem

Mistakes in lessons, copyright concerns and bugs: open an issue. Security problems: use "Report a vulnerability" in the repository's Security tab and do not open a public issue.
