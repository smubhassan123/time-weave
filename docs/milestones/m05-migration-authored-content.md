# M5 — Migration: authored content and author access

[← M4](m04-vercel-setup.md) · [All milestones](README.md) · [M6 →](m06-migration-releases-results.md)

| Module | Plan phase | Depends on |
|---|---|---|
| database | 2 | M3 |

**Summary:** Tables for entities, events, participations (with headlines and narratives), sources, paths, rich text, and author-only access.

**Goal:** the workspace tables for authored content (§6.2, §6.4).

**Scope**
- `entities`, `entity_versions` (names payload, aliases, `is_ongoing`, `honorific_key`, `imagery_policy`), `events`, `event_versions` (`kind`, `display_class`, `place_id`, Arabic title, `body`, `look`), `participations`, `participation_versions` (`role_key`, `role_label`, `headline`, `narrative`, `editorial_order`, `implied_rules_enabled`), `places`, `sources`, `source_links` (including `target_type = participation`), `reading_paths` and `reading_path_items` (each with an optional `perspective_entity_id` and a rich-text note), `workspace_edits`.
- Rich-text columns (§7.10): each body, narrative, and note is `jsonb` with a `*_schema_version`, plus derived plain text, normalized text for search, and the referenced entity, event, source, and asset ids. A rich-text working copy table for autosave (§7.9).
- At most one current participation per `(entity_id, event_id, role_key)`. Sub-events are ordinary events placed inside their parent by a containment rule (§2.9); no participant arrays on events.
- Readiness columns, `archived_at`, and `redirect_to_*` columns (§7.4, §7.7).
- `authors (user_id)` and an `is_author()` function.
- Version tables are append-only (triggers reject update and delete).
- Indexes: participations by `entity_id` and by `(event_id, editorial_order, entity_id)` for paginated participant lists (§6.7); slugs.
- Access: no anonymous access; the author has full access.

**Unit tests:** none; SQL only.

**Acceptance criteria** (checked by hand on the local stack; SQL recorded in the PR)
- [ ] Migration applies cleanly locally and on the hosted project.
- [ ] Anonymous requests cannot read or write any table; a signed-in non-author cannot write; the author can.
- [ ] Version rows cannot be updated or deleted.
- [ ] Every entity requires a `lifespan_event_id` (enforced by a deferred constraint or trigger).
