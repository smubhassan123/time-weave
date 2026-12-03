-- M37 hand checks: the cast of an event and the events inside it (20261203090000_event_cast.sql).
--
-- Run against the LOCAL stack only, as the postgres role:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 \
--        -f supabase/checks/m37_hand_checks.sql
--
-- Everything runs in one transaction that ends in ROLLBACK, so no data is left behind. The
-- helpers are the same as in m32_hand_checks.sql: pg_temp.run_as() switches role, runs one
-- statement in a sub-transaction and reports 'OK:<value>' or 'ERR:<sqlstate>:<message>'; the
-- results table at the end lists every check and any row with ok = false is a failure.
--
-- The seed is one published release (c1) and one candidate (c2). Event a1 has five pinned
-- participations (b1..b5) by three people and a group:
--   b1 e1 combatant (order 1)   b2 e2 combatant (2)   b3 e3 companion, labelled "on the march" (3)
--   b4 e4 participant, a group (4)   b5 e1 leader (5), implied rules off
-- Names (name_search): e1 "ali ibn abi talib", e2 "abu bakr", e3 "talha", e4 "quraysh".
-- Containment rules: r1 a2 in a1 (pinned by both), r2 a3 in a1 (c1 pins the rule but not the
-- event a3), r3 a1 in a5 (the other direction), r4 a6 equals a1 (not containment), r5 a7 in a1
-- (only the candidate pins the rule).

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

-- Runs a select as the service role, the one role that may read released data.
create function pg_temp.as_service(p_sql text) returns text
language sql as $$ select pg_temp.run_as('service_role', null, p_sql) $$;

-- The ids, readable: e = entity, f = lifespan event, a = event, b = participation, c = release.
--   e1 e2 e3 (people)   f1 f2 f3 (their lifespans)   a1 event, a2 a3 periods, a4 phase, a5 period
--   b1..b7 (participations)   c1 published release 1   c2 candidate
create function pg_temp.u(p_name text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-' || lpad(encode(convert_to(p_name, 'UTF8'), 'hex'), 12, '0'))::uuid
$$;

-- Supabase's image gives service_role every table in `public` by default (see the baseline
-- migration), and a bare Postgres does not. Stating it here changes nothing on the real stack
-- and lets the checks run on one that lacks the image's default grants.
grant usage on schema public to service_role;
grant select on all tables in schema public to service_role;

-- Seed ---------------------------------------------------------------------------------------
set constraints all deferred;

insert into entities (id, slug, entity_type, lifespan_event_id) values
  (pg_temp.u('e1'), 'ali', 'person', pg_temp.u('f1')),
  (pg_temp.u('e2'), 'abu-bakr', 'person', pg_temp.u('f2')),
  (pg_temp.u('e3'), 'talha', 'person', pg_temp.u('f3')),
  (pg_temp.u('e4'), 'quraysh', 'group', pg_temp.u('f4'));
insert into events (id, slug, owner_entity_id)
  select pg_temp.u('f' || n), 'life-' || n, pg_temp.u('e' || n) from generate_series(1, 4) n;
insert into events (id, slug) select pg_temp.u('a' || n), 'event-' || n from generate_series(1, 7) n;

insert into entity_versions (entity_id, revision, display_name, name_search) values
  (pg_temp.u('e1'), 1, 'Ali ibn Abi Talib', 'ali ibn abi talib'),
  (pg_temp.u('e2'), 1, 'Abu Bakr', 'abu bakr'),
  (pg_temp.u('e3'), 1, 'Ṭalḥa', 'talha'),
  (pg_temp.u('e4'), 1, 'The Quraysh', 'quraysh');
insert into event_versions (event_id, revision, title, kind, display_class)
  select pg_temp.u('f' || n), 1, 'Life ' || n, 'duration', 'lifespan' from generate_series(1, 4) n;
insert into event_versions (event_id, revision, title, kind, display_class)
  select pg_temp.u('a' || n), 1, 'Event ' || n, 'duration', 'event' from generate_series(1, 7) n;

insert into participations (id, entity_id, event_id, role_key) values
  (pg_temp.u('b1'), pg_temp.u('e1'), pg_temp.u('a1'), 'combatant'),
  (pg_temp.u('b2'), pg_temp.u('e2'), pg_temp.u('a1'), 'combatant'),
  (pg_temp.u('b3'), pg_temp.u('e3'), pg_temp.u('a1'), 'companion'),
  (pg_temp.u('b4'), pg_temp.u('e4'), pg_temp.u('a1'), 'participant'),
  (pg_temp.u('b5'), pg_temp.u('e1'), pg_temp.u('a1'), 'leader');
