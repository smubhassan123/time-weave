# M75 — Read only current revisions, drop unused derived columns

[← M74](m74-faster-saves.md) · [All milestones](README.md)

| Module | Plan phase | Depends on |
|---|---|---|
| server, database | 4 | M74 |

**Summary:** Every "current version" read fetches one revision per item instead of every revision, and the derived rich-text columns that nothing reads are dropped. PR 2 of the save-latency plan ("Decisions" section of the doc *Why Draft/Ready changes are slow*, agreed with Mubashir 2026-12-08).

**Why:** `getCurrentMany` in each versioned repository downloads every revision of each item and keeps the newest in memory, so the workspace check, bounds, the overview and publish grow with edit history (N × H rows), not with the number of items. And each rich-text field writes plain-text and search copies that the app never reads (about 1.6 MB of the 3.7 MB a check downloaded on 2026-12-08 was `event_versions.body_text` and `body_search`); reader search uses `release_search_documents`, rebuilt at publish.

**Scope**
- **Current revision on identity rows.** Add `current_revision integer` to every versioned identity table (`entities`, `events`, `participations`, `timing_rules`, `sources`, `places`, `reading_paths`, `featured_comparisons`, `passages`), backfilled from the highest existing revision. It is kept in step by the database on every version insert (one shared trigger function, so saves, undo, import and any other writer stay correct without code changes), and it never goes down. Every repository `getCurrentMany` (and single-item current reads) fetches only the version whose revision equals `current_revision`, in one request per batch, with the same return shape as today. "Current is the highest revision" stays true; the column records it.
- **Drop unused derived columns:** `event_versions.body_text`, `body_search`; `entity_versions.about_text`, `about_search`; `passage_versions.note_text`, `note_search`; `participation_versions.narrative_search`; and `reading_path_items.narrative_search` and `narrative_text` if nothing reads them (checked in the build). The "all null or all present" check on each rich-text group shrinks to the columns that remain.
- **Keep:** `entity_versions.name_search`, `event_versions.title_search` and their trigram indexes (Mubashir, 2026-12-08: server-side pickers may come soon), `participation_versions.narrative_text` (path editor excerpts), every `*_refs` column, and `release_search_documents` unchanged.
- The server stops writing the dropped columns (`src/server/workspace/rows.ts`), and any SQL function that names them is recreated without them. Test doubles and fixtures follow.
- Update ADR 0002 (rich-text group, "Current is the highest revision" bullet, the `changed_records` paragraph) and plan §6.4.

**Out of scope (deferred, see the doc):** shared search documents across releases, publish by difference, plan caching, incremental check/solve, revision pruning, server-side pickers.

**Deploy order:** previews share the production database and the migration applies on merge to `main`. The new code writes none of the dropped columns, so it works with them present or gone. Old code still running in the minutes between the migration and the new deploy would fail a save; merge when no one is editing.

**Unit tests:** current reads return the highest revision when an item has several, and only one row per item; `current_revision` follows a save, an undo and a first revision (memory doubles and the versioned repository contract); version rows written by the workspace carry none of the dropped columns; the rich-text derivation still fills `*_refs`, `name_search`, `title_search` and participation `narrative_text`.

**Acceptance criteria**
- [ ] After the migration, `current_revision` equals the highest revision for every identity row (hand check).
- [ ] A save and an undo move `current_revision` to the revision they wrote (hand check, rolled back).
- [ ] The dropped columns no longer exist; the kept ones and their indexes do.
- [ ] Check, overview, publish and reader pages give the same results as before.
