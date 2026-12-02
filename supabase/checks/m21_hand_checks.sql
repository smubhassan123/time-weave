-- M21 hand checks: tw_write_component_result.
--
-- Run against the LOCAL stack only, as the postgres role:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 \
--        -f supabase/checks/m21_hand_checks.sql
--
-- Everything runs in one transaction that ends in ROLLBACK, so no data is left behind. Each
-- check goes through pg_temp.run_as(), which switches role (and the JWT claims PostgREST would
-- set), runs one statement inside a sub-transaction, and reports 'OK:<value>' or
-- 'ERR:<sqlstate>:<message>'. The results table at the end lists every check; any row with
-- ok = false is a failure. The same helpers as supabase/checks/m06_hand_checks.sql.
--
-- The payload is written by hand in the shape src/server/repo/results.ts `write` sends. REST/RPC
-- over HTTP needs the full stack and curl, so it is not here: `POST $API_URL/rest/v1/rpc/
-- tw_write_component_result` with the anon key must answer 401 or 403 (permission denied).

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
      get diagnostics v = row_count;   -- rows touched by the last statement
    end if;
    reset role;
    return 'OK:' || coalesce(v, '');
  exception when others then
    reset role;
    return 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
end;
$$;

-- Records a check. p_expect is a prefix of the result, e.g. 'OK:3' or 'ERR:42501'.
create function pg_temp.chk(p_label text, p_got text, p_expect text) returns void
language sql as $$
  insert into pg_temp.results (label, ok, got) values (p_label, p_got like p_expect || '%', p_got);
$$;

create temp table ids as select
  '00000000-0000-4000-8000-0000000000aa'::uuid as author_user,
  '00000000-0000-4000-8000-0000000000bb'::uuid as other_user,
  '00000000-0000-4000-8000-000000000f01'::uuid as ev1,
  '00000000-0000-4000-8000-000000000f02'::uuid as ev2;
grant select on pg_temp.ids to public;

insert into auth.users (id, aud, role, email)
  select author_user, 'authenticated', 'authenticated', 'm21-author@example.test' from ids
  union all select other_user, 'authenticated', 'authenticated', 'm21-other@example.test' from ids;
insert into authors (user_id) select author_user from ids;
select set_config('app.author', format('{"sub":"%s","role":"authenticated","aal":"aal1"}', author_user), false) from ids;
select set_config('app.other', format('{"sub":"%s","role":"authenticated","aal":"aal1"}', other_user), false) from ids;

insert into events (id, slug) select ev1, 'm21-event-one' from ids union all select ev2, 'm21-event-two' from ids;
insert into event_versions (event_id, revision, title, kind, display_class)
  select ev1, 1, 'One', 'momentary', 'event' from ids union all select ev2, 1, 'Two', 'duration', 'period' from ids;

-- A payload with two events and three explanations. The input hash picks the result.
create function pg_temp.payload(p_hash text, p_artifact text) returns jsonb
language sql as $$
  select jsonb_build_object(
    'result', jsonb_build_object('input_hash', p_hash, 'normalizer_version', 'n1', 'compiler_version', 'k1',
      'solver_version', 's1', 'point_count', 4, 'edge_count', 3, 'graph_artifact_key', p_artifact),
    'events', jsonb_build_array(
      jsonb_build_object('event_id', (select ev1 from ids), 'start_window', '[100,100]', 'end_window', '[100,100]',
        'start_bound_kind', 'exact', 'end_bound_kind', 'exact', 'possible_extent', '[100,100]', 'definite_core', '[100,100]'),
      jsonb_build_object('event_id', (select ev2 from ids), 'start_window', '(,)', 'end_window', '(200,)',
        'start_bound_kind', 'unbounded', 'end_bound_kind', 'lower_only', 'possible_extent', '(,)', 'definite_core', 'empty')),
    'explanations', jsonb_build_array(
      jsonb_build_object('event_id', (select ev1 from ids), 'endpoint', 'start', 'side', 'lower',
        'chain', jsonb_build_object('steps', jsonb_build_array(), 'ruleIds', jsonb_build_array())),
      jsonb_build_object('event_id', (select ev1 from ids), 'endpoint', 'start', 'side', 'upper',
        'chain', jsonb_build_object('steps', jsonb_build_array(), 'ruleIds', jsonb_build_array())),
      jsonb_build_object('event_id', (select ev2 from ids), 'endpoint', 'end', 'side', 'lower',
        'chain', jsonb_build_object('steps', jsonb_build_array(), 'ruleIds', jsonb_build_array()))));
