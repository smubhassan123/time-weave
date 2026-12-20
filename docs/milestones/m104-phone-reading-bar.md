# M104 — Reader v2 on phones: a reading bar for next and previous

[← M103](m103-phone-more-tab.md) · [All milestones](README.md) · [M105 →](m105-in-this-life-phone.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M66, M77, M78, M80, M103 |

**Summary:** Mobile web review (Mubashir, 2026-12-20; findings in `/mnt/project-files/mobile-web-review/findings.md`, pictures in `img/`). Part of polishing the phone site before a React Native / Expo app, so prefer designs that map to native screens and keep pure logic in `src/shared` where it is cheap to do so. Item 5. Reading an event on a phone, the only way to the next event after a long story is a small "Next › title" link at the end, then the In this life card. After this milestone a reading bar at the bottom of the screen gives ‹ previous, the place in the life, and next › within thumb reach. It is also the shape of the app's reading screen.

**Scope**
- **Today.** Reader v2 (`/r/{n}/v2/lives/{id}/read/…`; `reader-v2-layout.tsx`, `reader-v2-article.tsx` with "‹ Previous / Next ›" at the end, `in-this-life.tsx` with its own ‹ 1 of 94 › arrows). On phones M80 kept the site header and the bottom tab bar. Reader v1 had a phone reading chrome (`reading-chrome.tsx`), which can be reused for its scroll-hide logic.
- **Placement (Mubashir, 2026-12-20): the reading bar replaces the tab bar on reading pages.** The tab bar is hidden there on phones; readers leave through the logo, the breadcrumb or Back (as in most reading apps, and as reader v1's phone chrome did). This reverses M80's choice to keep the tab bar on v2 phones.
- **The bar (under 720px):** fixed at the bottom with safe-area padding, about 56px: round ‹ button (44px, name "Earlier: {title}"), a centre button "In this life · 12 of 94" that opens the In this life card as a `Sheet` (the same component as the page's card), and a round › button ("Later: {title}"). Disabled ends are dimmed, not hidden.
- **Scroll behaviour:** the bar slides away while scrolling down through the story and comes back on any scroll up, at the end of the event, and when the page is short. No animation under reduced motion.
- The end-of-article Previous/Next links stay (they carry the titles). Aa and Share stay at the top.
- Web unchanged.

**Out of scope:** the In this life card's own layout (M105); reader v1.

**Unit tests**
- The bar renders with prev/next hrefs and names from the reading; disabled at the first and last events.
- The centre button opens a sheet holding the In this life card.
- The hide/show rule as a pure function (direction, distance, at end) with its cases.

**Acceptance criteria**
- [ ] On a 375px phone, after scrolling up a little anywhere in a long event, ‹ and › are on screen and go to the previous and next events.
- [ ] "In this life" opens the life's contents as a bottom sheet.
- [ ] The bar never covers the last lines of the story or the footer.

**Decisions made in the build:** `isReaderV2Route` (`public-routes.ts`) matches a life read in reader v2 in a release and in the author's preview (`/author/preview/v2/lives/…`), as `isReadingRoute` does for v1; `isReadingRoute` stays false for v2, so the site header stays and only the tab bar is left out (`PublicShell`). The room below the page is `--reading-bar` (56px, `globals.css`) plus the safe area, set through the shell's existing `--screen-bottom`. The hide/show rule is `barHiddenAfterScroll` in `src/shared/helpers` and the hook is `useBarHidden` in `src/client/reader`: the bar is shown within 160px of the end of the page (which includes a page too short to scroll), a movement under 4px keeps it as it was, and otherwise a scroll down hides it and any scroll up shows it. It is also shown while the keyboard is on it. The sheet mounts the card only while open, so it opens with the event being read in view; the earlier and later names reuse the weave pane's "Earlier: {title}" strings. Reader v1's phone chrome has no scroll-hide logic to reuse.
