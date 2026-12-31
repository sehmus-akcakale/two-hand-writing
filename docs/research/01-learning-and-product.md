# Research 01: Learning science and product design

Researched 31 December 2026.

**How to read this.** Linked claims come from pages I opened. "(abstract)" means I read only the abstract, through the PubMed or OpenAlex API. "Our default" is a product judgement with no direct evidence behind it. "Unverified" means I have not confirmed it.

## Decisions this supports

| # | Recommendation | Confidence | Evidence |
|---|---|---|---|
| 1 | Do not claim that typing over a solution teaches it. Treat shadow typing as step one of a path that ends in recall. | High | A randomised trial of nearly this mechanic found no benefit (section 2) |
| 2 | Build the path: read, shadow, gaps, recall, solve a variant | Medium | Fading and retrieval are well supported, but not for interview problems |
| 3 | Review solutions at growing intervals | Medium | Strong for facts, untested for code solutions |
| 4 | Promise "eyes on the screen and steady fingers", not "ten fingers are faster" | High | Two Aalto studies |
| 5 | Encourage short daily sessions | Medium | One study of postmen; it tested nothing under an hour |
| 6 | Warn learners that they may slow down at first | Medium | One small study |
| 7 | Let errors happen, but require each line to be fixed before Enter | Low | Our default; A/B test it |
| 8 | Shadow text meets 4.5:1 contrast | High | WCAG 2.2 |
| 9 | Write our own problems and solutions | High | LeetCode's terms |
| 10 | Support Turkish Q from day one | High | Published keymaps |

## 1. Learning to type

