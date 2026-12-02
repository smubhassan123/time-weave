-- M6 hand checks (ADR 0004 hand checks, M6 acceptance criteria, ADR 0002 membership query).
--
-- Run against the LOCAL stack only, as the postgres role:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 \
--        -f supabase/checks/m06_hand_checks.sql
--
-- Everything runs in one transaction that ends in ROLLBACK, so no data is left behind. Each
-- check goes through pg_temp.run_as(), which switches role (and the JWT claims PostgREST would
-- set), runs one statement inside a sub-transaction, and reports 'OK:<value>' or
-- 'ERR:<sqlstate>:<message>'. The results table at the end lists every check; any row with
-- ok = false is a failure.
--
-- REST checks (anon key against /rest/v1/<table>) need curl, so they are not in this file:
--   for t in <M6 tables>; do curl -s "$API_URL/rest/v1/$t?select=*" -H "apikey: $ANON_KEY"; done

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

-- Fixture ids -------------------------------------------------------------------------------
create temp table ids as select
  '00000000-0000-4000-8000-0000000000e1'::uuid as e1,
  '00000000-0000-4000-8000-0000000000e2'::uuid as e2,
  '00000000-0000-4000-8000-0000000000a1'::uuid as asset_ok,
  '00000000-0000-4000-8000-0000000000a2'::uuid as asset_pending,
  '00000000-0000-4000-8000-0000000000b1'::uuid as rel1,
  '00000000-0000-4000-8000-0000000000b2'::uuid as rel2,
  '00000000-0000-4000-8000-0000000000b3'::uuid as rel3,
  '00000000-0000-4000-8000-0000000000c1'::uuid as cr1,
  '00000000-0000-4000-8000-0000000000c2'::uuid as cr2,
  '00000000-0000-4000-8000-0000000000d1'::uuid as rule1,
  '00000000-0000-4000-8000-0000000000f1'::uuid as op1,
  '00000000-0000-4000-8000-0000000000aa'::uuid as author_user,
  '00000000-0000-4000-8000-0000000000bb'::uuid as other_user;
grant select on pg_temp.ids to public;

-- 0. Fixtures (as postgres): one row in every M6 table -------------------------------------
insert into events (id, slug) select e1, 'm6-check-one' from ids union all select e2, 'm6-check-two' from ids;
insert into event_versions (event_id, revision, title, kind, display_class)
  select e1, 1, 'One', 'momentary', 'event' from ids
  union all select e2, 1, 'Two', 'momentary', 'event' from ids;

insert into timing_rules (id) select rule1 from ids;
insert into timing_rule_versions (rule_id, revision, kind, definition_schema_version, event_a_id,
                                  definition, normalization_state)
  select rule1, 1, 'occurrence_window', 1, e1, '{"lower":"90","upper":"110"}', 'not_required' from ids;

insert into assets (id, storage_key, content_hash, media_type, byte_size, status)
  select asset_ok, 'assets/' || asset_ok, repeat('a', 64), 'image/png', 10, 'verified' from ids;
insert into assets (id, storage_key, media_type, byte_size)
  select asset_pending, 'tmp/' || asset_pending, 'image/png', 10 from ids;
insert into event_assets (event_id, revision, asset_id, caption) select e1, 1, asset_ok, 'cap' from ids;

