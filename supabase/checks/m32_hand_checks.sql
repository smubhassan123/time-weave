-- M32 hand checks: the three release-pinned read functions of the public read API
-- (tw_released_participations, tw_released_participants, tw_released_events).
--
-- Run against the LOCAL stack only, as the postgres role:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 \
--        -f supabase/checks/m32_hand_checks.sql
--
-- Everything runs in one transaction that ends in ROLLBACK, so no data is left behind. Each
-- check goes through pg_temp.run_as(), which switches role (and the JWT claims PostgREST would
-- set), runs one statement inside a sub-transaction, and reports 'OK:<value>' or
-- 'ERR:<sqlstate>:<message>'. The results table at the end lists every check; any row with
-- ok = false is a failure. The helpers are the same as in supabase/checks/m22_hand_checks.sql.
-- To debug a failing check, delete the `\o /dev/null` line so the seeding output shows.
--
-- The seed is one published release (number 1) and one candidate (no number) over three
-- people, their lifespans, and five events. Participation b1 has two revisions: the published
-- release pins revision 1, the candidate pins revision 2 (whose headline ends in `-r2`).
-- The candidate also pins one participation (b7) and one event (a5) the published release
-- does not. The deferred triggers (first revision, lifespan class) are checked at the end of
-- the seed, so the seed itself is valid data.
--
-- Not here (it needs the full stack and curl): over HTTP the three functions are reachable
-- only with the service-role key: `POST $API_URL/rest/v1/rpc/tw_released_events` with the
-- anon key must answer 401 or 403 (permission denied).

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

-- 0. Seed ------------------------------------------------------------------------------------
set constraints all deferred;

insert into entities (id, slug, entity_type, lifespan_event_id)
  select pg_temp.u('e' || n), 'person-' || n, 'person', pg_temp.u('f' || n) from generate_series(1, 3) n;
insert into events (id, slug, owner_entity_id)
  select pg_temp.u('f' || n), 'life-' || n, pg_temp.u('e' || n) from generate_series(1, 3) n;
insert into events (id, slug) select pg_temp.u('a' || n), 'event-' || n from generate_series(1, 5) n;

insert into entity_versions (entity_id, revision, display_name)
  select pg_temp.u('e' || n), 1, 'Person ' || n from generate_series(1, 3) n;
insert into event_versions (event_id, revision, title, kind, display_class)
  select pg_temp.u('f' || n), 1, 'Life ' || n, 'duration', 'lifespan' from generate_series(1, 3) n;
insert into event_versions (event_id, revision, title, kind, display_class) values
  (pg_temp.u('a1'), 1, 'A battle', 'momentary', 'event'),
  (pg_temp.u('a2'), 1, 'An age', 'duration', 'period'),
  (pg_temp.u('a2'), 2, 'An age, now a phase', 'duration', 'phase'),   -- only the candidate pins this
  (pg_temp.u('a3'), 1, 'Another age', 'duration', 'period'),
  (pg_temp.u('a4'), 1, 'A phase', 'duration', 'phase'),
  (pg_temp.u('a5'), 1, 'A third age', 'duration', 'period');          -- only the candidate pins this

-- b1: e1 at a1 (two revisions); b2: e2 at a1; b3, b5: e3 at a1; b4: e1 at a1 in another role;
-- b6: e2 at a2; b7: e1 at a2 (only the candidate pins it).
insert into participations (id, entity_id, event_id, role_key) values
  (pg_temp.u('b1'), pg_temp.u('e1'), pg_temp.u('a1'), 'combatant'),
  (pg_temp.u('b2'), pg_temp.u('e2'), pg_temp.u('a1'), 'participant'),
  (pg_temp.u('b3'), pg_temp.u('e3'), pg_temp.u('a1'), 'companion'),
  (pg_temp.u('b4'), pg_temp.u('e1'), pg_temp.u('a1'), 'leader'),
  (pg_temp.u('b5'), pg_temp.u('e3'), pg_temp.u('a1'), 'combatant'),
  (pg_temp.u('b6'), pg_temp.u('e2'), pg_temp.u('a2'), 'participant'),
  (pg_temp.u('b7'), pg_temp.u('e1'), pg_temp.u('a2'), 'companion');

