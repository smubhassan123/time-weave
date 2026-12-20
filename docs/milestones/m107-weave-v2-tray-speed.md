# M107 — Weave v2: the event tray opens at once

[← M106](m106-weaves-landing-order.md) · [All milestones](README.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, server | 5 | M41, M88, M89, M48 (warming) |

**Summary:** Mobile web review (Mubashir, 2026-12-20; findings in `/mnt/project-files/mobile-web-review/findings.md`), item 6. Tapping an event on the weave opens the tray with only a spinner, and the event shows 0.5 to 1.5 s later (3 to 4 s when the server has been idle). After this milestone the tray shows the event's title, dates and people the moment it opens, the story follows, stepping to the event before or after is instant, and no reader hits a slow first open after a publish. Mubashir asked that this adds next to nothing to the work done in the browser.

**Why it is slow today (measured on production, 2026-12-20)**
- Each tap fetches `GET /api/r/{n}/events/{id}` (`event-pane.tsx` → `getEvent` in `src/server/public/events.ts`). The response is cached at Vercel's edge (`cache: 'releaseKeyed'`): a repeat open takes 0.1–0.3 s. The first open of each event runs `getEvent`, which waits on about six database round trips one after another (event detail → timing → own participations → eight reads in parallel → stored text render → summaries and sources), 0.5–1 s; an idle function's cold start adds 3–4 s.
- Until the response arrives, the pane renders `LoadingArea` in place of everything (`event-pane.tsx`), although the weave already holds the title, dates and participants of the row that was tapped.

**Scope**
1. **Show what the weave already knows.** When the tray (phone) or pane (web) opens, render at once from the weave's own data: title, the row's date words, the "Selected event" label, the participants the weave knows (chips with avatars and roles where the canvas has them) and the passage count. Only the story, summary, sources and passages wait, with a small loading state in their place (no full-pane spinner). When the response arrives, fill in without moving what is already shown (no layout jump of the header).
2. **Preload the neighbours.** After the tray's event has loaded, fetch the previous and next events in weave order (the same requests ‹ and › make) with low priority, through the existing API utility, so stepping is instant. At most two requests per opened event, none while one is still loading, and skipped when the browser says data saving is on (`navigator.connection?.saveData`). Keep the results in the existing client cache, or a small map keyed by event id and perspective, dropped on leaving the weave.
3. **Warm events at publish.** `warmRelease` (`src/server/public/warm-release.ts`) fills the page caches after a publish. Add the event reads: call `getEvent` for every event of the release (neutral view), through a cached reader keyed per release with `cachePerDeploy`, and make the API route read through that same cached reader, so a first tap is a cache read, not six round trips. Keep `WARM_PARALLEL`; run events after the existing pages, inside the time budget (raise `WARM_BUDGET_MS` only if the publish route's limit allows, say what you chose), and log how many were warmed. Warming never fails a publish (existing rule).
4. **Fewer round trips (if cheap).** Where `getEvent` waits on reads that do not depend on each other (detail, timing, own participations), start them together. Do not restructure the queries otherwise.

**Out of scope:** "Read this event" opening a new tab (item 7: stays on the web; the Expo app pushes a screen); reader v2 pages; changing the edge cache headers.

**Unit tests**
- The pane renders the title, dates and participant chips from weave data before the response, and no full-pane `LoadingArea`.
- After an event loads, exactly the previous and next events are requested once; none with `saveData`; none while loading.
- `warmRelease` warms each event once through the same cached reader the route uses, stops at the budget, and a failing read is logged and skipped.
- `getEvent` returns the same response as before (existing tests pass).

**Acceptance criteria**
- [ ] On a 375px phone, tapping an event on the Muhammad ﷺ + Abū Bakr weave shows its title, dates and people at once; the story follows.
- [ ] Tapping › or ‹ in the tray shows the next or previous event without a spinner.
- [ ] After a publish, the first open of any event on the weave takes well under half a second (check a few with the browser's network panel; note timings in the PR).
