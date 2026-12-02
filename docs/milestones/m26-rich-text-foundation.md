# M26 — Rich text, part 1: schema, checks, and shared renderer (§7.10)

[← M25](m25-event-editor.md) · [All milestones](README.md) · [M27 →](m27-tiptap-editor.md)

| Module | Plan phase | Depends on |
|---|---|---|
| richtext | 2–3 | M8 |

**Summary:** Rich-text schemas per field, search copies, and the shared renderer (three small PRs).

**Goal:** the rich-text foundation, before any editor UI. Three small PRs.

- **M26a Schemas and validation:** one ProseMirror schema per field (event and entity body, participation narrative, path note) with exactly the tools §7.9 allows; node types from the §7.10 table (`entityMention`, `eventRef`, `honorific`, `quotation`, `image`, `video`, `citation`); server-side validation on every save; schema versioning.
- **M26b Derived copies:** plain text, normalized text (diacritics and ʿ/ʾ removed, mention aliases included), and referenced ids, computed on save and rebuilt at publish.
- **M26c Shared renderer package:** JSON to HTML in the browser and on the server, escaping all text, applying reader display choices (script, honorific form) to mentions and honorific nodes, following redirects, release-pinned links, and never dropping a node type a retained release uses.

**Unit tests:** each field's schema rejects tools it doesn't offer; scripts, raw HTML, and outside links are rejected; identical HTML in browser and server for a fixture covering every node type; an old schema version renders unchanged; a renamed entity shows its new name without a body version change; derived text includes mention aliases.

**Acceptance criteria**
- [ ] The §14.1 rows for mention rename, reader display choices, paste cleanup (server side), and old schema pass.
