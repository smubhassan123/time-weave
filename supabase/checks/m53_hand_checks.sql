-- M53 hand checks: passages in releases and the public reads behind the Quran and hadith routes,
-- migration 20261206170000_passage_releases.sql (the 'passage' item and search type,
-- tw_released_passages, tw_released_passage_links, tw_released_surah_counts).
--
-- Run against the LOCAL stack only, as the postgres role:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 \
--        -f supabase/checks/m53_hand_checks.sql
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

create function pg_temp.u(p_name text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-' || lpad(encode(convert_to(p_name, 'UTF8'), 'hex'), 12, '0'))::uuid
$$;

grant usage on schema public to service_role;
grant select on all tables in schema public to service_role;

-- 0. Seed: two releases. r1 pins Quran 8:1-4 (rev 2 of it), 8:9 and a hadith; r2 pins an older
-- revision of 8:1-4. Events e1 and e2 are linked to different revisions of 8:1-4. -------------
set constraints all deferred;

insert into events (id, slug) values (pg_temp.u('e1'), 'badr'), (pg_temp.u('e2'), 'hijra');
insert into event_versions (event_id, revision, title, kind, display_class) values
  (pg_temp.u('e1'), 1, 'Badr', 'momentary', 'event'), (pg_temp.u('e2'), 1, 'Hijra', 'momentary', 'event');

insert into passages (id, slug, kind) values
  (pg_temp.u('p1'), 'quran-8-1-4', 'quran'), (pg_temp.u('p2'), 'quran-8-9', 'quran'),
  (pg_temp.u('p3'), 'bukhari-1', 'hadith');
insert into passage_versions (passage_id, revision, kind, surah, first_ayah, last_ayah, arabic, transliteration, translation) values
  (pg_temp.u('p1'), 1, 'quran', 8, 1, 4, 'ar1', 'tr1', 'old translation'),
  (pg_temp.u('p1'), 2, 'quran', 8, 1, 4, 'ar2', 'tr2', 'new translation'),
  (pg_temp.u('p2'), 1, 'quran', 8, 9, 9, 'ar9', null, 'nine');
insert into passage_versions (passage_id, revision, kind, collection_key, hadith_number, arabic, translation, era_key) values
  (pg_temp.u('p3'), 1, 'hadith', 'bukhari', 1, 'arh', 'intentions', 'medinan-phase');
insert into passage_links (passage_id, passage_revision, event_id, relation, note) values
  (pg_temp.u('p1'), 1, pg_temp.u('e2'), 'about', null),
  (pg_temp.u('p1'), 2, pg_temp.u('e1'), 'about', 'the spoils'),
  (pg_temp.u('p1'), 2, pg_temp.u('e2'), 'revealed_during', null),
  (pg_temp.u('p2'), 1, pg_temp.u('e1'), 'revealed_during', null),
  (pg_temp.u('p3'), 1, pg_temp.u('e2'), 'said_during', null);

insert into releases (id, input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
  values (pg_temp.u('r1'), 'h1', 'c', 'n', 'k', 's'), (pg_temp.u('r2'), 'h2', 'c', 'n', 'k', 's'),
         (pg_temp.u('r3'), 'h3', 'c', 'n', 'k', 's');
insert into release_items (release_id, item_type, item_id, revision) values
  (pg_temp.u('r1'), 'passage', pg_temp.u('p1'), 2), (pg_temp.u('r1'), 'passage', pg_temp.u('p2'), 1),
  (pg_temp.u('r1'), 'passage', pg_temp.u('p3'), 1),
  (pg_temp.u('r2'), 'passage', pg_temp.u('p1'), 1);
set constraints all immediate;
set constraints all deferred;

-- 1. The item and search types ----------------------------------------------------------------
select pg_temp.chk('release_items accepts a passage (seeded above, so the rows are there)',
  pg_temp.run_as('postgres', null, $q$select count(*)::text from release_items where item_type = 'passage'$q$), 'OK:4');
select pg_temp.chk('release_items still refuses a type that is not one',
  pg_temp.run_as('postgres', null, format($q$insert into release_items (release_id, item_type, item_id, revision)
    values (%L, 'quote', %L, 1)$q$, pg_temp.u('r3'), pg_temp.u('p1'))), 'ERR:23514');
select pg_temp.chk('release_search_documents accepts a passage',
  pg_temp.run_as('postgres', null, format($q$insert into release_search_documents (release_id, target_type, target_id, label, name_search)
    values (%L, 'passage', %L, 'Quran 8:1-4', 'quran 8 1 4')$q$, pg_temp.u('r1'), pg_temp.u('p1'))), 'OK:1');
select pg_temp.chk('release_search_documents still refuses a type that is not one',
  pg_temp.run_as('postgres', null, format($q$insert into release_search_documents (release_id, target_type, target_id, label, name_search)
    values (%L, 'quote', %L, 'x', 'x')$q$, pg_temp.u('r1'), pg_temp.u('p1'))), 'ERR:23514');

-- 2. tw_released_passages --------------------------------------------------------------------------
select pg_temp.chk('passages: a release lists the pinned ones only',
  pg_temp.run_as('service_role', null, format($q$select count(*)::text from public.tw_released_passages(%L)$q$, pg_temp.u('r1'))), 'OK:3');
select pg_temp.chk('passages: the pinned revision is the one read (r1 has the new translation)',
  pg_temp.run_as('service_role', null, format($q$select translation from public.tw_released_passages(%L, null, null, null, array[%L::uuid])$q$,
    pg_temp.u('r1'), pg_temp.u('p1'))), 'OK:new translation');
select pg_temp.chk('passages: ...and r2 pins the old one',
  pg_temp.run_as('service_role', null, format($q$select translation from public.tw_released_passages(%L, 'quran')$q$, pg_temp.u('r2'))), 'OK:old translation');
select pg_temp.chk('passages: the slug comes with the row',
  pg_temp.run_as('service_role', null, format($q$select slug from public.tw_released_passages(%L, null, null, null, array[%L::uuid])$q$,
    pg_temp.u('r1'), pg_temp.u('p2'))), 'OK:quran-8-9');
select pg_temp.chk('passages: a kind narrows the list',
  pg_temp.run_as('service_role', null, format($q$select count(*)::text from public.tw_released_passages(%L, 'hadith')$q$, pg_temp.u('r1'))), 'OK:1');
select pg_temp.chk('passages: a surah narrows the list',
  pg_temp.run_as('service_role', null, format($q$select count(*)::text from public.tw_released_passages(%L, 'quran', 8::smallint)$q$, pg_temp.u('r1'))), 'OK:2');
select pg_temp.chk('passages: another surah has none',
  pg_temp.run_as('service_role', null, format($q$select count(*)::text from public.tw_released_passages(%L, 'quran', 9::smallint)$q$, pg_temp.u('r1'))), 'OK:0');
select pg_temp.chk('passages: a collection narrows the list, with its era',
  pg_temp.run_as('service_role', null, format($q$select era_key from public.tw_released_passages(%L, 'hadith', null, 'bukhari')$q$, pg_temp.u('r1'))), 'OK:medinan-phase');
select pg_temp.chk('passages: another collection has none',
  pg_temp.run_as('service_role', null, format($q$select count(*)::text from public.tw_released_passages(%L, 'hadith', null, 'muslim')$q$, pg_temp.u('r1'))), 'OK:0');
select pg_temp.chk('passages: some ids narrow the list',
  pg_temp.run_as('service_role', null, format($q$select count(*)::text from public.tw_released_passages(%L, null, null, null, array[%L::uuid, %L::uuid])$q$,
    pg_temp.u('r1'), pg_temp.u('p1'), pg_temp.u('p3'))), 'OK:2');
select pg_temp.chk('passages: an id the release does not pin is not read',
  pg_temp.run_as('service_role', null, format($q$select count(*)::text from public.tw_released_passages(%L, null, null, null, array[%L::uuid])$q$,
    pg_temp.u('r2'), pg_temp.u('p3'))), 'OK:0');
select pg_temp.chk('passages: a release with none pinned lists none',
  pg_temp.run_as('service_role', null, format($q$select count(*)::text from public.tw_released_passages(%L)$q$, pg_temp.u('r3'))), 'OK:0');
select pg_temp.chk('passages: no note column is returned',
  pg_temp.run_as('postgres', null, $q$select count(*)::text from information_schema.routines r
    join information_schema.parameters p on p.specific_name = r.specific_name
    where r.routine_name = 'tw_released_passages' and p.parameter_mode = 'OUT' and p.parameter_name like 'note%'$q$), 'OK:0');

-- 3. tw_released_passage_links ---------------------------------------------------------------------
select pg_temp.chk('links: the pinned revision''s links only (r1 pins revision 2 of 8:1-4)',
  pg_temp.run_as('service_role', null, format($q$select count(*)::text from public.tw_released_passage_links(%L, array[%L::uuid])$q$,
    pg_temp.u('r1'), pg_temp.u('p1'))), 'OK:2');
select pg_temp.chk('links: ...and r2 reads the older one',
  pg_temp.run_as('service_role', null, format($q$select event_id::text from public.tw_released_passage_links(%L, array[%L::uuid])$q$,
    pg_temp.u('r2'), pg_temp.u('p1'))), 'OK:' || pg_temp.u('e2'));
select pg_temp.chk('links: the events of an event list are narrowed by event',
  pg_temp.run_as('service_role', null, format($q$select count(*)::text from public.tw_released_passage_links(%L, null, array[%L::uuid])$q$,
    pg_temp.u('r1'), pg_temp.u('e1'))), 'OK:2');
select pg_temp.chk('links: the note of a link comes with it',
  pg_temp.run_as('service_role', null, format($q$select note from public.tw_released_passage_links(%L, array[%L::uuid], array[%L::uuid])
    where relation = 'about'$q$, pg_temp.u('r1'), pg_temp.u('p1'), pg_temp.u('e1'))), 'OK:the spoils');
select pg_temp.chk('links: no argument lists every link of the release',
  pg_temp.run_as('service_role', null, format($q$select count(*)::text from public.tw_released_passage_links(%L)$q$, pg_temp.u('r1'))), 'OK:4');
select pg_temp.chk('links: a release that pins none lists none',
  pg_temp.run_as('service_role', null, format($q$select count(*)::text from public.tw_released_passage_links(%L)$q$, pg_temp.u('r3'))), 'OK:0');

-- 4. tw_released_surah_counts ----------------------------------------------------------------------
select pg_temp.chk('surah counts: one row for a surah with passages, none for the others, hadith not counted',
  pg_temp.run_as('service_role', null, format($q$select count(*)::text from public.tw_released_surah_counts(%L)$q$, pg_temp.u('r1'))), 'OK:1');
select pg_temp.chk('surah counts: surah 8 has two',
  pg_temp.run_as('service_role', null, format($q$select n::text from public.tw_released_surah_counts(%L) where surah = 8$q$, pg_temp.u('r1'))), 'OK:2');
select pg_temp.chk('surah counts: r2 counts its own pins',
  pg_temp.run_as('service_role', null, format($q$select n::text from public.tw_released_surah_counts(%L) where surah = 8$q$, pg_temp.u('r2'))), 'OK:1');
select pg_temp.chk('surah counts: a release with none has no rows',
  pg_temp.run_as('service_role', null, format($q$select count(*)::text from public.tw_released_surah_counts(%L)$q$, pg_temp.u('r3'))), 'OK:0');

-- 5. Who may run them -----------------------------------------------------------------------------
select pg_temp.chk('the three functions: the service role only, with no grant to public, anon or authenticated',
  pg_temp.run_as('postgres', null, $q$select (bool_and(has_function_privilege('service_role', p.oid, 'execute'))
      and not bool_or(has_function_privilege('anon', p.oid, 'execute'))
      and not bool_or(has_function_privilege('authenticated', p.oid, 'execute'))
      and not bool_or(exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)))::text
    from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('tw_released_passages', 'tw_released_passage_links', 'tw_released_surah_counts')$q$), 'OK:true');
select pg_temp.chk('the three functions: there is one of each (no old signature left)',
  pg_temp.run_as('postgres', null, $q$select count(*)::text from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('tw_released_passages', 'tw_released_passage_links', 'tw_released_surah_counts')$q$), 'OK:3');
select pg_temp.chk('anon: cannot call tw_released_passages',
  pg_temp.run_as('anon', null, format($q$select count(*) from public.tw_released_passages(%L)$q$, pg_temp.u('r1'))), 'ERR:42501');
select pg_temp.chk('authenticated: cannot call tw_released_passage_links',
  pg_temp.run_as('authenticated', null, format($q$select count(*) from public.tw_released_passage_links(%L)$q$, pg_temp.u('r1'))), 'ERR:42501');
select pg_temp.chk('the functions are read-only (stable) and run as the caller',
  pg_temp.run_as('postgres', null, $q$select (bool_and(p.provolatile = 's') and not bool_or(p.prosecdef))::text
    from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('tw_released_passages', 'tw_released_passage_links', 'tw_released_surah_counts')$q$), 'OK:true');

-- 6. A neighbour that needed no change ----------------------------------------------------------------
select pg_temp.chk('tw_released_asset: a release that pins only passages has no asset, and no error',
  pg_temp.run_as('service_role', null, format($q$select count(*)::text from public.tw_released_asset(%L, gen_random_uuid())$q$, pg_temp.u('r1'))), 'OK:0');

\o
\pset format aligned
select n, case when ok then 'PASS' else 'FAIL' end as result, label, got from results order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from results;
rollback;
