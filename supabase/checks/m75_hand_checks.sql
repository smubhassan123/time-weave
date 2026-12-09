-- M75 hand checks: `current_revision` on every identity row, tw_current_*_versions, and the
-- dropped derived columns, migration 20261208200000_current_revisions.sql.
--
-- Run against the LOCAL stack only, as the postgres role:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 \
--        -f supabase/checks/m75_hand_checks.sql
--
-- Everything runs in one transaction that ends in ROLLBACK, so no data is left behind. Any row of
-- the results table with ok = false is a failure. The helpers are the same as in
-- supabase/checks/m20_hand_checks.sql.
--
-- "The backfill equals the highest revision" is checked twice. Here: for every identity row the
-- database holds, whatever put it there. By hand, once, against the data the backfill acts on:
-- reset the local stack to the version before the migration
-- (`npx supabase db reset --version 20261207000000`), write items with several revisions, then
-- `npx supabase migration up` and run this file.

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

create function pg_temp.u(p_name text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-' || lpad(encode(convert_to(p_name, 'UTF8'), 'hex'), 12, '0'))::uuid
$$;

create function pg_temp.plan(p_steps jsonb) returns jsonb language sql as $$
  select jsonb_build_object(
    'edit', jsonb_build_object('created_at', '2026-06-01T00:00:00Z', 'summary', 'm75',
                               'changed_records', '[]'::jsonb, 'readiness_changes', '[]'::jsonb,
                               'undoes_edit_id', null),
    'steps', p_steps);
$$;

create function pg_temp.event_version(p_event uuid, p_revision int, p_title text) returns jsonb language sql as $$
  select jsonb_build_object('op', 'insert', 'table', 'event_versions',
    'row', jsonb_build_object('event_id', p_event, 'revision', p_revision, 'title', p_title,
      'title_search', lower(p_title), 'kind', 'momentary', 'display_class', 'event', 'look', 'default'));
$$;

grant usage on schema public to service_role;
grant select on all tables in schema public to service_role;

insert into auth.users (id, aud, role, email)
  values (pg_temp.u('author'), 'authenticated', 'authenticated', 'm75-author@example.test'),
         (pg_temp.u('other'),  'authenticated', 'authenticated', 'm75-other@example.test');
insert into authors (user_id) values (pg_temp.u('author'));
select set_config('app.author', format('{"sub":"%s","role":"authenticated","aal":"aal1"}', pg_temp.u('author')), false);
select set_config('app.other',  format('{"sub":"%s","role":"authenticated","aal":"aal1"}', pg_temp.u('other')), false);

-- 1. The column agrees with the versions, for every identity row there is -----------------------
select pg_temp.chk('current_revision equals the highest revision, in all nine identity tables, and none is null',
  pg_temp.run_as('postgres', null, $q$select count(*) from (
      select current_revision, (select max(revision) from entity_versions v where v.entity_id = i.id) m from entities i
      union all select current_revision, (select max(revision) from event_versions v where v.event_id = i.id) from events i
      union all select current_revision, (select max(revision) from participation_versions v where v.participation_id = i.id) from participations i
      union all select current_revision, (select max(revision) from timing_rule_versions v where v.rule_id = i.id) from timing_rules i
      union all select current_revision, (select max(revision) from source_versions v where v.source_id = i.id) from sources i
      union all select current_revision, (select max(revision) from place_versions v where v.place_id = i.id) from places i
      union all select current_revision, (select max(revision) from reading_path_versions v where v.path_id = i.id) from reading_paths i
      union all select current_revision, (select max(revision) from featured_comparison_versions v where v.featured_comparison_id = i.id) from featured_comparisons i
      union all select current_revision, (select max(revision) from passage_versions v where v.passage_id = i.id) from passages i
    ) t where current_revision is distinct from m$q$), 'OK:0');

-- 2. The trigger: a first revision, a later one, and an older one inserted late -------------------
set constraints all deferred;
insert into events (id, slug, owner_entity_id) values (pg_temp.u('f1'), 'm75-life', pg_temp.u('e1'));
insert into entities (id, slug, entity_type, lifespan_event_id) values (pg_temp.u('e1'), 'm75-person', 'person', pg_temp.u('f1'));
select pg_temp.chk('an identity row has no current revision until its first version is inserted',
  pg_temp.run_as('postgres', null, format($q$select coalesce(current_revision::text, 'null') from entities where id = %L$q$, pg_temp.u('e1'))), 'OK:null');
insert into entity_versions (entity_id, revision, display_name) values (pg_temp.u('e1'), 1, 'Person');
insert into event_versions (event_id, revision, title, kind, display_class) values (pg_temp.u('f1'), 1, 'Life', 'duration', 'lifespan');
set constraints all immediate;
set constraints all deferred;
select pg_temp.chk('the first revision sets it to 1 (entity and its lifespan event)',
  pg_temp.run_as('postgres', null, format($q$select (select current_revision from entities where id = %1$L) || ',' || (select current_revision from events where id = %2$L)$q$,
    pg_temp.u('e1'), pg_temp.u('f1'))), 'OK:1,1');
insert into event_versions (event_id, revision, title, kind, display_class) values (pg_temp.u('f1'), 3, 'Life', 'duration', 'lifespan');
select pg_temp.chk('a later revision moves it up',
  pg_temp.run_as('postgres', null, format($q$select current_revision from events where id = %L$q$, pg_temp.u('f1'))), 'OK:3');
insert into event_versions (event_id, revision, title, kind, display_class) values (pg_temp.u('f1'), 2, 'Life', 'duration', 'lifespan');
select pg_temp.chk('a lower revision inserted afterwards does not move it down',
  pg_temp.run_as('postgres', null, format($q$select current_revision from events where id = %L$q$, pg_temp.u('f1'))), 'OK:3');
select pg_temp.chk('the immutable identity columns are still guarded',
  pg_temp.run_as('postgres', null, format($q$update entities set entity_type = 'group' where id = %L$q$, pg_temp.u('e1'))), 'ERR:23001');
select pg_temp.chk('current_revision itself can be 1 or more, never 0',
  pg_temp.run_as('postgres', null, format($q$update entities set current_revision = 0 where id = %L$q$, pg_temp.u('e1'))), 'ERR:23514');

-- 3. A save and an undo as the author, through tw_apply_workspace_edit ----------------------------
insert into events (id, slug) values (pg_temp.u('ev'), 'm75-event');
insert into event_versions (event_id, revision, title, kind, display_class) values (pg_temp.u('ev'), 1, 'Event', 'momentary', 'event');
select pg_temp.chk('a save as the author writes revision 2 and current_revision follows',
  pg_temp.run_as('authenticated', current_setting('app.author'), format(
    $q$select public.tw_apply_workspace_edit(%L::jsonb) is not null$q$,
    pg_temp.plan(jsonb_build_array(pg_temp.event_version(pg_temp.u('ev'), 2, 'Event, saved'))))), 'OK:true');
select pg_temp.chk('...to 2',
  pg_temp.run_as('postgres', null, format($q$select current_revision from events where id = %L$q$, pg_temp.u('ev'))), 'OK:2');
select pg_temp.chk('an undo (a copy of revision 1 written as revision 3) moves it to 3',
  pg_temp.run_as('authenticated', current_setting('app.author'), format(
    $q$select public.tw_apply_workspace_edit(%L::jsonb) is not null$q$,
    pg_temp.plan(jsonb_build_array(pg_temp.event_version(pg_temp.u('ev'), 3, 'Event'))))), 'OK:true');
select pg_temp.chk('...to 3',
  pg_temp.run_as('postgres', null, format($q$select current_revision from events where id = %L$q$, pg_temp.u('ev'))), 'OK:3');
select pg_temp.chk('a new event with its first revision in one edit has current_revision 1',
  pg_temp.run_as('authenticated', current_setting('app.author'), format(
    $q$select public.tw_apply_workspace_edit(%L::jsonb) is not null$q$,
    pg_temp.plan(jsonb_build_array(
      jsonb_build_object('op', 'insert', 'table', 'events', 'row', jsonb_build_object('id', pg_temp.u('ev2'), 'slug', 'm75-event-two')),
      pg_temp.event_version(pg_temp.u('ev2'), 1, 'Two'))))), 'OK:true');
select pg_temp.chk('...it is 1',
  pg_temp.run_as('postgres', null, format($q$select current_revision from events where id = %L$q$, pg_temp.u('ev2'))), 'OK:1');
set constraints all immediate;
set constraints all deferred;

-- 4. tw_current_event_versions: one current row per item --------------------------------------------
select pg_temp.chk('three revisions of one event give one row, the current one, for the author',
  pg_temp.run_as('authenticated', current_setting('app.author'), format(
    $q$select count(*) || ':' || max(revision) from public.tw_current_event_versions(array[%L]::uuid[])$q$, pg_temp.u('f1'))), 'OK:1:3');
select pg_temp.chk('several items give one row each, and an id that does not exist gives none',
  pg_temp.run_as('authenticated', current_setting('app.author'), format(
    $q$select string_agg(event_id::text || '@' || revision, ',' order by event_id) from public.tw_current_event_versions(array[%L, %L, %L]::uuid[])$q$,
    pg_temp.u('f1'), pg_temp.u('ev'), pg_temp.u('nobody'))), 'OK:' || pg_temp.u('ev') || '@3,' || pg_temp.u('f1') || '@3');
select pg_temp.chk('no ids give no rows',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    $q$select count(*) from public.tw_current_event_versions(array[]::uuid[])$q$), 'OK:0');
select pg_temp.chk('the row is the table row (same columns as event_versions)',
  pg_temp.run_as('postgres', null, $q$select (select string_agg(attname, ',' order by attnum) from pg_attribute
      where attrelid = 'public.event_versions'::regclass and attnum > 0 and not attisdropped)
    = (select string_agg(a.attname, ',' order by a.attnum) from pg_proc p
       join pg_type t on t.oid = p.prorettype join pg_attribute a on a.attrelid = t.typrelid and a.attnum > 0 and not a.attisdropped
       where p.proname = 'tw_current_event_versions')$q$), 'OK:true');
