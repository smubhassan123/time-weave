# M54 — Passage editor and linking from events

[← M53](m53-passage-releases-api.md) · [All milestones](README.md) · [M55 →](m55-passage-reader-pages.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author | 3 | M52, M50, M27 |

**Summary:** Write passages in the app and tie them to events.

**Scope**
- Passage editor: kind, a reference picker (surah and ayah range within bounds, or collection and number), Arabic text laid out right to left, transliteration (Quran), the meaning typed by the author, an optional source (the M50 cite control), and the note (Tiptap). A passage with no event can be placed in the Meccan or Medinan phase instead. "Is this already here?" warns when the same reference exists.
- A "Passages" section in the event editor: link an existing passage or create one in place, choose the relation, add a note.
- The rich-text quotation block can point at a passage, filling the Arabic, translation and reference from it (rich-text schema version 2); a free-text quotation still works.
- Passages appear in the workspace list, the attention list, "Changed since release", and draft/ready.

**Unit tests:** the reference picker refuses an ayah past the surah's end; a duplicate reference is flagged; a quotation pointing at a passage renders its text.

**Acceptance criteria**
- [ ] The author creates a verse from an event, marks both ready, publishes, and the event's API response lists the verse.

**Settled while building**
- Rich-text schema version 2 (FU-17): the quotation node may carry `passageId`, the passage its text was copied from. `RICH_TEXT_SCHEMA_VERSION` is 2 and `RICH_TEXT_DOC_SCHEMAS` holds both versions, so a stored version 1 text is still read and rendered; a new save must be at the current version (`validateRichTextField`). A model that holds a text is declared with `fieldSchema(v1, v2, extra)`, which accepts either version, and the story, account and note fields use it. The renderer reads only the translation, Arabic and reference of a quotation, so a quotation that points at a passage renders exactly as a free-text one does (tested in `render.test.ts`). The pattern for the next bump (FU-176, FU-177) is in `src/shared/model/rich-text.ts`.
- A quotation filled from a passage is a snapshot: choosing a passage copies its Arabic, meaning and reference (`Qur’an 33:9-10`, `Bukhari 3041`) into the node and records `passageId`. Changing any of those texts by hand clears `passageId` ("Copied from …" goes), so the node never claims a source it no longer matches; choosing "Free text" clears it too. A passage edited later does not change the quotation (FU-196). The picker is offered in the event editor's story only (FU-200).
- The passage note autosaves like every other rich-text field (FU-188): `rich_text_working_copies` takes the `passage` target and the `note` field (migration `20261206190000_passage_editor.sql`, and `WorkingCopyTarget`, `writeVersion`, the working-copy request union and the page loader know them). The working copy is dropped when a new version of the passage is written.
- Hadith collections (FU-189) are added, not edited: `POST /author/hadith-collections` takes a key and an English name, and the reference picker shows "Add a collection". The picker reads every collection from the passage catalog. Renaming is FU-198.
- One catalog read, `listPassageCatalogFrom`, feeds the passages list, the "Is this already here?" check, the event editor's picker and the quotation picker: every passage that is not archived, in reference order, with the links of its current revision (FU-197).
- "Is this already here?" warns when another passage's reference overlaps the one typed (`findSameReference`: any shared ayah of the same surah, or the same collection and number), not only when it is equal. It lists them with links, never blocks the save, and ignores the passage being edited.
- The editor uses `isPlacedOnce` and `relationProblem` (FU-191, editor part): a passage with links cannot also be placed in a phase (the phase select is disabled with the reason, and a save that would do both is refused with the model's wording), and the relation list offers only what fits the kind (`revealed_during` for a verse, `said_during` for a hadith, `about` for either). A passage already placed in a phase cannot be linked from an event; the section says to take it out of the phase on its own page first. A saved passage keeps its kind.
- The reference picker (`ReferencePicker`, with the rules in `passage-form.ts`) holds an ayah to the surah's length with the model's `ayahRangeProblem` and names the length ("The surah has only 7 ayahs."). A blank last ayah is one ayah. The picker reads the reference back ("It reads as Qur’an 33:9-10.").
- The event editor's Passages section links an existing passage (search by reference or a word of its meaning), changes the relation and note of a link, unlinks, and makes a passage in place. Each change is its own workspace edit, written at once, because a passage's links belong to the passage (`save_passage_links`, or `create_passage` with the link), and the event must be saved first (FU-199). A passage made in place is a draft with the reference, Arabic and meaning only; its source, note, transliteration and phase are filled in on its own page. Making and linking is one edit, so one undo takes both away. Readiness is its own step for both records: the acceptance flow marks the event and the passage ready, then publishes.
- A new passage starts as a draft and is marked ready after its first save (as an event is). The source is one source for the whole passage, so `SourceCitations` has a `single` mode that replaces the source instead of adding one and asks for no place in it; a new source made there is written by the same edit (`withNewSources` reads a passage's `sourceId`).
- The passages are in the workspace list (`/author/passages`, in the navigation), the overview's items and "Changed since release" (title is the reference), and the draft/ready counts. The attention list opens a passage's editor (FU-193): `attentionFrom` gives a `passage` row the target `{type: 'passage', id}`.
- `src/shared/types/database.ts` did not change: the migration only widens two check constraints.
- Hand checks: `supabase/checks/m54_hand_checks.sql` (run on a scratch local database).
