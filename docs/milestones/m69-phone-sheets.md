# M69 — Phone sheets and no clipped text

[← M68](m68-reader-details.md) · [All milestones](README.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M61, M64, M66 |

**Summary:** On a phone every overlay of the reader is one bottom sheet that slides up, has a drag handle, closes with a swipe down, scrolls inside itself and never scrolls the page behind it; and no reader text is cut off.

From the mobile pass over the reader screens (Mubashir, 2026-12-08): "Mobile UI should not have dialog boxes, it should feel like a mobile app and could have sliding pop ups from bottom". His screenshot (the event sheet over the weave on an Android phone) shows the story cut off mid-line, the "Revealed in this event" card clipped, the weave scrolling behind the sheet, and "‹ Beginning …" / "The Mecca…" as the step buttons.

**What the audit found** (every reader route at 390×844, sample data, 2026-12-08)
1. **Weave event sheet** (`weave-pane`): the body is `overflow: hidden` and the story's last block is cut at `9em`, so text ends mid-line and the sections after it ("Revealed in this event", passages) are clipped with no way to scroll to them. The step buttons are 30% wide with one-line ellipsis titles. The handle is drawn but does nothing; the page behind is not locked.
2. **Weave View menu** (`view-menu`): a dropdown card under the toolbar; the "Jump to" row runs off the right edge ("Jum…").
3. **Reading ⋯ menu** (`reading-chrome`, phone): a `<details>` dropdown card; scrolling while it is open scrolls the page.
4. **Reading Contents** (phone): a sheet without a handle or swipe; scrolling it scrolls the page behind once the list ends.
5. **Display settings, Share, Life switcher** (`DialogShell`): already sheets on a phone, but no handle, no swipe, and the page behind scrolls (scroll chaining).
6. **Undated page and Everyone in this event** (`/lives/{id}/undated`, `/events/{id}/people`): pages drawn as a card with "Close" over the page, which reads as a dialog box on a phone.
7. **Clipped single lines:** the weave's docked card title ("The Battle of Badr and the g…"), the zoom name ("About 16 months in view"), the step buttons above; the "labels are left out" note sits under the zoom buttons.
8. **Reading path** (`/r/{n}/paths/{id}`): still the web bar on a phone (‹ 1 of 2 › Contents · Aa · Share in two rows, site header and tab bar), not the phone reading chrome (FU-221).

**Scope**
- **One `Sheet` component** (client, `src/client/components/sheet.tsx`), the only overlay of the public pages. Built on `<dialog>` with `showModal()` (focus, Escape, inert page). On a phone (< 720px) it is a bottom sheet: slides up (no animation under reduced motion), a drag handle, swipe down on the handle or header, or on the body when it is scrolled to the top, closes it past a threshold and springs back below it; a tap on the dimmed page closes it; height up to `100dvh − 48px`, the body scrolls inside with `overscroll-behavior: contain`, an optional footer stays at the bottom, safe-area padding. From 720px it is the existing centred card. While any sheet is open the page behind cannot scroll (one shared scroll lock, counted, restored on close). `DialogShell` becomes this component or a thin use of it — one implementation, not two.
- **Move every phone overlay onto it:** the weave event sheet, the weave View menu, the reading ⋯ menu (as a list of actions), the reading Contents, Display settings, Share, the life switcher. The web pane beside the weave, the web View dropdown and the web contents rail are unchanged.
- **The weave event sheet reads whole:** no clipping; the plate, story and every section scroll inside the sheet; the handle and close stay at the top. Footer: round ‹ and › buttons (44px, accessible names "Earlier: {title}" / "Later: {title}") either side of "Read in full", so no title is cut.
- **Page sheets become pages on a phone:** the undated page and Everyone in this event drop the card and "Close" below 720px and get a top bar with ‹ back (to where Close went) and the title; the web keeps the card.
- **No cut-off text:** below 720px no reader text that carries meaning ends in an ellipsis or is cut by `overflow: hidden`: the docked card title wraps (two lines, then the card grows), the zoom name wraps or uses its short form, the View menu's Jump row stacks; the "labels left out" note sits clear of the zoom buttons. Labels drawn on the weave canvas itself may still shorten (tapping them opens the event whole).
- **Reading path on a phone** uses the phone reading chrome (`ReadingChrome` compact top bar, slider, ‹ Contents › bottom bar) like a life (closes FU-221).

**Decisions:** One overlay component and one scroll lock, reused everywhere (AGENTS.md §3). No new dependency: the swipe is touch events (a browser takes a touch that starts a scroll away from pointer events, so the body's swipe could not work with them) and a CSS transform. The close threshold is a pure function (distance > 25% of the sheet's height, or a flick faster than 0.5 px/ms that went at least 24px) so it can be unit tested. The weave canvas labels are out of scope for the no-ellipsis rule, since the canvas places them by room (M65).

**Unit tests:** the swipe decision (distance and velocity → close or spring back); the scroll lock counts nested sheets and restores the page's own overflow; `Sheet` renders handle, title, body and footer, and Escape/scrim/handle close it; the weave sheet's step buttons carry the event titles as names and the body has no clip class; a CSS scan (like `src/app/spacing.test.ts`) fails on `text-overflow: ellipsis` or `line-clamp` in public reader CSS outside an allowlist (canvas labels, the search field).

**Acceptance criteria**
- [ ] On a 390×844 phone, opening an event from the weave shows its whole story and every section by scrolling the sheet; the weave behind does not move.
- [ ] Every phone overlay listed above has a handle and closes with a swipe down; none is a centred box.
- [ ] Scrolling inside any open sheet never scrolls the page behind it.
- [ ] No reader text on a phone ends in "…" except labels on the weave canvas.
- [ ] A reading path on a phone has the same bars as reading a life.

**Decisions made in the build:** the reading Contents is a `Sheet` below 900px (a bottom sheet on a phone, the centred card from 720px), and the rail from 900px, as the rail was only ever a sheet below 900px. A reading path keeps the site header on the web (its web bar has no way home) and loses it, and the tab bar, on a phone only. The scroll lock is counted in `data-` attributes on `<html>`, so it needs no module state. The zoom name stays words for a screen reader only on a phone, as it was.
