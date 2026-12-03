# Open follow-ups

Open items only, grouped by the milestone that should do them. Format and rules: `.claude/skills/build-feature-milestone/SKILL.md` ("Follow-ups file").

## M13


## M27

- **FU-16** (from M26c) The renderer (`src/shared/editor/render.ts`) emits blocks without a direction and leaves Arabic typed as literal text un-isolated. Plan 7.9 "Mixed directions" (each block sets its direction from its content; Arabic phrases inside English text are isolated) is M27 scope: add it to the renderer so preview and public pages match, and update the v1 golden in `render.test.ts` in the same PR. → M27

## M29

- **FU-38** (from M24) The Releases nav entry goes to `/author/release-history`, which 404s until the release-history page exists (`/author/releases` is the publish API route). → M29
- **FU-39** (from M24) The person editor has no "Archive or merge into…" button; the editor's aside (`entity-aside.tsx`) leaves it out until the workspace screen's archive and merge flow exists. → M29
- **FU-41** (from M24) The editor's aside shows the consistency check's findings but not each entity's resulting bounds (the window its lifespan rules solve to). Add it when the screen reads the solved bounds. → M29

## M31

- **FU-37** (from M24) The author nav (`src/client/author/author-routes.ts`) links to Reading paths and Sources, which 404 until their milestones add the pages (Events arrived in M25). Change a path only in that file. → M31 (Reading paths), the Sources editor's milestone
- **FU-19** (from M20) Featured comparisons are not edited through the workspace edit service yet; add their operations there (same one-transaction function). → M31

## M39

- **FU-60** (from M38) `?mode=merged` draws the same lanes as `?mode=lanes`; no merged board is built yet (`src/app/(public)/r/[release]/weave/page.tsx` reads the mode and passes it on, nothing changes the drawing). → M39
- **FU-61** (from M38) The Hijri words of a bead are year-level only ("in 2 AH", `labelYears`), because `src/shared/calendar` has no Hijri window label like `labelWindow` has for CE; where the AH year is not known the AH words are the CE words. Add a Hijri `labelWindow` and use it in `src/client/components/weave/date-words.ts` and for the Hijri month ticks. → M39
- **FU-62** (from M38) The canvas scale is fitted to the lives in the view (`createScale` in `src/client/components/weave/scale.ts`), so adding or removing a life changes every pixel position, though never an event's timing; the `Main` board promises that weaving a life in never moves anyone else's events. Choose the scale from the zoom level, not the selection, when zoom is built. → M39
- **FU-63** (from M38) A bead shows its title (and an "approximate" or "?" badge) on the canvas; its date in words is in the page for screen readers, in both calendars, but is only visible on the ticks. Show it in the hover and focus previews and the docked card. → M39
- **FU-64** (from M38) The weave page passes `from` and `to` to the comparison (events outside the window are not drawn) but the canvas does not scroll to them, and the featured weave link on the home page does not carry the featured comparison's stored `view_window` or `display_calendars` (`getHome` does not read them; read `view_window` in `PublicContentRepo.featuredComparisons` and add `from`/`to` to the link state in `getHome`). → M39
- **FU-45** (from M25) Entry point to the event editor from the weave: when the author is signed in, a long-press or button on a thread near where the event belongs opens "New event" (`newEventRoute` in `src/client/author/author-routes.ts`), ideally with that person as a participant. → M39

## M42

- **FU-65** (from M38) The "N undated" chip in a lane header is text, not a link: the page of a life's undated events is not built. Link it to that page (`hrefs`) when it exists. → M42

## M43

- **FU-34** (from M32) The search response schema (lives, events, places, and paths, each with a next step) is not in `src/shared/model/public-api.ts` yet; add it there and the route with `publicRoute` and `pinnedRelease` (`src/server/public/deps.ts`). → M43

## M45

- **FU-39** (from M35) The home page lists reading paths with `hrefs.path(release, id, itemId?)` = `/r/{n}/paths/{id}[/read/{itemId}]` (`src/shared/model/hrefs.ts`), which 404s until the path page exists. A path's saved place is `saveProgress({ scope: 'path', id: pathId, target: itemId, … })`, keyed by the step's `item_id` so reordering never breaks it, and "x of N" counts the path's items. → M45
- **FU-35** (from M32) The reading-path response schema and route (`/api/r/{release}/paths/{id}`) are not built; `PublicContentRepo.pathsOfPerspective` already reads a life's own path for `contents?order=telling`. Add the path schema to `src/shared/model/public-api.ts` beside the others. → M45