insert into participation_versions
  (participation_id, revision, entity_id, event_id, role_key, role_label, headline, editorial_order, implied_rules_enabled)
values
  (pg_temp.u('b1'), 1, pg_temp.u('e1'), pg_temp.u('a1'), 'combatant', null, 'b1', 1, true),
  (pg_temp.u('b2'), 1, pg_temp.u('e2'), pg_temp.u('a1'), 'combatant', null, 'b2', 2, true),
  (pg_temp.u('b3'), 1, pg_temp.u('e3'), pg_temp.u('a1'), 'companion', 'Companion on the march', 'b3', 3, true),
  (pg_temp.u('b4'), 1, pg_temp.u('e4'), pg_temp.u('a1'), 'participant', null, 'b4', 4, true),
  (pg_temp.u('b5'), 1, pg_temp.u('e1'), pg_temp.u('a1'), 'leader', null, 'b5', 5, false);

insert into timing_rules (id) select pg_temp.u('r' || n) from generate_series(1, 5) n;
insert into timing_rule_versions
  (rule_id, revision, kind, definition_schema_version, event_a_id, event_a_endpoint, event_b_id,
   event_b_endpoint, definition, normalization_state)
values
  (pg_temp.u('r1'), 1, 'containment', 1, pg_temp.u('a2'), null, pg_temp.u('a1'), null, '{}', 'not_required'),
  (pg_temp.u('r2'), 1, 'containment', 1, pg_temp.u('a3'), null, pg_temp.u('a1'), null, '{}', 'not_required'),
  (pg_temp.u('r3'), 1, 'containment', 1, pg_temp.u('a1'), null, pg_temp.u('a5'), null, '{}', 'not_required'),
  (pg_temp.u('r4'), 1, 'equality', 1, pg_temp.u('a6'), 'start', pg_temp.u('a1'), 'start', '{}', 'not_required'),
  (pg_temp.u('r5'), 1, 'containment', 1, pg_temp.u('a7'), null, pg_temp.u('a1'), null, '{}', 'not_required');

insert into releases (id, parent_release_id, input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
  values (pg_temp.u('c1'), null, 'h1', 'c1', 'n1', 'k1', 's1'),
         (pg_temp.u('c2'), null, 'h2', 'c1', 'n1', 'k1', 's1');
-- c1 pins every event but a3 and a7, and the rules r1..r4. c2 pins everything.
insert into release_items (release_id, item_type, item_id, revision)
  select pg_temp.u('c1'), 'entity', pg_temp.u('e' || n), 1 from generate_series(1, 4) n
  union all select pg_temp.u('c1'), 'event', pg_temp.u('f' || n), 1 from generate_series(1, 4) n
  union all select pg_temp.u('c1'), 'event', pg_temp.u('a' || n), 1 from generate_series(1, 7) n where n not in (3, 7)
  union all select pg_temp.u('c1'), 'participation', pg_temp.u('b' || n), 1 from generate_series(1, 5) n
  union all select pg_temp.u('c1'), 'timing_rule', pg_temp.u('r' || n), 1 from generate_series(1, 4) n;
insert into release_items (release_id, item_type, item_id, revision)
  select pg_temp.u('c2'), 'entity', pg_temp.u('e' || n), 1 from generate_series(1, 4) n
  union all select pg_temp.u('c2'), 'event', pg_temp.u('f' || n), 1 from generate_series(1, 4) n
  union all select pg_temp.u('c2'), 'event', pg_temp.u('a' || n), 1 from generate_series(1, 7) n
  union all select pg_temp.u('c2'), 'participation', pg_temp.u('b' || n), 1 from generate_series(1, 5) n
  union all select pg_temp.u('c2'), 'timing_rule', pg_temp.u('r' || n), 1 from generate_series(1, 5) n;
update releases set number = 1, published_at = now() where id = pg_temp.u('c1');
update site_state set current_release_id = pg_temp.u('c1');

-- The seed is valid data: the deferred triggers pass now.
set constraints all immediate;
set constraints all deferred;

-- Lists the headlines of a participants call, with the total of its first row.
create function pg_temp.heads(p_args text) returns text
language plpgsql as $$
declare v text;
begin
  execute format($q$select coalesce(string_agg(headline, ',' order by editorial_order, entity_id, participation_id), '') || '/' || coalesce(max(total)::text, '-') from public.tw_released_participants(%s)$q$, p_args) into v;
  return v;
end;
$$;

-- 1. tw_released_participations: implied_rules_enabled -------------------------------------------
select pg_temp.chk('participations: carries implied_rules_enabled per participation',
  pg_temp.as_service(format($q$select string_agg(headline || ':' || implied_rules_enabled::text, ',') from (select * from public.tw_released_participations(%L, array[%L::uuid]) offset 0) s$q$,
    pg_temp.u('c1'), pg_temp.u('e1'))), 'OK:b1:true,b5:false');
select pg_temp.chk('...and still filters by event',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_participations(%L, array[%L::uuid], %L)$q$,
    pg_temp.u('c1'), pg_temp.u('e1'), pg_temp.u('a2'))), 'OK:0');

