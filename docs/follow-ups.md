# Open follow-ups

Open items only, grouped by the milestone that should do them. Format and rules: `.claude/skills/build-feature-milestone/SKILL.md` ("Follow-ups file").

## M13


## M28

- **FU-47** (from M27) The participant narrative (`participation.narrative`, field `narrative`) can be mounted with `RichTextFieldEditor` (`field="account"`) and kept as a working copy (`PUT /author/working-copies` accepts `targetType: 'participation'`), but nothing loads a participation's working copy back yet: `loadBodyDraft` (`src/server/author/body-draft.ts`) reads entities and events only, and the event editor's data has no per-participation draft. Add the participation case and a `narrativeDraft` on each `authoredParticipation`. → M28

## M29

- **FU-38** (from M24) The Releases nav entry goes to `/author/release-history`, which 404s until the release-history page exists (`/author/releases` is the publish API route). → M29
- **FU-39** (from M24) The person editor has no "Archive or merge into…" button; the editor's aside (`entity-aside.tsx`) leaves it out until the workspace screen's archive and merge flow exists. → M29
- **FU-41** (from M24) The editor's aside shows the consistency check's findings but not each entity's resulting bounds (the window its lifespan rules solve to). Add it when the screen reads the solved bounds. → M29
- **FU-48** (from M27) The event picker (`#`, "Link an event") shows an event's kind and readiness but not its date range and placement (plan 7.9), which need the solved bounds; `eventLine` in `src/client/components/rich-text-editor/people.ts` is where they go. → M29
- **FU-49** (from M27) The attention list (W13) does not yet list the editor's quiet findings: plain names that look like mentions (`findPossibleMentions`, `src/shared/editor/mention-match.ts`, skips a name two people share), text with a literal honorific, and mentions of or links to draft items. → M29

## M31

- **FU-37** (from M24) The author nav (`src/client/author/author-routes.ts`) links to Reading paths and Sources, which 404 until their milestones add the pages (Events arrived in M25). Change a path only in that file. → M31 (Reading paths), the Sources editor's milestone
- **FU-19** (from M20) Featured comparisons are not edited through the workspace edit service yet; add their operations there (same one-transaction function). → M31


## M36

