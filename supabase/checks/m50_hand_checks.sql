-- M50 hand checks: the locator of a citation (`source_links.locator`) and the file a source
-- points at (`source_versions.asset_id`), migration 20261206090000_sources_editor.sql.
--
-- Run against the LOCAL stack only, as the postgres role:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 \
--        -f supabase/checks/m50_hand_checks.sql
--
-- Everything runs in one transaction that ends in ROLLBACK, so no data is left behind. The
-- helpers are the same as in supabase/checks/m06_hand_checks.sql. Any row of the results table
-- with ok = false is a failure.

\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
set client_min_messages = warning;
begin;

create temp table results (n serial, label text, ok boolean, got text);

create function pg_temp.run_as(p_role text, p_claims text, p_sql text) returns text
language plpgsql as $$
declare
  v text;
begin
  begin
    perform set_config('request.jwt.claims', coalesce(p_claims, ''), true);
    execute format('set local role %I', p_role);
    if lower(left(ltrim(p_sql), 6)) = 'select' then
      execute p_sql into v;
    else
      execute p_sql;
      get diagnostics v = row_count;
    end if;
    reset role;
    return 'OK:' || coalesce(v, '');
  exception when others then
    reset role;
    return 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
end;
$$;

create function pg_temp.chk(p_label text, p_got text, p_expect text) returns void
language sql as $$
  insert into pg_temp.results (label, ok, got) values (p_label, p_got like p_expect || '%', p_got);
$$;

create temp table ids as select
  '00000000-0000-4000-8000-0000000000e1'::uuid as ev1,
  '00000000-0000-4000-8000-0000000000e2'::uuid as ev2,
  '00000000-0000-4000-8000-0000000000a1'::uuid as src1,
  '00000000-0000-4000-8000-0000000000a2'::uuid as src2,
  '00000000-0000-4000-8000-0000000000b1'::uuid as pdf_ok,
  '00000000-0000-4000-8000-0000000000b2'::uuid as pdf_pending;
grant select on pg_temp.ids to public;

-- Fixtures (as postgres): two events with a revision each, two sources, two assets ----------
insert into events (id, slug) select ev1, 'm50-one' from ids union all select ev2, 'm50-two' from ids;
insert into event_versions (event_id, revision, title, kind, display_class)
  select ev1, 1, 'One', 'momentary', 'event' from ids
  union all select ev2, 1, 'Two', 'momentary', 'event' from ids;
insert into sources (id) select src1 from ids union all select src2 from ids;
insert into source_versions (source_id, revision, kind, title)
  select src1, 1, 'book', 'Sira' from ids union all select src2, 1, 'book', 'Tarikh' from ids;
insert into assets (id, storage_key, content_hash, media_type, byte_size, status)
  select pdf_ok, 'assets/' || pdf_ok, repeat('a', 64), 'application/pdf', 10, 'verified' from ids;
insert into assets (id, storage_key, media_type, byte_size)
  select pdf_pending, 'tmp/' || pdf_pending, 'application/pdf', 10 from ids;

-- source_links.locator ------------------------------------------------------------------------
select pg_temp.chk('locator: a citation without one is accepted (null)',
  pg_temp.run_as('postgres', null, format(
    $q$insert into source_links (source_id, target_type, target_id, target_revision)
       values (%L, 'event', %L, 1)$q$, (select src1 from ids), (select ev1 from ids))), 'OK');
select pg_temp.chk('locator: a page is accepted on another target of the same source',
  pg_temp.run_as('postgres', null, format(
    $q$insert into source_links (source_id, target_type, target_id, target_revision, locator)
       values (%L, 'event', %L, 1, 'p. 12')$q$, (select src1 from ids), (select ev2 from ids))), 'OK');
select pg_temp.chk('locator: one citation per source per target revision (primary key unchanged)',
  pg_temp.run_as('postgres', null, format(
    $q$insert into source_links (source_id, target_type, target_id, target_revision, locator)
       values (%L, 'event', %L, 1, 'p. 13')$q$, (select src1 from ids), (select ev1 from ids))), 'ERR:23505');
select pg_temp.chk('locator: blank refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into source_links (source_id, target_type, target_id, target_revision, locator)
       values (%L, 'event', %L, 1, '   ')$q$, (select src2 from ids), (select ev1 from ids))), 'ERR:23514');
