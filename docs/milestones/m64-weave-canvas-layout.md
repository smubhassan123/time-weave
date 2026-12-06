# M64 — Weave canvas: full-screen layout (W3, M5)

[← M63](m63-weaves-playground.md) · [All milestones](README.md) · [M65 →](m65-weave-readability.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M39, M40, M41 |

**Summary:** The canvas fills the window under one toolbar, as the designs show, on laptops and phones.

From the reader-screen review (item 4, Mubashir, 2026-12-06). Today the canvas is about 440 px wide inside the page, under the site header and two rows of controls; on a phone the controls fill the first screen.

**Scope**
- A full-height layout for `/r/{n}/weave` with no site header or footer: one toolbar with the menu mark, life chips, "+ Add a life", Jump, Weave/List and Share (W3). The reading-line panel and event pane stay on the right.
- Zoom (− slider + and "About N years in view") and "Shared moments only" float at the bottom left of the canvas. Lanes/Merged, Revelation and Hadith move into a "View" menu in the toolbar.
- Phones (M5): back, title, Weave/List and Share on top, chips scrolling sideways under it, the canvas filling the rest, zoom buttons on the right edge, and a docked "On the line" card with ‹ ›. The app tab bar stays.
- List view keeps the same toolbar.

**Decisions:** `PublicShell` (a client component) reads the path and leaves out the site header and footer, and the shell's width limit and padding, on `/r/{n}/weave` only (`isFullScreenRoute`); the skip link and the tab bar stay. The page's `h1` stays as the toolbar's title: hidden on the web, the visible title on a phone. Display settings moved from the page's top row into the View menu, which on a phone also holds Jump. Share sits in the toolbar and is the same dialog as before. The reading-line panel is left out on a phone, where the docked card stands in for it. The notes of what a zoom leaves out and the legend of the marks sat in the page under the window-high screen; M65 moved them into the canvas (a floating note) and the View menu (the legend). The canvas fills its height with CSS; the zoom scale and `WINDOW_HEIGHT` are unchanged.

**Unit tests:** the View menu toggles map to the same URL params; the layout hides the shell on the weave route only.

**Acceptance criteria**
- [ ] At 1280×800 the canvas is at least 800 px wide and starts under one toolbar row.
- [ ] At 375×812 the canvas starts within the first 140 px.
