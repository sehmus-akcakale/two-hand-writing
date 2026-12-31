# 0002. Content packs in git, with a registry of kinds

**Status:** accepted, 2026-12-31

**Context.** Coding problems come first. Vocabulary, prose and other subjects must be cheap to add. We also need to know which text a result belongs to.

**Decision.** Lessons are files in `content/`. A compiler checks them, stamps them with content hashes and an import job writes them to PostgreSQL. Every lesson has a generic part, which is all the engine, API and database use, and a `brief` whose schema belongs to its kind.

There are two hashes: `revision` covers the whole lesson, and each exercise has one that covers only the text to type. Fixing a typo in an explanation therefore leaves personal bests alone, while changing the text restarts them.

**Rejected.** A CMS: no review, no tests, no history next to the code. One table per kind: every new subject would need a migration. Code inside content, as H5P does: content must stay data.

**Consequences.** A published slug never changes. Editing content needs a pull request, which is right for now; an editor can later write to the same tables.
