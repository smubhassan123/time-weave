# M31 — Reading path editor (W15)

[← M30](m30-import.md) · [All milestones](README.md) · [M32 →](m32-public-read-api.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author | 3 | M27 |

**Summary:** Reading-path editor with order, notes, and perspective per path and per step (W15).

The author screens follow the designs marked "Build" in [`docs/design`](../design/README.md): W13, W14, W6t and M8t, and W15. W6 and M8 are reference only.

**Scope:** order events and lifespan endpoints, write notes in the rich-text editor (path-note tool set), and choose the perspective (whose eyes) for the whole path and per step; readiness like other items (§2.7). Also a small editor for featured comparisons (title, summary, ordered lives, mode, optional window, display calendars, readiness; [ADR 0002](../adr/0002-database-schema.md#featured-comparisons)), which M35 shows on the home page.

**Pages:** `/author/paths` lists the reading paths and the featured comparisons, each with its "New" button; `/author/paths/new` and `/author/paths/{id}` edit a path; `/author/featured/new` and `/author/featured/{id}` edit a comparison. A step is a whole event or one end of an entity's lifespan event (its birth or death); the dates beside the steps and the "earlier in time" note come from `GET /author/path-timing` (the windows the rules solve the next release to) and are shown only when a step surely ends before the step above it starts. Reordering rewrites positions 0 to n-1 and keeps every step's id.

**Import:** reading paths and featured comparisons are imported from JSON files ([`docs/import-format.md`](../import-format.md)).

**Unit tests:** reordering keeps stable ids; a per-step perspective overrides the path perspective; path order adds no timing rules.

**Acceptance criteria**
- [ ] The author can build and publish "The road to Badr".
