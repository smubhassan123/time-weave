# Open follow-ups

Open items only, grouped by the milestone that should do them. Format and rules: `.claude/skills/build-feature-milestone/SKILL.md` ("Follow-ups file").

## M13


## M31

- **FU-37** (from M24) The author nav (`src/client/author/author-routes.ts`) links to Reading paths and Sources, which 404 until their milestones add the pages (Events arrived in M25). Change a path only in that file. → M31 (Reading paths), the Sources editor's milestone
- **FU-19** (from M20) Featured comparisons are not edited through the workspace edit service yet; add their operations there (same one-transaction function). → M31


## M40

- **FU-87** (from M44) The reading line has no place in the share link yet. A share link is the page's address (`shareLink`, `src/shared/model/share-link.ts`), so it carries whatever the weave writes there: add the line's parameter to `weaveQuerySchema` (`src/shared/model/public-api.ts`) and `hrefs.comparison`, write it in the weave's `history.replaceState` (`weave-view.tsx`), and add "The reading line at {when}" as one more line of `weaveSummary` (`src/client/components/weave/share-summary.ts`, W12). Put the parameter in the round-trip property test (`share-link.test.ts`). → M40
- **FU-84** (from M41) The weave's event pane (`weave-pane.tsx`) does not say, for a life in the weave that is not in the open event, where that life was then (W4/M6: "Khadījah had died about 5 to 6 years before"). The cross-section has the words; add a row per absent life when the life-at-a-moment panel is built. → M40

## M43

- **FU-73** (from M39) The weave has no "Jump to…" input; the keyboard moves between marks (`focus-order.ts`) and the scroller scrolls, but a reader cannot type a date or an event name to go there. → M43
- **FU-34** (from M32) The search response schema (lives, events, places, and paths, each with a next step) is not in `src/shared/model/public-api.ts` yet; add it there and the route with `publicRoute` and `pinnedRelease` (`src/server/public/deps.ts`). → M43

## M45

- **FU-90** (from M44) The reading-path page (`/r/{n}/paths/{id}`) must start with `openLink` (`src/app/(public)/r/[release]/open-link.ts`) like every other page of an edition, so a retired edition falls back to the latest with its notice. The sources and assets pages (M48, M46) do the same when they are built. → M45
- **FU-39** (from M35) The home page lists reading paths with `hrefs.path(release, id, itemId?)` = `/r/{n}/paths/{id}[/read/{itemId}]` (`src/shared/model/hrefs.ts`), which 404s until the path page exists. A path's saved place is `saveProgress({ scope: 'path', id: pathId, target: itemId, … })`, keyed by the step's `item_id` so reordering never breaks it, and "x of N" counts the path's items. → M45
- **FU-35** (from M32) The reading-path response schema and route (`/api/r/{release}/paths/{id}`) are not built; `PublicContentRepo.pathsOfPerspective` already reads a life's own path for `contents?order=telling`. Add the path schema to `src/shared/model/public-api.ts` beside the others. → M45

## M46

- **FU-36** (from M32) Rich text links an asset to `/r/{release}/assets/{id}` (`src/shared/model/hrefs.ts`) and no route serves it yet; add the asset route, release-keyed, and with it image widths: the renderer's `srcset` has one `1x` entry and no `sizes` (`contextOf` in `src/server/public/rich-text.ts`), so readers get the same image at every size until then. → M46
- **FU-69** (from M27) The story editor keeps an image or video block it loads and shows it read-only, with no way to insert one; it counts them in the status line. The Media menu, drag and paste of images, the drawing tool, YouTube links, and the media list are M46's. The editor's preview (`previewContext` in `src/client/components/rich-text-editor/text-summary.ts`) gives every image an empty `data:,` source; give it the asset's real URL when assets can be read from the workspace. → M46
- **FU-78** (from M28) "The look of its page" offers the plain, patterned, and earth looks (`pageLooks`, `src/shared/conventions/page-looks.ts`) but not the board's fourth, "from an image" (one of the event's own images, under a darkening layer so the title reads), which needs the event's attachments. Add it to `lookOptions` (`src/client/author/event-form.ts`) and the conventions when images can be stored, and bump `CONVENTIONS_VERSION`. → M46
- **FU-83** (from M28) The event editor numbers "The look of its page" 6 and "Sources" 7, as W6t does; section 5, "Media and drawings", is M46's, and the numbers leave a gap until it arrives (`sections` in `src/shared/strings/en.ts`). → M46
- **FU-20** (from M20) Attaching and detaching event assets goes through the workspace edit service; until then a new event revision only copies the previous revision's assets forward. → M46

## M47

- **FU-76** (from M39) `getSharedMost` (`src/server/public/shared-most.ts`) reads the participations of every released life to rank the lives sharing events with one, once per release (the compare page caches it). There is no read of participations by event for many events at once (`participants` pages one event), so a large release makes the first "Compare with…" slow. Add a by-event read and count from the life's own events only. → M47

## M48

