# M42 — Person page and undated events (W7, M9, W9, M11)

[← M41](m41-weave-event-pane.md) · [All milestones](README.md) · [M43 →](m43-list-view-search.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 4 | M32, M34 |

**Summary:** Person pages and undated events as branching order (W7, M9, W9, M11).

Builds the web (W) and mobile (M) boards named in the title from [`docs/design`](../design/README.md). Superseded v1 boards are not built.

**Scope:** a person's page with name parts in every form, summary, life at a glance (birth and death windows, chapters, offices held), "shared most with", and where to begin; undated events drawn as a branching order with "date unknown", never as dates.

**Unit tests:** life-at-a-glance text for exact, uncertain, and ongoing lifespans; `A before B`, `A before C` gives two branches; equal rank never reads as simultaneous.

**Acceptance criteria**
- [ ] Flow 7 from the designs works on web and mobile.
