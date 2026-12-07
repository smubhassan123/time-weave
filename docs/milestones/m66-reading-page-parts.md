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

**Decisions:** The reading route (`/r/{n}/lives/{id}/read…`) uses the shell's one full-screen mechanism (`public-routes.ts`, as the weave does, M64): `isReadingRoute` leaves out the site header and, on a phone, the tab bar; the footer stays. The bar is `ReadingChrome` with a `life` prop, so a reading path (M3) keeps its old bar for now. The life switcher is the shared `DialogShell` with the search box and rows of the picker. "Where this sits in the life" and the phone's slider are one function, `lifeTimeline`: one segment for each chapter that holds events, then one for the events in no chapter (the undated ones too), each as long as its events and not as long as its years, so no position is invented; the dot stands where the event is among its chapter's events. "Also alive then" asks the cross-section for every other life of the release at the event and names the first three the engine entails `alive` (a life that is only possibly alive is not named, and an undated event names no one); it is kept per release, event and life. Folds: a chapter lists the first three read events then "+ N more read", and the first five events then "+ N more", always keeping the event being read; a fold stands for at least two events and opens in place with its button. A part with neither a headline nor an account is left out (the "Read as" switcher stays); the author's preview still draws it with its own note. The About folds after four lines, measured in the browser (it shows whole without script and when it is short), which replaces M51's "opening paragraph, then Read in full" (`splitOpening` is gone). The Arabic name under the person page's title was already there (M42). The year scale beside Life at a glance is the years of each row, in the order of the rows, not spaced by how long each lasted. "How we know" is now headed "How we know when".

**Unit tests:** fold counts; the timeline marks the current event's chapter; Also alive then excludes the life itself; the part box hides when empty.

**Acceptance criteria**
- [ ] On a 375×812 phone the event title is visible without scrolling.
- [ ] The web reading page shows where the event sits in the life.
