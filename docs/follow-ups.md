# Open follow-ups

Open items only, grouped by the milestone that should do them. Format and rules: `.claude/skills/build-feature-milestone/SKILL.md` ("Follow-ups file").

## M13


## M29

- **FU-38** (from M24) The Releases nav entry goes to `/author/release-history`, which 404s until the release-history page exists (`/author/releases` is the publish API route). → M29
- **FU-39** (from M24) The person editor has no "Archive or merge into…" button; the editor's aside (`entity-aside.tsx`) leaves it out until the workspace screen's archive and merge flow exists. → M29
- **FU-41** (from M24) The editor's aside shows the consistency check's findings but not each entity's resulting bounds (the window its lifespan rules solve to). Add it when the screen reads the solved bounds. → M29
- **FU-67** (from M27) The event picker (`#`, "Link an event") shows an event's kind and readiness but not its date range and placement (plan 7.9), which need the solved bounds; `eventLine` in `src/client/components/rich-text-editor/people.ts` is where they go. → M29
- **FU-76** (from M28) "Preview as" (`PerspectivePreviewPanel`, `src/client/author/perspective-preview-panel.tsx`) draws the part, the story, and the others as the public page does, but not the event's dates or the person's age: those need the solved bounds, which the screen reads when the engine runs in the browser. Add them beside the title when the workspace has the bounds, using the same words as the reading page (`ReadingEvent.dates`, `age`). → M29
- **FU-68** (from M27) The attention list (W13) does not yet list the editor's quiet findings: plain names that look like mentions (`findPossibleMentions`, `src/shared/editor/mention-match.ts`, skips a name two people share), text with a literal honorific, and mentions of or links to draft items. → M29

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
- **FU-69** (from M27) The story editor keeps an image or video block it loads and shows it read-only, with no way to insert one; it counts them in the status line. The Media menu, drag and paste of images, the drawing tool, YouTube links, and the media list are M46's. The editor's preview (`previewContext` in `src/client/components/rich-text-editor/text-summary.ts`) gives every image an empty `data:,` source; give it the asset's real URL when assets can be read from the workspace. → M46
- **FU-72** (from M28) "The look of its page" offers the plain, patterned, and earth looks (`pageLooks`, `src/shared/conventions/page-looks.ts`) but not the board's fourth, "from an image" (one of the event's own images, under a darkening layer so the title reads), which needs the event's attachments. Add it to `lookOptions` (`src/client/author/event-form.ts`) and the conventions when images can be stored, and bump `CONVENTIONS_VERSION`. → M46
- **FU-77** (from M28) The event editor numbers "The look of its page" 6 and "Sources" 7, as W6t does; section 5, "Media and drawings", is M46's, and the numbers leave a gap until it arrives (`sections` in `src/shared/strings/en.ts`). → M46
- **FU-20** (from M20) Attaching and detaching event assets goes through the workspace edit service; until then a new event revision only copies the previous revision's assets forward. → M46

## Any

