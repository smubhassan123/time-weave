# M99 — Analytics: named reading events and the starter dashboard

[← M98](m98-analytics-foundation.md) · [All milestones](README.md) · [M100 →](m100-weave-v2-phone-rows.md)

| Module | Plan phase | Depends on |
|---|---|---|
| shared, client, public UI, docs | 6 | M98, [ADR 0007](../adr/0007-reader-analytics.md); context: M77–M80 (reader v2), M85–M97 (weave v2), M43/M67 (search), M45 (paths), M55 (Quran/hadith) |

**Summary:** Mubashir (2026-12-20) wants insights to improve reading flows: which events and lives are read most, which weaves are popular, what people search for and don't find, and where a reading stops. Page views (M98) carry ids in their URLs; this milestone sends a small set of named events with readable names, so PostHog can answer those questions, and writes the starter dashboard recipe. Cookieless, no replay, nothing from `/author` (ADR 0007).

**Today:** after M98, only `$pageview` / `$pageleave` arrive. Reading pages are server components with small client parts (for example `ReadingProgress` on `r/[release]/v2/lives/[id]/read/[[...event]]/page.tsx`, which marks events read in the reader cookie); the weave is `WeaveV2View` (`src/client/components/weave-v2/weave-v2-view.tsx`) driven by `weavesV2QuerySchema` (`entities`, `period`, `since`, `until`, `everyone`).

**Scope**
1. **One event catalogue.** `src/shared/analytics/events.ts`: every event name and its properties as types (and a zod schema per event, so tests can check payloads). `capture(name, props)` in `src/client/analytics` accepts only catalogue entries; a no-op when analytics is off. Properties are ids, public names/titles from the release, numbers and enums only.
2. **`<Track event props />`**: a tiny client component that captures once when it mounts (and again when its `props` key changes, for page turns). Server pages drop it in with what they already loaded, so no page becomes dynamic or reads anything new.
3. **Super properties** (`posthog.register`): `release` (number), `reader` (`v1` | `v2`), `device` (`phone` | `web`, from the same breakpoint the shell uses).
4. **The events** (snake_case; names are the person's terms):

   | Event | Sent when | Properties |
   |---|---|---|
   | `life_opened` | person page or a life's contents opens | `life_id`, `life_name`, `event_count` |
   | `event_read` | a reading page shows an event (each page turn) | `life_id`, `life_name`, `event_id`, `event_title`, `period_name`, `position`, `of`, `read_as` (entity id or none), `via` (`next`, `previous`, `contents`, `link`, `search`, `weave`) |
   | `event_finished` | the end of the event's text scrolls into view (IntersectionObserver, once per event) | `event_id`, `event_title`, `life_id`, `seconds_on_event` |
   | `weave_opened` | a weave view loads or its lives/period/range change | `life_ids`, `life_names` (sorted, joined by " + "), `life_count`, `period_name`, `since`, `until`, `everyone` (bool), `from` (`suggested`, `picker`, `compare`, `person`, `link`) |
   | `weave_event_opened` | the weave's event pane opens on an event | `event_id`, `event_title`, `life_count` |
   | `weave_life_added` | a life is added from the weave | `life_id`, `life_name`, `life_count` |
   | `search` | results are shown and the query has been still for 1 s, or a result is picked | `where` (`site`, `life_picker`, `add_life`), `query` (trimmed, lower-cased, at most 80 chars), `result_count` |
   | `search_result_opened` | a search result is followed | `where`, `query`, `rank`, `kind` (life, event, passage, path) |
   | `path_opened` / `path_step_read` | a reading path or one of its steps | `path_id`, `path_name`, `step`, `of` |
   | `passage_opened` | a Quran or hadith page | `kind` (`quran`, `hadith`), `reference` |
   | `share_clicked` | Share, copy link | `what` (`event`, `life`, `weave`), `method` (`native`, `copy`) |
   | `setting_changed` | a display setting or Read as changes | `setting` (`dates`, `ages`, `honorific`, `names`, `theme`, `read_as`), `value` (the enum value) |
   | `reader_switched` | the v1/v2 switch links | `to` (`v1`, `v2`), `screen` (`reader`, `weave`) |
   | `not_found` | the 404 page | `path` |

   `from` / `via` come from a `?from=` / `?via=` the app adds to its own links where it already builds them (`hrefs` in `src/shared/model`), dropped from the address with `history.replaceState` after capture so shared links stay clean. If that turns out to touch too many links, use the previous path (kept in memory by the provider) instead and say so in the PR.
5. **Starter dashboard recipe** in `docs/analytics.md`: the event catalogue (generated from or held to `events.ts` by a test), and the insights to create in one PostHog dashboard, "Siyar readers":
   - Daily visitors (unique visitors per day, last 30 days) and DAU averaged over the month.
   - Visits per week and month (sessions) and visitor-days per month, labelled as such, since cookieless counts can't give a true MAU (ADR 0007).
   - Top pages (Web analytics paths), entry pages, referring sites, phone vs web.
   - Most read events (`event_read` by `event_title`) and most finished (`event_finished`), with finish rate per event.
   - Most opened lives (`life_opened` by `life_name`).
   - Popular weaves (`weave_opened` by `life_names`, and by `period_name`), weave pane opens.
   - Reading funnel, same session: home `$pageview` → `life_opened` → `event_read` → `event_finished` → second `event_read`.
   - Searches with no results (`search` where `result_count` = 0, by `query`) and top searches.
   - Path progress (`path_step_read` by `step`).
   - Settings people change (`setting_changed` by `setting`, `value`).
   The dashboard itself is made after the events arrive: by a thread through the PostHog connector if the owner connects it, or by hand from this recipe (each insight's exact settings are written out).

**Out of scope:** session replay, heatmaps, surveys, A/B tests (ADR 0007). Autocapture of clicks. Retention across days (cookieless can't link days). Anything on `/author`. Tracking reading time beyond `seconds_on_event`. Sending text a reader typed other than search queries.

**Unit tests**
- Every catalogue event has a schema; `capture` rejects names outside it (type test) and drops properties not in the schema.
- `<Track>` captures once on mount, again when its key changes, not on re-render.
- `event_finished` fires once per event, not on page load when the end is already off screen.
- Search: one `search` per settled query (debounce), query trimmed/lower-cased/cut at 80.
- `weave_opened` property builder: sorted names joined by " + ", `everyone` false when absent, period name from the release.
- `?from=` / `?via=` removed from the address after capture.
- `docs/analytics.md` lists exactly the events in `events.ts`.

**Acceptance criteria** (with M98's key set on production)
- [ ] Reading three events of one life in a row sends `life_opened` once and `event_read` three times with positions 1, 2, 3 and `via` `contents`/`next`/`next`; scrolling to the end of one sends `event_finished`.
- [ ] Opening a suggested weave sends `weave_opened` with `from: suggested` and the period's name; adding a life sends `weave_life_added` and a new `weave_opened` with `life_count` up by one.
- [ ] A search for a word with no results shows in "Searches with no results".
- [ ] No event arrives from `/author/**`, and no cookie or storage is written (as M98).
- [ ] `docs/analytics.md` has the dashboard recipe, and the dashboard shows data after a day of traffic.