select pg_temp.chk('a signed-in user who is not the author sees nothing (row-level security applies)',
  pg_temp.run_as('authenticated', current_setting('app.other'), format(
    $q$select count(*) from public.tw_current_event_versions(array[%L]::uuid[])$q$, pg_temp.u('f1'))), 'OK:0');
select pg_temp.chk('anon cannot call it',
  pg_temp.run_as('anon', null, format(
    $q$select count(*) from public.tw_current_event_versions(array[%L]::uuid[])$q$, pg_temp.u('f1'))), 'ERR:42501');
select pg_temp.chk('the service role can',
  pg_temp.run_as('service_role', null, format(
    $q$select count(*) from public.tw_current_event_versions(array[%L]::uuid[])$q$, pg_temp.u('f1'))), 'OK:1');
select pg_temp.chk('all nine functions exist, are stable and security invoker, for authenticated and service_role, not anon or PUBLIC',
  pg_temp.run_as('postgres', null, $q$select count(*) from pg_proc p
    where p.proname in ('tw_current_entity_versions','tw_current_event_versions','tw_current_participation_versions',
        'tw_current_timing_rule_versions','tw_current_source_versions','tw_current_place_versions',
        'tw_current_reading_path_versions','tw_current_featured_comparison_versions','tw_current_passage_versions')
      and p.provolatile = 's' and not p.prosecdef
      and has_function_privilege('authenticated', p.oid, 'execute') and has_function_privilege('service_role', p.oid, 'execute')
      and not has_function_privilege('anon', p.oid, 'execute')
      and not exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0)$q$), 'OK:9');