select pg_temp.chk('locator: empty refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into source_links (source_id, target_type, target_id, target_revision, locator)
       values (%L, 'event', %L, 1, '')$q$, (select src2 from ids), (select ev1 from ids))), 'ERR:23514');
select pg_temp.chk('locator: untrimmed refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into source_links (source_id, target_type, target_id, target_revision, locator)
       values (%L, 'event', %L, 1, ' p. 12')$q$, (select src2 from ids), (select ev1 from ids))), 'ERR:23514');
select pg_temp.chk('locator: 201 characters refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into source_links (source_id, target_type, target_id, target_revision, locator)
       values (%L, 'event', %L, 1, repeat('x', 201))$q$, (select src2 from ids), (select ev1 from ids))), 'ERR:23514');
select pg_temp.chk('locator: 200 characters accepted',
  pg_temp.run_as('postgres', null, format(
    $q$insert into source_links (source_id, target_type, target_id, target_revision, locator)
       values (%L, 'event', %L, 1, repeat('x', 200))$q$, (select src2 from ids), (select ev1 from ids))), 'OK');
select pg_temp.chk('locator: a link stays append-only (update refused)',
  pg_temp.run_as('postgres', null, $q$update source_links set locator = 'p. 1'$q$), 'ERR:23001');

-- source_versions.asset_id --------------------------------------------------------------------
select pg_temp.chk('asset: a source version without a file is accepted (null)',
  pg_temp.run_as('postgres', null, format(
    $q$insert into source_versions (source_id, revision, kind, title) values (%L, 2, 'book', 'Sira')$q$,
    (select src1 from ids))), 'OK');
select pg_temp.chk('asset: a verified asset is accepted',
  pg_temp.run_as('postgres', null, format(
    $q$insert into source_versions (source_id, revision, kind, title, asset_id)
       values (%L, 3, 'book', 'Sira', %L)$q$, (select src1 from ids), (select pdf_ok from ids))), 'OK');
select pg_temp.chk('asset: a pending upload is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into source_versions (source_id, revision, kind, title, asset_id)
       values (%L, 2, 'book', 'Tarikh', %L)$q$, (select src2 from ids), (select pdf_pending from ids))), 'ERR:23514');
select pg_temp.chk('asset: an asset that does not exist is refused (it is not verified)',
  pg_temp.run_as('postgres', null, format(
    $q$insert into source_versions (source_id, revision, kind, title, asset_id)
       values (%L, 2, 'book', 'Tarikh', gen_random_uuid())$q$, (select src2 from ids))), 'ERR:23514');
select pg_temp.chk('asset: a source version stays append-only (update refused)',
  pg_temp.run_as('postgres', null, $q$update source_versions set asset_id = null$q$), 'ERR:23001');

-- The workspace edit function writes the new columns (the one transaction every edit uses) ----
select pg_temp.chk('edit function: a source with a file and a citation with a locator, in one call',
  pg_temp.run_as('postgres', null, format(
    $q$select public.tw_apply_workspace_edit(jsonb_build_object(
      'edit', jsonb_build_object('created_at', now(), 'summary', 'm50 check',
        'changed_records', '[]'::jsonb, 'readiness_changes', '[]'::jsonb),
      'steps', jsonb_build_array(
        jsonb_build_object('op', 'insert', 'table', 'source_versions', 'row', jsonb_build_object(
          'source_id', %1$L, 'revision', 4, 'kind', 'book', 'title', 'Sira', 'asset_id', %2$L)),
        jsonb_build_object('op', 'insert', 'table', 'source_links', 'row', jsonb_build_object(
          'source_id', %4$L, 'target_type', 'event', 'target_id', %3$L, 'target_revision', 1,
          'locator', 'ch. 3')))))$q$,
    (select src1 from ids), (select pdf_ok from ids), (select ev2 from ids), (select src2 from ids))), 'OK');
select pg_temp.chk('edit function: both were written',
  pg_temp.run_as('postgres', null, format(
    $q$select ((select asset_id from source_versions where source_id = %1$L and revision = 4) = %2$L
            and (select locator from source_links where source_id = %4$L and target_id = %3$L and target_revision = 1) = 'ch. 3')::text$q$,
    (select src1 from ids), (select pdf_ok from ids), (select ev2 from ids), (select src2 from ids))), 'OK:true');

\o
\pset format aligned
select n, case when ok then 'PASS' else 'FAIL' end as result, label, got from results order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from results;
rollback;