-- 2. tw_released_participants: filters and the filtered total --------------------------------
select pg_temp.chk('participants: no filter lists all five with the total five',
  pg_temp.run_as('postgres', null, format($q$select pg_temp.heads(%L)$q$, format('%L, %L, 10', pg_temp.u('c1'), pg_temp.u('a1')))), 'OK:b1,b2,b3,b4,b5/5');
select pg_temp.chk('...the role filter keeps one role and the total counts only it',
  pg_temp.run_as('postgres', null, format($q$select pg_temp.heads(%L)$q$,
    format('%L, %L, 10, null, null, null, null, %L', pg_temp.u('c1'), pg_temp.u('a1'), 'combatant'))), 'OK:b1,b2/2');
select pg_temp.chk('...a role nobody has gives an empty list and no total row',
  pg_temp.run_as('postgres', null, format($q$select pg_temp.heads(%L)$q$,
    format('%L, %L, 10, null, null, null, null, %L', pg_temp.u('c1'), pg_temp.u('a1'), 'scribe'))), 'OK:/-');
select pg_temp.chk('...the search matches a name (both roles of the same person)',
  pg_temp.run_as('postgres', null, format($q$select pg_temp.heads(%L)$q$,
    format('%L, %L, 10, null, null, null, null, null, %L', pg_temp.u('c1'), pg_temp.u('a1'), 'ali'))), 'OK:b1,b5/2');
select pg_temp.chk('...the search matches a name without the diacritics the page sends',
  pg_temp.run_as('postgres', null, format($q$select pg_temp.heads(%L)$q$,
    format('%L, %L, 10, null, null, null, null, null, %L', pg_temp.u('c1'), pg_temp.u('a1'), 'talha'))), 'OK:b3/1');
select pg_temp.chk('...the search matches the label the participation carries',
  pg_temp.run_as('postgres', null, format($q$select pg_temp.heads(%L)$q$,
    format('%L, %L, 10, null, null, null, null, null, %L', pg_temp.u('c1'), pg_temp.u('a1'), 'march'))), 'OK:b3/1');
select pg_temp.chk('...the search matches the label of the role',
  pg_temp.run_as('postgres', null, format($q$select pg_temp.heads(%L)$q$,
    format('%L, %L, 10, null, null, null, null, null, %L', pg_temp.u('c1'), pg_temp.u('a1'), 'leader'))), 'OK:b5/1');
select pg_temp.chk('...the role and the search together both apply',
  pg_temp.run_as('postgres', null, format($q$select pg_temp.heads(%L)$q$,
    format('%L, %L, 10, null, null, null, null, %L, %L', pg_temp.u('c1'), pg_temp.u('a1'), 'combatant', 'ali'))), 'OK:b1/1');
select pg_temp.chk('...the excluded entity is left out of the filtered list and its total',
  pg_temp.run_as('postgres', null, format($q$select pg_temp.heads(%L)$q$,
    format('%L, %L, 10, %L, null, null, null, null, %L', pg_temp.u('c1'), pg_temp.u('a1'), pg_temp.u('e1'), 'ali'))), 'OK:/-');
select pg_temp.chk('...paging a filtered list: the first page, with the total of the whole filtered list',
  pg_temp.run_as('postgres', null, format($q$select pg_temp.heads(%L)$q$,
    format('%L, %L, 1, null, null, null, null, null, %L', pg_temp.u('c1'), pg_temp.u('a1'), 'ali'))), 'OK:b1/2');
