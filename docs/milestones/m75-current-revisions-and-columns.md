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

## Decisions made in the build

- **A function per table, not a view.** The suggestion was a view per versioned table joined to its identity row. The build uses `tw_current_<version table>(p_ids uuid[])` instead, `returns setof` the version table, `stable`, `security invoker`, executable by `authenticated` and `service_role` and not by `anon`. Why: the generated types give a view every column as nullable, so each repository would need a cast to keep its row types, while a function that returns the table's row type keeps them exact; `tw_released_events` and `tw_released_passages` already set the pattern (`db.rpc(...).order(...)` inside `listAll`); and one array argument asks for any number of ids in one request, with no filter list in the URL. Row-level security still applies as to a plain read (the author's rows only, checked by hand), and anon cannot call them. The nine functions are made by one loop in the migration.
- **`current_revision` stays nullable.** An identity row is inserted before its first version in the same transaction (the version has a foreign key to it), so `not null` cannot hold at that moment, and a default of 0 would be a sentinel that no check rule could tell from real data. It is null only until that first version is inserted: the existing deferred `tw_check_first_revision` refuses a commit with no revision 1, and the trigger sets the column on that insert, so no committed row is null (hand-checked). It has `check (current_revision >= 1)`.
- **The trigger function is `security definer`** with `search_path = ''`, locked down like the other `tw_` trigger functions, so it can update the identity row whatever the caller's row-level security allows (the service role bypasses it anyway). One function serves all nine tables; its arguments name the identity table and the key column, as `tw_check_first_revision` does. No immutability trigger on an identity table guards `current_revision` (they name the columns they refuse).
- **`reading_path_items.narrative_text` and `narrative_search` are dropped.** Nothing reads them: `paths.ts:175` reads `participation_versions.narrative_text` (the path editor's account excerpt), and the readers of path items use `narrative`, its schema version, and its references. So a participation's group is four columns (`num_nonnulls(narrative, narrative_schema_version, narrative_text, narrative_refs) in (0, 4)`) and the other four groups are three (document, schema version, references).
- **No SQL function is recreated.** Every function that reads version rows names the columns it needs (`*_refs`, `revision`, and the like) and none names a dropped one, checked against the latest definition of each. `tw_apply_workspace_edit` writes the columns the row names, so a plan without the dropped columns works.
- **The new code works with the old columns present or gone,** but needs the migration (the functions and `current_revision`). `RichTextColumns` lost `search` (nothing writes it now); `text` stays for a participation's account.
- **`latestBy` stays.** The event and entity editors still use it on `listVersionsReferencingEvent`, a list of every revision of the rules that name an event. Only the nine repository reads stopped using it.
- **Memory doubles mirror the trigger** (`src/server/repo/testing/current-revision.ts`): every version row they insert moves the identity row's `current_revision` up, never down. Their reads still take the highest revision, which is the same row. The repository contract (`describeVersionedRepo`) checks that a current read is one call of the table's function, with the ids, one page at a time through `listAll`, and no query on the version table.
- **Types:** `src/shared/types/database.ts` was edited by hand to match the migration, in the generator's format (new `current_revision` columns, the dropped columns removed, the nine functions with the table's row as their return), because `npm run db:types` needs the Supabase stack and its images (pulled from a registry this environment blocks). The migration was applied to a plain Postgres 16 with stand-ins for the Supabase roles and schemas; a rerun of `npm run db:types` on a full stack should show no difference, and if it does the generated file wins.
- **Older hand checks follow:** `supabase/checks/m20`, `m32`, `m46`, `m51` and `m52` no longer insert the dropped columns, and `m51` now expects the columns that remain. `m75_hand_checks.sql` is new.