insert into participation_versions
  (participation_id, revision, entity_id, event_id, role_key, headline, editorial_order,
   narrative, narrative_schema_version, narrative_text, narrative_search, narrative_refs)
  select pg_temp.u('b1'), 1, pg_temp.u('e1'), pg_temp.u('a1'), 'combatant', 'b1-r1', 2,
         '{"type":"doc","content":[]}'::jsonb, 1, 'secret narrative', 'secret narrative', '{}'::jsonb;
insert into participation_versions
  (participation_id, revision, entity_id, event_id, role_key, headline, editorial_order) values
  (pg_temp.u('b1'), 2, pg_temp.u('e1'), pg_temp.u('a1'), 'combatant', 'b1-r2', 1),
  (pg_temp.u('b2'), 1, pg_temp.u('e2'), pg_temp.u('a1'), 'participant', 'b2', 2),
  (pg_temp.u('b3'), 1, pg_temp.u('e3'), pg_temp.u('a1'), 'companion', 'b3', 1),
  (pg_temp.u('b4'), 1, pg_temp.u('e1'), pg_temp.u('a1'), 'leader', 'b4', 2),
  (pg_temp.u('b5'), 1, pg_temp.u('e3'), pg_temp.u('a1'), 'combatant', 'b5', 3),
  (pg_temp.u('b6'), 1, pg_temp.u('e2'), pg_temp.u('a2'), 'participant', 'b6', 0),
  (pg_temp.u('b7'), 1, pg_temp.u('e1'), pg_temp.u('a2'), 'companion', 'b7', 0);

-- Two candidates as the builder writes them, their items, and then the first one is published.
insert into releases (id, parent_release_id, input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
  values (pg_temp.u('c1'), null, 'h1', 'c1', 'n1', 'k1', 's1'),
         (pg_temp.u('c2'), null, 'h2', 'c1', 'n1', 'k1', 's1');
insert into release_items (release_id, item_type, item_id, revision)
  select pg_temp.u('c1'), 'entity', pg_temp.u('e' || n), 1 from generate_series(1, 3) n
  union all select pg_temp.u('c1'), 'event', pg_temp.u('f' || n), 1 from generate_series(1, 3) n
  union all select pg_temp.u('c1'), 'event', pg_temp.u('a' || n), 1 from generate_series(1, 4) n
  union all select pg_temp.u('c1'), 'participation', pg_temp.u('b' || n), 1 from generate_series(1, 6) n;
insert into release_items (release_id, item_type, item_id, revision)
  select pg_temp.u('c2'), 'entity', pg_temp.u('e' || n), 1 from generate_series(1, 3) n
  union all select pg_temp.u('c2'), 'event', pg_temp.u('f' || n), 1 from generate_series(1, 3) n
  union all select pg_temp.u('c2'), 'event', pg_temp.u('a' || n), case when n = 2 then 2 else 1 end from generate_series(1, 5) n
  union all select pg_temp.u('c2'), 'participation', pg_temp.u('b' || n), case when n = 1 then 2 else 1 end from generate_series(1, 7) n;
update releases set number = 1, published_at = now() where id = pg_temp.u('c1');
update site_state set current_release_id = pg_temp.u('c1');

-- The seed is valid data: the deferred triggers (first revision, lifespan class) pass now.
set constraints all immediate;
set constraints all deferred;

-- 1. tw_released_participations ---------------------------------------------------------------
select pg_temp.chk('participations: the published release gives the pinned revisions of an entity, not revision 2',
  pg_temp.as_service(format($q$select string_agg(headline, ',') from (select headline from public.tw_released_participations(%L, array[%L::uuid]) offset 0) s$q$,
    pg_temp.u('c1'), pg_temp.u('e1'))), 'OK:b1-r1,b4');
select pg_temp.chk('...the revision-2 headline appears for no entity of the published release',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_participations(%L, array[%L::uuid, %L::uuid, %L::uuid]) where headline like '%%-r2' or revision <> 1$q$,
    pg_temp.u('c1'), pg_temp.u('e1'), pg_temp.u('e2'), pg_temp.u('e3'))), 'OK:0');
select pg_temp.chk('...and the candidate, asked by its own id, pins revision 2',
  pg_temp.as_service(format($q$select string_agg(headline || '/' || revision, ',') from (select * from public.tw_released_participations(%L, array[%L::uuid]) offset 0) s$q$,
    pg_temp.u('c2'), pg_temp.u('e1'))), 'OK:b7/1,b1-r2/2,b4/1');