select pg_temp.chk('the trigger function is not callable by any API role',
  pg_temp.run_as('postgres', null, $q$select count(*) from pg_proc p
    where p.proname = 'tw_advance_current_revision'
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')
           or has_function_privilege('service_role', p.oid, 'execute'))$q$), 'OK:0');
select pg_temp.chk('every versioned table has the trigger',
  pg_temp.run_as('postgres', null, $q$select count(*) from pg_trigger
    where tgname like '%\_versions\_current\_revision' and not tgisinternal$q$), 'OK:9');

-- 5. The dropped columns are gone, the kept ones and their indexes are there ----------------------
select pg_temp.chk('no derived text or search column is left on a version row, except what stays',
  pg_temp.run_as('postgres', null, $q$select coalesce(string_agg(table_name || '.' || column_name, ',' order by table_name, column_name), 'none')
    from information_schema.columns where table_schema = 'public'
      and table_name in ('entity_versions','event_versions','participation_versions','passage_versions','reading_path_items')
      and column_name ~ '(_text|_search)$'$q$), 'OK:entity_versions.name_search,event_versions.title_search,participation_versions.narrative_text');
select pg_temp.chk('the trigram indexes on name_search and title_search are kept',
  pg_temp.run_as('postgres', null, $q$select string_agg(indexname, ',' order by indexname) from pg_indexes
    where schemaname = 'public' and indexname in ('entity_versions_name_search_trgm','event_versions_title_search_trgm')$q$),
  'OK:entity_versions_name_search_trgm,event_versions_title_search_trgm');
