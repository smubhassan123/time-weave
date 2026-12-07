# M51 — A person's "About", adding their events, and the central figure role

[← M50](m50-sources-editor.md) · [All milestones](README.md) · [M52 →](m52-passage-model.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author, public UI, database | 3, 5 | M24, M42 |

**Summary:** Rename the person's "Story" to "About", show it to readers, add an "Add events" button to the person editor, and add a "Central figure" role.

From the people and events to-do list (items 1, 2, 6 and 7, Mubashir, 2026-12-05 and 2026-12-06).

**Scope**
- **Rename to About (item 6):** a migration renames `entity_versions.body` and its derived columns (`body_schema_version`, `body_refs`, `body_text`, `body_search`) to `about_*`, with the release builder, search documents, public API (`aboutHtml`), import (`about` field, `body` still read for one version with a warning) and strings updated. The entity gets its own rich-text field key `about` with the same tools as the event's `story`; events keep "The story".
- **Readers see it (item 2):** an "About" section on the person page under the summary (opening paragraph, then "Read in full"; M66 folds it after four lines instead), used for appearance, character and what the person was known for.
- **Add events (item 1):** at the end of the person editor, "Add events" opens the new event page with this person already a participant (role left for the author to pick, with Central figure offered first).
- **Their events (Mubashir, 2026-12-06):** a "Their events" section at the bottom of the person editor, in the same card and list pattern as the editor's other sections. One row per event the person takes part in, in time order (undated last): the event title and date, the person's role(s), their headline, and what their part is missing (no headline, no narrative, no source), each row opening that event in the event editor. The "Add events" button sits at the end of this list. Built on one author query (participations of the entity with their event's latest version), not on the public API, so drafts show too.
- **Chapter headings open their chapter (Mubashir, 2026-12-06):** in "Read his life" a chapter (a duration event of class phase, tenure or residence) stays a heading, and the heading becomes a link to the chapter's own event page, read as this person, so its story is reachable. Nothing new is stored: a chapter is already an ordinary event. A chapter with no story still links, and its page shows its dates and the events inside it.
- **Central figure role (item 7):** a new role, key `central-figure`, label "Central figure", timing `exists_during`, for an event that is mainly or only about one person ("Participant" undersells it, and the existing "Subject" reads as subject of a ruler). A migration adds it to the seeded `roles` table and `src/shared/conventions/roles.ts` gains it (bump `CONVENTIONS_VERSION`). It can sit beside another role on the same person (Central figure and Commander). On the public event page, an event with a central figure opens read as that person by default (plan 2.9 perspectives); the reader can still switch.

**Unit tests:** a chapter heading links to its event page in the life's perspective; Their events lists drafts and archived-event parts correctly and flags a part with no headline; the migration keeps every revision's text; the import maps `body` to `about` once; the person page renders About only when it has text; the new event page reads the prefilled participant from its URL; the new role is in the conventions and the seed with the same key; an event with a central figure picks that person as its default perspective, and one with two picks neither.

**Acceptance criteria**
- [ ] A person's About written in the editor shows on their person page after publishing.
- [ ] "Add events" from a person opens a new event with that person listed.
- [ ] The person editor lists every event the person is in, and each row opens its event.
- [ ] An event with the Prophet ﷺ as Central figure opens read as him.

**Settled while building**
- Their events is the same section for every saved entity (person, polity, group), and it lists the entity's active participations only (a part that was archived is not listed; an archived event is listed, named, with no link, since the event editor does not open archived events).
- One row per event. A person with two parts in one event (Central figure and Commander) has one row with both roles, and a flag is raised when no part of theirs in that event has the headline, narrative, or source.
- The dates and the time order come from the plan's solved windows (`GET /author/path-timing`, the same read the path editor uses), so an event the next release does not hold (a draft) and any event while the check has problems are undated and last; no date is guessed.
- Central figure is offered first in every role picker; the chapter classes that become links are the ones the reading order already treats as chapters (phase and tenure; `residence` is not one yet).
- An import with `body` on an entity reads it as `about` and answers with a `warnings` list beside its errors; a file with both fails.

**Not included:** birth and death accounts in the person editor (dropped by Mubashir, 2026-12-06: a stand-alone event with the role "Born" or "Died" tells it); "Tell this life in your order" (undecided). Each waits for Mubashir's decision. Item 3 (the month of a date before 1 AH) is settled: it is written in the date's wording note (PR 57), with no new input.
