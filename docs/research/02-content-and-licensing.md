# Research 02: Content and licensing

Researched 31 December 2026. **I am not a lawyer, and this is not legal advice.** Ask one before charging money.

**How to read this.** Linked claims come from pages I opened. "Our rule" and "our default" are recommendations, not findings. "Unverified" means I could not confirm it.

## Decisions this supports

| # | Recommendation | Confidence | Evidence |
|---|---|---|---|
| 1 | Write every problem statement, example, test and solution ourselves | High | LeetCode's terms and two takedown notices (section 1) |
| 2 | Name LeetCode only in a text link to the original problem; no logo | Medium | US and EU trademark rules (section 1) |
| 3 | Never scrape LeetCode or call its API, including in tests | High | LeetCode's terms and robots.txt |
| 4 | Get legal advice on the "compete" clause before charging money | High | LeetCode's terms |
| 5 | Keep code under MIT and give every content pack its own licence | High | Creative Commons FAQ (section 2) |
| 6 | Avoid Rosetta Code, and check each TheAlgorithms repo separately | High | Licence files (section 2) |
| 7 | Use a small generic core plus a `brief` per kind | High | Exercism, Anki and H5P (section 3) |
| 8 | Store the exercise's text hash with every result | High | Exercism does this (section 4) |
| 9 | Block release unless every solution passes its tests | High | Exercism does this (section 4) |

## 1. LeetCode

