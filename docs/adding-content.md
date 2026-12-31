# Adding content

Four things you may want to do, from easiest to hardest.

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

## 3. Vocabulary: a new list or a new language

A vocabulary lesson is one list. You write no text files: the compiler builds the two exercises, "Words" and "Sentences", from it. [italian-greetings](../content/everyday-italian/italian-greetings/lesson.yaml) is a complete example.

```yaml
slug: italian-greetings
kind: vocabulary
title: Italian greetings
summary: Ten ways to greet, to thank and to say goodbye.
difficulty: easy
tags: [italian, vocabulary, greetings]

brief:
  language: it # what the learner types, as a BCP 47 tag
  tips: # pronunciation, grammar or manners, 1 to 4
    - Most Italian words end in a vowel. Say it clearly.
  entries: # 4 to 20
    - term: ciao
      meaning: hi, bye
      note: For friends, family and children.
      example:
        text: Ciao, come stai?
        meaning: Hi, how are you?
```

- **The meaning is the question.** In recall it is all that the learner sees, so every meaning in a lesson is different and points to one word.
- **Write nouns with their article** if the language has one. People then learn the gender without a rule.
- **Put words in backticks in notes and tips.** In the gaps stage a note is shown without them, so it does not give the answer away.
- **Changing a word restarts personal bests**, as with every text. So does changing the order of the list. Notes, tips and meanings are free to change.
- **Letters.** A test checks that every published text can be typed on US QWERTY and on Turkish Q. That is why the Italian pack has no accented words. A language that needs other letters, for example Turkish, needs more than a list: the site does not yet tell a learner on US QWERTY that a text needs another keyboard. Add that message first, then relax the test in `packages/content-schema/test/content.test.ts`.
- **Writing systems.** One text may use at most 200 different characters. The engine counts characters the way readers do and accepts text from input methods (IME). Have each new script tested by someone who reads it.
- **Credit.** Our lists are original. Sources such as Tatoeba require credit for each sentence, and the lesson schema has no place for it yet.

Have a list checked by someone who speaks the language well before you publish it.

## 4. A new kind of content

A kind is needed when learners must see something that no existing kind describes. Take poems: a poem has a poet and a year instead of a problem with examples.

**Step 1. Describe it.** `packages/content-schema/src/kinds/poem.ts`:

```ts
import { z } from 'zod';
import { defineKind } from './define.ts';

export const poem = defineKind({
  id: 'poem',
  label: 'Poem',
  brief: z.strictObject({
    poet: z.string().min(1).max(80),
    year: z.int(),
    about: z.array(z.string().min(1).max(400)).min(1).max(4),
  }),
});
```

If the brief already contains everything to type, give the kind an `exercises(brief)` function as well, as in [vocabulary.ts](../packages/content-schema/src/kinds/vocabulary.ts). Its lessons then have no `exercises` of their own.

**Step 2. Register it.** Add `poem` to `KINDS` in `packages/content-schema/src/kinds/index.ts`. Schemas, types, API filters and import now know it.

**Step 3. Show it.** Write a component for the brief in `apps/web/src/kinds/` and add it to the registry there. TypeScript refuses to build until every kind has an entry. The entry also says two things about the exercises:

- `afterPass`: what comes first after a pass, the next stage, the next exercise, or all stages and then the next exercise.
- `isList`: whether every line stands on its own. If so, its title is shown beside it and the order changes with each attempt.

Put anything that gives the answer away inside `<Spoiler>`: it is open while the learner copies and closed in the later stages.

**Step 4. Write a lesson.** `slug`, `title`, `summary`, `difficulty` and `tags` are the same as in every lesson, and `brief` holds what step 1 describes. The text goes into an ordinary exercise with `format: prose` and a language tag such as `en`. Give each part a segment with a title: in the recall stage the title is the only thing left on the page.

That is all. The typing engine, the stages, the reviews, the statistics, the API and the database need no change.

## A new keyboard layout

Add the rows to `packages/typing-engine/src/layouts.ts`, its id to `LAYOUT_IDS`, to `layoutSchema` in `packages/contracts/src/common.ts`, and to the `keyboard_layout` type in a new SQL migration. The tests check that every ASCII character can be typed and that every key has a finger.
