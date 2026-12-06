-- M51 hand checks: a person's About (`entity_versions.about*`, the working-copy field `about`,
-- tw_released_asset) and the central-figure role, migration 20261206120000_person_about.sql.
--
-- Run against the LOCAL stack only, as the postgres role:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 \
--        -f supabase/checks/m51_hand_checks.sql
--
-- Everything runs in one transaction that ends in ROLLBACK, so no data is left behind. The
-- helpers are the same as in supabase/checks/m06_hand_checks.sql. Any row of the results table
-- with ok = false is a failure.
--
-- "Every revision's text is kept" is checked twice. Here: after the migration, revisions of one
-- person keep their own text and a revision with no text stays without. By hand, once, against
-- the data the rename acts on: reset the local stack to the version before it
-- (`npx supabase db reset --version 20261206090000`), write two revisions with a `body`, one
-- working copy for an entity and one for an event, then `npx supabase migration up`. The two
-- revisions read back unchanged under `about*`, the entity's working copy has the field `about`,
-- and the event's keeps `body`.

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

grant usage on schema public to service_role;
grant select on all tables in schema public to service_role;

-- 0. Seed: one person with three revisions, an asset in the second one's About ---------------
set constraints all deferred;

insert into events (id, slug, owner_entity_id) values (pg_temp.u('f1'), 'life-1', pg_temp.u('e1'));
insert into entities (id, slug, entity_type, lifespan_event_id)
  values (pg_temp.u('e1'), 'person-1', 'person', pg_temp.u('f1'));
insert into event_versions (event_id, revision, title, kind, display_class, body, body_schema_version, body_text, body_search, body_refs)
  values (pg_temp.u('f1'), 1, 'Life 1', 'duration', 'lifespan', '{"type":"doc","content":[]}'::jsonb, 1, 'story text', 'story text', '{}'::jsonb);
insert into assets (id, storage_key, content_hash, media_type, byte_size, status)
  values (pg_temp.u('x1'), 'assets/' || pg_temp.u('x1'), repeat('a', 64), 'image/png', 10, 'verified');
insert into entity_versions (entity_id, revision, display_name, about, about_schema_version, about_text, about_search, about_refs) values
  (pg_temp.u('e1'), 1, 'Person', '{"type":"doc","content":[]}'::jsonb, 1, 'first text', 'first text', '{}'::jsonb),
  (pg_temp.u('e1'), 2, 'Person', '{"type":"doc","content":[]}'::jsonb, 1, 'second text', 'second text',
     jsonb_build_object('assets', jsonb_build_array(pg_temp.u('x1')))),
  (pg_temp.u('e1'), 3, 'Person', null, null, null, null, null);
