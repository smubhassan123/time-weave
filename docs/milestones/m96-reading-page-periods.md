# M96 — Reading page: every life read through the periods of history

[← M95](m95-tidy-periods.md) · [All milestones](README.md) · [M97 →](m97-weave-v2-history-periods.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, server, shared | 5 | M59, M66, M77, M78, M95 |

**Summary:** Mubashir (2026-12-19) wants a person's events to fall inside the periods of history, like Before prophethood, Meccan and Medinan, on every life's reading page, not only the Prophet's ﷺ. After M95, those are the release's `period` events. This milestone makes the reading page use them. A life with no chapters of its own is grouped by period. A life with chapters keeps its chapters, and each chapter says which period it is in. The reader only ever sees one level of headings.

**Today**
- `getContents` (`src/server/public/entities.ts`) builds a life's chapters only from the `phase`/`tenure` events the life takes part in (`chapterClasses` in `views.ts`). An event goes under a chapter only when the engine *entails* that it lies inside: `possibleChapters` → `chaptersOf` → `contains`, then the innermost one wins.
- `chapterGroups` / `groupByChapter` / `runsByChapter` and `lifeTimeline` (`src/shared/model/reading-order.ts`) group the steps. The v2 "In this life" card (`in-this-life.tsx`, M78) and "Where this sits in the life" (`life-timeline.tsx`, M66) read them. Events in no chapter are listed as "Not placed in a chapter".

**Scope**
1. **Periods in the contents API.** `ContentsResponse` gains `periods` (the release's placed `period` events, in time order, as `EventSummary`) and each item gains `periodId: string | null`.
   - An event is in a period when the engine entails it (`contains`, as for chapters) **or** its whole possible window lies inside the period's (`extentWithin`). If it's in more than one, the innermost wins, as with chapters. Otherwise `null`. An event that only *might* be in a period is `null`: never claim a period the release doesn't give.
   - Do it with the same `possibleChapters` / `chaptersOf` code: periods are a second set of candidates, not a second implementation. Read the release's periods once per release. The ids are already read for the weave (`eventIdsOfClass(release, 'period')`), so reuse a cached reader if one fits.
   - Each chapter also gets `periodIds`: the periods it is certainly inside or overlaps for certain, in time order (at most two in practice).
2. **One level of headings.**
   - **A life with no chapters** (most lives): the periods are the headings. Pass the periods as the grouping (`chapterGroups(steps, order, periodIds)` keyed by `periodId`). Events in no period are under "Not placed in a period", listed last in time order, and within the runs in telling order, as today's chapter rule does.
   - **A life with chapters:** the chapters stay the headings, as today. Under each chapter's title, write its period(s) in small text: "The Meccan period", or "The Meccan period → The Medinan period" when it runs across both. With none, write nothing.
   - Lives whose only chapters are the old Meccan/Medinan phases will have none after M95, so the Prophet's ﷺ page is grouped by period like everyone else's.
3. **"Where this sits in the life"** (`life-timeline.tsx`): segments are the headings of point 2 (periods or chapters). The line above the event's own segment names its place: "The Medinan period" or "The Medinan period › <chapter>".
4. **"In this life" card** (v2, M78) and the contents sheet use the same groups, with the same captions. No new component. Pass the heading kind through.
5. **Strings** in `strings.reading`: "Not placed in a period", and the arrow joiner for a chapter's two periods. The word for readers is **period** (the weave already says "Might fall in this period" and "?period="). Readers see two words: *period* for history and *chapter* for a life.
6. **Periods are headings, not events.** A `period` event is not listed among a life's events (as a chapter is not), so a life that takes part in "The Meccan period" does not read it as a row inside its own group. The home page's count of a life's events leaves them out too (`eventCountsOf`), so it still matches the contents. An event in no period is under "Not placed in a period" last, wherever its first event is read (chapters still stand where their first event is read).
7. v1 reading pages use the same contents API and so get the grouping too. Check that they don't break. They don't need polish.

**Out of scope:** the weave (M97). Nested periods. Showing "might fall in" periods on the reading page. Periods on the person page (`person.ts`).

**Unit tests**
- `getContents` with fixtures: an event entailed inside a period gets its id. An event whose window is inside by date gets it. An event only overlapping gets `null`. With nested periods, the innermost wins.
- A chapter's `periodIds` for a chapter inside one period, one across two, and one in none.
- Grouping: a life with no chapters → period groups in time order, then "Not placed in a period". A life with chapters → chapter groups unchanged, with captions. Telling order keeps runs.
- `lifeTimeline` segments by period, and the current-segment words with and without a chapter.

**Acceptance criteria** (after M95's file is imported and published)
- [ ] Abū Bakr's v2 reading page groups his events under Before prophethood, The Meccan period and The Medinan period, then "Not placed in a period" for the rest.
- [ ] The Prophet's ﷺ page is grouped the same way, with no separate Meccan/Medinan chapters.
- [ ] A life with a chapter shows the chapter as the heading, with its period in small text under the title.
- [ ] "Where this sits in the life" names the period of the event being read.