select pg_temp.chk('...ordered by entity, editorial order, event, participation',
  pg_temp.as_service(format($q$select string_agg(headline, ',') from (select headline from public.tw_released_participations(%L, array[%L::uuid, %L::uuid, %L::uuid]) offset 0) s$q$,
    pg_temp.u('c1'), pg_temp.u('e3'), pg_temp.u('e2'), pg_temp.u('e1'))), 'OK:b1-r1,b4,b6,b2,b3,b5');
select pg_temp.chk('...filters by p_event_id',
  pg_temp.as_service(format($q$select string_agg(headline, ',') from (select headline from public.tw_released_participations(%L, array[%L::uuid, %L::uuid, %L::uuid], %L) offset 0) s$q$,
    pg_temp.u('c1'), pg_temp.u('e1'), pg_temp.u('e2'), pg_temp.u('e3'), pg_temp.u('a2'))), 'OK:b6');
select pg_temp.chk('...gives nothing for an entity not asked for',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_participations(%L, array[%L::uuid])$q$,
    pg_temp.u('c1'), pg_temp.u('f1'))), 'OK:0');
select pg_temp.chk('...never returns what only the candidate pins, called with the published release id',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_participations(%L, array[%L::uuid], %L)$q$,
    pg_temp.u('c1'), pg_temp.u('e1'), pg_temp.u('a2'))), 'OK:0');
select pg_temp.chk('...and nothing for a release id that does not exist',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_participations(%L, array[%L::uuid])$q$,
    pg_temp.u('ff'), pg_temp.u('e1'))), 'OK:0');
select pg_temp.chk('...has no narrative column, and no row carries narrative text',
  pg_temp.as_service(format($q$select concat_ws(',',
      (pg_get_function_result('public.tw_released_participations(uuid, uuid[], uuid)'::regprocedure) like '%%narrative%%')::text,
      (select count(*) from public.tw_released_participations(%L, array[%L::uuid]) r where r::text like '%%secret%%'))$q$,
    pg_temp.u('c1'), pg_temp.u('e1'))), 'OK:false,0');
select pg_temp.chk('...is read-only: stable and security invoker',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',', provolatile::text, prosecdef::text) from pg_proc where proname = 'tw_released_participations'$q$),
  'OK:s,false');

-- 2. tw_released_participants -----------------------------------------------------------------
-- The pinned participations of a1 in key order: b3 (1,e3), b1 (2,e1), b4 (2,e1), b2 (2,e2), b5 (3,e3).
select pg_temp.chk('participants: the whole list in (editorial_order, entity_id, participation_id) order, with the total',
  pg_temp.as_service(format($q$select string_agg(headline || '/' || total, ',') from (select * from public.tw_released_participants(%L, %L, 10) offset 0) s$q$,
    pg_temp.u('c1'), pg_temp.u('a1'))), 'OK:b3/5,b1-r1/5,b4/5,b2/5,b5/5');
select pg_temp.chk('...the limit is honoured, and the total still counts every row',
  pg_temp.as_service(format($q$select string_agg(headline || '/' || total, ',') from (select * from public.tw_released_participants(%L, %L, 2) offset 0) s$q$,
    pg_temp.u('c1'), pg_temp.u('a1'))), 'OK:b3/5,b1-r1/5');
select pg_temp.chk('...the next page starts after the position, with no repeat and no gap (the same order and entity, the next participation)',
  pg_temp.as_service(format($q$select string_agg(headline, ',') from (select * from public.tw_released_participants(%L, %L, 2, null, 2, %L, %L) offset 0) s$q$,
    pg_temp.u('c1'), pg_temp.u('a1'), pg_temp.u('e1'), pg_temp.u('b1'))), 'OK:b4,b2');
select pg_temp.chk('...the last page is short, and an exhausted position gives nothing',
  pg_temp.as_service(format($q$select concat_ws('|',
      (select string_agg(headline, ',') from (select * from public.tw_released_participants(%L, %L, 2, null, 2, %L, %L) offset 0) s),
      (select count(*) from public.tw_released_participants(%L, %L, 2, null, 3, %L, %L)))$q$,
    pg_temp.u('c1'), pg_temp.u('a1'), pg_temp.u('e2'), pg_temp.u('b2'),
    pg_temp.u('c1'), pg_temp.u('a1'), pg_temp.u('e3'), pg_temp.u('b5'))), 'OK:b5|0');
