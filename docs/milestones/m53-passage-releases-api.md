# M53 — Passages in releases and the public read API

[← M52](m52-passage-model.md) · [All milestones](README.md) · [M54 →](m54-passage-editor.md)

| Module | Plan phase | Depends on |
|---|---|---|
| server, public API | 2, 4 | M52, M21, M32 |

**Summary:** Publish ready passages with their links, and serve them to readers.

**Scope**
- Release builder: ready passages and their links go in the manifest; a link to an event the release does not have is a check problem; a passage placed in an era the release does not define is a check problem; the note's references are validated like other rich text.
- Search documents for passages (reference, Arabic, translation, note) through the shared normalizer.
- Routes under `/api/r/{release}/`: `quran` (surahs with passage counts), `quran/{surah}` (passages in ayah order with their events, or their era for a passage placed only broadly), `hadith/{collection}`, `passages/{id}` (one passage, its events with resolved timing and relation). Event responses gain `passages` (reference, relation, short translation).
- Releases pin passages like every other record; old links follow `openLink` (a fourth `LinkedType`).

**Unit tests:** an unready passage is left out; a link to an unreleased event blocks the publish; a surah lists passages by first ayah; an event lists its passages.

**Acceptance criteria**
- [ ] A published passage is readable by its release-pinned URL and appears on its event's API response.