insert into releases (id, input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
  select rel1, 'h1', 'c1', 'n1', 'k1', 's1' from ids;
insert into release_items (release_id, item_type, item_id, revision)
  select rel1, 'event', e1, 1 from ids union all select rel1, 'event', e2, 1 from ids
  union all select rel1, 'timing_rule', rule1, 1 from ids;
insert into release_search_documents (release_id, target_type, target_id, label, name_search)
  select rel1, 'event', e1, 'One', 'one' from ids;

insert into component_results (id, input_hash, normalizer_version, compiler_version, solver_version,
                               point_count, edge_count, graph_artifact_key)
  select cr1, 'ih1', 'n1', 'k1', 's1', 2, 1, 'graphs/ih1' from ids;
insert into resolved_events (component_result_id, event_id, start_window, end_window,
                             start_bound_kind, end_bound_kind, possible_extent, definite_core)
  select cr1, e1, numrange(100,100,'[]'), numrange(100,100,'[]'), 'exact', 'exact',
         numrange(100,100,'[]'), 'empty'::numrange from ids
  union all
  select cr1, e2, numrange(NULL,NULL,'()'), numrange(200,NULL,'()'), 'unbounded', 'lower_only',
         numrange(NULL,NULL,'()'), numrange(150,160,'[)') from ids;
insert into bound_explanations (component_result_id, event_id, endpoint, side, chain)
  select cr1, e1, 'start', 'lower', '{"rules":[]}' from ids;
-- A result's rows are written before it is linked to a release (they are frozen afterwards).
insert into release_components (release_id, component_result_id) select rel1, cr1 from ids;
insert into operations (id, kind, status, notes) select op1, 'publish', 'running', 'fixture' from ids;

-- Fires the deferred first-revision and lifespan checks now instead of at commit.
set constraints all immediate;
set constraints all deferred;
select pg_temp.chk('fixtures insert cleanly and deferred checks pass',
                   pg_temp.run_as('postgres', null, 'set constraints all immediate'), 'OK:');

-- Acceptance 1: numrange(100,100,'[]') stores and overlaps a viewport containing 100 --------
select pg_temp.chk('singleton stored: start_window = [100,100]',
  pg_temp.run_as('postgres', null,
    $q$select start_window::text from resolved_events r join ids on r.event_id = ids.e1$q$),
  'OK:[100,100]');
select pg_temp.chk('singleton overlaps viewport [90,110)',
  pg_temp.run_as('postgres', null,
    $q$select count(*) from resolved_events where possible_extent && numrange(90,110,'[)')$q$), 'OK:2');
select pg_temp.chk('singleton overlaps viewport [100,101) (lower end inclusive)',
  pg_temp.run_as('postgres', null,
    $q$select count(*) filter (where event_id = (select e1 from ids)) from resolved_events
       where possible_extent && numrange(100,101,'[)')$q$), 'OK:1');
select pg_temp.chk('singleton does not overlap viewport [0,100) (upper end exclusive)',
  pg_temp.run_as('postgres', null,
    $q$select count(*) filter (where event_id = (select e1 from ids)) from resolved_events
       where possible_extent && numrange(0,100,'[)')$q$), 'OK:0');
select pg_temp.chk('GiST on possible_extent and start_window exist',
  pg_temp.run_as('postgres', null,
    $q$select count(*) from pg_indexes where schemaname = 'public' and indexname in
       ('resolved_possible_extent_gist','resolved_start_window_gist') and indexdef like '%USING gist%'$q$), 'OK:2');

-- Acceptance 2: empty windows, unknown kinds, NaN and infinite bounds are rejected ----------
-- (each in its own sub-transaction; a successful insert would show as OK and fail the check)
create function pg_temp.ins_resolved(p_start text, p_end text, p_extent text, p_core text,
                                     p_skind text, p_ekind text) returns text
language sql as $$
  select pg_temp.run_as('postgres', null, format(
    $f$insert into resolved_events (component_result_id, event_id, start_window, end_window,
         start_bound_kind, end_bound_kind, possible_extent, definite_core)
       select %L::uuid, e1, %L::numrange, %L::numrange, %L, %L, %L::numrange, %L::numrange from ids$f$,
    (select cr2 from pg_temp.ids), p_start, p_end, p_skind, p_ekind, p_extent, p_core));
$$;
insert into component_results (id, input_hash, normalizer_version, compiler_version, solver_version,
                               point_count, edge_count, graph_artifact_key)
  select cr2, 'ih2', 'n1', 'k1', 's1', 1, 0, 'graphs/ih2' from ids;

select pg_temp.chk('empty start_window rejected', pg_temp.ins_resolved('empty','[1,2)','[1,2)','empty','bounded','bounded'), 'ERR:23514:new row for relation "resolved_events" violates check constraint "resolved_events_windows_nonempty"');
select pg_temp.chk('empty end_window rejected', pg_temp.ins_resolved('[1,2)','empty','[1,2)','empty','bounded','bounded'), 'ERR:23514:new row for relation "resolved_events" violates check constraint "resolved_events_windows_nonempty"');
select pg_temp.chk('empty possible_extent rejected', pg_temp.ins_resolved('[1,2)','[1,2)','empty','empty','bounded','bounded'), 'ERR:23514:new row for relation "resolved_events" violates check constraint "resolved_events_windows_nonempty"');
select pg_temp.chk('empty definite_core accepted', pg_temp.ins_resolved('[1,2)','[1,2)','[1,2)','empty','bounded','bounded'), 'OK');
select pg_temp.chk('unknown start_bound_kind rejected', pg_temp.ins_resolved('[1,2)','[1,2)','[1,2)','empty','midpoint','bounded'), 'ERR:23514');
select pg_temp.chk('unknown end_bound_kind rejected', pg_temp.ins_resolved('[1,2)','[1,2)','[1,2)','empty','bounded',''), 'ERR:23514');
select pg_temp.chk('valid kind that disagrees with window rejected (bounded window stored as exact)', pg_temp.ins_resolved('[1,2)','[1,2)','[1,2)','empty','exact','bounded'), 'ERR:23514:new row for relation "resolved_events" violates check constraint "resolved_events_kinds_match"');
select pg_temp.chk('unbounded window stored as bounded rejected', pg_temp.ins_resolved('(,)','[1,2)','(,)','empty','bounded','bounded'), 'ERR:23514:new row for relation "resolved_events" violates check constraint "resolved_events_kinds_match"');
select pg_temp.chk('lower_only window stored as upper_only rejected', pg_temp.ins_resolved('(5,)','[1,2)','(,)','empty','upper_only','bounded'), 'ERR:23514:new row for relation "resolved_events" violates check constraint "resolved_events_kinds_match"');
select pg_temp.chk('NaN upper bound rejected', pg_temp.ins_resolved('[5,NaN)','[1,2)','[1,2)','empty','bounded','bounded'), 'ERR:23514:new row for relation "resolved_events" violates check constraint "resolved_events_ranges_finite"');
select pg_temp.chk('NaN lower bound (upper unbounded) rejected', pg_temp.ins_resolved('[NaN,)','[1,2)','[1,2)','empty','lower_only','bounded'), 'ERR:23514:new row for relation "resolved_events" violates check constraint "resolved_events_ranges_finite"');
select pg_temp.chk('Infinity upper bound rejected', pg_temp.ins_resolved('[1,Infinity)','[1,2)','[1,2)','empty','bounded','bounded'), 'ERR:23514:new row for relation "resolved_events" violates check constraint "resolved_events_ranges_finite"');
select pg_temp.chk('-Infinity lower bound rejected', pg_temp.ins_resolved('[-Infinity,1)','[1,2)','[1,2)','empty','bounded','bounded'), 'ERR:23514:new row for relation "resolved_events" violates check constraint "resolved_events_ranges_finite"');
select pg_temp.chk('NaN in definite_core rejected', pg_temp.ins_resolved('[1,2)','[1,2)','[1,2)','[NaN,NaN]','bounded','bounded'), 'ERR:23514:new row for relation "resolved_events" violates check constraint "resolved_events_ranges_finite"');
select pg_temp.chk('tw_bound_kind covers all five kinds',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',', tw_bound_kind(numrange(NULL,NULL,'()')),
     tw_bound_kind(numrange(1,NULL,'[)')), tw_bound_kind(numrange(NULL,1,'()')),
     tw_bound_kind(numrange(5,5,'[]')), tw_bound_kind(numrange(5,6,'[)')))$q$),
  'OK:unbounded,lower_only,upper_only,exact,bounded');

-- Acceptance 3: site_state holds one row ---------------------------------------------------
select pg_temp.chk('site_state seeded with exactly one row', pg_temp.run_as('postgres', null, 'select count(*) from site_state'), 'OK:1');
select pg_temp.chk('second site_state row (singleton = true) rejected', pg_temp.run_as('postgres', null, 'insert into site_state (singleton) values (true)'), 'ERR:23505');
select pg_temp.chk('site_state row (singleton = false) rejected', pg_temp.run_as('postgres', null, 'insert into site_state (singleton) values (false)'), 'ERR:23514');
select pg_temp.chk('site_state singleton = null rejected', pg_temp.run_as('postgres', null, 'insert into site_state (singleton) values (null)'), 'ERR:23502');
select pg_temp.chk('site_state delete rejected (postgres)', pg_temp.run_as('postgres', null, 'delete from site_state'), 'ERR:23001');
select pg_temp.chk('site_state truncate rejected (postgres)', pg_temp.run_as('postgres', null, 'truncate site_state'), 'ERR:23001');
select pg_temp.chk('site_state delete rejected (service_role)', pg_temp.run_as('service_role', null, 'delete from site_state'), 'ERR:23001');
select pg_temp.chk('site_state singleton cannot be updated', pg_temp.run_as('postgres', null, 'update site_state set singleton = singleton and false'), 'ERR:');

-- Acceptance 4 (SQL half): anon is refused on every M6 table --------------------------------
create temp table m6_tables as select unnest(array[
  'timing_rules','timing_rule_versions','assets','event_assets','releases','release_items',
  'site_state','component_results','resolved_events','release_components','bound_explanations',
  'operations','release_search_documents']) as t;

select pg_temp.chk('anon: select denied on ' || t,
  pg_temp.run_as('anon', null, format('select count(*) from public.%I', t)), 'ERR:42501') from m6_tables;