-- Walks a whole list a page at a time the way the server does: each page continues after the
-- last row of the one before, and the pages are joined with '|'.
create function pg_temp.walk(p_release uuid, p_event uuid, p_size integer) returns text
language plpgsql as $$
declare
  v_o integer;
  v_e uuid;
  v_p uuid;
  v_page text;
  v_all text := '';
  v_rows integer;
begin
  loop
    select string_agg(headline, ',' order by editorial_order, entity_id, participation_id), count(*)
      into v_page, v_rows
      from public.tw_released_participants(p_release, p_event, p_size, null,
             v_o, v_e, v_p);
    exit when v_rows = 0;
    v_all := v_all || case when v_all = '' then '' else '|' end || v_page;
    select editorial_order, entity_id, participation_id into v_o, v_e, v_p
      from public.tw_released_participants(p_release, p_event, p_size, null, v_o, v_e, v_p)
      order by editorial_order desc, entity_id desc, participation_id desc limit 1;
  end loop;
  return v_all;
end;
$$;
select pg_temp.chk('...paging in threes visits every participation once, in order',
  pg_temp.run_as('postgres', null, format($q$select pg_temp.walk(%L, %L, 3)$q$, pg_temp.u('c1'), pg_temp.u('a1'))), 'OK:b3,b1-r1,b4|b2,b5');
select pg_temp.chk('...paging one at a time gives the same order',
  pg_temp.run_as('postgres', null, format($q$select pg_temp.walk(%L, %L, 1)$q$, pg_temp.u('c1'), pg_temp.u('a1'))), 'OK:b3|b1-r1|b4|b2|b5');
select pg_temp.chk('...the total excludes the excluded entity, and so does the list',
  pg_temp.as_service(format($q$select string_agg(headline || '/' || total, ',') from (select * from public.tw_released_participants(%L, %L, 10, %L) offset 0) s$q$,
    pg_temp.u('c1'), pg_temp.u('a1'), pg_temp.u('e1'))), 'OK:b3/3,b2/3,b5/3');
select pg_temp.chk('...an event the release pins only for the candidate has nothing in the published release',
  pg_temp.as_service(format($q$select concat_ws(',',
      (select count(*) from public.tw_released_participants(%L, %L, 10)),
      (select string_agg(headline || '/' || total, ',') from (select * from public.tw_released_participants(%L, %L, 10) offset 0) s))$q$,
    pg_temp.u('c1'), pg_temp.u('a5'), pg_temp.u('c1'), pg_temp.u('a2'))), 'OK:0,b6/1');
select pg_temp.chk('...never shows the revision-2 headline, and the candidate asked by its own id does',
  pg_temp.as_service(format($q$select concat_ws('|',
      (select count(*) from public.tw_released_participants(%L, %L, 10) where headline like '%%-r2'),
      (select string_agg(headline, ',') from (select * from public.tw_released_participants(%L, %L, 10) offset 0) s))$q$,
    pg_temp.u('c1'), pg_temp.u('a1'), pg_temp.u('c2'), pg_temp.u('a1'))), 'OK:0|b1-r2,b3,b4,b2,b5');
select pg_temp.chk('...has no narrative column, and is read-only',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',',
      (pg_get_function_result(p.oid) like '%narrative%')::text, p.provolatile::text, p.prosecdef::text)
    from pg_proc p where proname = 'tw_released_participants'$q$), 'OK:false,s,false');

-- 3. tw_released_events -----------------------------------------------------------------------
select pg_temp.chk('events: only the pinned events of the class (the period that became a phase in revision 2 is a period here)',
  pg_temp.as_service(format($q$select string_agg(event_id::text || '/' || revision, ',') from (select * from public.tw_released_events(%L, 'period') offset 0) s$q$,
    pg_temp.u('c1'))), 'OK:' || pg_temp.u('a2') || '/1,' || pg_temp.u('a3') || '/1');
select pg_temp.chk('...the phase class has the one phase the release pins, not the revision-2 phase',
  pg_temp.as_service(format($q$select string_agg(event_id::text || '/' || revision, ',') from public.tw_released_events(%L, 'phase')$q$,
    pg_temp.u('c1'))), 'OK:' || pg_temp.u('a4') || '/1');