**Ten fingers are not clearly faster.** In a 30-person lab study, touch typists averaged 57.8 WPM and self-taught typists 58.9, [not a significant difference](https://userinterfaces.aalto.fi/how-we-type/resources/HowWeType_CHI16.pdf). Three habits predicted speed: always using the same finger for a key, preparing the next keystroke early, and keeping the hands still. Touch typists did look at the keyboard less (20% of the time against 41%).

A study of 168,000 volunteers found trained typists [about 5 WPM faster, a small effect](https://www.pokristensson.com/pubs/DhakalEtAlCHI2018.pdf). Pressing the next key before releasing the last ("rollover") tracked speed far more closely (r = 0.73). These are correlations in a self-selected group.

**Practice structure**

- **Session length.** Postmen training one hour a day learned the keyboard in [34.9 hours, against 49.7 for two 2-hour sessions a day](https://gwern.net/doc/psychology/spaced-repetition/1978-baddeley.pdf). That is per hour of practice, not per calendar day, and the one-hour group was less enthusiastic, so show progress clearly. Our default is 15 minutes a day.
- **Accuracy or speed.** I found no trial comparing the two. The best typists in one 60-student study had [taken a class and aimed to type quickly](https://www.humanw.tu-darmstadt.de/media/orgpsy/keithericsson2007_preprint.pdf). The same paper cites early work favouring 10-15 minute bursts above comfortable speed, followed by work on the errors exposed. Our default: accuracy first (95%), then short speed bursts.
- **Per-key adaptation.** The larger study's authors suggest personalised exercises; I found no trial proving they work. Adapt on key pairs as well as single keys.
- **Separate baselines.** Students typed the same key pairs [more slowly in code than in prose](https://api.openalex.org/works/doi:10.1145/3372782.3406272) (abstract). Keep the scores apart.

**The dip.** After 14 touch-typing lessons, typical students were [slower, then faster than at the start three months later](https://pubmed.ncbi.nlm.nih.gov/26447834/) (abstract; 30 typical students). Learners also tend to [slip back to looking at the keys](https://pubmed.ncbi.nlm.nih.gov/15055463/), which pays off sooner (abstract).

## 2. Does typing the content teach the content?

**Pure copy-typing is probably not enough.** The most relevant evidence:

| Study | Design | Result |
|---|---|---|
| [Leinonen 2019](https://helda.helsinki.fi/server/api/core/bitstreams/ac803752-25b1-47a0-b956-873e892af404/content) | Randomised, 232 students; type shown code, wrong characters highlighted | No significant difference in keystrokes or time on later exercises |
| [Isenegger 2025](https://icer2025.acm.org/details/icer-2025-papers/29/A-Randomized-Controlled-Trial-of-Syntax-Exercises-in-an-Introductory-Python-Course) | Randomised; syntax exercises against extra programming problems (abstract) | No significant difference |
| [Gaweda 2020](https://api.openalex.org/works/doi:10.1145/3373165.3373177) | Students chose to do typing exercises (abstract) | Better grades, but self-selected and of marginal significance |
| [Edwards 2020](https://edwardsjohnmartin.github.io/publications/papers/edwards2020syntax.pdf) | Two semesters compared, not randomised | First exam 7 points higher; project scores no better |
| [Menezes 2026](https://api.openalex.org/works/doi:10.1002/acp.70306) | Children learning word pairs (abstract) | Copying did worse than recall and sentence writing |

Cautions: the Leinonen tool was optional, covered two weeks, and was judged on effort, not understanding. The Edwards exercises had students *modify and write* code, not copy it. I found no study of copy-typing for interview problems.

**What works better**

- **Recall.** Practice tests [beat restudying](https://api.openalex.org/works/doi:10.3102/0034654316689306) (abstract), and [recall tests beat recognition tests](https://pubmed.ncbi.nlm.nih.gov/25150680/) (abstract).
- **Fading worked examples.** Removing solution steps gradually [helped on similar problems, but not significantly on different ones](https://escholarship.org/content/qt81b9j9hs/qt81b9j9hs.pdf?t=reckzt).
- **Labelled steps.** Giving learners a label for each step's purpose [helped them solve code-ordering problems](https://api.openalex.org/works/doi:10.1145/2839509.2844617) (abstract).
- **Producing rather than reading.** Generating words gives [a moderate benefit (0.40)](https://pubmed.ncbi.nlm.nih.gov/17645161/) (abstract). For whole texts, a [meta-analysis found 0.41](https://api.openalex.org/works/doi:10.1007/s10648-023-09758-w), but a later [seven-experiment replication mostly found nothing](https://api.openalex.org/works/doi:10.1186/s41235-025-00645-2) (both abstracts).

**Recommended progression** (thresholds are our defaults)

| Stage | Learner sees | Move on when |
|---|---|---|
| 0. Read | Problem, approach, labelled steps | They answer one "why does this work?" question |
| 1. Shadow | Full shadow text | 95% accuracy |
| 2. Gaps | About 30%, then 60% of key tokens and lines hidden | 90% of gaps right first time |
| 3. Recall | Problem and step labels only | Passes tests, at most one hint |
| 4. Variant | A changed problem, no solution | Passes tests |

Let people who know the topic start at stage 3: guidance that helps beginners can [stop helping more knowledgeable learners](https://api.openalex.org/works/doi:10.1037/0022-0663.96.3.558) (abstract). At stages 3 and 4, accept any solution that passes the tests.

**Review intervals.** The best gap was about [20-40% of a one-week delay, and 5-10% of a one-year delay](https://pubmed.ncbi.nlm.nih.gov/19076480/) (abstract). Our default is 1, 3, 7, 21 and 60 days, starting each review at stage 3 and dropping back a stage on failure. Compress it if the user has an interview date. This applies to content only: a [piano study](https://journals.plos.org/plosone/article/file?id=10.1371/journal.pone.0182986&type=printable) found no spacing effect for a motor skill, though its gaps were 15 minutes or less.

## 3. Competitors

| Product | Does well | Gap for us | Licence |
|---|---|---|---|
| [Monkeytype](https://github.com/monkeytypegame/monkeytype) | Clean feedback, many settings, including [stop on error](https://raw.githubusercontent.com/monkeytypegame/monkeytype/master/frontend/src/ts/config/metadata.tsx) | Its [Python set](https://raw.githubusercontent.com/monkeytypegame/monkeytype/master/frontend/static/languages/code_python.json) is loose tokens, not programs | [GPL-3.0](https://raw.githubusercontent.com/monkeytypegame/monkeytype/master/LICENSE) |
| [keybr](https://raw.githubusercontent.com/aradzie/keybr.com/master/README.md) | Targets your weakest keys; has a [Turkish Q layout](https://raw.githubusercontent.com/aradzie/keybr.com/master/packages/keybr-keyboard/lib/layout/tr_tr_q.ts) | Text is generated, so there is nothing to learn from it | [AGPL-3.0](https://raw.githubusercontent.com/aradzie/keybr.com/master/LICENSE) |
| [typing.io](https://typing.io/) | Real open-source code; counts symbols and backspace | No explanation or recall advertised; own code needs a [paid plan](https://typing.io/pricing) | None found |
| [SpeedTyper.dev](https://raw.githubusercontent.com/codicocodes/speedtyper.dev/main/README.md) | Races on real code | README lists only practice, races and rankings | [MIT](https://raw.githubusercontent.com/codicocodes/speedtyper.dev/main/LICENSE), except the logo |
| [TypeLit.io](https://www.typelit.io/) | Whole books; import your own | No recall step advertised | None found |
| [Typing.com](https://www.typing.com/) | Free structured lessons, teacher tools | Aimed at schools | None found |
| [CodeSprint](https://raw.githubusercontent.com/cwklurks/codesprint/main/README.md) | **Closest rival**: 900+ LeetCode-style snippets, spaced repetition, weak-pattern drills | README describes no fading, recall or explanation | [MIT](https://raw.githubusercontent.com/cwklurks/codesprint/main/LICENSE) |

Based on public pages and source code, not hands-on use.

**What this means.** "Type LeetCode solutions with spaced repetition" already exists. Our opening is the route from shadow to recall to a new variant, with explanations. Copy no GPL or AGPL code unless we accept those terms.

**Content risk.** LeetCode's terms [forbid scraping, claim ownership of its questions and solutions, and forbid competing with it](https://leetcode.com/terms). An MIT licence on CodeSprint's code does not clear text taken from LeetCode. Write original problems and solutions, and get legal advice before using the LeetCode name.

## 4. Interaction design

| Topic | Recommendation |
|---|---|
| Shadow text | Typed characters replace the shadow in place, with no layout shift. Colour syntax only once typed. |
| Caret | Steady thin bar, at least 3:1 contrast. Smooth movement optional. |
| Errors | Show the wrong character with an underline *and* a colour. Show a visible symbol for a wrong space or newline. |
| Error policy | Allow errors and backspace, but hold input after 5 uncorrected characters, because one missed key misaligns the rest. Enter works only when the line is right. Offer stop-on-error as a beginner drill. Our default: I found no study comparing policies. |
| Enter and indentation | In stages 1-2, Enter jumps to the next line's first character, and the skipped spaces never count. In stages 3-4, keep the previous indent and let the learner change it, because indentation carries meaning in Python. |
| Tab | Leave Tab to the browser in stages 1-2, where it is not needed. Capture it only in stages 3-4, with an exit (section 5). |
| Auto-closing brackets | Off. typing.io argues that [paired typing is slower](https://typing.io/) because of the arrow keys. |
| Finger guide | Show the next key and finger on screen, then fade it per key as accuracy rises. |
| Paste and drop | Cancel [`insertFromPaste` and `insertFromDrop`](https://www.w3.org/TR/input-events-2/) and say why. Allow dictation, but mark the run "assisted" and leave it off leaderboards. |
| Mobile | Offer reading, gap-filling and review. Phone users average [36 WPM, and 74% use two thumbs](https://userinterfaces.aalto.fi/typing37k/), so ten-finger lessons need a physical keyboard. |

### Metrics

Let `T` be minutes from first to last keystroke, excluding pauses over 5 seconds. Exclude automatic indentation everywhere.

- **Net WPM** = (correct characters in the final text / 5) / T
- **Raw WPM** = (all character keystrokes, right or wrong / 5) / T
- **Accuracy %** = 100 × correct character keystrokes / all character keystrokes. A corrected mistake still counts as a mistake.
- **Uncorrected error %** = 100 × edit distance(target, typed) / longer length
- **Consistency %** = 100 × (1 − tanh(c + c³/3 + c⁵/5)), where c = standard deviation / mean of raw WPM in 1-second windows. A c of 0.2 gives 80%.

Five characters per word, first-to-last-key timing and the edit-distance measure follow the [168,000-person study](https://www.pokristensson.com/pubs/DhakalEtAlCHI2018.pdf). The consistency curve matches [Monkeytype's](https://raw.githubusercontent.com/monkeytypegame/monkeytype/master/packages/util/src/numbers.ts); write our own implementation. The 1-second window and pause rule are our defaults.

### Keyboards, AltGr and dead keys

On [Turkish Q](https://gitlab.freedesktop.org/xkeyboard-config/xkeyboard-config/-/raw/master/symbols/tr), `{ [ ] }` are AltGr+7, 8, 9, 0; `#` is AltGr+3, `$` is AltGr+4, `\` is AltGr+`*` and `|` is AltGr+`-`. The key at the US "I" position types `ı`, not `i`. The two keymaps I read disagree on `^`, `~` and the backtick: [keybr's](https://raw.githubusercontent.com/aradzie/keybr.com/master/packages/keybr-keyboard/lib/layout/tr_tr_q.ts) lists them as dead keys and the Linux one does not. Test on real Windows and Mac machines.

Engineering rules:

1. Judge the **text produced**, never the key pressed. Use a real `<textarea>` and its `input` event, because [`beforeinput` cannot always be cancelled](https://developer.mozilla.org/en-US/docs/Web/API/Element/beforeinput_event), for example with an IME.
2. Wait for composition to end before marking an error.
3. Firefox on Windows reports [AltGr as Ctrl and Alt](https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/getModifierState). Avoid Ctrl+Alt shortcuts.
4. Use [`event.code`](https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/code) only for the on-screen keyboard. Ask for the layout, since [automatic detection is experimental](https://developer.mozilla.org/en-US/docs/Web/API/Keyboard/getLayoutMap).
5. Split leaderboards by layout.

## 5. Accessibility (WCAG 2.2)

- **Shadow contrast.** Learners must read it, so treat it as normal text needing [4.5:1](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). Calculated examples: `#7C8493` on `#0F1117` is 5.0:1; `#6B7280` on white is 4.8:1.
- **Typed or untyped.** A [3:1 lightness difference](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) counts as more than colour alone. White or near-black typed text passes against those two greys (3.8:1 and 3.7:1).
- **Errors.** Never colour alone; add the underline or symbol.
- **Caret and focus ring.** At least [3:1](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html).
- **Keyboard trap.** Where Tab is captured, users must be [able to leave and be told how](https://www.w3.org/WAI/WCAG22/Understanding/no-keyboard-trap.html). Copy CodeMirror's pattern, [Escape then Tab](https://codemirror.net/examples/tab/), and show the hint on screen.
- **Shortcuts.** No [single-character shortcuts](https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html) unless they can be turned off or remapped.
- **Time limits.** Untimed by default; timed modes [can be turned off](https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable.html).
- **Motion.** Respect `prefers-reduced-motion`: no smooth caret, confetti or shake. This is [AAA](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html), but cheap.
- **Screen readers.** Keep the target as real text, with a command to read the current line. Announce line results through a [polite status region](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html), not every keystroke. [APH's Typer](https://tech.aph.org/ttweb) does this, and tells users to turn up punctuation speech, which code needs too. Test with NVDA and VoiceOver.

## 6. Evidence against the idea as stated

1. Typing over visible code did not help students in the closest trial.
2. Ten-finger typing gives a small speed gain at best, and learners may get slower first.
3. Whether faster typing helps in interviews is unverified; I did not research it.
4. A close open-source rival exists, and LeetCode's own content is off limits.

**Test this early.** Randomise users to shadow-only or the full path, then ask both to solve the same problem from memory a week later. If the full path does not win, change the product. Until then, marketing should say "practise typing with code you want to learn", not "learn algorithms by typing".
