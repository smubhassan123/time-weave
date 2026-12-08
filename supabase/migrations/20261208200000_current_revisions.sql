-- M75: read only current revisions, and drop the derived text columns nothing reads.
--
-- Follows ADR 0002 (schema; "Current is the highest revision" and "Rich-text columns"). Two changes:
--   1. `current_revision` on every identity row that has versions, kept by the database. Reading the
--      current version of many items is then one read of one row per item, not of every revision
--      of every item. "Current is the highest revision" stays true; the column records it.
--   2. The plain-text and search copies that each rich-text field stored on its version row are
--      dropped where nothing reads them. Reader search uses `release_search_documents`, which
--      publishing rebuilds; the editor and the pickers read `name_search` and `title_search`,
--      which stay with their trigram indexes. `participation_versions.narrative_text` stays (the
--      path editor shows an excerpt of it), and so does every `*_refs` column.
--
-- Sections:
--   1. current_revision: columns, backfill, and the trigger that keeps it
--   2. tw_current_*_versions: the current version of each of some items, one function per table
--   3. Dropped columns, and the rich-text checks that shrink with them
--
-- No SQL function names a dropped column (functions that read version rows name the columns they
-- need: `*_refs`, `revision`, and the like), so none is recreated.

-- 1. current_revision --------------------------------------------------------------------------
-- Nullable on purpose. An identity row is inserted before its first version in the same
-- transaction (the version has a foreign key to it), so the column is null for a moment.
-- `tw_check_first_revision` (deferred, at commit) already refuses an identity row with no
-- revision 1, and the trigger below sets the column when that version is inserted, so no row
-- is null once a transaction commits.
--
-- Runs after a version row is inserted, whoever inserts it (a save, an undo, an import), and
-- moves the identity row's current_revision up to it. It never moves down. Security definer, so
-- it updates the identity row whatever the caller's row-level security allows. The trigger
-- arguments name the identity table and the version table's column that holds its id, as for
-- `tw_check_first_revision`. Updating the column is allowed by every immutability trigger on
-- the identity tables (they name the columns they guard).
create function public.tw_advance_current_revision() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  execute format(
    'update public.%I set current_revision = greatest(coalesce(current_revision, 0), $1) where id = $2',
    tg_argv[0])
    using new.revision, (to_jsonb(new) ->> tg_argv[1])::uuid;
  return null;
end;
$$;

revoke all on function public.tw_advance_current_revision() from public, anon, authenticated, service_role;

-- The column, its backfill from the highest revision, and a trigger on each version table.
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('entities',             'entity_versions',              'entity_id'),
      ('events',               'event_versions',               'event_id'),
      ('participations',       'participation_versions',       'participation_id'),
      ('timing_rules',         'timing_rule_versions',         'rule_id'),
      ('sources',              'source_versions',              'source_id'),
      ('places',               'place_versions',               'place_id'),
      ('reading_paths',        'reading_path_versions',        'path_id'),
      ('featured_comparisons', 'featured_comparison_versions', 'featured_comparison_id'),
      ('passages',             'passage_versions',             'passage_id')
    ) as t (identity_table, version_table, key_column)
  loop
    execute format(
      'alter table public.%I add column current_revision integer check (current_revision >= 1)',
      r.identity_table);
    execute format(
      'update public.%1$I i set current_revision =
         (select max(v.revision) from public.%2$I v where v.%3$I = i.id)',
      r.identity_table, r.version_table, r.key_column);
    execute format(
      'create trigger %I after insert on public.%I
         for each row execute function public.tw_advance_current_revision(%L, %L)',
      r.version_table || '_current_revision', r.version_table, r.identity_table, r.key_column);
  end loop;
end;
$$;

-- 2. The current versions ----------------------------------------------------------------------
-- `tw_current_event_versions(ids)` is the current version row of each of these events: the row
-- of `event_versions` whose revision is the event's `current_revision`, in the same shape as the
-- table, so the API client reads it as one. Security invoker, so the caller's row-level security
-- applies to both tables as it does to a plain read: the author sees their rows, anon nothing.
-- Rows come back in no order; the caller pages with an order on the key column.

do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('entities',             'entity_versions',              'entity_id'),
      ('events',               'event_versions',               'event_id'),
      ('participations',       'participation_versions',       'participation_id'),
      ('timing_rules',         'timing_rule_versions',         'rule_id'),
      ('sources',              'source_versions',              'source_id'),
      ('places',               'place_versions',               'place_id'),
      ('reading_paths',        'reading_path_versions',        'path_id'),
      ('featured_comparisons', 'featured_comparison_versions', 'featured_comparison_id'),
      ('passages',             'passage_versions',             'passage_id')
    ) as t (identity_table, version_table, key_column)
  loop
    execute format(
      'create function public.%1$I(p_ids uuid[]) returns setof public.%2$I
         language sql stable security invoker set search_path = ''''
         as $f$
           select v.*
           from public.%3$I i
           join public.%2$I v on v.%4$I = i.id and v.revision = i.current_revision
           where i.id = any (p_ids)
         $f$',
      'tw_current_' || r.version_table, r.version_table, r.identity_table, r.key_column);
    execute format(
      'revoke all on function public.%I(uuid[]) from public, anon', 'tw_current_' || r.version_table);
    execute format(
      'grant execute on function public.%I(uuid[]) to authenticated, service_role',
      'tw_current_' || r.version_table);
  end loop;
end;
$$;

-- 3. Dropped columns ---------------------------------------------------------------------------
-- Dropping a column also drops the check that names it, so each rich-text group's "all null or
-- all present" check is dropped first and added again over the columns that remain. Existing
-- rows satisfy it: the groups were all null or all present, and so is any part of them.

alter table public.entity_versions
  drop constraint entity_versions_about_all_or_none,
  drop column about_text,
  drop column about_search,
  add constraint entity_versions_about_all_or_none check
    (num_nonnulls(about, about_schema_version, about_refs) in (0, 3));

alter table public.event_versions
  drop constraint event_versions_body_all_or_none,
  drop column body_text,
  drop column body_search,
  add constraint event_versions_body_all_or_none check
    (num_nonnulls(body, body_schema_version, body_refs) in (0, 3));

alter table public.participation_versions
  drop constraint participation_versions_narrative_all_or_none,
  drop column narrative_search,
  add constraint participation_versions_narrative_all_or_none check
    (num_nonnulls(narrative, narrative_schema_version, narrative_text, narrative_refs) in (0, 4));

alter table public.passage_versions
  drop constraint passage_versions_note_all_or_none,
  drop column note_text,
  drop column note_search,
  add constraint passage_versions_note_all_or_none check
    (num_nonnulls(note, note_schema_version, note_refs) in (0, 3));

-- A path item's note is read as a document (`narrative`, with its version and references); its
-- plain text was never read, because the path editor's excerpt comes from the participation.
alter table public.reading_path_items
  drop constraint reading_path_items_narrative_all_or_none,
  drop column narrative_text,
  drop column narrative_search,
  add constraint reading_path_items_narrative_all_or_none check
    (num_nonnulls(narrative, narrative_schema_version, narrative_refs) in (0, 3));
