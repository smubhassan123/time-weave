# M57 — Importing passages

[← M56](m56-passages-on-the-weave.md) · [All milestones](README.md) · [M58 →](m58-markdown-event-import.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author | 3 | M54, M30 |

**Summary:** Bulk-add passages and their links through the existing import, so PDFs can be turned into one reviewable file.

**Scope**
- A `passages` list in the JSON import (imported after `events`), matched by id else reference, with fields `arabic`, `transliteration`, `translation`, `note`, and either `links` (event slug and relation) or `era` (`meccan-phase`, `medinan-phase`); a CSV kind keyed by `passageId` or `reference`.
- Markdown quotations keep their Arabic original and reference (today they keep only the translation): a `> ` quotation followed by an Arabic paragraph and a `— Qur'an 33:10` line becomes a full quotation, and a reference that matches a passage points at it.
- `docs/import-format.md` updated, and the starter dataset gains a few passages.

**Unit tests:** re-importing the same passages changes nothing; a link to an unknown event is a row error; a markdown quotation keeps its Arabic and reference.

**Acceptance criteria**
- [x] One JSON file adds events and the verses revealed in them, as drafts, in one edit.

**Settled while building**
- A passage is matched on `passageId`, else on its reference **exactly** (the same hadith, or the same run of ayahs: `33:9` is not `33:9-10`), among the passages that are not archived. The editor's "already here" warning is about overlap; an import that matched on overlap would overwrite another verse's text. Two passages of the workspace with the reference, or two rows of the file with it, are a row error that names them; an id and a reference that name two passages are an error too. An existing passage may have its reference corrected through its `passageId`, but not its kind.
- `reference` is text read by `parseReference` with the workspace's hadith collections; a new passage needs `reference`, `arabic` and `translation` (the model's rules), each a row error on its column when missing. A passage has no `slug` in the file: a new one gets `passageSlugOf` (the editor's slug, now one function in `src/shared/authoring`).
- What a file leaves out keeps the current value and `null` clears it, as for every record; so `links` left out keeps the links, `links: []` clears them, and giving an `era` to a passage that still has links is the placement error until the links are cleared. Links are compared in any order, so re-importing changes nothing.
- The passages are opened (matched and given an id) before the events, so a quotation in an event's body can point at a passage of the same file, and their links are read after the events, so a link can name an event of the file. Their operations go after the events' and before the participations'.
- CSV: a file with a `passageId` or a `reference` column is a passage file (read before `sourceId`, since a passage has a `sourceId` column of its own); `links` is one column of `event:relation` items separated by `;` (no link notes in CSV), and an empty `era`, `transliteration` or `sourceId` cell clears.
- Markdown: a quotation reads its Arabic lines (Arabic letters, no Latin ones), a last line starting with `—`, `–` or `--` as its reference text, and the rest as its translation, all inside the one blockquote. A reference (without a leading `Qur'an`) that is exactly one passage's sets `passageId`. No schema version changes: the version 2 quotation already has `original`, `reference` and `passageId`.
- The starter dataset gains three passages: 96:1-5 (revealed at the beginning of the revelation), 33:9-10 (the Trench) and 3:123 (about Badr).
