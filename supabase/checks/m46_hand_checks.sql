-- M46 hand checks: tw_released_asset, the read behind the public asset route
-- /r/{release}/assets/{id} (plan 13.1).
--
-- Run against the LOCAL stack only, as the postgres role:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 \
--        -f supabase/checks/m46_hand_checks.sql
--
-- Everything runs in one transaction that ends in ROLLBACK, so no data is left behind. The
-- helpers are the same as in supabase/checks/m32_hand_checks.sql. Any row of the results
-- table with ok = false is a failure.
--
-- The seed is one published release (c1) and one candidate (c2) over one person and two
-- events. Event a1 has two revisions: c1 pins revision 1, c2 pins revision 2. Assets:
--   x1 attached to a1 revision 1 (so c1 holds it); x2 attached to a1 revision 2 only (only c2);
--   x3 in the rich text of a1 revision 1; x4 in the rich text of the entity; x5 verified but
--   held by no release; x6 a pending upload that a revision's text names.
--
-- Not here (it needs the full stack and curl): over HTTP the function is reachable only with the
-- service-role key, and a signed-in author's direct request for an object of the bucket fails.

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

create function pg_temp.as_service(p_sql text) returns text
language sql as $$ select pg_temp.run_as('service_role', null, p_sql) $$;

create function pg_temp.u(p_name text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-' || lpad(encode(convert_to(p_name, 'UTF8'), 'hex'), 12, '0'))::uuid
$$;

grant usage on schema public to service_role;
grant select on all tables in schema public to service_role;

-- 0. Seed ------------------------------------------------------------------------------------
set constraints all deferred;

insert into events (id, slug, owner_entity_id) values (pg_temp.u('f1'), 'life-1', pg_temp.u('e1'));
insert into events (id, slug) values (pg_temp.u('a1'), 'event-1');
insert into entities (id, slug, entity_type, lifespan_event_id)
  values (pg_temp.u('e1'), 'person-1', 'person', pg_temp.u('f1'));

insert into assets (id, storage_key, content_hash, media_type, byte_size, status)
  select pg_temp.u('x' || n), 'assets/' || pg_temp.u('x' || n), repeat('a', 64), 'image/png', 10, 'verified'
  from generate_series(1, 5) n;
insert into assets (id, storage_key, media_type, byte_size, status)
  values (pg_temp.u('x6'), 'tmp/' || pg_temp.u('x6'), 'image/png', 10, 'pending');

insert into entity_versions (entity_id, revision, display_name, about, about_schema_version, about_text, about_search, about_refs)
  values (pg_temp.u('e1'), 1, 'Person 1', '{"type":"doc","content":[]}'::jsonb, 1, '', '',
          jsonb_build_object('assets', jsonb_build_array(pg_temp.u('x4'))));
insert into event_versions (event_id, revision, title, kind, display_class)
  values (pg_temp.u('f1'), 1, 'Life 1', 'duration', 'lifespan');
insert into event_versions (event_id, revision, title, kind, display_class, body, body_schema_version, body_text, body_search, body_refs) values
  (pg_temp.u('a1'), 1, 'An event', 'momentary', 'event', '{"type":"doc","content":[]}'::jsonb, 1, '', '',
     jsonb_build_object('assets', jsonb_build_array(pg_temp.u('x3')))),
  (pg_temp.u('a1'), 2, 'An event, revised', 'momentary', 'event', '{"type":"doc","content":[]}'::jsonb, 1, '', '',
     jsonb_build_object('assets', jsonb_build_array(pg_temp.u('x6'))));
insert into event_assets (event_id, revision, asset_id, caption, classification) values
  (pg_temp.u('a1'), 1, pg_temp.u('x1'), 'The route', 'map'),
  (pg_temp.u('a1'), 2, pg_temp.u('x2'), 'The wadi', 'place');

insert into releases (id, input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
  values (pg_temp.u('c1'), 'h1', 'c', 'n', 'k', 's'), (pg_temp.u('c2'), 'h2', 'c', 'n', 'k', 's');
insert into release_items (release_id, item_type, item_id, revision) values
  (pg_temp.u('c1'), 'entity', pg_temp.u('e1'), 1), (pg_temp.u('c1'), 'event', pg_temp.u('f1'), 1),
  (pg_temp.u('c1'), 'event', pg_temp.u('a1'), 1),
  (pg_temp.u('c2'), 'entity', pg_temp.u('e1'), 1), (pg_temp.u('c2'), 'event', pg_temp.u('f1'), 1),
  (pg_temp.u('c2'), 'event', pg_temp.u('a1'), 2);
update releases set number = 1, published_at = now() where id = pg_temp.u('c1');
update site_state set current_release_id = pg_temp.u('c1');

set constraints all immediate;
set constraints all deferred;

-- 1. tw_released_asset ------------------------------------------------------------------------
select pg_temp.chk('an asset attached to a pinned event revision is served',
  pg_temp.as_service(format($q$select storage_key from public.tw_released_asset(%L, %L)$q$, pg_temp.u('c1'), pg_temp.u('x1'))),
  'OK:assets/' || pg_temp.u('x1'));
select pg_temp.chk('...with its media type',
  pg_temp.as_service(format($q$select media_type from public.tw_released_asset(%L, %L)$q$, pg_temp.u('c1'), pg_temp.u('x1'))), 'OK:image/png');
select pg_temp.chk('an asset in the rich text of a pinned event revision is served',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_asset(%L, %L)$q$, pg_temp.u('c1'), pg_temp.u('x3'))), 'OK:1');
select pg_temp.chk('an asset in the rich text of a pinned entity is served',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_asset(%L, %L)$q$, pg_temp.u('c1'), pg_temp.u('x4'))), 'OK:1');
select pg_temp.chk('an asset attached only to a revision the release does not pin is not served',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_asset(%L, %L)$q$, pg_temp.u('c1'), pg_temp.u('x2'))), 'OK:0');
select pg_temp.chk('...but the candidate that pins that revision does serve it',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_asset(%L, %L)$q$, pg_temp.u('c2'), pg_temp.u('x2'))), 'OK:1');
select pg_temp.chk('a verified asset that no release holds is not served',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_asset(%L, %L)$q$, pg_temp.u('c1'), pg_temp.u('x5'))), 'OK:0');
select pg_temp.chk('an upload that is not verified is never served, though a pinned text names it',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_asset(%L, %L)$q$, pg_temp.u('c2'), pg_temp.u('x6'))), 'OK:0');
select pg_temp.chk('an asset is not served under a release that does not exist',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_asset(%L, %L)$q$, pg_temp.u('ff'), pg_temp.u('x1'))), 'OK:0');
select pg_temp.chk('a revision pinned by no release does not serve the asset it names (c1 does not pin a1 revision 2)',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_asset(%L, %L)$q$, pg_temp.u('c1'), pg_temp.u('x6'))), 'OK:0');
select pg_temp.chk('the function is read-only: stable and security invoker',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',', provolatile::text, prosecdef::text) from pg_proc where proname = 'tw_released_asset'$q$),
  'OK:s,false');

