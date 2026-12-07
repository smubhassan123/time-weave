# M55 — Quran and hadith pages for readers

[← M54](m54-passage-editor.md) · [All milestones](README.md) · [M56 →](m56-passages-on-the-weave.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M53, M37, M43 |

**Summary:** Readers browse the Quran surah by surah and hadith by collection, and see when each passage was revealed or said.

**Scope**
- `/r/{n}/quran`: the surahs with how many of their verses are tied to events. `/r/{n}/quran/{surah}`: the linked passages in ayah order, each with "Revealed during …" events and their dates, or "Revealed in the Meccan phase" for a verse placed only broadly. `/r/{n}/hadith/{collection}` the same for hadith. `/r/{n}/passages/{id}`: one passage with Arabic, transliteration, meaning, source, note, and its events in time order.
- The event page and its read-as views show "Revealed in this event" and "Said in this event" sections.
- Search returns passages (by reference, Arabic or translation), with highlighting.
- Arabic in the Arabic typeface, right to left and isolated; honorifics follow display settings.

**Unit tests:** passages sort by ayah; a passage with several events lists them in time order; an undated event shows as undated, not as a wrong date.

**Acceptance criteria**
- [ ] A reader goes from a surah to a verse to the event it was revealed in, and back.

**Settled while building**
- The pages call the same services as the public API (`getQuran`, `getSurah`, `getHadithCollection`, `getPassage`): `src/server/public/passage-views.ts` words each event's dates with `labelDates` (an event with no calendar bound has `dates: null`) and `read-passages.ts` keeps the answers per release, like `read-person.ts`. The view shapes are in `src/shared/model/passage-view.ts`. There is no second data path.
- Pages: `/r/{n}/quran` lists all 114 surahs and links only those with a passage; `/quran/{surah}` and `/hadith/{collection}` list passages in the API's order (ayah, then hadith number); `/passages/{id}` shows the Arabic, transliteration (a verse, when there is one), meaning, events in time order (with each link's note), the note, and the sources (the passage's own first). A surah no passage is tied to says so; a number that is not a surah, and a collection with no ready passage in the release, are a 404 (as in the API). A passage's address goes through `openLink` as a `passage` (no redirect, and an archived one reads as archived).
- Each event of a passage reads "Revealed during" (`revealed_during`), "Said during" (`said_during`) or "About" (`about`) with the event linked and its dates in both calendars (the reader's display settings pick); an event with no date reads "Undated" and never takes another event's date or a midpoint. A passage with no event but an era reads "Revealed in the Meccan phase" ("Said in …" for a hadith), linked to the era's event when the release has it; with neither, "Not yet placed in time".
- The event page, and so the life and path reading pages (they share `ReadingArticle`), lists "Revealed in this event" (`revealed_during`), "Said in this event" (`said_during`) and, for `about`, "Passages about this event". A section with no passage is left out. A passage tied in two ways to one event is in both sections.
- Arabic goes through `ArabicText` (Amiri, `dir="rtl"`, `<bdi>`), set in a right-to-left block for a passage's own text. Event titles and names are plain text in the API, so there is no honorific in them; the author's note is rendered by the shared renderer, so its honorifics follow the reader's settings.
- Search (FU-194): `SEARCH_GROUPS` has a `passage` group, the search read asks for it, and `SearchResponse` has `passages`. The result is the reference with the words that matched (the translation, else the Arabic, else the transliteration, else the start of the translation) and one step, "Open", to the passage page with `?hl=`, which highlights the match. The reference needed no change to `normalizeSearchText`: "33:9", "33:10" (an ayah of "33:9-10"), "33:9-10" and "Bukhari 3041" are each found as words of the indexed reference, and "9" does not start a word of "33:19".
- The "Qur'an" link is in the header only, as `/latest/quran` (the unpinned address redirects to the live release). There is no list of hadith collections here (M68 adds `/r/{n}/hadith`), and the narrow-screen tab bar has no Qur'an tab (FU-201).
- Not built, for M56: passage markers on the weave, the Revelation band, the event pane on the weave. Paging a large collection is FU-195.