- **FU-91** (from M44) Pages of a retired edition fall back to the latest one with a notice, but the read API (`/api/r/{n}/…`) still answers 404 for it. Pruning (M48) makes this happen: check that no page or client of the app calls the API for a release other than its own, or give the API the same fallback. → M48

## P1

- **FU-92** (from M44) "Download the data behind this view" (CSV and JSON, W12, M14) is left out of the share section (`src/client/components/share-section.tsx`) until exports exist. → P1

## Any

- **FU-67** (from M27) The event picker (`#`, "Link an event") shows an event's kind and readiness but not its date range and placement (plan 7.9); `eventLine` in `src/client/components/rich-text-editor/people.ts` is where they go. M29 added `GET /author/bounds` for one event, but the picker lists every event, so it needs a read of the bounds of many events at once and a way to pass them to the editor, which is not small. Add a many-events read beside `boundsFrom` (`src/server/author/bounds.ts`) when the picker takes it. → the next change to the rich-text pickers
- **FU-96** (from M29) The release list shows each release's day as the stored UTC date (`2026-11-28`), because dates are not formatted outside `src/shared/calendar`; the board shows "28 Nov 2026". Add a calendar function for an audit timestamp and use it in `ReleaseList` (`src/client/author/release-list.tsx`). → next change to the release list
- **FU-97** (from M29) "Changed since release N" lists entities, events, and reading paths, and says only whether each is new, changed, or left out (`changedSince`, `src/server/author/changes.ts`); the board also says what changed ("296 participations imported", "two items reordered"), and sources, places, and featured comparisons are not listed. Describe the change from the revision log when it holds it. → the milestone that edits reading paths (M31)
- **FU-98** (from M29) "Preview as" and the entity aside ask `GET /author/bounds`, which runs the whole plan (`planRelease`) for each call, and the overview runs it once more. A large workspace pays that on every open and every save. Cache the plan per check, or answer many events in one call. → the milestone that first measures real workspace sizes (with FU-32)
- **FU-99** (from M29) The dates and age in "Preview as" are those of the saved event: a participation or rule added in the form but not yet saved is not in them, and an event that is not saved has none. Say so beside them, or ask again after each save. → next change to the event editor's preview
- **FU-100** (from M29) An attention row about a place or a featured comparison has no link, because neither has an editor yet, and a row about a reading path or a source links to the list of its kind (`targetRoute`, `src/client/author/author-routes.ts`). Link each to its editor when the Places, Sources, and path editors exist. → M31 (Reading paths), the Sources editor's milestone, the Places editor's milestone
- **FU-101** (from M29) The attention list's quiet findings (plain names, typed honorifics, `[[Name]]` text) read only the text of ready items, as a release would hold it; a draft's text is not checked until it is ready. → the milestone that adds drafts' own checks, if the author asks for them

