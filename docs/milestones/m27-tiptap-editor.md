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

**Decisions made while building** (the docs above do not settle them)
- **Working copies are read through the page loaders, not a GET route.** `entityEditorData` and `eventEditorData` carry `revision` and `bodyDraft`; a copy is offered only while its `baseRevision` is the record's current revision, so a copy left behind by a version written after it is ignored (FU-52). The only route is `PUT /author/working-copies`, which takes `field: 'body'` (a story) or `'narrative'` (an account).
- **The browser's copy carries no time.** The client cannot read the clock, so it keeps `{ value, synced, baseRevision }`: a copy the server does not have yet (`synced: false`) is restored over the page's text.
- **Leaving writes the story only.** The form's other unsaved fields stay unsaved, as before; the story is saved as one new version through the usual edit.
- **A record that does not exist yet has no working copy** (FU-51).
- **One schema, two editors of it.** The Tiptap nodes and marks stay defined once in `extensionsFor`; the client adds node views, and `behaviorsFor` adds the shortcuts, honorific typing, direction, and "Make this a mention" hints, which the editor tests run too.
- **Direction.** Blocks carry `dir="auto"` and Arabic runs are isolated in `<bdi lang="ar" dir="rtl" class="rich-arabic">` in the renderer (FU-16), and the editor adds the same through decorations, without changing the stored document.
- **Clipboard.** A mention, event link, honorific, citation, or quotation copied inside the editor travels as JSON in `data-attrs`; markup that imitates it by hand is ignored.
- **The event picker** shows kind and readiness, not dates (FU-48). **"Make this a mention"** stays quiet for a name two people share; the picker tells them apart.
- **New dependencies** (exact versions): `@tiptap/react` (the editor and its node views), `@tiptap/suggestion` (the `@`, `[[`, `#` triggers), `@tiptap/extensions` (undo and redo), `jsdom` (dev: the DOM the editor tests run in).

