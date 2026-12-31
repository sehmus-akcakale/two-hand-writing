# Two-Hand Writing

Learn to type with both hands by typing the things you want to learn.

Pick a coding problem. Read what it asks and how the solution works. Then type the solution over its own faint shadow, with every step explained while you type it. Next time, half the words are missing. After that, you write it from memory.

|            |                                               |
| ---------- | --------------------------------------------- |
| **Shadow** | The whole text is visible. You type over it.  |
| **Gaps**   | About half the words are hidden.              |
| **Recall** | Nothing is visible. You write it from memory. |

Why three stages: research suggests that copying visible code does not teach much by itself, while recalling it does. [Read the evidence.](docs/research/01-learning-and-product.md)

## What is inside

- **A course for both hands**, from the home row to brackets and code. The on-screen keyboard shows the next key, the finger and the hand, and which Shift to hold.
- **15 classic interview problems**, one per pattern, each in Python, JavaScript and Java. All explanations are original and every solution runs against test cases before it ships.
- **100 everyday Italian words** in ten lessons, each with its meaning, a note and a sentence. You read the meaning and type the word, in a different order each time.
- **US QWERTY and Turkish Q**, including AltGr and dead keys.
- **Progress that means something:** speed, accuracy, rhythm, your weakest keys, and reviews after 1, 3, 7, 21 and 60 days.
- **No account needed.** Sign up later and keep what you did.

## Run it

You need Docker and Node 24.

```bash
npm run setup
docker compose up -d --build
```

Open http://localhost:8080.

With monitoring (Prometheus, Loki, Grafana):

```bash
docker compose --profile monitoring up -d --build
```

Grafana is at http://localhost:3001, user `admin`, password in `infra/secrets/grafana_admin_password`.

## How it is built

A modular monolith: Next.js for pages, a Fastify API, PostgreSQL 18, Valkey for shared rate limits, nginx in front. The typing engine is plain TypeScript and runs in the browser, so nothing is sent while you type.

| Read                                             | For                                                           |
| ------------------------------------------------ | ------------------------------------------------------------- |
| [docs/architecture.md](docs/architecture.md)     | How it works, how it scales, what fails and what then happens |
| [docs/adr/](docs/adr/)                           | Decisions and the options that were rejected                  |
| [docs/research/](docs/research/)                 | The evidence behind them                                      |
| [docs/adding-content.md](docs/adding-content.md) | New lessons, new languages, new subjects, new keyboards       |
| [docs/operations.md](docs/operations.md)         | Running it, alerts, backups                                   |
| [docs/configuration.md](docs/configuration.md)   | Settings, metrics and log fields                              |
| [CONTRIBUTING.md](CONTRIBUTING.md)               | How to take part                                              |

## Licence

The code is under the [MIT licence](LICENSE). Lessons are licensed per pack, see [content/LICENSE.md](content/LICENSE.md).

Two-Hand Writing is not affiliated with LeetCode.
