# M50 — Sources editor and citing anywhere

[← M49](m49-browser-flows.md) · [All milestones](README.md) · [M51 →](m51-person-about-and-events.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author | 3 | M24, M25, M27 |

**Summary:** Create and edit sources in the app, and cite them on a person, on birth and death, and on every date.

From the people and events to-do list (item 4, Mubashir, 2026-12-05). Comes first because passages (M52–M57) cite their translation and collection as sources.

**Scope**
- A Sources list and editor in the author workspace: kind, title, author, locator, URL, note (the existing `sources` / `source_versions` tables). Archive like any record. Closes FU-81, the source half of FU-100, and FU-154 (a source can point at an attached PDF).
- A small migration adds an optional `locator` (page, chapter, hadith number) to `source_links`, so one book can be cited at different pages (closes FU-80).
- One shared cite control (pick a source, add a locator, "+ New source" without leaving the page) used by the event editor, each participant's part, the person editor (the person and their birth and death rules) and every date rule. It writes `source_links` through the existing workspace edit operations.
- Readers: a page lists every source its texts cite, not only linked ones (closes FU-175).

**Unit tests:** a new source created from the cite control is linked in the same edit; a source cited only in text is listed on the page; archiving a cited source is a check problem, not a silent removal.

**Acceptance criteria**
- [ ] The author can create a source, cite it on a person's birth, publish, and a reader sees it under the birth date.
