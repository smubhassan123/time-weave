# M52 — Passages: model and schema

[← M51](m51-person-about-and-events.md) · [All milestones](README.md) · [M53 →](m53-passage-releases-api.md)

| Module | Plan phase | Depends on |
|---|---|---|
| model, database, server | 0, 2 | M50 |

**Summary:** Quran verses and hadith as a new kind of record, a **passage**, linked to the events they were revealed or said in.

**Why not an entity** (decided by Mubashir, 2026-12-06): an entity has a lifespan, name parts, honorific and imagery policy, roles in events, and a lane on the weave. A passage has none of those. It is a text tied to moments, and takes its time from the events it links to, so the timing engine does not change.

**Scope**
- Migration:
  - `passages` (id, slug, kind `quran` or `hadith`, created, archived) and `passage_versions` (revision; reference; Arabic text; transliteration (Quran); translation, which the author writes by hand; optional source; `note` rich text with its derived columns).
  - Reference: Quran as surah, first ayah, last ayah; hadith as reference book (collection) and number. No grading or chain of narrators in MVP (Mubashir, 2026-12-06; a later milestone may add them).
  - Only the verses the author adds are stored: there is no full Quran text and no bundled translation (Mubashir, 2026-12-06).
  - A passage that no account ties to a specific event may instead be placed broadly in an era (`era_key`, `meccan-phase` or `medinan-phase` from the starter eras in `src/shared/conventions/eras.ts`). A passage has event links, an era, or neither (then it is unplaced).
  - `passage_links` (passage, event, relation `revealed_during`, `said_during` or `about`, optional note), copied forward per passage revision like `source_links`.
  - Seeded `quran_surahs` (114 rows: number, Arabic and English names, ayah count, Meccan or Medinan; names and counts only, no verse text) and `hadith_collections` (the six books, Muwatta, Musnad Ahmad; the author can add more).
  - Append-only versions, author-only access, the same triggers as other versioned tables.
- `src/shared/model`: passage schemas and the API shapes. A shared reference module parses and formats `33:9-10` and `Bukhari 3041` and checks an ayah range against the surah's ayah count.
- Repositories and codecs; workspace edit operations `create_passage`, `save_passage`, `save_passage_links`, with undo and archive like other records.
- Rich text: a `passage` field (the note) in `RICH_TEXT_FIELDS`.

**Unit tests:** references round-trip; a passage with event links and an era is refused (one or the other); an ayah range past the surah's end is refused; a link to an archived event is refused; undo restores the previous links.

**Acceptance criteria**
- [ ] A passage and its links can be saved, undone and archived through the workspace edit service.

**Decided (Mubashir, 2026-12-06):** store only the verses he adds, with Arabic, transliteration and meaning; translations entered by hand; a hadith is its text and reference book only, with grading and narrator chains after MVP; verses with no account of their occasion are classed broadly as Meccan or Medinan phase.
