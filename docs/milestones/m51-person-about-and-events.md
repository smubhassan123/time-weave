# M51 — A person's "About", and adding their events

[← M50](m50-sources-editor.md) · [All milestones](README.md) · [M52 →](m52-passage-model.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author, public UI, database | 3, 5 | M24, M42 |

**Summary:** Rename the person's "Story" to "About", show it to readers, and add an "Add events" button to the person editor.

From the people and events to-do list (items 1, 2 and 6, Mubashir, 2026-12-05 and 2026-12-06).

**Scope**
- **Rename to About (item 6):** a migration renames `entity_versions.body` and its derived columns (`body_schema_version`, `body_refs`, `body_text`, `body_search`) to `about_*`, with the release builder, search documents, public API (`aboutHtml`), import (`about` field, `body` still read for one version with a warning) and strings updated. The entity gets its own rich-text field key `about` with the same tools as the event's `story`; events keep "The story".
- **Readers see it (item 2):** an "About" section on the person page under the summary (opening paragraph, then "Read in full"), used for appearance, character and what the person was known for.
- **Add events (item 1):** at the end of the person editor, "Add events" opens the new event page with this person already a participant (role left for the author to pick).

**Unit tests:** the migration keeps every revision's text; the import maps `body` to `about` once; the person page renders About only when it has text; the new event page reads the prefilled participant from its URL.

**Acceptance criteria**
- [ ] A person's About written in the editor shows on their person page after publishing.
- [ ] "Add events" from a person opens a new event with that person listed.

**Not included (undecided):** item 3 (month before 1 AH: wording only, or a "before Hijra" month input), birth and death accounts in the person editor, chapter pages, and a "Their events" list. Each waits for Mubashir's decision.
