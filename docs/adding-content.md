# Adding content

Three things you may want to do, from easiest to hardest.

## 1. A new lesson in an existing pack

1. Create `content/<pack>/<slug>/lesson.yaml`. Copy `content/interview-patterns/two-sum/` as a starting point.
2. Put each text to type in its own file next to it and point to it with `file:`. Solutions stay real source files, so they can be run.
3. Add the slug to `lessons` in the pack's `pack.yaml`. The order there is the teaching order.
4. For coding problems, add `cases.json` with at least four test cases. Include the examples from the explanation.
5. Run `npm run content:verify`. It checks the structure, the line ranges of the notes, that every character can be typed on every supported keyboard, and that **every solution in every language passes its cases**. It needs Python 3, Node and a JDK.

To check a draft without touching the real folder, give the draft folder the same shape (`catalog.yaml`, `pack.yaml`, lessons):

```bash
CONTENT_DIR=path/to/drafts npm run content:verify
```

Rules:

- **Write it yourself.** Statement, examples, numbers, solutions and notes must be original. Do not copy or closely rewrite LeetCode or any other site. A link to the original problem is fine. See [ADR 0003](adr/0003-original-content-only.md).
- **A published slug never changes.** People's results are attached to it.
- **Changing the text to type restarts personal bests** for that exercise. Changing explanations does not.
- **Lines have at most 80 characters**, use spaces, and stay as short as clarity allows.

## 2. A new pack

Create `content/<pack>/pack.yaml` with an id, title, description, licence (an [SPDX identifier](https://spdx.org/licenses/)), attribution and lesson list, and add the id to `content/catalog.yaml`. The order there is the order on the site. Never mix texts with different licences in one pack. [Research 02](research/02-content-and-licensing.md) lists open sources and what each one requires.

## 3. A new kind of content

A kind is needed when learners must see something that no existing kind describes. Vocabulary is a good example: it has words with meanings instead of a problem with examples.

**Step 1. Describe it.** `packages/content-schema/src/kinds/vocabulary.ts`:

```ts
import { z } from 'zod';
import { defineKind } from './define.ts';

export const vocabulary = defineKind({
  id: 'vocabulary',
  label: 'Vocabulary',
  brief: z.strictObject({
    from: z.string(), // language being learned
    to: z.string(), // language of the meanings
    entries: z
      .array(z.strictObject({ term: z.string(), meaning: z.string(), example: z.string() }))
      .min(1)
      .max(40),
  }),
});
```

**Step 2. Register it.** Add `vocabulary` to `KINDS` in `packages/content-schema/src/kinds/index.ts`. Schemas, types, API filters and import now know it.

**Step 3. Show it.** Write a component for the brief in `apps/web/src/kinds/` and add it to the registry there, together with what comes first after a pass: the next `stage` or the next `exercise`. TypeScript refuses to build until every kind has an entry. Put anything that gives the answer away, such as the word list, inside `<Spoiler>`: it is open while the learner copies and closed in the later stages.

**Step 4. Write a lesson.** `slug`, `title`, `summary`, `difficulty` and `tags` are the same as in every lesson, and `brief` holds what step 1 describes. The words go into an ordinary exercise with `format: prose` and a language tag such as `tr`. Give every line a segment whose **title is the meaning**: in the recall stage the title is the only thing left on the page, so the learner sees "Hello" and types "merhaba".

```yaml
kind: vocabulary
exercises:
  - id: words
    label: Words
    format: prose
    language: tr
    text: |
      merhaba
      günaydın
    segments:
      - { lines: [1, 1], title: Hello, note: '`merhaba` fits any time of day' }
      - { lines: [2, 2], title: Good morning, note: '`günaydın` is used until about noon' }
```

That is all. The typing engine, the stages, the reviews, the statistics, the API and the database need no change.

Things to settle before the first real vocabulary pack:

- **Credit.** Sources such as Tatoeba require credit for each sentence. Add an optional `credits` list to the lesson schema.
- **Writing systems.** One text may use at most 200 different characters. The engine counts characters the way readers do and accepts text from input methods (IME). Have each new script tested by someone who reads it.

## A new keyboard layout

Add the rows to `packages/typing-engine/src/layouts.ts`, its id to `LAYOUT_IDS`, to `layoutSchema` in `packages/contracts/src/common.ts`, and to the `keyboard_layout` type in a new SQL migration. The tests check that every ASCII character can be typed and that every key has a finger.
