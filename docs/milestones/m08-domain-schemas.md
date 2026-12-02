# M8 — Domain types and API schemas

[← M7](m07-data-access-layer.md) · [All milestones](README.md) · [M9 →](m09-calendar-core.md)

| Module | Plan phase | Depends on |
|---|---|---|
| domain | 0 | M2 |

**Summary:** Validated shapes for entities, events, participations, every rule type, rich text, and API responses.

**Scope:** Zod schemas and types for entities (types, names, ongoing), events (kind, display class), participations, role properties (`exists_during | ends_in_event | begins_in_event | after_end | none`), sources, places, and reading paths (with a perspective per path and per step). Tiptap JSON schemas for stories and accounts. One payload schema per rule kind from §5.8, including age and "N calendar years after" with a required calendar and year-count form. Bounds, bound kinds, normalization state, and the public response shapes from §9.5.

**Unit tests:** each rule kind accepts a valid example and rejects missing endpoints and non-finite constants; an age rule without a calendar is rejected (§5.9); "strictly during" is rejected; month or year elapsed gaps are rejected (§5.8); "X after Y" normalizes to `Y.end < X.start`.

**Acceptance criteria**
- [ ] Every §5.8 row has a schema or an explicit rejection.