## M46

- **FU-36** (from M32) Rich text links an asset to `/r/{release}/assets/{id}` (`src/shared/model/hrefs.ts`) and no route serves it yet; add the asset route, release-keyed, and with it image widths: the renderer's `srcset` has one `1x` entry and no `sizes` (`contextOf` in `src/server/public/rich-text.ts`), so readers get the same image at every size until then. → M46
- **FU-20** (from M20) Attaching and detaching event assets goes through the workspace edit service; until then a new event revision only copies the previous revision's assets forward. → M46

## Any

- **FU-21** (from M12 FU-13 / M20, moved by M25) New author roles go through the conventions' `customRoleSchema` when role creation is added. M25 uses vocabulary roles plus the participation's free-text `roleLabel`, so it creates none. → whichever milestone first adds custom roles
- **FU-46** (from M25) The event editor's place picker lists existing places only; there is no way to create a place from the author screens yet. → the Places editor's milestone
- **FU-47** (from M36) The reading page words an event's Hijri dates by their years only ("1 AH", `labelDates` in `src/shared/calendar/labels.ts`) beside the CE words at day, month or year, because the calendar module has no Hijri wording for a window. Add one ("Rabīʿ I 1 AH", honest about the tolerance) and use it in `labelDates`. → next change to the calendar's labels
- **FU-48** (from M36) A citation marker in rich text links to `hrefs.source(release, id)` = `/r/{n}/sources/{id}`, a page no milestone builds, while the reading page lists the sources beside the text without anchors. Give each listed source an anchor and make the renderer's source links point at it, or build the page. → M48 (with `/sources-and-method`)
- **FU-49** (from M36) `getReadingEvent` (`src/server/public/reading.ts`) asks `getCrossSection` for the age of each event page, which reads every participation of the life, so the first view of each event of a large life is slow (later views are cached per release). If benchmarks show it, ask the engine's queries for the one age instead. → M47
- **FU-50** (from M36) The reading page has the app's default `<title>`, not the event's. Set it from the event's title and the life's name once the pages share a metadata helper. → M37
- **FU-51** (from M36) Saved reading progress records the position in the order the reader is in, so after reading in the author's telling the home page's "x of N" shows a telling position over the time-order total. Save the time-order position (or the order) when this matters. → M45
- **FU-52** (from M36) In rich text read as a life, a link to one of that life's chapters (a phase or tenure it takes part in) goes to its reading page, which has no such event and opens at the start. Send chapter links to the event page instead once it exists. → M37
- **FU-42** (from M24) Renaming an entity does not rename its lifespan event ("Life of X"); the title is set at creation only. Decide whether a rename should also save the lifespan event. → the milestone that edits lifespan events
- **FU-43** (from M24) Nothing stops new code calling `fetch` directly instead of `apiFetch` (`src/client/api/api-fetch.ts`). Add a lint rule when a second caller appears. → next change to the browser API utility
- **FU-44** (from M24) `useApiAction` (`src/client/api/use-api-action.ts`) has no render test because Vitest runs in the node environment without jsdom. Cover it when a DOM test environment is added. → first milestone that adds one

- **FU-32** (from M23) `checkWorkspace` (and so every edit's response) runs without the publish limits (`maxGroupPoints`, `maxRuntimeMs`). A very large group runs long inside the request, and a limit would surface as a 500 after the edit was saved. Apply `publishLimits` to the check and answer a reached limit as a check result, not an error. → the milestone that first measures real workspace sizes
- **FU-17** (from M26a, PR #19) The model's field schemas (`storyFieldSchema` and friends, used by `content.ts` for version rows) accept only the current `RICH_TEXT_SCHEMA_VERSION`. The milestone that bumps it to 2 makes reads of stored rows accept every registered version (`parseRichTextField`) and adds a v2 entry to `RICH_TEXT_DOC_SCHEMAS` beside v1. → first milestone that adds a rich-text node type
- **FU-3** (from M34, PR #16) The shell links to `/lives`, `/weaves`, `/how-dates-work`, `/search` and `/sources-and-method` (`src/client/components/public-routes.ts`), which 404 until their milestones add the pages. Change a path only in that file. → M42 (`/lives`), M43, M48
- **FU-10** (from M9, PR #14) `src/shared/calendar` exports `AxisWindow`, the ADR 0003 bound object, and `src/shared/model/bounds.ts` (M8) declares its own. Make the model's bound type check against `AxisWindow` (model may import calendar) so the two can't drift. → next change to either module