select pg_temp.chk('anon: insert denied on ' || t,
  pg_temp.run_as('anon', null, format('insert into public.%I select * from public.%I where false', t, t)), 'ERR:42501') from m6_tables;
select pg_temp.chk('anon: delete denied on ' || t,
  pg_temp.run_as('anon', null, format('delete from public.%I', t)), 'ERR:42501') from m6_tables;
select pg_temp.chk('anon: no table privilege of any kind on ' || t,
  pg_temp.run_as('postgres', null, format(
    $q$select count(*) from unnest(array['select','insert','update','delete','truncate','references','trigger']) p
       where has_table_privilege('anon', 'public.%I', p)$q$, t)), 'OK:0') from m6_tables;
select pg_temp.chk('anon: no policy exists for ' || t,
  pg_temp.run_as('postgres', null, format(
    $q$select count(*) from pg_policies where schemaname = 'public' and tablename = '%I'
       and ('anon' = any (roles) or 'public' = any (roles))$q$, t)), 'OK:0') from m6_tables;
select pg_temp.chk('anon: cannot execute tw_bound_kind',
  pg_temp.run_as('anon', null, $q$select public.tw_bound_kind(numrange(1,2))$q$), 'ERR:42501');
select pg_temp.chk('row-level security enabled on ' || t,
  pg_temp.run_as('postgres', null, format($q$select relrowsecurity::text from pg_class where oid = 'public.%I'::regclass$q$, t)),
  'OK:true') from m6_tables;

-- Acceptance 5a: a signed-in non-author sees nothing and cannot write -----------------------
select set_config('app.other_claims', format('{"sub":"%s","role":"authenticated","aal":"aal2"}', other_user), false) from ids;
select pg_temp.chk('non-author (aal2): sees 0 rows in ' || t,
  pg_temp.run_as('authenticated', current_setting('app.other_claims'), format('select count(*) from public.%I', t)), 'OK:0') from m6_tables;
select pg_temp.chk('non-author (aal2): delete affects 0 rows in ' || t,
  pg_temp.run_as('authenticated', current_setting('app.other_claims'),
    format('delete from public.%I', t)),
  case when t = 'site_state' then 'ERR:42501' else 'OK:0' end) from m6_tables;
select pg_temp.chk('non-author: is_author() is false',
  pg_temp.run_as('authenticated', current_setting('app.other_claims'), 'select public.is_author()::text'), 'OK:false');
select pg_temp.chk('non-author: insert timing_rules rejected by RLS',
  pg_temp.run_as('authenticated', current_setting('app.other_claims'), 'insert into timing_rules default values'), 'ERR:42501');
select pg_temp.chk('non-author: insert assets rejected by RLS',
  pg_temp.run_as('authenticated', current_setting('app.other_claims'),
    $q$insert into assets (storage_key, media_type, byte_size) values ('tmp/x','image/png',1)$q$), 'ERR:42501');
