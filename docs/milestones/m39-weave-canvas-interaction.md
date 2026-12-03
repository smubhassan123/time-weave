# M39 — Weave canvas: moving, zooming, and weaving in (W3, W4b, M5, M5b, M4)

[← M38](m38-weave-canvas-marks.md) · [All milestones](README.md) · [M40 →](m40-reading-line.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 4 | M38 |

**Summary:** Scrolling, zooming, previews, filters, and weaving lives in (W3, W4b, M5, M5b, M4).

Builds the web (W) and mobile (M) boards named in the title from [`docs/design`](../design/README.md). Superseded v1 boards are not built.

**Scope:** scrolling by wheel, trackpad, keys, scrollbar, or thumb; continuous zoom with labels and Hijri month ticks when zoomed in (W4b, M5b); hover and keyboard-focus previews on web and the docked focus card on mobile; "spread them out"; a shared-only filter; "Compare with…" from an event or "shared the most" (M4); the weave opens scrolled to the event being read; clicking a name returns to reading that life. Every action has a visible button.

**Unit tests:** zoom levels pick the right tick granularity; scroll position maps to time without float drift; "shared the most" ranking; focus order for keyboard users.

**Acceptance criteria**
- [ ] Flow 2 and flow 3 from the designs work on web and mobile.

**Contract as built**
- **Weave URL** (`/r/{n}/weave`): `entities`, `mode` (`lanes` or `merged`), `from` and `to` (the window the view first shows; they scroll the canvas, they do not filter what is drawn), `zoom` (a level, 0 to `ZOOM_MAX` = 100), `cursor=event:{id}` (the weave opens scrolled to that event), and `shared=1` (shared moments only). The page reads the whole selection once, as lanes; mode, zoom and filter are drawn in the browser, and the address follows the view with `history.replaceState`.
- **Scale**: a zoom level is a whole number of seconds to a pixel (`secondsPerPixel`), from a fixed origin at the axis zero, so no selection moves an event. Scroll position and time convert exactly (`atPx` and `toPx`).
- **Compare with…** is the public page `/r/{n}/compare?entities=…&event=…&zoom=…` (`hrefs.compare`), server-rendered from `getPinnedCompare`, with a client chooser. "Shared the most" is `getSharedMost`: distinct shared events, ranked by count, then name, then id.
- **Author entry point**: `GET /author/session` answers 200 to the author and 401 to anyone else. The weave asks it in the browser (`useIsAuthor`) and shows "New event" only on 200, so the public page never reads a cookie.
- **Out of this milestone**: the reading line (M40), the right pane (M41), sharing (M44), the list view, search and "Jump to…" (M43), person pages (M42).