**What the [terms](https://leetcode.com/terms/) say** (last modified 24 December 2026):

- LeetCode claims all content, including questions, solutions and images, as its property.
- Crawling, scraping and spidering are banned. So is trying to uncover the source code or the ideas behind the service.
- Users may not "directly compete with LeetCode". Using the site counts as accepting the terms.
- They do not mention trademarks or use of the name.

[robots.txt](https://leetcode.com/robots.txt) also disallows `/api/`.

**What copyright covers**

| Not protected | Likely protected |
|---|---|
| The algorithmic idea: [17 U.S.C. 102(b)](https://www.law.cornell.edu/uscode/text/17/102) excludes ideas, procedures and methods | The wording of a statement or editorial |
| The same idea in the EU: [TRIPS Article 9(2)](https://www.wto.org/english/docs_e/legal_e/27-trips_04_e.htm) generally, and [Directive 2009/24/EC, Article 1(2) and recital 11](http://publications.europa.eu/resource/celex/32009L0024) for programs and algorithms | A distinctive story, set of examples or image |
| Titles and short phrases, [says the US Copyright Office](https://www.copyright.gov/circs/circ33.pdf) | Someone else's solution code, beyond trivial snippets |

The right-hand column is my reading, not a ruling on LeetCode. A useful parallel is *SAS v World Programming*: the EU court held that a program's functionality is not protected, but [its manual can be](https://legalblogs.wolterskluwer.com/copyright-blog/decrypting-the-code-cjeu-sas-vs-world-programming/).

Copyright and contract are separate risks. An original rewrite addresses the first. The "compete" clause is a contract question, and I did not research how courts would read it.

**Known takedowns.** I searched file names in [GitHub's public DMCA archive](https://github.com/github/dmca) for 2017-2026 and found two LeetCode notices:

- [March 2021](https://raw.githubusercontent.com/github/dmca/master/2021/03/2021-03-25-leetcode.md): against a GitHub Pages site said to copy all Premium problems.
- [February 2024](https://github.com/github/dmca/commit/132372ef41d4c849c2564e26431976050f68d0bf): against two browser extensions said to expose Premium content.

Both concerned paid content, and neither states the outcome. Other mirrors staying online does not show they are permitted.

**Using the name.** US courts, starting with the Ninth Circuit, allow [nominative use](https://en.wikipedia.org/wiki/Nominative_use) when the name is needed to identify the product and nothing suggests endorsement. EU law has a similar rule for [referring to the owner's goods, within honest practices](http://publications.europa.eu/resource/celex/32017R1001) (Article 14).

### Policy

1. Write statements from knowledge of the algorithm, not with the LeetCode page open.
2. Invent the examples, numbers, story and test cases. Never copy images, hints or editorials.
3. Write the solutions ourselves. Don't paste from LeetCode, its forums or unlicensed repos.
4. Link to the original as "LeetCode 1: Two Sum". Prefer our own title when theirs tells a story.
5. Keep "LeetCode" out of the product name, domain, logo and ads. Add a "not affiliated" line to the footer.
6. Never use Premium-only problems as a source.
7. Contributors confirm points 1-3 in every pull request, including for AI-drafted text, which can repeat memorised wording.
8. Publish a contact address for complaints, and be able to withdraw a lesson quickly.

## 2. Open sources for later packs

| Source | Licence, checked at source | What we must do | Use it? |
|---|---|---|---|
| [Exercism problem-specifications](https://raw.githubusercontent.com/exercism/problem-specifications/main/LICENSE) | MIT | Keep the copyright and licence notice | Yes, best fit for code |
| TheAlgorithms [Python](https://raw.githubusercontent.com/TheAlgorithms/Python/master/LICENSE.md), [Java](https://raw.githubusercontent.com/TheAlgorithms/Java/master/LICENSE), [Go](https://raw.githubusercontent.com/TheAlgorithms/Go/master/LICENSE), [Rust](https://raw.githubusercontent.com/TheAlgorithms/Rust/master/LICENSE), [C++](https://raw.githubusercontent.com/TheAlgorithms/C-Plus-Plus/master/LICENSE), [TypeScript](https://raw.githubusercontent.com/TheAlgorithms/TypeScript/master/LICENSE) | MIT | Keep the notice | Yes |
| [TheAlgorithms JavaScript](https://raw.githubusercontent.com/TheAlgorithms/JavaScript/master/LICENSE) | **GPL-3.0** | Share derived code under the GPL | No; use TypeScript |
| [Rosetta Code](https://rosettacode.org/wiki/Rosetta_Code:Copyrights) | GFDL; the site itself says this conflicts with most software licences | Carry the GFDL | No |
| [Tatoeba](https://tatoeba.org/en/terms_of_use) sentences | CC BY 2.0 FR by default; [some CC0](https://tatoeba.org/en/downloads) | Credit **each sentence's author**; audio licences vary by contributor | Yes; start with CC0 |
| [Wiktionary](https://en.wiktionary.org/wiki/Wiktionary:Copyrights) | CC BY-SA 4.0 and GFDL | Credit, link, share alike | Yes, in a BY-SA pack |
| [FrequencyWords](https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/README.md) | Code MIT, **lists CC BY-SA 4.0** | Credit, share alike; OPUS also asks for a [link to OpenSubtitles](https://opus.nlpl.eu/datasets/OpenSubtitles) | Yes, for word order |
| [New General Service List](https://www.newgeneralservicelist.com/new-general-service-list) | CC BY-SA 4.0 | Credit, share alike | Yes, for English |
| [CEFR-J vocabulary](https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/master/README.md) | Own terms: free commercially if cited. Its C1/C2 companion is CC BY-SA 4.0 | Cite as instructed | Yes, for A1-B2 levels |
| [Oxford 3000/5000](https://www.oxfordlearnersdictionaries.com/legal-notice) | All rights reserved | Written permission | No |
| [Project Gutenberg](https://www.gutenberg.org/policy/license.html) | Mostly US public domain; the **name** is a trademark | Remove the name and licence, or accept its terms, including 20% of gross profits if we charge | Yes, after checking each country's law |

English Vocabulary Profile terms are unverified: the page returned an error. The rights in the subtitles behind FrequencyWords are also unverified.

**Do these fit an MIT codebase?** Yes, if kept apart. Creative Commons says its licences are [not compatible with the major software licences](https://creativecommons.org/faq/), but also that licensed works can sit in a collection while keeping their own licence. So:

- One licence per pack, stated in `pack.yaml`. Never mix share-alike and other text in one pack.
- Edited CC BY-SA material must be [released under the same licence, with changes noted](https://creativecommons.org/licenses/by-sa/4.0/deed.en).
- Show credit on the lesson page, not only in the repo.
- Our own packs use CC BY 4.0. The root `LICENSE` should say that MIT covers the code and not `content/`.

## 3. Content model

### What others do

| System | Copy | Avoid |
|---|---|---|
| Exercism | [Permanent UUIDs plus readable slugs](https://raw.githubusercontent.com/exercism/docs/main/building/tracks/config-json.md); one [description and shared test data](https://raw.githubusercontent.com/exercism/problem-specifications/main/README.md) per problem, reused by every language | A repo per language, which is too heavy for us |
| Anki | [A note holds the facts; card types generate cards from it](https://docs.ankiweb.net/getting-started.html). One word can give several exercises | [Matching duplicates on the first field](https://docs.ankiweb.net/importing/text-files.html), so fixing a typo changes identity; user-written HTML templates |
| H5P | [A schema per content type](https://h5p.org/semantics) that drives both the editor and validation | [JavaScript shipped inside content types](https://h5p.org/library-definition). Our packs hold data only |
| SCORM / LOM | A rights field on every item | [Nine metadata categories](https://scorm.com/scorm-explained/technical-scorm/content-packaging/metadata-structure/). Add a field only when a screen uses it |

### Recommendation

```text
Pack      id, licence, attribution, lesson order
 Lesson   slug, title, kind, locale, difficulty, tags, references
  brief   checked by the kind's own schema: what the learner reads
  Exercise[]   id, label, format, language, direction, text
   Segment[]   line range, title, note
```

The typing engine, API and database see only the generic fields. A new kind needs one schema, one display component and, optionally, one check.

| | Code problem | Typing drill | Vocabulary set |
|---|---|---|---|
| Brief | Problem, examples, approach, complexity | Technique, focus keys, goal | Entries: term, meaning, reading, example, credit |
| Exercises | One per programming language | One or a few texts | Generated: copy the term, recall it from its meaning, type the sentence |
| Text | Solution file | Drill lines | One entry per line |
| Segment notes | Why these lines exist | Finger hint | Meaning and usage |
| Extra check | Run against test cases | Focus keys appear in the text | Every entry credited; no duplicates |

`packages/content-schema` follows this shape. The first vocabulary pack, Everyday Italian, is original text, so it needs no credits. Gaps that remain:

1. **Credit is per pack only.** Tatoeba needs it per sentence. Add an optional `credits` list to lessons before using such a source.
2. **Line ranges can drift.** Editing a solution can leave a note on the wrong lines and still pass. Add an optional `startsWith` check on the range's first line.
3. **Slugs act as identity.** Our rule: a published slug never changes. If it must, add an alias.

Kinds don't need version numbers yet. H5P needs [upgrade scripts](https://h5p.org/documentation/developers/content-upgrade) for content already created with older versions. Ours sits in one repo, so a schema change and its content fixes go in one commit.

### Text handling

- **Normalisation.** Convert authored and typed text to NFC, as [Unicode reports W3C recommends for web content](https://www.unicode.org/reports/tr15/). Avoid NFKC, which also folds compatibility characters.
- **Characters.** Count [grapheme clusters](https://www.unicode.org/reports/tr29/), not code points. `Intl.Segmenter` has worked [across browsers since April 2024](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Segmenter). Unicode calls clusters an approximation, so test each new script with a native reader.
- **Right to left.** Store text in [logical order](https://www.unicode.org/reports/tr9/), and set `dir` explicitly because [`lang` does not imply it](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/dir). Move the caret by cell index, not by screen position. Test whether wrapping each letter in its own element breaks joined Arabic letters (unverified).
- **IME languages.** Ignore key events while [`isComposing`](https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/isComposing) is true, then compare the committed text, which may fill several cells. The flag is also set for [dead keys](https://www.w3.org/TR/uievents/), so this matters for European layouts too. Per-key statistics don't apply; score time per committed character and never compare it with Latin-script WPM.

## 4. Versioning and traceability

**What Exercism does.** Each solution stores the Git commit and a hash of the exercise's important files. It is [out of date only when that hash changes](https://raw.githubusercontent.com/exercism/website/main/app/models/solution.rb), and then stays on its old version until the student updates. A workflow [warns when a pull request would trigger re-testing](https://raw.githubusercontent.com/exercism/docs/main/building/tracks/ci/workflows/no-important-files-changed.md).

**Our version.** The compiler already produces two hashes: `revision` for the whole lesson and `exerciseRevisions` for the text to type. Use them like this:

| Change | Saved results |
|---|---|
| Note, brief or typo in the explanation | Nothing changes |
| Text to type | Old attempts stay in history and totals. Personal bests restart, labelled "earlier version". Review dates stay |
| Lesson edited mid-attempt | The attempt finishes against the version it started with |
| Lesson withdrawn | Text is removed; the user's numbers remain |

This works only if each attempt stores its exercise revision. Put it in the signed start ticket, because the current start and finish contracts don't carry it. Git history keeps old texts.

**Workflow.** Branch, write, run checks locally, open a pull request, get one review for correctness and one for originality, merge. The deployed catalogue hash and commit appear in logs, so any result can be traced to its source.

**Automatic checks**

1. Schema, unique slugs, and a licence from an allowed list.
2. NFC text, no tabs, no invisible or direction-control characters, and every character typeable on supported layouts.
3. Every solution runs against its cases in every language. Exercism's CI likewise [checks each example solution against its tests](https://raw.githubusercontent.com/exercism/docs/main/building/tracks/new/setup-continuous-integration.md). A missing toolchain fails the build.
4. The examples in the brief also run as cases, so the text can't contradict the code.
5. Solutions from forks run without secrets or network access, under a time limit.
6. A changed exercise hash triggers a pull request comment: "this resets personal bests".

No check can prove originality without storing LeetCode's text, which we must not do. That stays with the reviewer.

## 5. Starter list

Titles, numbers and difficulty were checked against the [NeetCode repo's index](https://raw.githubusercontent.com/neetcode-gh/leetcode/main/.problemSiteData.json) ([MIT](https://raw.githubusercontent.com/neetcode-gh/leetcode/main/LICENSE)), not by crawling LeetCode. Patterns are our own labels.

| # | Title | Pattern | Difficulty | LeetCode |
|---|---|---|---|---|
| 1 | Two Sum | Hash map | Easy | 1 |
| 2 | Valid Palindrome | Two pointers | Easy | 125 |
| 3 | Valid Parentheses | Stack | Easy | 20 |
| 4 | Binary Search | Binary search | Easy | 704 |
| 5 | Reverse Linked List | Linked list | Easy | 206 |
| 6 | Linked List Cycle | Fast and slow pointers | Easy | 141 |
| 7 | Climbing Stairs | DP, first step | Easy | 70 |
| 8 | Longest Substring Without Repeating Characters | Sliding window | Medium | 3 |
| 9 | Merge Intervals | Intervals | Medium | 56 |
| 10 | Binary Tree Level Order Traversal | Tree, breadth-first | Medium | 102 |
| 11 | Number of Islands | Graph, flood fill | Medium | 200 |
| 12 | Course Schedule | Graph, topological sort | Medium | 207 |
| 13 | Kth Largest Element in an Array | Heap | Medium | 215 |
| 14 | Coin Change | DP, unbounded choice | Medium | 322 |
| 15 | Subsets | Backtracking | Medium | 78 |

The order runs from short, easy texts to longer ones, so typing load and difficulty rise together.