select pg_temp.chk('...paging a filtered list: the next page continues after the position, and the total is still the whole filtered list',
  pg_temp.run_as('postgres', null, format($q$select pg_temp.heads(%L)$q$,
    format('%L, %L, 1, null, 1, %L, %L, null, %L', pg_temp.u('c1'), pg_temp.u('a1'), pg_temp.u('e1'), pg_temp.u('b1'), 'ali'))), 'OK:b5/2');
select pg_temp.chk('...a search matches nothing from another release: the candidate-only event has no cast in c1',
  pg_temp.run_as('postgres', null, format($q$select pg_temp.heads(%L)$q$,
    format('%L, %L, 10', pg_temp.u('c1'), pg_temp.u('a7')))), 'OK:/-');

-- 3. tw_released_participant_counts ----------------------------------------------------------
select pg_temp.chk('counts: one row per role and entity type, with the first editorial order',
  pg_temp.as_service(format($q$select string_agg(role_key || '/' || entity_type || '/' || n || '/' || first_order, ',') from (select * from public.tw_released_participant_counts(%L, %L) offset 0) s$q$,
    pg_temp.u('c1'), pg_temp.u('a1'))), 'OK:combatant/person/2/1,companion/person/1/3,leader/person/1/5,participant/group/1/4');
select pg_temp.chk('...the excluded entity''s participations are not counted',
  pg_temp.as_service(format($q$select string_agg(role_key || '/' || entity_type || '/' || n || '/' || first_order, ',') from (select * from public.tw_released_participant_counts(%L, %L, %L) offset 0) s$q$,
    pg_temp.u('c1'), pg_temp.u('a1'), pg_temp.u('e1'))), 'OK:combatant/person/1/2,companion/person/1/3,participant/group/1/4');
select pg_temp.chk('...the sums by type give the people and groups of the line',
  pg_temp.as_service(format($q$select string_agg(entity_type || ':' || n, ',') from (select entity_type, sum(n) n from public.tw_released_participant_counts(%L, %L) group by entity_type order by entity_type offset 0) s$q$,
    pg_temp.u('c1'), pg_temp.u('a1'))), 'OK:group:1,person:4');
select pg_temp.chk('...an event without a cast has no rows',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_participant_counts(%L, %L)$q$,
    pg_temp.u('c1'), pg_temp.u('a2'))), 'OK:0');

-- 4. tw_released_sub_events --------------------------------------------------------------------
select pg_temp.chk('sub-events: the pinned event a pinned containment rule puts inside the event',
  pg_temp.as_service(format($q$select string_agg(event_id::text, ',') from (select * from public.tw_released_sub_events(%L, %L) offset 0) s$q$,
    pg_temp.u('c1'), pg_temp.u('a1'))), 'OK:' || pg_temp.u('a2'));
select pg_temp.chk('...a rule whose inner event the release does not pin gives nothing (a3), nor a rule it does not pin (a7)',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_sub_events(%L, %L) where event_id in (%L, %L)$q$,
    pg_temp.u('c1'), pg_temp.u('a1'), pg_temp.u('a3'), pg_temp.u('a7'))), 'OK:0');
select pg_temp.chk('...an equality rule is not containment (a6)',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_sub_events(%L, %L) where event_id = %L$q$,
    pg_temp.u('c1'), pg_temp.u('a1'), pg_temp.u('a6'))), 'OK:0');
select pg_temp.chk('...containment reads one way: a1 is inside a5, not the reverse',
  pg_temp.as_service(format($q$select concat_ws('|',
      (select string_agg(event_id::text, ',') from public.tw_released_sub_events(%L, %L)),
      (select count(*) from public.tw_released_sub_events(%L, %L) where event_id = %L))$q$,
    pg_temp.u('c1'), pg_temp.u('a5'), pg_temp.u('c1'), pg_temp.u('a1'), pg_temp.u('a5'))), 'OK:' || pg_temp.u('a1') || '|0');
select pg_temp.chk('...the candidate, asked by its own id, sees its own pins in id order',
  pg_temp.as_service(format($q$select string_agg(event_id::text, ',') from (select * from public.tw_released_sub_events(%L, %L) offset 0) s$q$,
    pg_temp.u('c2'), pg_temp.u('a1'))), 'OK:' || pg_temp.u('a2') || ',' || pg_temp.u('a3') || ',' || pg_temp.u('a7'));
select pg_temp.chk('...an unknown release has none',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_sub_events(%L, %L)$q$,
    pg_temp.u('ff'), pg_temp.u('a1'))), 'OK:0');

