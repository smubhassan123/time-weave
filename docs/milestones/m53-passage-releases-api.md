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

**Settled while building**
- A release holds every passage that is `ready` and not archived. A ready passage placed neither by links nor by an era is published too (it shows no events, and reads as unplaced). Every ready passage is checked, so a problem in a draft never blocks a publish.
- A passage's links go with it as its pinned revision has them (`passage_links` of that revision). A link to an event the release does not hold, a link to an archived event, and a source (`source_id`) that is archived or missing are blocking problems that name the passage's reference (`Quran 8:1-4`, `Bukhari 3041`) and the event or source. This is also FU-190: the workspace check and the release validator share `checkManifest`, so the author's check reports it before a publish does.
- An era is defined by a released event whose slug is the era key and whose display class is `period` (`medinan-phase`, `meccan-phase`, as the starter eras). A passage placed in an era the release lacks is a blocking problem. The released passage reads that event as `era.event` (null when the release has no such event).
- The rules that are not in the database are checked again when a release is built (FU-191, release part): links and an era together, a relation that does not fit the kind (`revealed_during` for a hadith, `said_during` for a Quran passage), and a hadith collection that does not exist are `invalid_data` problems. Using `isPlacedOnce` and `relationProblem` in the editor and the markdown import is left to M54 and M58.
- The note is validated like other rich text: its references (people, events, sources, assets) are read through the same reference check as an event's body, and it takes the tools of an account, which have no image, so `tw_released_asset` needed no change. A note's source citations are listed with the passage.
- Search documents: label is the formatted reference; `name_search` is the reference's forms (with the surah's English and Arabic names, or the collection's names) through `normalizeSearchText`; `body_search` is the Arabic, the transliteration, the translation and the note. They are in the release, but `SEARCH_GROUPS` has no `passage` group, so the public search leaves them out until the pages exist (FU-194). The search read now names the groups it wants, so a document of a type the code does not know cannot reach the ranking.
- `openLink` has a fourth `LinkedType`, `passage`. A passage has no redirect (a slug never changes, and an archived passage is not republished). An archived passage reads as `archived` and its title is the reference. `MovedType` (entity, event, place, reading path) is what a redirect can name, so the moved-link code stays as it was.
- Reads (ADR 0004 pattern): `tw_released_passages` (narrowed by kind, surah, collection or ids), `tw_released_passage_links` (of some passages or some events) and `tw_released_surah_counts`, all `security invoker`, `stable` and for the service role only; the note is read separately by pinned revision (`passageNote`). The migration is `20261206170000_passage_releases.sql`; the hand checks are `supabase/checks/m53_hand_checks.sql` (run on a scratch local database: 33 of 33).
- `GET quran` lists all 114 surahs with their counts (0 for a surah with none); `quran/{surah}` and `hadith/{collection}` list passages in reference order (Quran by first ayah then last; hadith by number) with their events; a surah outside 1 to 114 and a collection that has no released passage answer 404 `not_found`. `passages/{id}` takes the passage's id. Each passage lists its events in time order, undated last and never given a midpoint (like a reading path), then by relation; a passage placed only in an era carries `era` and no events.
- An event's response gains `passages`: reference, kind, relation, and the translation cut at a word at about 160 characters with an ellipsis (`cutAtWord`, `SHORT_TRANSLATION_LENGTH`). A passage linked twice to one event (two relations) appears once per relation. Passages come in reference order.
- Response shapes are Zod schemas in `src/shared/model/public-passages.ts`; `comparePassageReferences` (Quran before hadith; Quran by surah and ayah; hadith by collection key then number) is the one order, in `passage-reference.ts`.
- Not built here: any page or component (M55, M56), the editor (M54), importing (M57, M58), the note's autosave (FU-188), a way to edit collections (FU-189). New follow-ups: FU-193 (attention rows for a passage have no editor), FU-194 (search leaves passages out), FU-195 (paging a very large collection).
