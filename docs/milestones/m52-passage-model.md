# M52 — Passages: model and schema

[← M51](m51-person-about-and-events.md) · [All milestones](README.md) · [M53 →](m53-passage-releases-api.md)

| Module | Plan phase | Depends on |
|---|---|---|
| model, database, server | 0, 2 | M50 |

**Summary:** Quran verses and hadith as a new kind of record, a **passage**, linked to the events they were revealed or said in.

**Why not an entity** (decided by Mubashir, 2026-12-06): an entity has a lifespan, name parts, honorific and imagery policy, roles in events, and a lane on the weave. A passage has none of those. It is a text tied to moments, and takes its time from the events it links to, so the timing engine does not change.

**Scope**
- Migration:
  - `passages` (id, slug, kind `quran` or `hadith`, created, archived) and `passage_versions` (revision; reference; Arabic text; translation; `source_id` for the translation; optional grading and chain for hadith; `note` rich text with its derived columns).
  - Reference: Quran as surah, first ayah, last ayah; hadith as collection key and number.
  - `passage_links` (passage, event, relation `revealed_during`, `said_during` or `about`, optional note), copied forward per passage revision like `source_links`.
  - Seeded `quran_surahs` (114 rows: number, Arabic and English names, ayah count, Meccan or Medinan) and `hadith_collections` (the six books, Muwatta, Musnad Ahmad; the author can add more).
  - Append-only versions, author-only access, the same triggers as other versioned tables.
- `src/shared/model`: passage schemas and the API shapes. A shared reference module parses and formats `33:9-10` and `Bukhari 3041` and checks an ayah range against the surah's ayah count.
- Repositories and codecs; workspace edit operations `create_passage`, `save_passage`, `save_passage_links`, with undo and archive like other records.
- Rich text: a `passage` field (the note) in `RICH_TEXT_FIELDS`.

**Unit tests:** references round-trip; an ayah range past the surah's end is refused; a link to an archived event is refused; undo restores the previous links.

**Acceptance criteria**
- [ ] A passage and its links can be saved, undone and archived through the workspace edit service.

**Open questions for Mubashir:** load the whole Quran's Arabic text from a licensed dataset, or store only the verses that are linked (recommended); which translations to use; whether hadith carry a grading and narrator chain.
