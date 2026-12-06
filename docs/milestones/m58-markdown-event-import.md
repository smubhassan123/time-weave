# M58 — Drag a markdown file onto the new event page

[← M57](m57-passage-import.md) · [All milestones](README.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author | 3 | M57, M30, M25, M27 |

**Summary:** Drop a `.md` file on the new event page to fill in one event, or to bring in several events as drafts, then edit them in the app.

Asked for by Mubashir (2026-12-06) for bulk adding content from PDFs: Claude (or the author) writes one readable markdown file per PDF, and the author drags it in.

**The file**
- One event per section. Each section starts with a front-matter block between `---` lines, followed by the story in markdown (the same markdown the import already reads: headings, lists, bold, italic, `>` quotations, `[[Name]]` mentions).
- Front matter fields: `title`, `slug` (optional), `kind` (`momentary` or `duration`), `date` (typed the way the date fields accept it, for example `2 AH Ramadan 17` or `624 CE`), `wording` (the source's own phrasing of the date), `place`, `summary`, `people` (each `Name: role`, matched by name like `[[Name]]`), `sources` (title and locator, matched to existing sources or created), and `passages` (reference, relation, Arabic, transliteration, meaning; M57's fields).
- A documented template, `docs/markdown-event-format.md`, with a complete worked example, so Claude can produce files from PDFs that drop in without errors.

**Scope**
- A drop zone on the new event page ("Drop a .md file to fill this event") plus a "Choose file" button for keyboard and phone users. The browser reads the file as text, as the import does (no upload, same size limits).
- **One event in the file:** the form fills in (title, dates, participants, story in the Tiptap editor, sources, passages) and nothing is saved until the author saves, so it is edited like a typed event. Fields the file could not match (an unknown person or role) are flagged on the form with a fix, such as "+ New person".
- **Several events in the file:** a preview lists each event with what it will create or match and any errors; "Add N events as drafts" saves them as one workspace edit through the existing import service (all or nothing, undoable), then lists links to open each draft.
- One shared parser in the import service turns a markdown file into the same records a JSON import holds, so both paths share matching, validation and the report.
- The Workspace import dialog also accepts `.md`.

**Unit tests:** a file round-trips to the same records as its JSON form; an unknown person is a flagged field, not a silent drop; a section with no title is an error naming its line; the one-event path saves nothing until Save; re-dropping an imported multi-event file changes nothing.

**Acceptance criteria**
- [ ] Dropping a one-event file fills the new event form, and saving makes a draft identical to typing it.
- [ ] Dropping a five-event file adds five drafts in one undoable edit.