$$;

create function pg_temp.write_as_author(p_payload jsonb) returns text
language sql as $$
  select pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$select public.tw_write_component_result(%L::jsonb)::text$q$, p_payload));
$$;

-- What the tables hold, for the checks below: results, events, explanations.
create function pg_temp.counts() returns text
language sql as $$
  select pg_temp.run_as('postgres', null, $q$select concat_ws(',',
    (select count(*) from component_results), (select count(*) from resolved_events),
    (select count(*) from bound_explanations))$q$);
$$;

-- 1. Access --------------------------------------------------------------------------------
select pg_temp.chk('anon cannot execute the function',
  pg_temp.run_as('anon', null, format($q$select public.tw_write_component_result(%L::jsonb)::text$q$, pg_temp.payload('h0', 'graphs/h0'))),
  'ERR:42501');
select pg_temp.chk('only authenticated can execute it (not anon, public, or service_role)',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',',
      has_function_privilege('authenticated', 'public.tw_write_component_result(jsonb)', 'execute'),
      has_function_privilege('anon', 'public.tw_write_component_result(jsonb)', 'execute'),
      has_function_privilege('service_role', 'public.tw_write_component_result(jsonb)', 'execute'),
      (select count(*) from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
        where p.proname = 'tw_write_component_result' and a.grantee = 0))$q$),   -- grantee 0 is PUBLIC
  'OK:t,f,f,0');
select pg_temp.chk('the function is security invoker, so row-level security applies',
  pg_temp.run_as('postgres', null, $q$select (not prosecdef)::text from pg_proc where proname = 'tw_write_component_result'$q$), 'OK:true');
select pg_temp.chk('a signed-in user who is not the author is refused by row-level security',
  pg_temp.run_as('authenticated', current_setting('app.other'),
    format($q$select public.tw_write_component_result(%L::jsonb)::text$q$, pg_temp.payload('h0', 'graphs/h0'))),
  'ERR:42501');
select pg_temp.chk('...and nothing was written by the refused calls', pg_temp.counts(), 'OK:0,0,0');

-- 2. A good payload is written whole -------------------------------------------------------------
select pg_temp.chk('the author writes a result with its events and explanations in one call',
  pg_temp.write_as_author(pg_temp.payload('h1', 'graphs/h1/n1-k1-s1.json')), 'OK:');
select pg_temp.chk('...one result, two events, three explanations', pg_temp.counts(), 'OK:1,2,3');
select pg_temp.chk('...the result row holds the payload values and the returned id is its id',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',', input_hash, normalizer_version, compiler_version, solver_version,
      point_count, edge_count, graph_artifact_key,
      (select count(*) from resolved_events e where e.component_result_id = c.id),
      (select count(*) from bound_explanations x where x.component_result_id = c.id))
    from component_results c where input_hash = 'h1'$q$),
  'OK:h1,n1,k1,s1,4,3,graphs/h1/n1-k1-s1.json,2,3');
select pg_temp.chk('...the windows keep their inclusivity and the kinds are the ones given',
  pg_temp.run_as('postgres', null, format($q$select concat_ws(' ', start_window::text, end_window::text, start_bound_kind,
      end_bound_kind, possible_extent::text, definite_core::text) from resolved_events where event_id = %L$q$, (select ev2 from ids))),
  'OK:(,) (200,) unbounded lower_only (,) empty');
select pg_temp.chk('...the result is not linked to any release, so readers cannot reach it',
  pg_temp.run_as('postgres', null, $q$select count(*) from release_components$q$), 'OK:0');
