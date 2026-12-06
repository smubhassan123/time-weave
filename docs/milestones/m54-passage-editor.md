# M54 — Passage editor and linking from events

[← M53](m53-passage-releases-api.md) · [All milestones](README.md) · [M55 →](m55-passage-reader-pages.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author | 3 | M52, M50, M27 |

**Summary:** Write passages in the app and tie them to events.

**Scope**
- Passage editor: kind, a reference picker (surah and ayah range within bounds, or collection and number), Arabic text laid out right to left, transliteration (Quran), the meaning typed by the author, an optional source (the M50 cite control), and the note (Tiptap). A passage with no event can be placed in the Meccan or Medinan phase instead. "Is this already here?" warns when the same reference exists.
- A "Passages" section in the event editor: link an existing passage or create one in place, choose the relation, add a note.
- The rich-text quotation block can point at a passage, filling the Arabic, translation and reference from it (a schema version bump, see FU-17); a free-text quotation still works.
- Passages appear in the workspace list, the attention list, "Changed since release", and draft/ready.

**Unit tests:** the reference picker refuses an ayah past the surah's end; a duplicate reference is flagged; a quotation pointing at a passage renders its text.

**Acceptance criteria**
- [ ] The author creates a verse from an event, marks both ready, publishes, and the event's API response lists the verse.
