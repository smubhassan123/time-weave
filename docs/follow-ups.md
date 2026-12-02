# Open follow-ups

Open items only, grouped by the milestone that should do them. Format and rules: `.claude/skills/build-feature-milestone/SKILL.md` ("Follow-ups file").

## M13


## M25

- **FU-21** (from M12 FU-13 / M20) New author roles go through the conventions' `customRoleSchema` when role creation is added. M20 has no role-creating operation, so this part of FU-13 moves here. → M25 (or whichever milestone first adds custom roles)
- **FU-33** (from M24) The author nav (`src/client/author/author-routes.ts`) links to Events, Reading paths and Sources, which 404 until their milestones add the pages. Change a path only in that file. → M25 (Events), M31 (Reading paths), the Sources editor's milestone
- **FU-36** (from M24) The person editor offers exact, between and before/after dates only; approximate and tolerance dates are not offered (`src/client/author/date-form.ts`). Offer them with FU-15. → M25
- **FU-15** (from M10) The date rule's stored `original` has no intercalation-uncertain flag or day tolerance; add them when the editor offers the flag (calendar `normalizeDate` already supports them). → M25

## M27

- **FU-16** (from M26c) The renderer (`src/shared/editor/render.ts`) emits blocks without a direction and leaves Arabic typed as literal text un-isolated. Plan 7.9 "Mixed directions" (each block sets its direction from its content; Arabic phrases inside English text are isolated) is M27 scope: add it to the renderer so preview and public pages match, and update the v1 golden in `render.test.ts` in the same PR. → M27

## M29

- **FU-34** (from M24) The Releases nav entry goes to `/author/release-history`, which 404s until the release-history page exists (`/author/releases` is the publish API route). → M29
- **FU-35** (from M24) The person editor has no "Archive or merge into…" button; the editor's aside (`entity-aside.tsx`) leaves it out until the workspace screen's archive and merge flow exists. → M29
- **FU-37** (from M24) The editor's aside shows the consistency check's findings but not each entity's resulting bounds (the window its lifespan rules solve to). Add it when the screen reads the solved bounds. → M29

## M31

- **FU-19** (from M20) Featured comparisons are not edited through the workspace edit service yet; add their operations there (same one-transaction function). → M31

## M33

- **FU-33** (from M32) The cross-section response schema is M33's: compose `eventSummarySchema`, `participationSummarySchema` and `endpointRefSchema` from `src/shared/model/public-api.ts`, keep the release as the positive-integer `releaseNumberSchema`, and add the route with `publicRoute` (`cache: 'releaseKeyed'`) and `pinnedRelease`. `createQueries` over the stored graphs (`src/server/public/stored-graph.ts`) is built with an empty compile input, so `membership`, `status`, and ages need the real events, entities, and roles passed to it (read them for the release through `PublicContentRepo`). → M33
- **FU-27** (from M18, PR #29) Office, residence, and era in the cross-section come from `membership` (`createQueries`) over tenures, residences, and periods; date cursors are `instant` and `span` (a span is half-open, so pass a day or year window as `[from, to)`). → M33

## M35

- **FU-1** (from M34, PR #16) Reading progress joins the one `tw_reader` cookie (`src/shared/model/reader-cookie.ts`, codec in `src/client/reader/reader-cookie.ts`). Bump `READER_COOKIE_VERSION` only if old settings may be dropped; otherwise add `progress` as an optional field so saved display settings survive. → M35

## M36

- **FU-2** (from M34, PR #16) The reading screen's "Aa" button (W2) and the weave's view options (M5) reuse `DisplaySettingsButton`; don't build a second panel. → M36, M38

## M43

- **FU-34** (from M32) The search response schema (lives, events, places, and paths, each with a next step) is not in `src/shared/model/public-api.ts` yet; add it there and the route with `publicRoute` and `pinnedRelease` (`src/server/public/deps.ts`). → M43

## M45

- **FU-35** (from M32) The reading-path response schema and route (`/api/r/{release}/paths/{id}`) are not built; `PublicContentRepo.pathsOfPerspective` already reads a life's own path for `contents?order=telling`. Add the path schema to `src/shared/model/public-api.ts` beside the others. → M45

## M46

- **FU-36** (from M32) Rich text links an asset to `/r/{release}/assets/{id}` (`src/server/public/hrefs.ts`) and no route serves it yet; add the asset route, release-keyed. → M46
- **FU-20** (from M20) Attaching and detaching event assets goes through the workspace edit service; until then a new event revision only copies the previous revision's assets forward. → M46

## Any

- **FU-38** (from M24) Renaming an entity does not rename its lifespan event ("Life of X"); the title is set at creation only. Decide whether a rename should also save the lifespan event. → the milestone that edits lifespan events
- **FU-39** (from M24) Nothing stops new code calling `fetch` directly instead of `apiFetch` (`src/client/api/api-fetch.ts`). Add a lint rule when a second caller appears. → next change to the browser API utility
- **FU-40** (from M24) `useApiAction` (`src/client/api/use-api-action.ts`) has no render test because Vitest runs in the node environment without jsdom. Cover it when a DOM test environment is added. → first milestone that adds one

- **FU-32** (from M23) `checkWorkspace` (and so every edit's response) runs without the publish limits (`maxGroupPoints`, `maxRuntimeMs`). A very large group runs long inside the request, and a limit would surface as a 500 after the edit was saved. Apply `publishLimits` to the check and answer a reached limit as a check result, not an error. → the milestone that first measures real workspace sizes
- **FU-17** (from M26a, PR #19) The model's field schemas (`storyFieldSchema` and friends, used by `content.ts` for version rows) accept only the current `RICH_TEXT_SCHEMA_VERSION`. The milestone that bumps it to 2 makes reads of stored rows accept every registered version (`parseRichTextField`) and adds a v2 entry to `RICH_TEXT_DOC_SCHEMAS` beside v1. → first milestone that adds a rich-text node type
- **FU-3** (from M34, PR #16) The shell links to `/lives`, `/weaves`, `/how-dates-work`, `/search` and `/sources-and-method` (`src/client/components/public-routes.ts`), which 404 until their milestones add the pages. Change a path only in that file. → M36, M43, M48
- **FU-10** (from M9, PR #14) `src/shared/calendar` exports `AxisWindow`, the ADR 0003 bound object, and `src/shared/model/bounds.ts` (M8) declares its own. Make the model's bound type check against `AxisWindow` (model may import calendar) so the two can't drift. → next change to either module
