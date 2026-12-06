# M66 — Reading page: the rest of W2 and M2

[← M65](m65-weave-readability.md) · [All milestones](README.md) · [M67 →](m67-search-best-match.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, server | 5 | M36, M37, M33 |

**Summary:** The reading page gets the parts of W2 it is missing, and the phone reading page spends its first screen on the event.

From the reader-screen review (items 6 and 10, Mubashir, 2026-12-06).

**Scope**
- **Top bar (web):** life switcher, ‹ N of M ›, "Compare with someone", Aa. No site navigation row on the reading page.
- **Right rail:** "Where this sits in the life" (a small vertical timeline of the life with its chapters and a "You are here" dot), "Also alive then" (from the cross-section API, three lives with + Weave), "How we know when", Sources.
- **Contents rail:** read events fold into "+ N more read"; the rest of a long chapter folds into "+ N more".
- **Their part:** the part headline and narration when the author wrote one; the box is left out when there is neither (no lone role chip).
- **Phone (M2):** a compact top bar (‹, the life's name, + Compare), a thin progress slider, and a bottom bar with ‹ Contents › in place of the tab bar while reading. Aa moves into the top bar's menu.
- **Person page (W7):** the Arabic name under the title, "Read this life" and "Weave beside someone" above the About (the About folds after four lines), and a year scale beside Life at a glance.

**Unit tests:** fold counts; the timeline marks the current event's chapter; Also alive then excludes the life itself; the part box hides when empty.

**Acceptance criteria**
- [ ] On a 375×812 phone the event title is visible without scrolling.
- [ ] The web reading page shows where the event sits in the life.
