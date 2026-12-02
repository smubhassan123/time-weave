# Open follow-ups

Open items only, grouped by the milestone that should do them. Format and rules: `.claude/skills/build-feature-milestone/SKILL.md` ("Follow-ups file").

## M13


## M24

- **FU-30** (from M23) The browser's API utility parses author responses with the schemas in `src/shared/model/author-api.ts`. A publish that is blocked or failed is still a 200 answer (`status` says how it ended), so the utility reads `POST /author/releases` as data, not as an error; only `src/shared/model/api-error.ts` bodies are errors. → M24
- **FU-31** (from M23) `src/app/author/(workspace)/layout.tsx` is the page guard, but Next.js does not re-run a layout when the visitor moves between pages that share it. Each page the shell adds should call `requireAuthorPage()` (or read its data through `requireAuthor()`) itself. → M24

- **FU-21** (from M12 FU-13 / M20) New author roles go through the conventions' `customRoleSchema` when role creation is added. M20 has no role-creating operation, so this part of FU-13 moves here. → M24 (or whichever milestone first adds custom roles)

- **FU-14** (from M12, PR #18) The person editor's name-part fields, honorific and imagery choices and lifespan names come from `src/shared/conventions` (W14); don't hard-code them in the UI. → M24

## M25

- **FU-15** (from M10) The date rule's stored `original` has no intercalation-uncertain flag or day tolerance; add them when the editor offers the flag (calendar `normalizeDate` already supports them). → M25

## M27

- **FU-16** (from M26c) The renderer (`src/shared/editor/render.ts`) emits blocks without a direction and leaves Arabic typed as literal text un-isolated. Plan 7.9 "Mixed directions" (each block sets its direction from its content; Arabic phrases inside English text are isolated) is M27 scope: add it to the renderer so preview and public pages match, and update the v1 golden in `render.test.ts` in the same PR. → M27

## M31

- **FU-19** (from M20) Featured comparisons are not edited through the workspace edit service yet; add their operations there (same one-transaction function). → M31

## M33

- **FU-33** (from M32) The cross-section response schema is M33's: compose `eventSummarySchema`, `participationSummarySchema` and `endpointRefSchema` from `src/shared/model/public-api.ts`, keep the release as the positive-integer `releaseNumberSchema`, and add the route with `publicRoute` (`cache: 'releaseKeyed'`) and `pinnedRelease`. `createQueries` over the stored graphs (`src/server/public/stored-graph.ts`) is built with an empty compile input, so `membership`, `status`, and ages need the real events, entities, and roles passed to it (read them for the release through `PublicContentRepo`). → M33
- **FU-27** (from M18, PR #29) Office, residence, and era in the cross-section come from `membership` (`createQueries`) over tenures, residences, and periods; date cursors are `instant` and `span` (a span is half-open, so pass a day or year window as `[from, to)`). → M33

## M36

- **FU-2** (from M34, PR #16) The reading screen's "Aa" button (W2) and the weave's view options (M5) reuse `DisplaySettingsButton`; don't build a second panel. → M36, M38
- **FU-37** (from M35) The home page and "Continue reading" link to `hrefs.lifeReading(release, lifeId, eventId?)` = `/r/{n}/lives/{id}/read[/{eventId}]` (`src/shared/model/hrefs.ts`), which 404s until this page exists. On each event the reader opens, call `saveProgress` (position is 1-based in the life's reading order, `target` the event id, `release` the number, `title` the event's title) and `markRead` from `src/client/reader/reader-cookie.ts`, and show read marks from `readMarks`/`isRead`; don't write a second cookie writer. "x of N" on the home page counts the events the life takes part in (`HomeLife.events`, `ContinueIndex.lives[id].total`), so use the same count for N, or change `getHome` to the contents count in the same PR. If the saved event is no longer in the life in the newer release, open the life at its start. → M36

## M38

- **FU-38** (from M35) Featured weaves link to `hrefs.comparison(release, { entities, mode })` = `/r/{n}/weave?entities=a,b&mode=lanes` (`src/shared/model/hrefs.ts`), which 404s until the weave page exists. The link does not carry the featured comparison's stored `view_window` or `display_calendars` (`getHome` does not read them); if the weave should open at the stored window, add `from`/`to` to the state there (the window is `[from, to)` in the query) and read `view_window` in `PublicContentRepo.featuredComparisons`. Keep the param names of `comparisonQuerySchema`. → M38

## M43

- **FU-34** (from M32) The search response schema (lives, events, places, and paths, each with a next step) is not in `src/shared/model/public-api.ts` yet; add it there and the route with `publicRoute` and `pinnedRelease` (`src/server/public/deps.ts`). → M43

## M45

- **FU-39** (from M35) The home page lists reading paths with `hrefs.path(release, id, itemId?)` = `/r/{n}/paths/{id}[/read/{itemId}]` (`src/shared/model/hrefs.ts`), which 404s until the path page exists. A path's saved place is `saveProgress({ scope: 'path', id: pathId, target: itemId, … })`, keyed by the step's `item_id` so reordering never breaks it, and "x of N" counts the path's items. → M45
- **FU-35** (from M32) The reading-path response schema and route (`/api/r/{release}/paths/{id}`) are not built; `PublicContentRepo.pathsOfPerspective` already reads a life's own path for `contents?order=telling`. Add the path schema to `src/shared/model/public-api.ts` beside the others. → M45

## M46

- **FU-36** (from M32) Rich text links an asset to `/r/{release}/assets/{id}` (`src/shared/model/hrefs.ts`) and no route serves it yet; add the asset route, release-keyed. → M46
- **FU-20** (from M20) Attaching and detaching event assets goes through the workspace edit service; until then a new event revision only copies the previous revision's assets forward. → M46

## Any

- **FU-32** (from M23) `checkWorkspace` (and so every edit's response) runs without the publish limits (`maxGroupPoints`, `maxRuntimeMs`). A very large group runs long inside the request, and a limit would surface as a 500 after the edit was saved. Apply `publishLimits` to the check and answer a reached limit as a check result, not an error. → the milestone that first measures real workspace sizes
- **FU-17** (from M26a, PR #19) The model's field schemas (`storyFieldSchema` and friends, used by `content.ts` for version rows) accept only the current `RICH_TEXT_SCHEMA_VERSION`. The milestone that bumps it to 2 makes reads of stored rows accept every registered version (`parseRichTextField`) and adds a v2 entry to `RICH_TEXT_DOC_SCHEMAS` beside v1. → first milestone that adds a rich-text node type
- **FU-3** (from M34, PR #16) The shell links to `/lives`, `/weaves`, `/how-dates-work`, `/search` and `/sources-and-method` (`src/client/components/public-routes.ts`), which 404 until their milestones add the pages. Change a path only in that file. → M36, M43, M48
- **FU-10** (from M9, PR #14) `src/shared/calendar` exports `AxisWindow`, the ADR 0003 bound object, and `src/shared/model/bounds.ts` (M8) declares its own. Make the model's bound type check against `AxisWindow` (model may import calendar) so the two can't drift. → next change to either module
