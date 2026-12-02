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