select pg_temp.chk('...the lifespan class has the three lifespans',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_events(%L, 'lifespan')$q$, pg_temp.u('c1'))), 'OK:3');
select pg_temp.chk('...a class with nothing pinned is empty, and so is an unknown release',
  pg_temp.as_service(format($q$select (select count(*) from public.tw_released_events(%L, 'tenure'))::text || (select count(*) from public.tw_released_events(%L, 'period'))::text$q$,
    pg_temp.u('c1'), pg_temp.u('ff'))), 'OK:00');
select pg_temp.chk('...never returns what only the candidate pins (a5, the phase revision of a2), called with the published release id',
  pg_temp.as_service(format($q$select count(*) from public.tw_released_events(%L, 'period') where event_id = %L or event_id = %L and revision = 2$q$,
    pg_temp.u('c1'), pg_temp.u('a5'), pg_temp.u('a2'))), 'OK:0');
select pg_temp.chk('...and the candidate, asked by its own id, sees its own pins',
  pg_temp.as_service(format($q$select (select string_agg(event_id::text || '/' || revision, ',') from (select * from public.tw_released_events(%L, 'period') offset 0) s) || '|' ||
      (select string_agg(event_id::text || '/' || revision, ',') from (select * from public.tw_released_events(%L, 'phase') offset 0) s)$q$,
    pg_temp.u('c2'), pg_temp.u('c2'))),
  'OK:' || pg_temp.u('a3') || '/1,' || pg_temp.u('a5') || '/1|' || pg_temp.u('a2') || '/2,' || pg_temp.u('a4') || '/1');

-- 4. Access: service_role only ----------------------------------------------------------------
select pg_temp.chk('anon cannot execute tw_released_participations',
  pg_temp.run_as('anon', null, format($q$select count(*) from public.tw_released_participations(%L, array[%L::uuid])$q$, pg_temp.u('c1'), pg_temp.u('e1'))), 'ERR:42501');
select pg_temp.chk('anon cannot execute tw_released_participants',
  pg_temp.run_as('anon', null, format($q$select count(*) from public.tw_released_participants(%L, %L, 10)$q$, pg_temp.u('c1'), pg_temp.u('a1'))), 'ERR:42501');
select pg_temp.chk('anon cannot execute tw_released_events',
  pg_temp.run_as('anon', null, format($q$select count(*) from public.tw_released_events(%L, 'period')$q$, pg_temp.u('c1'))), 'ERR:42501');
select pg_temp.chk('authenticated cannot execute tw_released_participations',
  pg_temp.run_as('authenticated', null, format($q$select count(*) from public.tw_released_participations(%L, array[%L::uuid])$q$, pg_temp.u('c1'), pg_temp.u('e1'))), 'ERR:42501');
select pg_temp.chk('authenticated cannot execute tw_released_participants',
  pg_temp.run_as('authenticated', null, format($q$select count(*) from public.tw_released_participants(%L, %L, 10)$q$, pg_temp.u('c1'), pg_temp.u('a1'))), 'ERR:42501');
select pg_temp.chk('authenticated cannot execute tw_released_events',
  pg_temp.run_as('authenticated', null, format($q$select count(*) from public.tw_released_events(%L, 'period')$q$, pg_temp.u('c1'))), 'ERR:42501');
select pg_temp.chk('service_role can execute all three',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',',
      has_function_privilege('service_role', 'public.tw_released_participations(uuid, uuid[], uuid)', 'execute'),
      has_function_privilege('service_role', 'public.tw_released_participants(uuid, uuid, integer, uuid, integer, uuid, uuid, text, text)', 'execute'),
      has_function_privilege('service_role', 'public.tw_released_events(uuid, text)', 'execute'))$q$),
  'OK:t,t,t');
select pg_temp.chk('...and nobody else does, PUBLIC included',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',',
      has_function_privilege('anon', 'public.tw_released_events(uuid, text)', 'execute'),
      has_function_privilege('authenticated', 'public.tw_released_events(uuid, text)', 'execute'),
      (select count(*) from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
        where p.proname like 'tw_released_%' and a.grantee = 0))$q$),   -- grantee 0 is PUBLIC
  'OK:f,f,0');

\o
\pset format aligned
select n, case when ok then 'PASS' else 'FAIL' end as result, label, got from results order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from results;
rollback;
