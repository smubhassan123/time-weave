# M27 — Rich text, part 2: the Tiptap editor (W6t, M8t)

[← M26](m26-rich-text-foundation.md) · [All milestones](README.md) · [M28 →](m28-participant-parts.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author | 3 | M26, M25 |

**Summary:** The Tiptap editor: pickers, honorifics, quotations, paste cleanup, autosave, mobile editor (W6t, M8t).

The author screens follow the designs marked "Build" in [`docs/design`](../design/README.md): W13, W14, W6t and M8t, and W15. W6 and M8 are reference only.

**Scope:** Tiptap with per-field toolbars built in the app's design; Markdown-style shortcuts (`##`, `###`, `>`, `-`, `1.`); the people picker (`@` or `[[`) using the search matcher, with thread color, kind, a disambiguating line, and "+ New person" as a draft; the event picker (`#`); "Make this a mention" hints, never automatic; honorific handling (absorbing a typed ﷺ after a mention; honorific nodes after plain names; a note on literal text); quotation blocks with Arabic original and reference; optional citation markers; paste cleanup; per-block direction and bidi isolation; working-copy autosave every few seconds with a version written on save or leave; a status line (save state, words, mentions, media); "Preview as a reader". The mobile full-screen story editor with Edit and Preview modes and a docked toolbar (M8t).

**Unit tests:** shortcuts produce the right nodes; picker matching ("siddiq" finds Abu Bakr; two Abū Sufyāns are told apart); honorific absorption; paste of external links, tables, and images into a narrative leaves only allowed content; autosave doesn't create a version per pause.

**Acceptance criteria**
- [ ] A body written in the editor renders identically in "Preview as a reader" and on the public page.
