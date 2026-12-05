# M45 — Reading paths for readers

[← M44](m44-sharing-editions.md) · [All milestones](README.md) · [M46 →](m46-attachments-cleanup.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M31, M36 |

**Summary:** Reading paths for readers, with perspectives and progress.

Builds the web (W) and mobile (M) boards named in the title from [`docs/design`](../design/README.md). Superseded v1 boards are not built.

**Scope:** reading a path through the same read-one-life view in "the author's telling" order, with each step in the perspective chosen in W15; progress and "continue reading" per path through the reader cookie.

**Unit tests:** a path step opens in its perspective; archived steps still resolve; path progress updates the cookie.

**Acceptance criteria**
- [ ] Phase 5 exit gate: a reader follows a path, leaves, and returns to the same event.

**Contract as built**
- **Pages:** `/r/{n}/paths/{id}` opens the path at its first step by redirecting to `/r/{n}/paths/{id}/read/{itemId}` (one page file, `src/app/(public)/r/[release]/paths/[id]/[[...step]]/page.tsx`). It is the read-one-life page for a path: the same bar, contents rail ("x of N", ‹ ›, page keys), article and aside (`ReadingChrome`, `ReadingArticle`, `ReadingLayout`), with the path's title and summary in the rail, "step x of N" above the title, and the step's note under "The author’s note" before the parts. There is no dedicated path board (the superseded M7 board is not built). The rail has no order switch, chapters or undated list: the author's order is the only one, and a step with no date shows none.
- **A step is addressed by its `item_id`**, never by its position or its event, so reordering and a path that goes through one event twice both keep working. Its progress is `saveProgress({ scope: 'path', id: pathId, target: itemId, position })` with the position in the path, and the step is marked read by its item id (`rememberPlace`, `src/client/reader/reader-cookie.ts`, which `ReadingProgress` calls for a life and a path alike). A step the release does not have (removed, or a saved place from an older release) opens the path at its start, as an event a life no longer has does.
- **Perspective:** a step's event is read as `stepPerspective(path, item)` (the item's own perspective, else the path's, else everyone) through the same `getEventReading` as a life's page; an entity that takes no part in the event gives the neutral view (plan 2.9). A step at one end of a life (`endpoint`) is titled by it ("Birth of Abu Bakr", from the entity type's names in `conventions`), reads that end's date alone (`timingAtEnd`), and has no age.
- **Link resolution:** a reading path is a third `LinkedType` of `openLink`/`resolveLink`: a retired edition falls back to the latest, a slug redirects to the id, and a path retired alone is the `ArchivedLink` page. Reading paths have no `redirect_to`, so nothing is merged into another.
- **API:** `GET /api/r/{release}/paths/{id}` (`pathResponseSchema`, `getPath` in `src/server/public/paths.ts`): title, summary, the path's perspective, and the steps in order with `itemId`, `eventId`, `endpoint`, the step's own `perspectiveEntityId`, `narrativeHtml` (the shared public rich-text renderer, links read as the path's perspective) and the event as every other response gives it (`eventSummarySchema`: title, kind, class and resolved timing of both ends). The read page's own shape (`getReadingPath`, `src/server/public/reading-path.ts`) is built on it and kept per release (`getPathContents`, `read-life.ts`).
- **Home:** the list of "The author’s tellings" and its continue index already counted a path's steps; they now lead to this page. "x of N" in "Continue reading" for a life is the life's time-order position whatever order it was read in (a telling is read in the order of its path, so the reading page of a life in the telling saves the event's position in time order).
