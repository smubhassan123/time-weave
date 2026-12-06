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