- **FU-2** (from M34, PR #16) The reading screen's "Aa" button (W2) and the weave's view options (M5) reuse `DisplaySettingsButton`; don't build a second panel. → M36, M38
- **FU-37** (from M35) The home page and "Continue reading" link to `hrefs.lifeReading(release, lifeId, eventId?)` = `/r/{n}/lives/{id}/read[/{eventId}]` (`src/shared/model/hrefs.ts`), which 404s until this page exists. On each event the reader opens, call `saveProgress` (position is 1-based in the life's reading order, `target` the event id, `release` the number, `title` the event's title) and `markRead` from `src/client/reader/reader-cookie.ts`, and show read marks from `readMarks`/`isRead`; don't write a second cookie writer. "x of N" on the home page counts the events the life takes part in (`HomeLife.events`, `ContinueIndex.lives[id].total`), so use the same count for N, or change `getHome` to the contents count in the same PR. If the saved event is no longer in the life in the newer release, open the life at its start. → M36

## M38

- **FU-38** (from M35) Featured weaves link to `hrefs.comparison(release, { entities, mode })` = `/r/{n}/weave?entities=a,b&mode=lanes` (`src/shared/model/hrefs.ts`), which 404s until the weave page exists. The link does not carry the featured comparison's stored `view_window` or `display_calendars` (`getHome` does not read them); if the weave should open at the stored window, add `from`/`to` to the state there (the window is `[from, to)` in the query) and read `view_window` in `PublicContentRepo.featuredComparisons`. Keep the param names of `comparisonQuerySchema`. → M38

## M39

- **FU-45** (from M25) Entry point to the event editor from the weave: when the author is signed in, a long-press or button on a thread near where the event belongs opens "New event" (`newEventRoute` in `src/client/author/author-routes.ts`), ideally with that person as a participant. → M39

## M43

- **FU-34** (from M32) The search response schema (lives, events, places, and paths, each with a next step) is not in `src/shared/model/public-api.ts` yet; add it there and the route with `publicRoute` and `pinnedRelease` (`src/server/public/deps.ts`). → M43

## M45

- **FU-39** (from M35) The home page lists reading paths with `hrefs.path(release, id, itemId?)` = `/r/{n}/paths/{id}[/read/{itemId}]` (`src/shared/model/hrefs.ts`), which 404s until the path page exists. A path's saved place is `saveProgress({ scope: 'path', id: pathId, target: itemId, … })`, keyed by the step's `item_id` so reordering never breaks it, and "x of N" counts the path's items. → M45
- **FU-35** (from M32) The reading-path response schema and route (`/api/r/{release}/paths/{id}`) are not built; `PublicContentRepo.pathsOfPerspective` already reads a life's own path for `contents?order=telling`. Add the path schema to `src/shared/model/public-api.ts` beside the others. → M45

## M46

- **FU-36** (from M32) Rich text links an asset to `/r/{release}/assets/{id}` (`src/shared/model/hrefs.ts`) and no route serves it yet; add the asset route, release-keyed. → M46
- **FU-50** (from M27) The story editor keeps an image or video block it loads and shows it read-only, with no way to insert one; it counts them in the status line. The Media menu, drag and paste of images, the drawing tool, YouTube links, and the media list are M46's. The editor's preview (`previewContext` in `src/client/components/rich-text-editor/text-summary.ts`) gives every image an empty `data:,` source; give it the asset's real URL when assets can be read from the workspace. → M46
- **FU-20** (from M20) Attaching and detaching event assets goes through the workspace edit service; until then a new event revision only copies the previous revision's assets forward. → M46

## Any

- **FU-51** (from M27) A new event or entity has no working copy until its first save: the server's copy is keyed by the record's id and revision, and the record does not exist yet, so a story typed before the first save is lost if the tab closes. The status line says it is kept once the record is saved. A browser-only copy would cover it. → whichever milestone next touches the editor's autosave
- **FU-52** (from M27) A working copy written after the version it belongs to (the editor's last write races a save on leave) stays in `rich_text_working_copies`; `loadBodyDraft` ignores it because its `baseRevision` is old, but nothing deletes it. Remove copies whose base revision is behind the record's. → the milestone that cleans up workspace data
- **FU-21** (from M12 FU-13 / M20, moved by M25) New author roles go through the conventions' `customRoleSchema` when role creation is added. M25 uses vocabulary roles plus the participation's free-text `roleLabel`, so it creates none. → whichever milestone first adds custom roles
- **FU-46** (from M25) The event editor's place picker lists existing places only; there is no way to create a place from the author screens yet. → the Places editor's milestone
- **FU-42** (from M24) Renaming an entity does not rename its lifespan event ("Life of X"); the title is set at creation only. Decide whether a rename should also save the lifespan event. → the milestone that edits lifespan events
- **FU-43** (from M24) Nothing stops new code calling `fetch` directly instead of `apiFetch` (`src/client/api/api-fetch.ts`). Add a lint rule when a second caller appears. → next change to the browser API utility

- **FU-32** (from M23) `checkWorkspace` (and so every edit's response) runs without the publish limits (`maxGroupPoints`, `maxRuntimeMs`). A very large group runs long inside the request, and a limit would surface as a 500 after the edit was saved. Apply `publishLimits` to the check and answer a reached limit as a check result, not an error. → the milestone that first measures real workspace sizes
- **FU-17** (from M26a, PR #19) The model's field schemas (`storyFieldSchema` and friends, used by `content.ts` for version rows) accept only the current `RICH_TEXT_SCHEMA_VERSION`. The milestone that bumps it to 2 makes reads of stored rows accept every registered version (`parseRichTextField`) and adds a v2 entry to `RICH_TEXT_DOC_SCHEMAS` beside v1. → first milestone that adds a rich-text node type
- **FU-3** (from M34, PR #16) The shell links to `/lives`, `/weaves`, `/how-dates-work`, `/search` and `/sources-and-method` (`src/client/components/public-routes.ts`), which 404 until their milestones add the pages. Change a path only in that file. → M36, M43, M48
- **FU-10** (from M9, PR #14) `src/shared/calendar` exports `AxisWindow`, the ADR 0003 bound object, and `src/shared/model/bounds.ts` (M8) declares its own. Make the model's bound type check against `AxisWindow` (model may import calendar) so the two can't drift. → next change to either module
