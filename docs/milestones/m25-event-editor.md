# M25 — Event editor: what, when, and who (W6t sections 1–3)

[← M24](m24-author-shell-person-editor.md) · [All milestones](README.md) · [M26 →](m26-rich-text-foundation.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author | 3 | M24, M9–M11 |

**Summary:** Event editor: what happened, "is this already here?", dates and rules with "Means: …" lines, participants (W6t).

The author screens follow the designs marked "Build" in [`docs/design`](../design/README.md): W13, W14, W6t and M8t, and W15. W6 and M8 are reference only.

**Scope**
- **What happened:** title, Arabic title, kind (a moment or lasted a while), "show it as" (event, period, phase, tenure, residence), place.
- **"Is this already here?":** similar events shown first, with "Open that event" or "It's a different event", so shared events stay one event.
- **When:** date entry in AH or CE at day, month, or year precision, "between" windows, duration ranges, and order rules (after, before, same time, at or before, meets, inside) through the calendar module, each with a plain-language "Means: …" line. "+ Add a timing rule" covers dates, order, gaps, durations, and ages.
- **Who was there:** participants with roles and the implied-rules toggle.
- Entry points: "New event", and on the weave (when the author is signed in) a long-press or button on a thread near where the event belongs.

**Unit tests:** payload mapping for every rule kind; "Means: …" text for every rule kind, including the Hijri two-day allowance; the "N years after" control requires a form and calendar; similar-event matching.

**Acceptance criteria**
- [ ] Every M8 rule kind can be created, replaced, and removed from the UI.