-- 5. Read-only, and no narrative -------------------------------------------------------------
select pg_temp.chk('the new and changed functions are stable and security invoker',
  pg_temp.run_as('postgres', null, $q$select string_agg(proname || ':' || provolatile::text || ':' || prosecdef::text, ',' order by proname) from pg_proc
    where proname in ('tw_released_participations','tw_released_participants','tw_released_participant_counts','tw_released_sub_events')$q$),
  'OK:tw_released_participant_counts:s:false,tw_released_participants:s:false,tw_released_participations:s:false,tw_released_sub_events:s:false');
select pg_temp.chk('...and none returns a narrative or body column',
  pg_temp.run_as('postgres', null, $q$select count(*) from pg_proc p
    where proname in ('tw_released_participations','tw_released_participants','tw_released_participant_counts','tw_released_sub_events')
      and (pg_get_function_result(p.oid) like '%narrative%' or pg_get_function_result(p.oid) like '%body%')$q$), 'OK:0');
select pg_temp.chk('...and the old signatures are gone',
  pg_temp.run_as('postgres', null, $q$select count(*) from pg_proc
    where proname = 'tw_released_participants' and pronargs = 7$q$), 'OK:0');

-- 6. Access: service_role only ---------------------------------------------------------------
select pg_temp.chk('anon cannot execute tw_released_participants',
  pg_temp.run_as('anon', null, format($q$select count(*) from public.tw_released_participants(%L, %L, 10)$q$, pg_temp.u('c1'), pg_temp.u('a1'))), 'ERR:42501');
select pg_temp.chk('anon cannot execute tw_released_participant_counts',
  pg_temp.run_as('anon', null, format($q$select count(*) from public.tw_released_participant_counts(%L, %L)$q$, pg_temp.u('c1'), pg_temp.u('a1'))), 'ERR:42501');
select pg_temp.chk('anon cannot execute tw_released_sub_events',
  pg_temp.run_as('anon', null, format($q$select count(*) from public.tw_released_sub_events(%L, %L)$q$, pg_temp.u('c1'), pg_temp.u('a1'))), 'ERR:42501');
select pg_temp.chk('anon cannot execute tw_released_participations',
  pg_temp.run_as('anon', null, format($q$select count(*) from public.tw_released_participations(%L, array[%L::uuid])$q$, pg_temp.u('c1'), pg_temp.u('e1'))), 'ERR:42501');
select pg_temp.chk('authenticated cannot execute tw_released_participants',
  pg_temp.run_as('authenticated', null, format($q$select count(*) from public.tw_released_participants(%L, %L, 10)$q$, pg_temp.u('c1'), pg_temp.u('a1'))), 'ERR:42501');
select pg_temp.chk('authenticated cannot execute tw_released_participant_counts',
  pg_temp.run_as('authenticated', null, format($q$select count(*) from public.tw_released_participant_counts(%L, %L)$q$, pg_temp.u('c1'), pg_temp.u('a1'))), 'ERR:42501');
select pg_temp.chk('authenticated cannot execute tw_released_sub_events',
  pg_temp.run_as('authenticated', null, format($q$select count(*) from public.tw_released_sub_events(%L, %L)$q$, pg_temp.u('c1'), pg_temp.u('a1'))), 'ERR:42501');
select pg_temp.chk('service_role can execute all four, and nobody else (PUBLIC included) can',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',',
      has_function_privilege('service_role', 'public.tw_released_participations(uuid, uuid[], uuid)', 'execute'),
      has_function_privilege('service_role', 'public.tw_released_participants(uuid, uuid, integer, uuid, integer, uuid, uuid, text, text)', 'execute'),
      has_function_privilege('service_role', 'public.tw_released_participant_counts(uuid, uuid, uuid)', 'execute'),
      has_function_privilege('service_role', 'public.tw_released_sub_events(uuid, uuid)', 'execute'),
      has_function_privilege('anon', 'public.tw_released_sub_events(uuid, uuid)', 'execute'),
      has_function_privilege('authenticated', 'public.tw_released_participant_counts(uuid, uuid, uuid)', 'execute'),
      (select count(*) from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
        where p.proname like 'tw_released_%' and a.grantee = 0))$q$),   -- grantee 0 is PUBLIC
  'OK:t,t,t,t,f,f,0');

\o
\pset format aligned
select n, case when ok then 'PASS' else 'FAIL' end as result, label, got from results order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from results;
rollback;