select pg_temp.chk('...an explanation chain is stored as given',
  pg_temp.run_as('postgres', null, $q$select chain::text from bound_explanations where side = 'upper'$q$),
  'OK:{"steps": [], "ruleIds": []}');

-- 3. A bad payload writes nothing ------------------------------------------------------------------
-- Each of these fails at a different step, so the result row (written first) is rolled back with it.
select pg_temp.chk('a window that disagrees with its bound kind fails and rolls back the result row',
  pg_temp.write_as_author(jsonb_set(pg_temp.payload('h2', 'graphs/h2'), '{events,1,end_bound_kind}', '"exact"')), 'ERR:23514');
select pg_temp.chk('an empty start window fails', 
  pg_temp.write_as_author(jsonb_set(pg_temp.payload('h2', 'graphs/h2'), '{events,0,start_window}', '"empty"')), 'ERR:23514');
select pg_temp.chk('an explanation for an event that was not written fails (foreign key)',
  pg_temp.write_as_author(jsonb_set(pg_temp.payload('h2', 'graphs/h2'), '{explanations,2,event_id}', '"00000000-0000-4000-8000-000000000fff"')), 'ERR:23503');
select pg_temp.chk('the same explanation twice fails (unique)',
  pg_temp.write_as_author(jsonb_set(pg_temp.payload('h2', 'graphs/h2'), '{explanations,1,side}', '"lower"')), 'ERR:23505');
select pg_temp.chk('an explanation with neither chain nor artifact key fails',
  pg_temp.write_as_author(jsonb_set(pg_temp.payload('h2', 'graphs/h2'), '{explanations,0,chain}', 'null')), 'ERR:23514');
select pg_temp.chk('a missing required result value fails',
  pg_temp.write_as_author(pg_temp.payload('h2', 'graphs/h2') #- '{result,graph_artifact_key}'), 'ERR:23502');
select pg_temp.chk('a payload with a key the function does not know fails',
  pg_temp.write_as_author(pg_temp.payload('h2', 'graphs/h2') || '{"releases":[]}'), 'ERR:22023');
select pg_temp.chk('a payload with no events list fails', pg_temp.write_as_author(pg_temp.payload('h2', 'graphs/h2') - 'events'), 'ERR:22023');
select pg_temp.chk('a payload that is not an object fails', pg_temp.write_as_author('[]'::jsonb), 'ERR:22023');
select pg_temp.chk('a result for the same inputs again (a second tab) returns the stored result and writes nothing',
  pg_temp.write_as_author(pg_temp.payload('h1', 'graphs/h1/other.json')),
  'OK:' || (select id::text from component_results where input_hash = 'h1'));
select pg_temp.chk('a second result with the same graph artifact key fails (unique)',
  pg_temp.write_as_author(pg_temp.payload('h3', 'graphs/h1/n1-k1-s1.json')), 'ERR:23505');
select pg_temp.chk('...none of the failed calls left a result, event, or explanation behind', pg_temp.counts(), 'OK:1,2,3');
select pg_temp.chk('...and a good payload still writes after the failures',
  pg_temp.write_as_author(pg_temp.payload('h4', 'graphs/h4/n1-k1-s1.json')), 'OK:');
select pg_temp.chk('...now two results, four events, six explanations', pg_temp.counts(), 'OK:2,4,6');

-- 4. Linking freezes what the function wrote (M6 trigger, M21 write order) ------------------------------
insert into releases (input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
  values ('rh', 'c1', 'n1', 'k1', 's1');
insert into release_components (release_id, component_result_id)
  select (select id from releases where input_hash = 'rh'), (select id from component_results where input_hash = 'h4');
select pg_temp.chk('a linked result takes no more events or explanations',
  pg_temp.run_as('authenticated', current_setting('app.author'), format($q$insert into bound_explanations
      (component_result_id, event_id, endpoint, side, chain)
      select id, %L, 'end', 'upper', '{}' from component_results where input_hash = 'h4'$q$, (select ev1 from ids))),
  'ERR:23001');

\o
\pset format aligned
select n, case when ok then 'PASS' else 'FAIL' end as result, label, got from results order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from results;
rollback;