select pg_temp.chk('every *_refs column is kept',
  pg_temp.run_as('postgres', null, $q$select count(*) from information_schema.columns where table_schema = 'public'
    and (table_name, column_name) in (('entity_versions','about_refs'),('event_versions','body_refs'),
      ('participation_versions','narrative_refs'),('passage_versions','note_refs'),('reading_path_items','narrative_refs'))$q$), 'OK:5');
select pg_temp.chk('release_search_documents keeps body_search (another table)',
  pg_temp.run_as('postgres', null, $q$select count(*) from information_schema.columns
    where table_name = 'release_search_documents' and column_name = 'body_search'$q$), 'OK:1');

-- 6. The rich-text checks cover what remains --------------------------------------------------------
select pg_temp.chk('an event body with no schema version or references is refused',
  pg_temp.run_as('postgres', null, format($q$insert into event_versions (event_id, revision, title, kind, display_class, body)
    values (%L, 9, 'X', 'momentary', 'event', '{"type":"doc"}'::jsonb)$q$, pg_temp.u('ev'))), 'ERR:23514');
select pg_temp.chk('an event body with its schema version and references is accepted',
  pg_temp.run_as('postgres', null, format($q$insert into event_versions (event_id, revision, title, kind, display_class, body, body_schema_version, body_refs)
    values (%L, 9, 'X', 'momentary', 'event', '{"type":"doc"}'::jsonb, 1, '{}'::jsonb)$q$, pg_temp.u('ev'))), 'OK:1');
select pg_temp.chk('a person About with only its schema version is refused',
  pg_temp.run_as('postgres', null, format($q$insert into entity_versions (entity_id, revision, display_name, about_schema_version)
    values (%L, 9, 'X', 1)$q$, pg_temp.u('e1'))), 'ERR:23514');
select pg_temp.chk('a passage note with only references is refused',
  pg_temp.run_as('postgres', null, $q$select count(*) from pg_constraint where conname = 'passage_versions_note_all_or_none'
    and pg_get_constraintdef(oid) like '%num_nonnulls(note, note_schema_version, note_refs)%'$q$), 'OK:1');
select pg_temp.chk('a participation narrative is checked over narrative, version, text, and references',
  pg_temp.run_as('postgres', null, $q$select count(*) from pg_constraint where conname = 'participation_versions_narrative_all_or_none'
    and pg_get_constraintdef(oid) like '%num_nonnulls(narrative, narrative_schema_version, narrative_text, narrative_refs) = ANY (ARRAY[0, 4])%'$q$), 'OK:1');
select pg_temp.chk('a path item note is checked over narrative, version, and references',
  pg_temp.run_as('postgres', null, $q$select count(*) from pg_constraint where conname = 'reading_path_items_narrative_all_or_none'
    and pg_get_constraintdef(oid) like '%num_nonnulls(narrative, narrative_schema_version, narrative_refs) = ANY (ARRAY[0, 3])%'$q$), 'OK:1');

\o
\pset format aligned
select n, case when ok then 'PASS' else 'FAIL' end as result, label, got from results order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from results;
rollback;
