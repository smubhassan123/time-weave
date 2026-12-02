# M6 — Migration: timing rules, releases, results, and assets

[← M5](m05-migration-authored-content.md) · [All milestones](README.md) · [M7 →](m07-data-access-layer.md)

| Module | Plan phase | Depends on |
|---|---|---|
| database | 2 | M5 |

**Summary:** Tables for timing rules, releases, the live-release pointer, solved results, operations, and assets.

**Scope**
- `timing_rules`, `timing_rule_versions` (kinds include age and elapsed calendar years, with `year_count_form`).
- `releases`, `release_items`, `site_state` (one row), `release_components`, `component_results`, `resolved_events` exactly as §6.5, `bound_explanations`.
- `operations` (publish status), `assets`, `event_assets`, and `release_search_documents` (the publish-time search copies, [ADR 0002](../adr/0002-database-schema.md)). Columns, keys, and constraints are in ADR 0002, which takes precedence over the plan's sketches.
- GiST indexes on `possible_extent` and `start_window`; release items by `(release_id, item_type, item_id)`; rule lookups in both endpoint directions (§6.7).
- Checks: no `NaN` or infinite `numeric`; non-empty windows; valid bound kinds that agree with their windows (`tw_numrange_finite` from M5, `tw_bound_kind`).

**Unit tests:** none; SQL only.

**Acceptance criteria** (checked by hand on the local stack)
- [ ] `numrange(100,100,'[]')` stores and overlaps a viewport containing 100.
- [ ] Empty windows and unknown bound kinds are rejected.
- [ ] `site_state` cannot hold more than one row.
- [ ] Anonymous requests cannot read or write any of these tables.
