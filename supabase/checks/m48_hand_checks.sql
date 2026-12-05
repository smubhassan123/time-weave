-- M48a hand checks: tw_prune_release and the operation guard (ADR 0001 "Release retention";
-- ADR 0002 "Releases and results"), behind `npm run cleanup -- --prune-releases`.
--
-- Run against the LOCAL stack only, as the postgres role:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 \
--        -f supabase/checks/m48_hand_checks.sql
--
-- Everything runs in one transaction that ends in ROLLBACK, so no data is left behind. The
-- helpers are the same as in supabase/checks/m46_hand_checks.sql. Any row of the results table
-- with ok = false is a failure.
--
-- The seed is three releases: r1 (published, number 1, the oldest), r2 (published, number 2,
-- parent r1, live) and c3 (a candidate that never published). r1 has two items, a link to one
-- component result, one search document and the publish operation that made it (succeeded).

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

insert into releases (id, input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
  values (pg_temp.u('r1'), 'h1', 'c', 'n', 'k', 's');
insert into releases (id, parent_release_id, input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
  values (pg_temp.u('r2'), pg_temp.u('r1'), 'h2', 'c', 'n', 'k', 's'),
         (pg_temp.u('c3'), pg_temp.u('r2'), 'h3', 'c', 'n', 'k', 's');

insert into component_results (id, input_hash, normalizer_version, compiler_version, solver_version, point_count, edge_count, graph_artifact_key)
  values (pg_temp.u('k1'), 'g1', 'n', 'k', 's', 2, 1, 'graphs/g1/n-k-s.json');
insert into release_items (release_id, item_type, item_id, revision) values
  (pg_temp.u('r1'), 'entity', pg_temp.u('e1'), 1), (pg_temp.u('r1'), 'event', pg_temp.u('f1'), 1),
  (pg_temp.u('r2'), 'entity', pg_temp.u('e1'), 1), (pg_temp.u('c3'), 'entity', pg_temp.u('e1'), 1);
insert into release_components (release_id, component_result_id) values
  (pg_temp.u('r1'), pg_temp.u('k1')), (pg_temp.u('r2'), pg_temp.u('k1'));
insert into release_search_documents (release_id, target_type, target_id, label, name_search)
  values (pg_temp.u('r1'), 'entity', pg_temp.u('e1'), 'Person 1', 'person 1');

insert into operations (id, kind, parent_release_id) values (pg_temp.u('o1'), 'publish', null);
insert into operations (id, kind, parent_release_id) values (pg_temp.u('o2'), 'publish', pg_temp.u('r1'));

update releases set number = 1, published_at = now() where id = pg_temp.u('r1');
update releases set number = 2, published_at = now() where id = pg_temp.u('r2');
update site_state set current_release_id = pg_temp.u('r2');
update operations set status = 'succeeded', release_id = pg_temp.u('r1'), finished_at = now() where id = pg_temp.u('o1');
update operations set status = 'succeeded', release_id = pg_temp.u('r2'), finished_at = now() where id = pg_temp.u('o2');

set constraints all immediate;
set constraints all deferred;

-- 1. The live release is refused ------------------------------------------------------------
select pg_temp.chk('the live release cannot be pruned',
  pg_temp.as_service(format($q$select public.tw_prune_release(%L)::text$q$, pg_temp.u('r2'))),
  'ERR:23001:tw_prune_release: release ' || pg_temp.u('r2') || ' is the live release');
select pg_temp.chk('...and nothing was deleted',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',', (select count(*) from releases), (select count(*) from release_items), (select count(*) from release_components))$q$),
  'OK:3,4,2');
select pg_temp.chk('a release that does not exist is refused',
  pg_temp.as_service(format($q$select public.tw_prune_release(%L)::text$q$, pg_temp.u('ff'))),
  'ERR:22023');

-- 2. An old release goes, with its children -------------------------------------------------
select pg_temp.chk('release 1 can be pruned, and the answer counts what went with it',
  pg_temp.as_service(format($q$select public.tw_prune_release(%L)::text$q$, pg_temp.u('r1'))),
  'OK:{"items": 2, "number": 1, "components": 1, "operations": 1, "searchDocuments": 1}');
select pg_temp.chk('the release row is gone',
  pg_temp.run_as('postgres', null, format($q$select count(*) from releases where id = %L$q$, pg_temp.u('r1'))), 'OK:0');
select pg_temp.chk('its items, component links and search documents are gone',
  pg_temp.run_as('postgres', null, format($q$select concat_ws(',',
      (select count(*) from release_items where release_id = %L),
      (select count(*) from release_components where release_id = %L),
      (select count(*) from release_search_documents where release_id = %L))$q$, pg_temp.u('r1'), pg_temp.u('r1'), pg_temp.u('r1'))),
  'OK:0,0,0');
select pg_temp.chk('the live release keeps its items and links',
  pg_temp.run_as('postgres', null, format($q$select concat_ws(',',
      (select count(*) from release_items where release_id = %L),
      (select count(*) from release_components where release_id = %L))$q$, pg_temp.u('r2'), pg_temp.u('r2'))),
  'OK:1,1');