- **FU-73** (from M28) The page look is saved and released with the event (`event_versions.look`) but no public page draws it: the reading and perspective pages look the same for every event. Draw the look in the event page (patterns geometric only, plan 7.9) and in the author's preview of it. → the next change to the public event page
- **FU-74** (from M28) A citation is a source and nothing more: `source_links` has no page or locator per citation, so the board's "al-Wāqidī, p. [page]" cannot be written; the cite control (`SourceCitations`, `src/client/author/source-citations-field.tsx`) lists sources only. A locator on a citation needs a column on `source_links`, a place in the edit operations (`sourceIds` today), and its words on the reading page. → the Sources editor's milestone
- **FU-75** (from M28) "+ Cite a book, article, video or page" can only cite a source that already exists; there is no author screen that makes a source, so the cite control says so when the workspace has none (`strings.author.citations.noSources`). Add "new source" to the control when the Sources editor exists (`save_source` is already an edit operation). → the Sources editor's milestone
- **FU-70** (from M27) A new event or entity has no working copy until its first save: the server's copy is keyed by the record's id and revision, and the record does not exist yet, so a story typed before the first save is lost if the tab closes. The status line says it is kept once the record is saved. A browser-only copy would cover it. → whichever milestone next touches the editor's autosave
- **FU-71** (from M27) A working copy written after the version it belongs to (the editor's last write races a save on leave) stays in `rich_text_working_copies`; `loadBodyDraft` ignores it because its `baseRevision` is old, but nothing deletes it. Remove copies whose base revision is behind the record's. → the milestone that cleans up workspace data
- **FU-21** (from M12 FU-13 / M20, moved by M25) New author roles go through the conventions' `customRoleSchema` when role creation is added. M25 uses vocabulary roles plus the participation's free-text `roleLabel`, so it creates none. → whichever milestone first adds custom roles
- **FU-46** (from M25) The event editor's place picker lists existing places only; there is no way to create a place from the author screens yet. → the Places editor's milestone
- **FU-47** (from M36) The reading page words an event's Hijri dates by their years only ("1 AH", `labelDates` in `src/shared/calendar/labels.ts`) beside the CE words at day, month or year, because the calendar module has no Hijri wording for a window. Add one ("Rabīʿ I 1 AH", honest about the tolerance) and use it in `labelDates`. → next change to the calendar's labels
- **FU-48** (from M36) A citation marker in rich text links to `hrefs.source(release, id)` = `/r/{n}/sources/{id}`, a page no milestone builds, while the reading page lists the sources beside the text without anchors. Give each listed source an anchor and make the renderer's source links point at it, or build the page. → M48 (with `/sources-and-method`)
- **FU-49** (from M36) `getReadingEvent` (`src/server/public/reading.ts`) asks `getCrossSection` for the age of each event page, which reads every participation of the life, so the first view of each event of a large life is slow (later views are cached per release). If benchmarks show it, ask the engine's queries for the one age instead. → M47
- **FU-51** (from M36) Saved reading progress records the position in the order the reader is in, so after reading in the author's telling the home page's "x of N" shows a telling position over the time-order total. Save the time-order position (or the order) when this matters. → M45
- **FU-42** (from M24) Renaming an entity does not rename its lifespan event ("Life of X"); the title is set at creation only. Decide whether a rename should also save the lifespan event. → the milestone that edits lifespan events
- **FU-43** (from M24) Nothing stops new code calling `fetch` directly instead of `apiFetch` (`src/client/api/api-fetch.ts`). Add a lint rule when a second caller appears. → next change to the browser API utility

- **FU-32** (from M23) `checkWorkspace` (and so every edit's response) runs without the publish limits (`maxGroupPoints`, `maxRuntimeMs`). A very large group runs long inside the request, and a limit would surface as a 500 after the edit was saved. Apply `publishLimits` to the check and answer a reached limit as a check result, not an error. → the milestone that first measures real workspace sizes
- **FU-17** (from M26a, PR #19) The model's field schemas (`storyFieldSchema` and friends, used by `content.ts` for version rows) accept only the current `RICH_TEXT_SCHEMA_VERSION`. The milestone that bumps it to 2 makes reads of stored rows accept every registered version (`parseRichTextField`) and adds a v2 entry to `RICH_TEXT_DOC_SCHEMAS` beside v1. → first milestone that adds a rich-text node type
- **FU-3** (from M34, PR #16) The shell links to `/lives`, `/weaves`, `/how-dates-work`, `/search` and `/sources-and-method` (`src/client/components/public-routes.ts`), which 404 until their milestones add the pages. Change a path only in that file. → M42 (`/lives`), M43, M48
- **FU-10** (from M9, PR #14) `src/shared/calendar` exports `AxisWindow`, the ADR 0003 bound object, and `src/shared/model/bounds.ts` (M8) declares its own. Make the model's bound type check against `AxisWindow` (model may import calendar) so the two can't drift. → next change to either module