insert into releases (id, input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
  values (pg_temp.u('c1'), 'h1', 'c', 'n', 'k', 's'), (pg_temp.u('c2'), 'h2', 'c', 'n', 'k', 's');
insert into release_items (release_id, item_type, item_id, revision) values
  (pg_temp.u('c1'), 'entity', pg_temp.u('e1'), 1), (pg_temp.u('c1'), 'event', pg_temp.u('f1'), 1),
  (pg_temp.u('c2'), 'entity', pg_temp.u('e1'), 2), (pg_temp.u('c2'), 'event', pg_temp.u('f1'), 1);
set constraints all immediate;
set constraints all deferred;

-- 1. The rename ---------------------------------------------------------------------------------
select pg_temp.chk('entity_versions has the five about columns, in place of body',
  pg_temp.run_as('postgres', null, $q$select string_agg(column_name, ',' order by column_name) from information_schema.columns
    where table_schema = 'public' and table_name = 'entity_versions' and column_name ~ '^(about|body)'$q$),
  'OK:about,about_refs,about_schema_version,about_search,about_text');
select pg_temp.chk('event_versions keeps its body columns',
  pg_temp.run_as('postgres', null, $q$select string_agg(column_name, ',' order by column_name) from information_schema.columns
    where table_schema = 'public' and table_name = 'event_versions' and column_name ~ '^(about|body)'$q$),
  'OK:body,body_refs,body_schema_version,body_search,body_text');
select pg_temp.chk('release_search_documents keeps body_search (every kind of record has one)',
  pg_temp.run_as('postgres', null, $q$select count(*) from information_schema.columns
    where table_name = 'release_search_documents' and column_name = 'body_search'$q$), 'OK:1');
select pg_temp.chk('the three constraints are renamed, and none is left named for body',
  pg_temp.run_as('postgres', null, $q$select string_agg(conname, ',' order by conname) from pg_constraint
    where conrelid = 'public.entity_versions'::regclass and conname ~ '^entity_versions_(about|body)'$q$),
  'OK:entity_versions_about_all_or_none,entity_versions_about_is_doc,entity_versions_about_refs_object');
select pg_temp.chk('every revision keeps its own text, and a revision without text stays without',
  pg_temp.run_as('postgres', null, $q$select string_agg(coalesce(about_text, '-'), ',' order by revision)
    from entity_versions where entity_id = $q$ || quote_literal(pg_temp.u('e1'))), 'OK:first text,second text,-');
select pg_temp.chk('the event story was not touched',
  pg_temp.run_as('postgres', null, format($q$select body_text from event_versions where event_id = %L$q$, pg_temp.u('f1'))), 'OK:story text');
select pg_temp.chk('the all-or-none rule still holds: text without its search text is refused',
  pg_temp.run_as('postgres', null, format($q$insert into entity_versions (entity_id, revision, display_name, about_text)
    values (%L, 4, 'Person', 'x')$q$, pg_temp.u('e1'))), 'ERR:23514');
select pg_temp.chk('the document check still holds: about must be a doc',
  pg_temp.run_as('postgres', null, format($q$insert into entity_versions (entity_id, revision, display_name, about, about_schema_version, about_text, about_search, about_refs)
    values (%L, 4, 'Person', '{"type":"text"}'::jsonb, 1, '', '', '{}'::jsonb)$q$, pg_temp.u('e1'))), 'ERR:23514');

-- 2. tw_released_asset reads the renamed column -------------------------------------------------
select pg_temp.chk('an asset in the About of a pinned revision is served',
  pg_temp.run_as('service_role', null, format($q$select count(*) from public.tw_released_asset(%L, %L)$q$, pg_temp.u('c2'), pg_temp.u('x1'))), 'OK:1');
select pg_temp.chk('...and not by a release that pins another revision of the person',
  pg_temp.run_as('service_role', null, format($q$select count(*) from public.tw_released_asset(%L, %L)$q$, pg_temp.u('c1'), pg_temp.u('x1'))), 'OK:0');
select pg_temp.chk('the function is still read-only, security invoker, and for the service role only',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',', provolatile::text, prosecdef::text,
      has_function_privilege('service_role', 'public.tw_released_asset(uuid, uuid)', 'execute'),
      has_function_privilege('anon', 'public.tw_released_asset(uuid, uuid)', 'execute'),
      has_function_privilege('authenticated', 'public.tw_released_asset(uuid, uuid)', 'execute'),
      (select count(*) from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
        where p.proname = 'tw_released_asset' and a.grantee = 0))
    from pg_proc where proname = 'tw_released_asset'$q$),
  'OK:s,false,t,f,f,0');

-- 3. The working copy of About ------------------------------------------------------------------
select pg_temp.chk('a person has a working copy under the field about',
  pg_temp.run_as('postgres', null, format($q$insert into rich_text_working_copies (target_type, target_id, field, doc, schema_version, base_revision)
    values ('entity', %L, 'about', '{"type":"doc"}'::jsonb, 1, 3)$q$, pg_temp.u('e1'))), 'OK:1');
select pg_temp.chk('an event keeps the field body',
  pg_temp.run_as('postgres', null, format($q$insert into rich_text_working_copies (target_type, target_id, field, doc, schema_version, base_revision)
    values ('event', %L, 'body', '{"type":"doc"}'::jsonb, 1, 1)$q$, pg_temp.u('f1'))), 'OK:1');
select pg_temp.chk('a narrative is still a field',
  pg_temp.run_as('postgres', null, format($q$insert into rich_text_working_copies (target_type, target_id, field, doc, schema_version)
    values ('participation', %L, 'narrative', '{"type":"doc"}'::jsonb, 1)$q$, pg_temp.u('p1'))), 'OK:1');
select pg_temp.chk('any other field is refused',
  pg_temp.run_as('postgres', null, format($q$insert into rich_text_working_copies (target_type, target_id, field, doc, schema_version)
    values ('entity', %L, 'story', '{"type":"doc"}'::jsonb, 1)$q$, pg_temp.u('e1'))), 'ERR:23514');

-- 4. The central-figure role --------------------------------------------------------------------
select pg_temp.chk('central-figure is a built-in role that exists during the event',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',', label, timing_property, is_builtin, archived_at is null, label_ar is null)
    from public.roles where key = 'central-figure'$q$), 'OK:Central figure,exists_during,t,t,t');
select pg_temp.chk('the roles table holds the 28 starter roles and the new one',
  pg_temp.run_as('postgres', null, $q$select count(*) filter (where is_builtin) from public.roles$q$), 'OK:29');
select pg_temp.chk('the built-in role cannot be deleted',
  pg_temp.run_as('postgres', null, $q$delete from public.roles where key = 'central-figure'$q$), 'ERR:23001');
select pg_temp.chk('a participation can take the role',
  pg_temp.run_as('postgres', null, format($q$insert into participations (id, entity_id, event_id, role_key) values (%1$L, %2$L, %3$L, 'central-figure')$q$,
    pg_temp.u('p1'), pg_temp.u('e1'), pg_temp.u('f1'))), 'OK:1');

\o
\pset format aligned
select n, case when ok then 'PASS' else 'FAIL' end as result, label, got from results order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from results;
rollback;
