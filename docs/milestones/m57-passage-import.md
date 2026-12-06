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
- [ ] One JSON file adds events and the verses revealed in them, as drafts, in one edit.