select pg_temp.chk('non-author: insert releases rejected by RLS',
  pg_temp.run_as('authenticated', current_setting('app.other_claims'),
    $q$insert into releases (input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
       values ('h','c','n','k','s')$q$), 'ERR:42501');
select pg_temp.chk('non-author: insert operations rejected by RLS',
  pg_temp.run_as('authenticated', current_setting('app.other_claims'), $q$insert into operations (kind) values ('publish')$q$), 'ERR:42501');
select pg_temp.chk('non-author: insert site_state rejected',
  pg_temp.run_as('authenticated', current_setting('app.other_claims'), 'insert into site_state (singleton) values (true)'), 'ERR:42501');

-- Acceptance 5b: the author can work at aal1 (password) and aal2 (ADR 0006); site_state is read-only --
insert into auth.users (id, aud, role, email)
  select author_user, 'authenticated', 'authenticated', 'm6-author@example.test' from ids
  union all select other_user, 'authenticated', 'authenticated', 'm6-other@example.test' from ids;
insert into authors (user_id) select author_user from ids;
select set_config('app.author_claims', format('{"sub":"%s","role":"authenticated","aal":"aal2"}', author_user), false) from ids;
select set_config('app.author_aal1', format('{"sub":"%s","role":"authenticated","aal":"aal1"}', author_user), false) from ids;
select set_config('app.author_noaal', format('{"sub":"%s","role":"authenticated"}', author_user), false) from ids;
select set_config('app.other_aal1', format('{"sub":"%s","role":"authenticated","aal":"aal1"}', other_user), false) from ids;

select pg_temp.chk('author aal2: is_author() true',
  pg_temp.run_as('authenticated', current_setting('app.author_claims'), 'select public.is_author()::text'), 'OK:true');
select pg_temp.chk('author aal1 (password only): is_author() true',
  pg_temp.run_as('authenticated', current_setting('app.author_aal1'), 'select public.is_author()::text'), 'OK:true');
select pg_temp.chk('author aal1 (password only): sees timing_rules',
  pg_temp.run_as('authenticated', current_setting('app.author_aal1'), 'select (count(*) > 0)::text from timing_rules'), 'OK:true');
select pg_temp.chk('author aal1 (password only): can insert an asset',
  pg_temp.run_as('authenticated', current_setting('app.author_aal1'),
    $q$insert into assets (storage_key, media_type, byte_size) values ('tmp/author-aal1-upload','image/png',1)$q$), 'OK');
select pg_temp.chk('author aal1 (password only): site_state update still refused',
  pg_temp.run_as('authenticated', current_setting('app.author_aal1'), 'update site_state set updated_at = now()'), 'ERR:42501');
select pg_temp.chk('author session without any aal claim: is_author() false',
  pg_temp.run_as('authenticated', current_setting('app.author_noaal'), 'select public.is_author()::text'), 'OK:false');
select pg_temp.chk('non-author at aal1: is_author() false',
  pg_temp.run_as('authenticated', current_setting('app.other_aal1'), 'select public.is_author()::text'), 'OK:false');
select pg_temp.chk('non-author at aal1: sees 0 timing_rules',
  pg_temp.run_as('authenticated', current_setting('app.other_aal1'), 'select count(*) from timing_rules'), 'OK:0');
select pg_temp.chk('non-author at aal1: insert timing_rules refused',
  pg_temp.run_as('authenticated', current_setting('app.other_aal1'), 'insert into timing_rules default values'), 'ERR:42501');
select pg_temp.chk('anon: cannot execute is_author()',
  pg_temp.run_as('anon', null, 'select public.is_author()::text'), 'ERR:42501');
select pg_temp.chk('authenticated: cannot execute tw_author_aal_ok() directly',
  pg_temp.run_as('authenticated', current_setting('app.author_aal1'), 'select public.tw_author_aal_ok()::text'), 'ERR:42501');
select pg_temp.chk('author aal2: sees all fixtures in ' || t,
  pg_temp.run_as('authenticated', current_setting('app.author_claims'), format('select (count(*) > 0)::text from public.%I', t)),
  'OK:true') from m6_tables;
select pg_temp.chk('author aal2: can insert a timing rule and its first revision',
  pg_temp.run_as('authenticated', current_setting('app.author_claims'),
    format($q$with r as (insert into timing_rules default values returning id),
            v as (insert into timing_rule_versions (rule_id, revision, kind, definition_schema_version, event_a_id,
                    definition, normalization_state)
                  select r.id, 1, 'occurrence_window', 1, %L::uuid, '{}', 'not_required' from r returning 1)
       select count(*) from v$q$, (select e1 from ids))), 'OK');
select pg_temp.chk('author aal2: can insert an asset',
  pg_temp.run_as('authenticated', current_setting('app.author_claims'),
    $q$insert into assets (storage_key, media_type, byte_size) values ('tmp/author-upload','image/png',1)$q$), 'OK');
select pg_temp.chk('author aal2: can insert a candidate release and an operation',
  pg_temp.run_as('authenticated', current_setting('app.author_claims'),
    $q$insert into releases (input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
       values ('h','c','n','k','s');
       insert into operations (kind) values ('publish')$q$), 'OK');
select pg_temp.chk('author aal2: site_state is readable',
  pg_temp.run_as('authenticated', current_setting('app.author_claims'), 'select count(*) from site_state'), 'OK:1');
select pg_temp.chk('author aal2: site_state update refused',
  pg_temp.run_as('authenticated', current_setting('app.author_claims'), 'update site_state set updated_at = now()'), 'ERR:42501');
select pg_temp.chk('author aal2: site_state insert refused',
  pg_temp.run_as('authenticated', current_setting('app.author_claims'), 'insert into site_state (singleton) values (true)'), 'ERR:42501');
select pg_temp.chk('author aal2: site_state delete refused',
  pg_temp.run_as('authenticated', current_setting('app.author_claims'), 'delete from site_state'), 'ERR:42501');
select pg_temp.chk('author aal2: only one policy on each M6 table other than site_state',
  pg_temp.run_as('postgres', null,
    $q$select string_agg(tablename || '=' || n, ',' order by tablename) from
       (select tablename, count(*) n from pg_policies where schemaname = 'public'
         and tablename in (select t from m6_tables) group by 1) s where n <> 1$q$), 'OK:');

-- Rules: kind shape checks and the first-revision deferred check ----------------------------
select pg_temp.chk('rule: occurrence_window with an endpoint rejected',
  pg_temp.run_as('postgres', null, format(
    $q$insert into timing_rule_versions (rule_id, revision, kind, definition_schema_version, event_a_id, event_a_endpoint,
         definition, normalization_state) values (%L, 2, 'occurrence_window', 1, %L, 'start', '{}', 'not_required')$q$,
    (select rule1 from ids), (select e1 from ids))), 'ERR:23514');
select pg_temp.chk('rule: containment without event_b rejected',
  pg_temp.run_as('postgres', null, format(
    $q$insert into timing_rule_versions (rule_id, revision, kind, definition_schema_version, event_a_id, event_a_endpoint,
         definition, normalization_state) values (%L, 2, 'containment', 1, %L, 'start', '{}', 'not_required')$q$,
    (select rule1 from ids), (select e1 from ids))), 'ERR:23514');
select pg_temp.chk('rule: age without year_count_form rejected',
  pg_temp.run_as('postgres', null, format(
    $q$insert into timing_rule_versions (rule_id, revision, kind, definition_schema_version, event_a_id, event_a_endpoint,
         event_b_id, event_b_endpoint, definition, source_calendar, normalization_state)
       values (%L, 2, 'age', 1, %L, 'start', %L, 'start', '{}', 'hijri', 'not_required')$q$,
    (select rule1 from ids), (select e1 from ids), (select e2 from ids))), 'ERR:23514');
select pg_temp.chk('rule: age without source_calendar rejected',
  pg_temp.run_as('postgres', null, format(
    $q$insert into timing_rule_versions (rule_id, revision, kind, definition_schema_version, event_a_id, event_a_endpoint,
         event_b_id, event_b_endpoint, definition, year_count_form, normalization_state)
       values (%L, 2, 'age', 1, %L, 'start', %L, 'start', '{}', 'age', 'not_required')$q$,
    (select rule1 from ids), (select e1 from ids), (select e2 from ids))), 'ERR:23514');
select pg_temp.chk('rule: age with year_count_form and source_calendar accepted (revision 2)',
  pg_temp.run_as('postgres', null, format(
    $q$insert into timing_rule_versions (rule_id, revision, kind, definition_schema_version, event_a_id, event_a_endpoint,
         event_b_id, event_b_endpoint, definition, year_count_form, source_calendar, normalization_state)
       values (%L, 2, 'age', 1, %L, 'start', %L, 'start', '{}', 'age', 'hijri', 'not_required')$q$,
    (select rule1 from ids), (select e1 from ids), (select e2 from ids))), 'OK');
select pg_temp.chk('rule: normalized without policy version rejected',
  pg_temp.run_as('postgres', null, format(
    $q$insert into timing_rule_versions (rule_id, revision, kind, definition_schema_version, event_a_id,
         definition, normalization_state) values (%L, 3, 'occurrence_window', 1, %L, '{}', 'normalized')$q$,
    (select rule1 from ids), (select e1 from ids))), 'ERR:23514');
select pg_temp.chk('rule: unknown kind rejected',
  pg_temp.run_as('postgres', null, format(
    $q$insert into timing_rule_versions (rule_id, revision, kind, definition_schema_version, event_a_id,
         definition, normalization_state) values (%L, 3, 'guess', 1, %L, '{}', 'not_required')$q$,
    (select rule1 from ids), (select e1 from ids))), 'ERR:23514');
select pg_temp.chk('rule: event_a / event_b endpoint indexes exist (both directions)',
  pg_temp.run_as('postgres', null,
    $q$select count(*) from pg_indexes where indexname in ('timing_rule_versions_event_a','timing_rule_versions_event_b')$q$), 'OK:2');
select pg_temp.chk('rule without any revision fails the deferred first-revision check',
  pg_temp.run_as('postgres', null, 'insert into timing_rules default values; set constraints all immediate'), 'ERR:23514');
select pg_temp.chk('rule with revision 2 only (no revision 1) fails the first-revision check',
  pg_temp.run_as('postgres', null, format(
    $q$with r as (insert into timing_rules default values returning id)
       insert into timing_rule_versions (rule_id, revision, kind, definition_schema_version, event_a_id, definition, normalization_state)
       select r.id, 2, 'occurrence_window', 1, %L::uuid, '{}', 'not_required' from r;
       set constraints all immediate$q$, (select e1 from ids))), 'ERR:23514');
select pg_temp.chk('rule with revision 1 passes the first-revision check',
  pg_temp.run_as('postgres', null, format(
    $q$with r as (insert into timing_rules default values returning id)
       insert into timing_rule_versions (rule_id, revision, kind, definition_schema_version, event_a_id, definition, normalization_state)
       select r.id, 1, 'occurrence_window', 1, %L::uuid, '{}', 'not_required' from r;
       set constraints all immediate; set constraints all deferred$q$, (select e1 from ids))), 'OK');

-- Acceptance 5c: append-only and immutability triggers apply to every role -------------------
select pg_temp.chk(format('%s: timing_rule_versions update refused', r),
  pg_temp.run_as(r, null, $q$update timing_rule_versions set original_text = 'x'$q$), 'ERR:23001')
  from unnest(array['postgres','service_role']) r;
select pg_temp.chk(format('%s: timing_rule_versions delete refused', r),
  pg_temp.run_as(r, null, 'delete from timing_rule_versions'), 'ERR:23001') from unnest(array['postgres','service_role']) r;
select pg_temp.chk('postgres: timing_rule_versions truncate refused', pg_temp.run_as('postgres', null, 'truncate timing_rule_versions'), 'ERR:23001');
select pg_temp.chk('postgres: timing_rules created_at is immutable',
  pg_temp.run_as('postgres', null, $q$update timing_rules set created_at = now() - interval '1 day'$q$), 'ERR:23001');
select pg_temp.chk('postgres: timing_rules archived_at may change (rule removal)',
  pg_temp.run_as('postgres', null, 'update timing_rules set archived_at = now()'), 'OK');
select pg_temp.chk(format('%s: event_assets update refused', r),
  pg_temp.run_as(r, null, $q$update event_assets set caption = 'x'$q$), 'ERR:23001') from unnest(array['postgres','service_role']) r;
select pg_temp.chk('postgres: event_assets delete refused', pg_temp.run_as('postgres', null, 'delete from event_assets'), 'ERR:23001');
select pg_temp.chk('event_assets: unverified (pending) asset refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into event_assets (event_id, revision, asset_id) values (%L, 1, %L)$q$, (select e2 from ids), (select asset_pending from ids))), 'ERR:23514');
select pg_temp.chk('event_assets: verified asset on a nonexistent event revision refused (foreign key)',
  pg_temp.run_as('postgres', null, format(
    $q$insert into event_assets (event_id, revision, asset_id) values (%L, 9, %L)$q$, (select e2 from ids), (select asset_ok from ids))), 'ERR:23503');
select pg_temp.chk('event_assets: verified asset accepted',
  pg_temp.run_as('postgres', null, format(
    $q$insert into event_assets (event_id, revision, asset_id, classification) values (%L, 1, %L, 'map')$q$, (select e2 from ids), (select asset_ok from ids))), 'OK');

select pg_temp.chk('assets: verified without hash rejected',
  pg_temp.run_as('postgres', null, $q$insert into assets (storage_key, media_type, byte_size, status) values ('assets/zz','a/b',1,'verified')$q$), 'ERR:23514');
select pg_temp.chk('assets: pending outside tmp/ rejected',
  pg_temp.run_as('postgres', null, $q$insert into assets (storage_key, media_type, byte_size) values ('assets/zz','a/b',1)$q$), 'ERR:23514');
select pg_temp.chk('assets: bad hash format rejected',
  pg_temp.run_as('postgres', null, $q$insert into assets (storage_key, media_type, byte_size, content_hash) values ('tmp/zz','a/b',1,'ABC')$q$), 'ERR:23514');
select pg_temp.chk('assets: verified asset update refused',
  pg_temp.run_as('postgres', null, $q$update assets set original_filename = 'x' where status = 'verified'$q$), 'ERR:23001');
select pg_temp.chk('assets: verified asset delete refused (service_role)',
  pg_temp.run_as('service_role', null, $q$delete from assets where status = 'verified'$q$), 'ERR:23001');
select pg_temp.chk('assets: pending asset becomes verified (tmp/ to assets/, with hash)',
  pg_temp.run_as('postgres', null, format(
    $q$update assets set status = 'verified', content_hash = repeat('b', 64), storage_key = 'assets/' || id where id = %L$q$, (select asset_pending from ids))), 'OK');
select pg_temp.chk('assets: now-verified asset is immutable',
  pg_temp.run_as('postgres', null, format($q$update assets set media_type = 'x/y' where id = %L$q$, (select asset_pending from ids))), 'ERR:23001');
select pg_temp.chk('assets: a pending asset can be deleted (cleanup)',
  pg_temp.run_as('postgres', null, $q$insert into assets (id, storage_key, media_type, byte_size) values (gen_random_uuid(),'tmp/del','a/b',1);
     delete from assets where storage_key = 'tmp/del'$q$), 'OK');
select pg_temp.chk('assets: rejected asset cannot become verified',
  pg_temp.run_as('postgres', null,
    $q$insert into assets (storage_key, media_type, byte_size, status) values ('tmp/rej','a/b',1,'rejected');
       update assets set status = 'verified', content_hash = repeat('c', 64), storage_key = 'assets/rej' where storage_key = 'tmp/rej'$q$), 'ERR:23001');

select pg_temp.chk(format('%s: component_results update refused', r),
  pg_temp.run_as(r, null, $q$update component_results set point_count = 99$q$), 'ERR:23001') from unnest(array['postgres','service_role']) r;
select pg_temp.chk(format('%s: resolved_events update refused', r),
  pg_temp.run_as(r, null, $q$update resolved_events set definite_core = 'empty'$q$), 'ERR:23001') from unnest(array['postgres','service_role']) r;
select pg_temp.chk(format('%s: bound_explanations update refused', r),
  pg_temp.run_as(r, null, $q$update bound_explanations set chain = '{}'$q$), 'ERR:23001') from unnest(array['postgres','service_role']) r;
select pg_temp.chk('postgres: resolved_events truncate cascade refused', pg_temp.run_as('postgres', null, 'truncate resolved_events cascade'), 'ERR:23001');
select pg_temp.chk('bound_explanations: neither chain nor artifact_key rejected',
  pg_temp.run_as('postgres', null, format(
    $q$insert into bound_explanations (component_result_id, event_id, endpoint, side) values (%L, %L, 'end', 'upper')$q$,
    (select cr2 from ids), (select e1 from ids))), 'ERR:23514');
select pg_temp.chk('bound_explanations: both chain and artifact_key rejected',
  pg_temp.run_as('postgres', null, format(
    $q$insert into bound_explanations (component_result_id, event_id, endpoint, side, chain, artifact_key)
       values (%L, %L, 'end', 'upper', '{}', 'explanations/x')$q$, (select cr2 from ids), (select e1 from ids))), 'ERR:23514');
select pg_temp.chk('bound_explanations: unknown resolved event rejected (foreign key)',
  pg_temp.run_as('postgres', null, format(
    $q$insert into bound_explanations (component_result_id, event_id, endpoint, side, chain)
       values (%L, %L, 'end', 'upper', '{}')$q$, (select cr2 from ids), (select e2 from ids))), 'ERR:23503');
select pg_temp.chk('component_results: duplicate inputs rejected',
  pg_temp.run_as('postgres', null,
    $q$insert into component_results (input_hash, normalizer_version, compiler_version, solver_version, point_count, edge_count, graph_artifact_key)
       values ('ih1','n1','k1','s1',0,0,'graphs/other')$q$), 'ERR:23505');
select pg_temp.chk('component_results: duplicate graph_artifact_key rejected',
  pg_temp.run_as('postgres', null,
    $q$insert into component_results (input_hash, normalizer_version, compiler_version, solver_version, point_count, edge_count, graph_artifact_key)
       values ('ih9','n1','k1','s1',0,0,'graphs/ih1')$q$), 'ERR:23505');
select pg_temp.chk('component_results: negative counts rejected',
  pg_temp.run_as('postgres', null,
    $q$insert into component_results (input_hash, normalizer_version, compiler_version, solver_version, point_count, edge_count, graph_artifact_key)
       values ('ih8','n1','k1','s1',-1,0,'graphs/ih8')$q$), 'ERR:23514');

-- Releases: candidate to published, immutability once published ----
select pg_temp.chk(format('release: born published refused (%s)', r),
  pg_temp.run_as(r, case r when 'authenticated' then current_setting('app.author_claims') end,
    $q$insert into releases (number, published_at, input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
       values (999, now(), 'h','c','n','k','s')$q$), 'ERR:23001')
  from unnest(array['postgres','service_role','authenticated']) r;
select pg_temp.chk(format('release: number alone on insert refused (%s)', r),
  pg_temp.run_as(r, case r when 'authenticated' then current_setting('app.author_claims') end,
    $q$insert into releases (number, input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
       values (998, 'h','c','n','k','s')$q$), 'ERR:23001')
  from unnest(array['postgres','service_role','authenticated']) r;--------------------------
select pg_temp.chk('release: number without published_at rejected on insert (insert guard fires before the check)',
  pg_temp.run_as('postgres', null, $q$insert into releases (number, input_hash, conventions_version, normalizer_version, compiler_version, solver_version) values (7,'h','c','n','k','s')$q$), 'ERR:23001');
select pg_temp.chk('release: candidate input_hash cannot change',
  pg_temp.run_as('postgres', null, format($q$update releases set input_hash = 'zzz' where id = %L$q$, (select rel1 from ids))), 'ERR:23001');
select pg_temp.chk('release: number set without published_at rejected',
  pg_temp.run_as('postgres', null, format($q$update releases set number = 1 where id = %L$q$, (select rel1 from ids))), 'ERR:23001');
select pg_temp.chk('release: candidate is publishable (number + published_at set together)',
  pg_temp.run_as('postgres', null, format($q$update releases set number = 1, published_at = now() where id = %L$q$, (select rel1 from ids))), 'OK');
select pg_temp.chk(format('release: published release %s refused', what),
  pg_temp.run_as('postgres', null, format('update releases set %s where id = %L', what_sql, (select rel1 from ids))), 'ERR:23001')
  from (values ('notes change', $$notes = 'x'$$), ('number change', 'number = 2'),
               ('unpublish', 'number = null, published_at = null'),
               ('published_at change', $$published_at = now() + interval '1 day'$$),
               ('version change', $$solver_version = 'other'$$),
               ('parent re-pointed', format('parent_release_id = %L', (select rel1 from ids)))) v(what, what_sql);
select pg_temp.chk('release: truncate cascade refused', pg_temp.run_as('postgres', null, 'truncate releases cascade'), 'ERR:23001');
select pg_temp.chk('release: plain truncate refused (referenced by foreign keys)', pg_temp.run_as('postgres', null, 'truncate releases'), 'ERR:0A000');
select pg_temp.chk('release: two candidates may share a parent (failed candidates)',
  pg_temp.run_as('postgres', null, format(
    $q$insert into releases (id, parent_release_id, input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
       values (%L, %L, 'h2','c','n','k','s'), (%L, %L, 'h3','c','n','k','s')$q$,
    (select rel2 from ids), (select rel1 from ids), (select rel3 from ids), (select rel1 from ids))), 'OK');
select pg_temp.chk('release_items: bad item_type rejected',
  pg_temp.run_as('postgres', null, format($q$insert into release_items values (%L, 'role', gen_random_uuid(), 1)$q$, (select rel2 from ids))), 'ERR:23514');
select pg_temp.chk('release_items: revision 0 rejected',
  pg_temp.run_as('postgres', null, format($q$insert into release_items values (%L, 'event', gen_random_uuid(), 0)$q$, (select rel2 from ids))), 'ERR:23514');
select pg_temp.chk('release_items: duplicate (release, type, item) rejected',
  pg_temp.run_as('postgres', null, format($q$insert into release_items values (%L, 'event', %L, 2)$q$, (select rel2 from ids), (select e1 from ids))
     || format($q$; insert into release_items values (%L, 'event', %L, 2)$q$, (select rel2 from ids), (select e1 from ids))), 'ERR:23505');
select pg_temp.chk(format('published release: %s refused (%s)', op, t),
  pg_temp.run_as(r, null, s), 'ERR:23001')
  from (values
    ('release_items', 'insert', 'postgres', format($q$insert into release_items values (%L, 'event', gen_random_uuid(), 1)$q$, (select rel1 from ids))),
    ('release_items', 'update', 'service_role', $q$update release_items set revision = 2$q$),
    ('release_items', 'delete', 'postgres', 'delete from release_items'),
    ('release_components', 'delete', 'postgres', 'delete from release_components'),
    ('release_components', 'insert', 'postgres', format($q$insert into release_components values (%L, %L)$q$, (select rel1 from ids), (select cr2 from ids))),
    ('release_search_documents', 'update', 'postgres', $q$update release_search_documents set label = 'x'$q$),
    ('release_search_documents', 'insert', 'service_role', format($q$insert into release_search_documents (release_id, target_type, target_id, label, name_search)
        values (%L, 'event', gen_random_uuid(), 'l', 'n')$q$, (select rel1 from ids)))
  ) v(t, op, r, s);
select pg_temp.chk('candidate release: items can still be written',
  pg_temp.run_as('postgres', null, format($q$insert into release_items values (%L, 'event', %L, 1)$q$, (select rel3 from ids), (select e1 from ids))), 'OK');
select pg_temp.chk('release_search_documents: bad target_type rejected',
  pg_temp.run_as('postgres', null, format($q$insert into release_search_documents (release_id, target_type, target_id, label, name_search)
     values (%L, 'source', gen_random_uuid(), 'l', 'n')$q$, (select rel3 from ids))), 'ERR:23514');
select pg_temp.chk('release_search_documents: trigram indexes exist',
  pg_temp.run_as('postgres', null, $q$select count(*) from pg_indexes where indexname in ('release_search_name_trgm','release_search_body_trgm')$q$), 'OK:2');

-- site_state pointer: only a published release can be live; the live release cannot be pruned
select pg_temp.chk('site_state: pointing at a candidate fails at commit (deferred check)',
  pg_temp.run_as('postgres', null, format(
    $q$update site_state set current_release_id = %L; set constraints all immediate$q$, (select rel3 from ids))), 'ERR:23514');
select pg_temp.chk('site_state: pointing at a published release works',
  pg_temp.run_as('postgres', null, format(
    $q$update site_state set current_release_id = %L, updated_at = now(); set constraints all immediate; set constraints all deferred$q$, (select rel1 from ids))), 'OK');
select pg_temp.chk('site_state: move the pointer and publish the candidate in one transaction (pointer first)',
  pg_temp.run_as('postgres', null, format(
    $q$update site_state set current_release_id = %L;
       update releases set number = 2, published_at = now() where id = %L;
       set constraints all immediate; set constraints all deferred$q$, (select rel2 from ids), (select rel2 from ids))), 'OK');
select pg_temp.chk('site_state: the live release cannot be deleted (on delete restrict)',
  pg_temp.run_as('postgres', null, format('delete from releases where id = %L', (select rel2 from ids))), 'ERR:23503');
select pg_temp.chk('release: a second published child of the same parent is rejected (releases_one_published_child)',
  pg_temp.run_as('postgres', null, format($q$update releases set number = 3, published_at = now() where id = %L$q$, (select rel3 from ids))), 'ERR:23505');
select pg_temp.chk('release: duplicate number rejected',
  pg_temp.run_as('postgres', null, $q$insert into releases (id, input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
       values ('00000000-0000-4000-8000-0000000000b4', 'h','c','n','k','s');
     update releases set number = 1, published_at = now() where id = '00000000-0000-4000-8000-0000000000b4'$q$), 'ERR:23505');

-- Operations ---------------------------------------------------------------------------------
select pg_temp.chk('operation: running with finished_at rejected',
  pg_temp.run_as('postgres', null, $q$insert into operations (kind, finished_at) values ('publish', now())$q$), 'ERR:23514');
select pg_temp.chk('operation: blocked without failure_reason rejected',
  pg_temp.run_as('postgres', null, $q$insert into operations (kind, status, finished_at) values ('publish', 'blocked', now())$q$), 'ERR:23514');
select pg_temp.chk('operation: succeeded without release_id rejected',
  pg_temp.run_as('postgres', null, $q$insert into operations (kind, status, finished_at) values ('publish', 'succeeded', now())$q$), 'ERR:23514');
select pg_temp.chk('operation: unknown failure_reason rejected',
  pg_temp.run_as('postgres', null, $q$insert into operations (kind, status, finished_at, failure_reason) values ('publish', 'failed', now(), 'oops')$q$), 'ERR:23514');
select pg_temp.chk('operation: report must be an object',
  pg_temp.run_as('postgres', null, $q$insert into operations (kind, report) values ('publish', '[]')$q$), 'ERR:23514');
select pg_temp.chk('operation: kind, id and started_at never change',
  pg_temp.run_as('postgres', null, $q$update operations set started_at = started_at - interval '1 day'$q$), 'ERR:23001');
select pg_temp.chk('operation: running operation can finish (blocked + report)',
  pg_temp.run_as('postgres', null, format(
    $q$update operations set status = 'blocked', failure_reason = 'contradiction', finished_at = now(), report = '{"chain":[]}' where id = %L$q$, (select op1 from ids))), 'OK');
select pg_temp.chk('operation: finished operation is immutable (postgres)',
  pg_temp.run_as('postgres', null, format($q$update operations set notes = 'x' where id = %L$q$, (select op1 from ids))), 'ERR:23001');
select pg_temp.chk('operation: finished operation is immutable (service_role)',
  pg_temp.run_as('service_role', null, format($q$update operations set status = 'running', finished_at = null, failure_reason = null where id = %L$q$, (select op1 from ids))), 'ERR:23001');

-- ADR 0002 membership hand check -------------------------------------------------------------
-- Finds every event pinned in a release's release_items that does not have exactly one
-- component result among the release's components ('missing' = none, 'overlapping' = more
-- than one), and every resolved event in a release's components that the release does not
-- pin ('not_in_release'). The publish validator (M21) must produce zero rows.
create view pg_temp.membership_violations as
with included as (
  select ri.release_id, ri.item_id as event_id
  from public.release_items ri
  where ri.item_type = 'event'
), membership as (
  select i.release_id, i.event_id, count(re.component_result_id) as component_count
  from included i
  left join public.release_components rc on rc.release_id = i.release_id
  left join public.resolved_events re
         on re.component_result_id = rc.component_result_id and re.event_id = i.event_id
  group by i.release_id, i.event_id
)
select release_id, event_id,
       case when component_count = 0 then 'missing' else 'overlapping' end as problem
from membership
where component_count <> 1
union all
select rc.release_id, re.event_id, 'not_in_release'
from public.release_components rc
join public.resolved_events re on re.component_result_id = rc.component_result_id
left join public.release_items ri
       on ri.release_id = rc.release_id and ri.item_type = 'event' and ri.item_id = re.event_id
where ri.item_id is null;

select pg_temp.chk('membership query: release 1 (e1, e2 each in exactly cr1) has no violations',
  pg_temp.run_as('postgres', null, format('select count(*) from pg_temp.membership_violations where release_id = %L', (select rel1 from ids))), 'OK:0');
-- rel3: pins e1 only; give it cr1 (e1 and e2) and cr2 (e1 again) so e1 overlaps and e2 is extra
insert into release_components (release_id, component_result_id) select rel3, cr1 from ids union all select rel3, cr2 from ids;
select pg_temp.chk('membership query: finds overlapping (e1 in two components) and not_in_release (e2)',
  pg_temp.run_as('postgres', null, format(
    $q$select string_agg(problem, ',' order by problem) from pg_temp.membership_violations where release_id = %L$q$, (select rel3 from ids))),
  'OK:not_in_release,overlapping');
delete from release_components where release_id = (select rel3 from ids);
select pg_temp.chk('membership query: finds missing (e1 pinned, no component holds it)',
  pg_temp.run_as('postgres', null, format(
    $q$select string_agg(problem, ',' order by problem) from pg_temp.membership_violations where release_id = %L$q$, (select rel3 from ids))),
  'OK:missing');

-- Results linked to a release are frozen against insert and delete of their rows (cr1 is used
-- by published release rel1 and by candidate rel3 at this point, cr2 only by rel3 until the
-- release_components rows were removed above: relink it to test the candidate case).
select pg_temp.chk(format('result used by a published release: resolved_events insert refused (%s)', r),
  pg_temp.run_as(r, null, format($q$insert into resolved_events (component_result_id, event_id, start_window, end_window,
       start_bound_kind, end_bound_kind, possible_extent, definite_core)
     values (%L, %L, '[1,2)', '[1,2)', 'bounded', 'bounded', '[1,2)', 'empty')$q$, (select cr1 from ids), (select e2 from ids))), 'ERR:23001')
  from unnest(array['postgres','service_role']) r;
select pg_temp.chk('result used by a release: resolved_events delete refused',
  pg_temp.run_as('postgres', null, format('delete from resolved_events where component_result_id = %L', (select cr1 from ids))), 'ERR:23001');
select pg_temp.chk('result used by a release: bound_explanations insert refused',
  pg_temp.run_as('service_role', null, format($q$insert into bound_explanations (component_result_id, event_id, endpoint, side, chain)
     values (%L, %L, 'end', 'upper', '{}')$q$, (select cr1 from ids), (select e1 from ids))), 'ERR:23001');
select pg_temp.chk('result used by a release: bound_explanations delete refused',
  pg_temp.run_as('postgres', null, format('delete from bound_explanations where component_result_id = %L', (select cr1 from ids))), 'ERR:23001');
select pg_temp.chk('author aal2: cannot insert or delete rows of a used result either',
  pg_temp.run_as('authenticated', current_setting('app.author_claims'), format('delete from resolved_events where component_result_id = %L', (select cr1 from ids))), 'ERR:23001');
insert into release_components (release_id, component_result_id) select rel3, cr2 from ids;
select pg_temp.chk('result used only by a candidate release: resolved_events delete refused',
  pg_temp.run_as('postgres', null, format('delete from resolved_events where component_result_id = %L', (select cr2 from ids))), 'ERR:23001');
delete from release_components where release_id = (select rel3 from ids);
select pg_temp.chk('unlinked result: resolved_events can be inserted (builder writes rows before linking)',
  pg_temp.run_as('postgres', null, format($q$insert into resolved_events (component_result_id, event_id, start_window, end_window,
       start_bound_kind, end_bound_kind, possible_extent, definite_core)
     values (%L, %L, '[1,2)', '[1,2)', 'bounded', 'bounded', '[1,2)', 'empty')$q$, (select cr2 from ids), (select e2 from ids))), 'OK');
select pg_temp.chk('unlinked result: bound_explanations can be inserted and deleted',
  pg_temp.run_as('postgres', null, format($q$insert into bound_explanations (component_result_id, event_id, endpoint, side, chain)
     values (%1$L, %2$L, 'end', 'upper', '{}');
     delete from bound_explanations where component_result_id = %1$L$q$, (select cr2 from ids), (select e2 from ids))), 'OK');
select pg_temp.chk('unlinked result: a resolved_events row can be deleted',
  pg_temp.run_as('postgres', null, format('delete from resolved_events where component_result_id = %L and event_id = %L', (select cr2 from ids), (select e2 from ids))), 'OK:1');
select pg_temp.chk('whole used result cannot be deleted: foreign key from release_components wins (23503) over the cascade guard',
  pg_temp.run_as('postgres', null, format('delete from component_results where id = %L', (select cr1 from ids))), 'ERR:23503');

-- Pruning: deleting a release cascades its children; results go only when unused -------------
select pg_temp.chk('prune: a component result used by a release cannot be deleted',
  pg_temp.run_as('postgres', null, format('delete from component_results where id = %L', (select cr1 from ids))), 'ERR:23503');
insert into operations (id, kind, status, finished_at, parent_release_id, release_id)
  select gen_random_uuid(), 'publish', 'succeeded', now(), rel1, rel1 from ids;
-- KNOWN ADR 0002 CONFLICT, for M48 to handle: pruning must delete (or rewrite) the succeeded
-- operations rows that point at a release before it deletes the release. The schema stays as
-- the ADR says.
-- KNOWN ADR 0002 CONFLICT: `operations.release_id ... on delete set null` together with
-- `check (status <> 'succeeded' or release_id is not null)` means a release that a succeeded
-- operation points at cannot be pruned until that operation row is deleted first. The row
-- below records the current behaviour (expected: check_violation); see the M6 report.
select pg_temp.chk('KNOWN: pruning a release referenced by a succeeded operation fails (23514) until the operation is deleted',
  pg_temp.run_as('postgres', null, format(
    $q$update site_state set current_release_id = null; delete from releases where id = %L$q$, (select rel1 from ids))), 'ERR:23514');
delete from operations where status = 'succeeded';
insert into operations (kind, status, finished_at, failure_reason, parent_release_id)
  select 'publish', 'failed', now(), 'stale_parent', rel1 from ids;
select pg_temp.chk('prune: delete the old release (live pointer moved to rel2); children cascade',
  pg_temp.run_as('postgres', null, format('delete from releases where id = %L', (select rel1 from ids))), 'OK');
select pg_temp.chk('prune: release_items, release_components, release_search_documents of the pruned release are gone',
  pg_temp.run_as('postgres', null, format(
    $q$select (select count(*) from release_items where release_id = %1$L)
            + (select count(*) from release_components where release_id = %1$L)
            + (select count(*) from release_search_documents where release_id = %1$L)$q$, (select rel1 from ids))), 'OK:0');
select pg_temp.chk('prune: published child release survives with parent_release_id set null',
  pg_temp.run_as('postgres', null, format('select (parent_release_id is null)::text from releases where id = %L', (select rel2 from ids))), 'OK:true');
select pg_temp.chk('prune: finished operation survives with parent_release_id set null',
  pg_temp.run_as('postgres', null, $q$select count(*) from operations where status = 'failed' and parent_release_id is null$q$), 'OK:1');
select pg_temp.chk('prune: a result no release uses can be deleted; its resolved events and explanations cascade',
  pg_temp.run_as('postgres', null, format(
    $q$delete from release_components where release_id = %L;
       delete from component_results where id = %L$q$, (select rel3 from ids), (select cr1 from ids))), 'OK');
select pg_temp.chk('prune: resolved_events and bound_explanations of the deleted result are gone',
  pg_temp.run_as('postgres', null, format(
    $q$select (select count(*) from resolved_events where component_result_id = %1$L)
            + (select count(*) from bound_explanations where component_result_id = %1$L)$q$, (select cr1 from ids))), 'OK:0');

\o
\pset format aligned
select n, case when ok then 'PASS' else 'FAIL' end as result, label, got from results order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from results;
rollback;