-- 2. Access: service_role only ----------------------------------------------------------------
select pg_temp.chk('anon cannot execute tw_released_asset',
  pg_temp.run_as('anon', null, format($q$select count(*) from public.tw_released_asset(%L, %L)$q$, pg_temp.u('c1'), pg_temp.u('x1'))), 'ERR:42501');
select pg_temp.chk('authenticated cannot execute tw_released_asset',
  pg_temp.run_as('authenticated', null, format($q$select count(*) from public.tw_released_asset(%L, %L)$q$, pg_temp.u('c1'), pg_temp.u('x1'))), 'ERR:42501');
select pg_temp.chk('service_role can, and nobody else does, PUBLIC included',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',',
      has_function_privilege('service_role', 'public.tw_released_asset(uuid, uuid)', 'execute'),
      has_function_privilege('anon', 'public.tw_released_asset(uuid, uuid)', 'execute'),
      has_function_privilege('authenticated', 'public.tw_released_asset(uuid, uuid)', 'execute'),
      (select count(*) from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
        where p.proname = 'tw_released_asset' and a.grantee = 0))$q$),
  'OK:t,f,f,0');

-- 3. An attachment still needs a verified asset (the M6 trigger), and an upload can be deleted -
select pg_temp.chk('an unverified upload cannot be attached to an event revision',
  pg_temp.run_as('postgres', null, format($q$insert into event_assets (event_id, revision, asset_id) values (%L, 2, %L)$q$, pg_temp.u('a1'), pg_temp.u('x6'))),
  'ERR:23514');
select pg_temp.chk('an unverified upload can be deleted (the cleanup script)',
  pg_temp.run_as('service_role', null, format($q$delete from public.assets where id = %L$q$, pg_temp.u('x6'))), 'OK:1');
select pg_temp.chk('a verified asset cannot be deleted',
  pg_temp.run_as('service_role', null, format($q$delete from public.assets where id = %L$q$, pg_temp.u('x5'))), 'ERR:23001');

\o
\pset format aligned
select n, case when ok then 'PASS' else 'FAIL' end as result, label, got from results order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from results;
rollback;
