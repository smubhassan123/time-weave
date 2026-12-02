# M31 — Reading path editor (W15)

[← M30](m30-import.md) · [All milestones](README.md) · [M32 →](m32-public-read-api.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author | 3 | M27 |

**Summary:** Reading-path editor with order, notes, and perspective per path and per step (W15).

The author screens follow the designs marked "Build" in [`docs/design`](../design/README.md): W13, W14, W6t and M8t, and W15. W6 and M8 are reference only.

**Scope:** order events and lifespan endpoints, write notes in the rich-text editor (path-note tool set), and choose the perspective (whose eyes) for the whole path and per step; readiness like other items (§2.7). Also a small editor for featured comparisons (title, summary, ordered lives, mode, optional window, display calendars, readiness; [ADR 0002](../adr/0002-database-schema.md#featured-comparisons)), which M35 shows on the home page.

**Unit tests:** reordering keeps stable ids; a per-step perspective overrides the path perspective; path order adds no timing rules.

**Acceptance criteria**
- [ ] The author can build and publish "The road to Badr".