select pg_temp.chk('the shared component result is kept (release 2 still uses it)',
  pg_temp.run_as('postgres', null, $q$select count(*) from component_results$q$), 'OK:1');
select pg_temp.chk('the parent link of release 2 became null',
  pg_temp.run_as('postgres', null, format($q$select (parent_release_id is null)::text from releases where id = %L$q$, pg_temp.u('r2'))), 'OK:true');
select pg_temp.chk('release 2 is unchanged otherwise: still published and live',
  pg_temp.run_as('postgres', null, format($q$select concat_ws(',', r.number, (s.current_release_id = r.id)::text)
      from releases r, site_state s where r.id = %L$q$, pg_temp.u('r2'))), 'OK:2,true');
select pg_temp.chk('both operations are kept, and the pruned one no longer names its release',
  pg_temp.run_as('postgres', null, format($q$select concat_ws(',', (select count(*) from operations),
      (select (release_id is null)::text from operations where id = %L),
      (select (release_id = %L)::text from operations where id = %L))$q$, pg_temp.u('o1'), pg_temp.u('r2'), pg_temp.u('o2'))),
  'OK:2,true,true');
select pg_temp.chk('the pruned operation keeps its status',
  pg_temp.run_as('postgres', null, format($q$select status from operations where id = %L$q$, pg_temp.u('o1'))), 'OK:succeeded');

-- 3. A candidate that never published can be pruned ----------------------------------------
select pg_temp.chk('a candidate can be pruned',
  pg_temp.as_service(format($q$select public.tw_prune_release(%L)::text$q$, pg_temp.u('c3'))),
  'OK:{"items": 1, "number": null, "components": 0, "operations": 0, "searchDocuments": 0}');

-- 4. Who may call it -------------------------------------------------------------------------
select pg_temp.chk('anon cannot execute tw_prune_release',
  pg_temp.run_as('anon', null, format($q$select public.tw_prune_release(%L)::text$q$, pg_temp.u('r2'))), 'ERR:42501');
select pg_temp.chk('authenticated cannot execute tw_prune_release',
  pg_temp.run_as('authenticated', null, format($q$select public.tw_prune_release(%L)::text$q$, pg_temp.u('r2'))), 'ERR:42501');
select pg_temp.chk('service_role can, and nobody else does, PUBLIC included',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',',
      has_function_privilege('service_role', 'public.tw_prune_release(uuid)', 'execute'),
      has_function_privilege('anon', 'public.tw_prune_release(uuid)', 'execute'),
      has_function_privilege('authenticated', 'public.tw_prune_release(uuid)', 'execute'),
      (select count(*) from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
        where p.proname = 'tw_prune_release' and a.grantee = 0))$q$),
  'OK:t,f,f,0');
select pg_temp.chk('the function is security invoker, so it needs no more than the service role has',
  pg_temp.run_as('postgres', null, $q$select prosecdef::text from pg_proc where proname = 'tw_prune_release'$q$), 'OK:false');

-- 5. The operation rules that the dropped check used to hold --------------------------------
select pg_temp.chk('a succeeded operation without a release cannot be inserted',
  pg_temp.run_as('postgres', null, $q$insert into operations (kind, status, finished_at) values ('publish', 'succeeded', now())$q$), 'ERR:23514');
insert into operations (id, kind) values (pg_temp.u('o3'), 'publish');
select pg_temp.chk('a running operation cannot finish as succeeded without a release',
  pg_temp.run_as('postgres', null, format($q$update operations set status = 'succeeded', finished_at = now() where id = %L$q$, pg_temp.u('o3'))), 'ERR:23514');
select pg_temp.chk('...and can finish as failed',
  pg_temp.run_as('postgres', null, format($q$update operations set status = 'failed', failure_reason = 'processing_error', finished_at = now() where id = %L$q$, pg_temp.u('o3'))), 'OK:1');
select pg_temp.chk('a finished operation is still immutable after a prune',
  pg_temp.run_as('postgres', null, format($q$update operations set notes = 'x' where id = %L$q$, pg_temp.u('o1'))), 'ERR:23001');
select pg_temp.chk('...and still cannot be pointed at a release again',
  pg_temp.run_as('postgres', null, format($q$update operations set release_id = %L where id = %L$q$, pg_temp.u('r2'), pg_temp.u('o1'))), 'ERR:23001');
select pg_temp.chk('the check constraint is gone and the guard trigger fires on insert and update',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',',
      (select count(*) from pg_constraint where conrelid = 'public.operations'::regclass and conname = 'operations_check2'),
      (select count(*) from pg_trigger where tgrelid = 'public.operations'::regclass and tgname = 'operations_guard' and (tgtype & 4) <> 0 and (tgtype & 16) <> 0))$q$),
  'OK:0,1');

\o
\pset format aligned
select n, case when ok then 'PASS' else 'FAIL' end as result, label, got from results order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from results;
rollback;
