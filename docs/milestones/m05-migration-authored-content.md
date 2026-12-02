# M5 — Migration: authored content and author access

[← M4](m04-vercel-setup.md) · [All milestones](README.md) · [M6 →](m06-migration-releases-results.md)

| Module | Plan phase | Depends on |
|---|---|---|
| database | 2 | M3 |

**Summary:** Tables for entities, events, participations (with headlines and narratives), sources, paths, rich text, and author-only access.

**Goal:** the workspace tables for authored content (§6.2, §6.4). Columns, keys, and constraints are in [ADR 0002](../adr/0002-database-schema.md), which takes precedence over the plan's sketches.

**Scope**
- `roles` (seeded with the starter roles; author-added roles are rows with `is_builtin = false`), `entities`, `entity_versions` (names payload, aliases, `is_ongoing`, `honorific_key`, `imagery_policy`), `events`, `event_versions` (`kind`, `display_class`, `place_id`, Arabic title, `body`, `look`), `participations` (immutable `entity_id`, `event_id`, `role_key`), `participation_versions` (`role_label`, `headline`, `narrative`, `editorial_order`, `implied_rules_enabled`), `places` and `place_versions`, `sources`, `source_versions`, and `source_links` (including `target_type = participation`), `reading_paths`, `reading_path_versions`, and `reading_path_items` (each with an optional `perspective_entity_id` and a rich-text note), `featured_comparisons` and `featured_comparison_versions` (readiness-flagged, for the home page's featured weaves), `workspace_edits`.
- Rich-text columns (§7.10): each body, narrative, and note is `jsonb` with a `*_schema_version`, plus derived plain text, normalized text for search, and the referenced entity, event, source, and asset ids. A rich-text working copy table for autosave (§7.9).
- At most one current participation per `(entity_id, event_id, role_key)` (a partial unique index on `participations`). Sub-events are ordinary events placed inside their parent by a containment rule (§2.9); no participant arrays on events.
- Readiness columns, `archived_at`, and `redirect_to_*` columns (§7.4, §7.7).
- `authors (user_id)` (one row at most) and an `is_author()` function that requires a signed-in session through `tw_author_aal_ok()`, which required the multi-factor session (`aal2`) when M5 shipped and has accepted a password session (`aal1`) since [ADR 0006](../adr/0006-password-only-authoring.md).
- Version tables are append-only (triggers reject update and delete).
- Indexes: participations by `entity_id` and by `(event_id, editorial_order, entity_id)` for paginated participant lists (§6.7); slugs.
- Access: no anonymous access; the author has full access.

**Unit tests:** none; SQL only.

**Acceptance criteria** (checked by hand on the local stack; SQL recorded in the PR)
- [ ] Migration applies cleanly locally and on the hosted project.
- [ ] Anonymous requests cannot read or write any table; a signed-in non-author cannot write; the author can.
- [ ] Version rows cannot be updated or deleted.
- [ ] Every entity requires a `lifespan_event_id` (enforced by a deferred constraint or trigger).
- [ ] The starter roles are seeded with their timing properties; only the author can add a role, and a role's key and timing property cannot change.