- **FU-93** (from M44) `openLink` reads the release and the pins of the ids of an address on every page view (two or three small uncached reads; the per-release caches of the loaders sit behind it). If timings show it, cache them per release the way `getPinnedWeave` does. → M47
- **FU-94** (from M44) A merged life or event is followed in the path, in the weave's `entities` and `cursor`, but not in the ids of `?as=` (event and reading pages), `?life=` (the event's people page) and `?event=` (Compare with…); they fall back to what the page does for an unknown id. → next change to those pages
- **FU-95** (from M44) A page opened from a link with `dates` or `ages` shows them for that view only, but they are `data-*` attributes on `<html>` (`readerInitScript`), so a client-side navigation to another page keeps them until the next full page load. Clear them on navigation if that surprises readers. → next change to the reader's settings
- **FU-88** (from M44) The share summary has no line for the open event: M41 writes `open` and `as` in the weave's address, so the share link already carries them, but `weaveSummary` (`src/client/components/weave/share-summary.ts`) does not add "{event} open, read as {name}" (W12). Add it, and put `open`/`as` in the round-trip property test (`share-link.test.ts`). A merged event or life named by `open` or `as` is not followed through `openLink` the way `cursor=event:` is (`src/app/(public)/r/[release]/weave/page.tsx`). → next change to the weave's share summary
- **FU-89** (from M44) On a phone the share summary is one sentence ("Opens with the same four lives, the line at Shawwāl 3 AH, and Uḥud read as ʿAlī.", M14); the share section lists the lines on every width. Once the lines for the reading line and the open event exist (FU-87, FU-88), word the sentence from them for narrow screens. → with FU-87 and FU-88
- **FU-85** (from M41) The weave's event pane lists the first six others and "N more in the full story"; it never pages the rest (`publicApi.participants` could). Add "Show more" if readers ask for the whole cast in the pane. → next change to `weave-pane.tsx`
- **FU-86** (from M41) A lane header's remove link (`removeHref` in `weave-view.tsx`) drops `open`/`as`, so removing a life closes the pane even when the open event is still in the weave. → next change to `weave-view.tsx`
- **FU-79** (from M28) The page look is saved and released with the event (`event_versions.look`) but no public page draws it: the reading and perspective pages look the same for every event. Draw the look in the event page (patterns geometric only, plan 7.9) and in the author's preview of it. → the next change to the public event page
- **FU-80** (from M28) A citation is a source and nothing more: `source_links` has no page or locator per citation, so the board's "al-Wāqidī, p. [page]" cannot be written; the cite control (`SourceCitations`, `src/client/author/source-citations-field.tsx`) lists sources only. A locator on a citation needs a column on `source_links`, a place in the edit operations (`sourceIds` today), and its words on the reading page. → the Sources editor's milestone
- **FU-81** (from M28) "+ Cite a book, article, video or page" can only cite a source that already exists; there is no author screen that makes a source, so the cite control says so when the workspace has none (`strings.author.citations.noSources`). Add "new source" to the control when the Sources editor exists (`save_source` is already an edit operation). → the Sources editor's milestone
- **FU-75** (from M39) In "Compare with…", the "and N more in this event" count is every participation of the event, not distinct lives, so a life with two parts counts twice. Count distinct lives in `PublicContentRepo.participants` when an event has many such parts. → next change to `participants`
- **FU-70** (from M27) A new event or entity has no working copy until its first save: the server's copy is keyed by the record's id and revision, and the record does not exist yet, so a story typed before the first save is lost if the tab closes. The status line says it is kept once the record is saved. A browser-only copy would cover it. → whichever milestone next touches the editor's autosave
- **FU-71** (from M27) A working copy written after the version it belongs to (the editor's last write races a save on leave) stays in `rich_text_working_copies`; `loadBodyDraft` ignores it because its `baseRevision` is old, but nothing deletes it. Remove copies whose base revision is behind the record's. → the milestone that cleans up workspace data
- **FU-21** (from M12 FU-13 / M20, moved by M25) New author roles go through the conventions' `customRoleSchema` when role creation is added. M25 uses vocabulary roles plus the participation's free-text `roleLabel`, so it creates none. → whichever milestone first adds custom roles
- **FU-46** (from M25) The event editor's place picker lists existing places only; there is no way to create a place from the author screens yet. → the Places editor's milestone
- **FU-48** (from M36) A citation marker in rich text links to `hrefs.source(release, id)` = `/r/{n}/sources/{id}`, a page no milestone builds, while the reading page lists the sources beside the text without anchors. Give each listed source an anchor and make the renderer's source links point at it, or build the page. → M48 (with `/sources-and-method`)
- **FU-49** (from M36) `getReadingEvent` (`src/server/public/reading.ts`) asks `getCrossSection` for the age of each event page, which reads every participation of the life, so the first view of each event of a large life is slow (later views are cached per release). If benchmarks show it, ask the engine's queries for the one age instead. → M47
- **FU-51** (from M36) Saved reading progress records the position in the order the reader is in, so after reading in the author's telling the home page's "x of N" shows a telling position over the time-order total. Save the time-order position (or the order) when this matters. → M45
- **FU-42** (from M24) Renaming an entity does not rename its lifespan event ("Life of X"); the title is set at creation only. Decide whether a rename should also save the lifespan event. → the milestone that edits lifespan events
- **FU-43** (from M24) Nothing stops new code calling `fetch` directly instead of `apiFetch` (`src/client/api/api-fetch.ts`). Add a lint rule when a second caller appears. → next change to the browser API utility

- **FU-32** (from M23) `checkWorkspace` (and so every edit's response) runs without the publish limits (`maxGroupPoints`, `maxRuntimeMs`). A very large group runs long inside the request, and a limit would surface as a 500 after the edit was saved. Apply `publishLimits` to the check and answer a reached limit as a check result, not an error. → the milestone that first measures real workspace sizes
- **FU-17** (from M26a, PR #19) The model's field schemas (`storyFieldSchema` and friends, used by `content.ts` for version rows) accept only the current `RICH_TEXT_SCHEMA_VERSION`. The milestone that bumps it to 2 makes reads of stored rows accept every registered version (`parseRichTextField`) and adds a v2 entry to `RICH_TEXT_DOC_SCHEMAS` beside v1. → first milestone that adds a rich-text node type
- **FU-3** (from M34, PR #16) The shell links to `/weaves`, `/how-dates-work`, `/search` and `/sources-and-method` (`src/client/components/public-routes.ts`), which 404 until their milestones add the pages. Change a path only in that file. → M43, M48
- **FU-10** (from M9, PR #14) `src/shared/calendar` exports `AxisWindow`, the ADR 0003 bound object, and `src/shared/model/bounds.ts` (M8) declares its own. Make the model's bound type check against `AxisWindow` (model may import calendar) so the two can't drift. → next change to either module
- **FU-77** (from M42) The person page ranks "shared the most with" from every participation in the release (`releasedLives` in `src/server/public/home.ts`, as the home page does), cached per release. When releases grow, read only the co-participants of the life's events with one repository query instead. → next change to `src/server/public/person.ts`
