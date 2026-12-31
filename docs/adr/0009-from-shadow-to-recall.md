# 0009. Shadow, gaps, recall

**Status:** accepted, 2026-12-31

**Context.** The original idea was to learn solutions by typing over them. The closest randomised trial (232 students) found no benefit from typing over visible code. Recalling, and examples whose steps are gradually removed, have much better support ([research 01](../research/01-learning-and-product.md)).

**Decision.** Keep the shadow as the first stage, then hide about half the words, then everything. Explanations are attached to groups of lines and shown while they are typed. Only the last two stages extend the review interval, because copying is not proof of memory.

**Promises we make:** practise typing on something useful; look at the screen, not the keys. **Promises we don't make:** that copying teaches algorithms, or that ten fingers are proven faster.

**Consequences.** Recall checks the text letter by letter, so a different correct solution counts as wrong. Accepting any solution that passes the tests needs a sandbox to run code; that is the most valuable next step. The intervals and the 95% threshold are our defaults and should be tested.
