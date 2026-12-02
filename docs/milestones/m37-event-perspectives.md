# M37 — Read an event from someone's side, and everyone in it (W8, M10, W2b, M2b)

[← M36](m36-read-one-life.md) · [All milestones](README.md) · [M38 →](m38-weave-canvas-marks.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 4 | M36 |

**Summary:** Reading an event as any participant, sub-events, the paged cast, and before/after (W8, M10, W2b, M2b).

Builds the web (W) and mobile (M) boards named in the title from [`docs/design`](../design/README.md). Superseded v1 boards are not built.

**Scope:** "Read as" switcher (any participant or Everyone; the date never changes), sub-events listed "within this event", the rest of the cast with roles and headlines loaded a page at a time, filter by part played, search within participants, "How we know", "Before or after?" comparisons with plain-language order answers, and "weave them in" from the list.

**Unit tests:** switching perspective never changes timing; paged participant loading; role filter counts; order answer text for before, after, same time, and unknown.

**Acceptance criteria**
- [ ] Flow 6 from the designs works on web and mobile.
