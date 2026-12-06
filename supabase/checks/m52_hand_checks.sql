-- M52 hand checks: passages, `passage_versions`, `passage_links`, and the reference tables
-- `quran_surahs` and `hadith_collections`, migration 20261206150000_passages.sql.
--
-- Run against the LOCAL stack only, as the postgres role:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 \
--        -f supabase/checks/m52_hand_checks.sql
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

-- Writes steps the way the edit service does (one call), then runs the deferred checks at once (and defers them again, as they are in an edit).
create function pg_temp.edit(p_steps jsonb) returns text
language plpgsql as $$
begin
  perform public.tw_apply_workspace_edit(jsonb_build_object(
    'edit', jsonb_build_object('created_at', now(), 'summary', 'm52 check',
      'changed_records', '[]'::jsonb, 'readiness_changes', '[]'::jsonb),
    'steps', p_steps));
  set constraints all immediate;
  set constraints all deferred;
  return 'done';
end;
$$;
grant execute on function pg_temp.edit(jsonb) to public;   -- the baseline revokes PUBLIC execute on new functions

create temp table ids as select
  '00000000-0000-4000-8000-0000000000e1'::uuid as ev1,
  '00000000-0000-4000-8000-0000000000e2'::uuid as ev2,
  '00000000-0000-4000-8000-0000000000a1'::uuid as src1,
  '00000000-0000-4000-8000-0000000000c1'::uuid as quran1,
  '00000000-0000-4000-8000-0000000000c2'::uuid as hadith1,
  '00000000-0000-4000-8000-0000000000c3'::uuid as edit1,
  '00000000-0000-4000-8000-0000000000c4'::uuid as edit2,
  '00000000-0000-4000-8000-0000000000c5'::uuid as orphan,
  '00000000-0000-4000-8000-0000000000aa'::uuid as author_user,
  '00000000-0000-4000-8000-0000000000bb'::uuid as other_user;
grant select on pg_temp.ids to public;

-- Fixtures (as postgres): two events with a revision each, a source, the two users ----------
insert into events (id, slug) select ev1, 'm52-one' from ids union all select ev2, 'm52-two' from ids;
insert into event_versions (event_id, revision, title, kind, display_class)
  select ev1, 1, 'One', 'momentary', 'event' from ids
  union all select ev2, 1, 'Two', 'momentary', 'event' from ids;
insert into sources (id) select src1 from ids;
insert into source_versions (source_id, revision, kind, title) select src1, 1, 'book', 'Sira' from ids;
insert into auth.users (id, aud, role, email)
  select author_user, 'authenticated', 'authenticated', 'm52-author@example.test' from ids
  union all select other_user, 'authenticated', 'authenticated', 'm52-other@example.test' from ids;
insert into authors (user_id) select author_user from ids;
select set_config('app.author', format('{"sub":"%s","role":"authenticated","aal":"aal1"}', author_user), false) from ids;
select set_config('app.other', format('{"sub":"%s","role":"authenticated","aal":"aal2"}', other_user), false) from ids;

-- The seeded reference data ---------------------------------------------------------------------
select pg_temp.chk('surahs: 114 rows',
  pg_temp.run_as('postgres', null, 'select count(*)::text from quran_surahs'), 'OK:114');
select pg_temp.chk('surahs: 6236 ayahs',
  pg_temp.run_as('postgres', null, 'select sum(ayah_count)::text from quran_surahs'), 'OK:6236');
select pg_temp.chk('surahs: 86 Meccan and 28 Medinan',
  pg_temp.run_as('postgres', null,
    $q$select (count(*) filter (where revelation = 'meccan') || '/' || count(*) filter (where revelation = 'medinan'))::text from quran_surahs$q$),
  'OK:86/28');
select pg_temp.chk('surahs: al-Ahzab has 73 ayahs',
  pg_temp.run_as('postgres', null, 'select ayah_count::text from quran_surahs where number = 33'), 'OK:73');
select pg_temp.chk('collections: the eight starter rows',
  pg_temp.run_as('postgres', null, 'select count(*)::text from hadith_collections'), 'OK:8');

-- Access ------------------------------------------------------------------------------------------
select pg_temp.chk('anon: no grant on ' || t,
  pg_temp.run_as('anon', null, format('select count(*) from public.%I', t)), 'ERR:42501')
  from (values ('quran_surahs'), ('hadith_collections'), ('passages'), ('passage_versions'), ('passage_links')) as m(t);
select pg_temp.chk('row-level security enabled on ' || t,
  pg_temp.run_as('postgres', null, format($q$select relrowsecurity::text from pg_class where oid = 'public.%I'::regclass$q$, t)), 'OK:true')
  from (values ('quran_surahs'), ('hadith_collections'), ('passages'), ('passage_versions'), ('passage_links')) as m(t);
select pg_temp.chk('non-author: sees 0 rows in ' || t,
  pg_temp.run_as('authenticated', current_setting('app.other'), format('select count(*) from public.%I', t)), 'OK:0')
  from (values ('quran_surahs'), ('hadith_collections'), ('passages'), ('passage_versions'), ('passage_links')) as m(t);
select pg_temp.chk('non-author: cannot add a collection',
  pg_temp.run_as('authenticated', current_setting('app.other'),
    $q$insert into hadith_collections (key, name_en) values ('nope', 'Nope')$q$), 'ERR:42501');
select pg_temp.chk('non-author: cannot add a passage',
  pg_temp.run_as('authenticated', current_setting('app.other'),
    $q$insert into passages (slug, kind) values ('nope', 'quran')$q$), 'ERR:42501');
select pg_temp.chk('author: reads the 114 surahs',
  pg_temp.run_as('authenticated', current_setting('app.author'), 'select count(*)::text from quran_surahs'), 'OK:114');
select pg_temp.chk('author: cannot add a surah',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    $q$insert into quran_surahs values (115, 'x', 'x', 1, 'meccan')$q$), 'ERR:42501');
select pg_temp.chk('author: adds a hadith collection',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    $q$insert into hadith_collections (key, name_en) values ('daraqutni', 'Daraqutni')$q$), 'OK:1');
select pg_temp.chk('author: renames a collection',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    $q$update hadith_collections set name_en = 'Al-Daraqutni' where key = 'daraqutni'$q$), 'OK:1');
select pg_temp.chk('collection: the key never changes',
  pg_temp.run_as('postgres', null, $q$update hadith_collections set key = 'other' where key = 'daraqutni'$q$), 'ERR:23001');
select pg_temp.chk('collection: a key with a digit is refused',
  pg_temp.run_as('postgres', null, $q$insert into hadith_collections (key, name_en) values ('bad1', 'Bad')$q$), 'ERR:23514');
select pg_temp.chk('collection: cannot be deleted',
  pg_temp.run_as('postgres', null, $q$delete from hadith_collections where key = 'daraqutni'$q$), 'ERR:23001');
select pg_temp.chk('collections: cannot be truncated',
  pg_temp.run_as('postgres', null, 'truncate hadith_collections cascade'), 'ERR:23001');
select pg_temp.chk('surah: stays as it is (update refused)',
  pg_temp.run_as('postgres', null, 'update quran_surahs set ayah_count = 1 where number = 2'), 'ERR:23001');
select pg_temp.chk('surahs: cannot be truncated',
  pg_temp.run_as('postgres', null, 'truncate quran_surahs cascade'), 'ERR:23001');

-- A Quran passage and a hadith, with links, through the edit function (the way the service writes) --
select pg_temp.chk('edit function: a Quran passage, its revision 1 and a link, in one call as the author',
  pg_temp.run_as('authenticated', current_setting('app.author'), format(
    $q$select pg_temp.edit(jsonb_build_array(
        jsonb_build_object('op', 'insert', 'table', 'passages', 'row',
          jsonb_build_object('id', %1$L, 'slug', 'quran-33-9-10', 'kind', 'quran')),
        jsonb_build_object('op', 'insert', 'table', 'passage_versions', 'row', jsonb_build_object(
          'passage_id', %1$L, 'revision', 1, 'kind', 'quran', 'surah', 33, 'first_ayah', 9, 'last_ayah', 10,
          'arabic', 'x', 'transliteration', 'y', 'translation', 'z', 'source_id', %3$L)),
        jsonb_build_object('op', 'insert', 'table', 'passage_links', 'row', jsonb_build_object(
          'passage_id', %1$L, 'passage_revision', 1, 'event_id', %2$L, 'relation', 'revealed_during',
          'note', 'the ditch'))))$q$,
    (select quran1 from ids), (select ev1 from ids), (select src1 from ids))), 'OK');
select pg_temp.chk('edit function: a hadith with no links and an era',
  pg_temp.run_as('authenticated', current_setting('app.author'), format(
    $q$select pg_temp.edit(jsonb_build_array(
        jsonb_build_object('op', 'insert', 'table', 'passages', 'row',
          jsonb_build_object('id', %1$L, 'slug', 'bukhari-3041', 'kind', 'hadith')),
        jsonb_build_object('op', 'insert', 'table', 'passage_versions', 'row', jsonb_build_object(
          'passage_id', %1$L, 'revision', 1, 'kind', 'hadith', 'collection_key', 'bukhari', 'hadith_number', 3041,
          'arabic', 'x', 'translation', 'z', 'era_key', 'medinan-phase'))))$q$,
    (select hadith1 from ids))), 'OK');
select pg_temp.chk('edit function: the rows are there',
  pg_temp.run_as('postgres', null, format(
    $q$select ((select count(*) from passage_versions where passage_id in (%1$L, %2$L)) = 2
            and (select count(*) from passage_links where passage_id = %1$L and passage_revision = 1) = 1)::text$q$,
    (select quran1 from ids), (select hadith1 from ids))), 'OK:true');
select pg_temp.chk('edit function: archives a passage (and nothing else of it changes)',
  pg_temp.run_as('authenticated', current_setting('app.author'), format(
    $q$select pg_temp.edit(jsonb_build_array(
        jsonb_build_object('op', 'update', 'table', 'passages', 'id', %1$L,
          'set', jsonb_build_object('archived_at', now()))))$q$, (select hadith1 from ids))), 'OK');
select pg_temp.chk('edit function: sets a passage ready',
  pg_temp.run_as('authenticated', current_setting('app.author'), format(
    $q$select pg_temp.edit(jsonb_build_array(
        jsonb_build_object('op', 'update', 'table', 'passages', 'id', %1$L,
          'set', jsonb_build_object('readiness', 'ready'))))$q$, (select quran1 from ids))), 'OK');
select pg_temp.chk('edit function: refuses a readiness other than ready or draft',
  pg_temp.run_as('authenticated', current_setting('app.author'), format(
    $q$select pg_temp.edit(jsonb_build_array(
        jsonb_build_object('op', 'update', 'table', 'passages', 'id', %1$L,
          'set', jsonb_build_object('readiness', 'published'))))$q$, (select quran1 from ids))), 'ERR:23514');
select pg_temp.chk('edit function: refuses to change a passage slug',
  pg_temp.run_as('authenticated', current_setting('app.author'), format(
    $q$select pg_temp.edit(jsonb_build_array(
        jsonb_build_object('op', 'update', 'table', 'passages', 'id', %1$L,
          'set', jsonb_build_object('slug', 'other'))))$q$, (select hadith1 from ids))), 'ERR:22023');
select pg_temp.chk('edit function: a passage without revision 1 fails the first-revision check',
  pg_temp.run_as('authenticated', current_setting('app.author'), format(
    $q$select pg_temp.edit(jsonb_build_array(
        jsonb_build_object('op', 'insert', 'table', 'passages', 'row',
          jsonb_build_object('id', %1$L, 'slug', 'orphan', 'kind', 'quran'))))$q$,
    (select orphan from ids))), 'ERR:23514');

-- The reference ------------------------------------------------------------------------------------
select pg_temp.chk('reference: a run past the end of the surah is refused (al-Ahzab has 73)',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, surah, first_ayah, last_ayah, arabic, translation)
       values (%L, 2, 'quran', 33, 70, 74, 'x', 'z')$q$, (select quran1 from ids))), 'ERR:23514');
select pg_temp.chk('reference: the last ayah of the surah is accepted',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, surah, first_ayah, last_ayah, arabic, translation)
       values (%L, 2, 'quran', 33, 70, 73, 'x', 'z')$q$, (select quran1 from ids))), 'OK');
select pg_temp.chk('reference: a backwards run is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, surah, first_ayah, last_ayah, arabic, translation)
       values (%L, 3, 'quran', 33, 10, 9, 'x', 'z')$q$, (select quran1 from ids))), 'ERR:23514');
select pg_temp.chk('reference: a surah that does not exist is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, surah, first_ayah, last_ayah, arabic, translation)
       values (%L, 3, 'quran', 115, 1, 1, 'x', 'z')$q$, (select quran1 from ids))), 'ERR:23503');
select pg_temp.chk('reference: a Quran passage with no ayah is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, surah, arabic, translation)
       values (%L, 3, 'quran', 33, 'x', 'z')$q$, (select quran1 from ids))), 'ERR:23514');
select pg_temp.chk('reference: a Quran passage with a hadith number is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, surah, first_ayah, last_ayah, collection_key, hadith_number, arabic, translation)
       values (%L, 3, 'quran', 33, 9, 10, 'bukhari', 1, 'x', 'z')$q$, (select quran1 from ids))), 'ERR:23514');
select pg_temp.chk('reference: a version of another kind than its passage is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, collection_key, hadith_number, arabic, translation)
       values (%L, 3, 'hadith', 'bukhari', 1, 'x', 'z')$q$, (select quran1 from ids))), 'ERR:23503');
select pg_temp.chk('reference: a collection that is not there is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, collection_key, hadith_number, arabic, translation)
       values (%L, 2, 'hadith', 'nobody', 1, 'x', 'z')$q$, (select hadith1 from ids))), 'ERR:23503');
select pg_temp.chk('reference: a hadith with a transliteration is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, collection_key, hadith_number, arabic, transliteration, translation)
       values (%L, 2, 'hadith', 'bukhari', 1, 'x', 'y', 'z')$q$, (select hadith1 from ids))), 'ERR:23514');
select pg_temp.chk('reference: hadith number 0 is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, collection_key, hadith_number, arabic, translation)
       values (%L, 2, 'hadith', 'bukhari', 0, 'x', 'z')$q$, (select hadith1 from ids))), 'ERR:23514');

-- The text, era, source and note ----------------------------------------------------------------------
select pg_temp.chk('text: a blank translation is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, collection_key, hadith_number, arabic, translation)
       values (%L, 2, 'hadith', 'bukhari', 1, 'x', '  ')$q$, (select hadith1 from ids))), 'ERR:23514');
select pg_temp.chk('text: blank Arabic is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, collection_key, hadith_number, arabic, translation)
       values (%L, 2, 'hadith', 'bukhari', 1, '', 'z')$q$, (select hadith1 from ids))), 'ERR:23514');
select pg_temp.chk('era: only the two phases are accepted',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, collection_key, hadith_number, arabic, translation, era_key)
       values (%L, 2, 'hadith', 'bukhari', 1, 'x', 'z', 'rashidun-era')$q$, (select hadith1 from ids))), 'ERR:23514');
select pg_temp.chk('source: a source that does not exist is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, collection_key, hadith_number, arabic, translation, source_id)
       values (%L, 2, 'hadith', 'bukhari', 1, 'x', 'z', gen_random_uuid())$q$, (select hadith1 from ids))), 'ERR:23503');
select pg_temp.chk('note: a note with only some of its five columns is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, collection_key, hadith_number, arabic, translation, note)
       values (%L, 2, 'hadith', 'bukhari', 1, 'x', 'z', '{"type":"doc"}')$q$, (select hadith1 from ids))), 'ERR:23514');
select pg_temp.chk('note: a note that is not a document is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, collection_key, hadith_number, arabic, translation,
         note, note_schema_version, note_text, note_search, note_refs)
       values (%L, 2, 'hadith', 'bukhari', 1, 'x', 'z', '{"type":"x"}', 1, 't', 't', '{}')$q$, (select hadith1 from ids))), 'ERR:23514');
select pg_temp.chk('note: a whole note is accepted',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_versions (passage_id, revision, kind, collection_key, hadith_number, arabic, translation,
         note, note_schema_version, note_text, note_search, note_refs)
       values (%L, 2, 'hadith', 'bukhari', 1, 'x', 'z', '{"type":"doc"}', 1, 't', 't', '{}')$q$, (select hadith1 from ids))), 'OK');

-- Links --------------------------------------------------------------------------------------------------
select pg_temp.chk('links: the same event with another relation is accepted',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_links (passage_id, passage_revision, event_id, relation)
       values (%L, 1, %L, 'about')$q$, (select quran1 from ids), (select ev1 from ids))), 'OK');
select pg_temp.chk('links: the same event and relation twice is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_links (passage_id, passage_revision, event_id, relation)
       values (%L, 1, %L, 'about')$q$, (select quran1 from ids), (select ev1 from ids))), 'ERR:23505');
select pg_temp.chk('links: a relation that is not one is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_links (passage_id, passage_revision, event_id, relation)
       values (%L, 1, %L, 'seen_during')$q$, (select quran1 from ids), (select ev2 from ids))), 'ERR:23514');
select pg_temp.chk('links: an event that does not exist is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_links (passage_id, passage_revision, event_id, relation)
       values (%L, 1, gen_random_uuid(), 'about')$q$, (select quran1 from ids))), 'ERR:23503');
select pg_temp.chk('links: a revision that does not exist is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_links (passage_id, passage_revision, event_id, relation)
       values (%L, 9, %L, 'about')$q$, (select quran1 from ids), (select ev2 from ids))), 'ERR:23503');
select pg_temp.chk('links: a blank note is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_links (passage_id, passage_revision, event_id, relation, note)
       values (%L, 1, %L, 'about', ' ')$q$, (select quran1 from ids), (select ev2 from ids))), 'ERR:23514');
select pg_temp.chk('links: a 501-character note is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_links (passage_id, passage_revision, event_id, relation, note)
       values (%L, 1, %L, 'about', repeat('x', 501))$q$, (select quran1 from ids), (select ev2 from ids))), 'ERR:23514');
select pg_temp.chk('links: a link is copied forward with the next revision',
  pg_temp.run_as('postgres', null, format(
    $q$insert into passage_links (passage_id, passage_revision, event_id, relation, note)
       values (%L, 2, %L, 'revealed_during', 'the ditch')$q$, (select quran1 from ids), (select ev1 from ids))), 'OK');

-- Append-only and immutable -------------------------------------------------------------------------------
select pg_temp.chk('versions stay append-only (update refused)',
  pg_temp.run_as('postgres', null, $q$update passage_versions set arabic = 'y'$q$), 'ERR:23001');
select pg_temp.chk('versions stay append-only (delete refused)',
  pg_temp.run_as('postgres', null, 'delete from passage_versions'), 'ERR:23001');
select pg_temp.chk('versions cannot be truncated',
  pg_temp.run_as('postgres', null, 'truncate passage_versions cascade'), 'ERR:23001');
select pg_temp.chk('links stay append-only (update refused)',
  pg_temp.run_as('postgres', null, $q$update passage_links set note = 'y'$q$), 'ERR:23001');
select pg_temp.chk('links stay append-only (delete refused)',
  pg_temp.run_as('postgres', null, 'delete from passage_links'), 'ERR:23001');
select pg_temp.chk('a passage keeps its kind',
  pg_temp.run_as('postgres', null, format($q$update passages set kind = 'hadith' where id = %L$q$, (select quran1 from ids))), 'ERR:23001');
select pg_temp.chk('a passage can be archived and brought back',
  pg_temp.run_as('postgres', null, format($q$update passages set archived_at = null where id = %L$q$, (select hadith1 from ids))), 'OK:1');
select pg_temp.chk('a passage slug is unique',
  pg_temp.run_as('postgres', null, $q$insert into passages (slug, kind) values ('bukhari-3041', 'hadith')$q$), 'ERR:23505');
select pg_temp.chk('a passage slug is a slug',
  pg_temp.run_as('postgres', null, $q$insert into passages (slug, kind) values ('Not A Slug', 'hadith')$q$), 'ERR:23514');
select pg_temp.chk('a new passage is a draft',
  pg_temp.run_as('postgres', null, format($q$select readiness from passages where id = %L$q$, (select hadith1 from ids))), 'OK:draft');
select pg_temp.chk('a passage readiness is ready or draft',
  pg_temp.run_as('postgres', null, $q$insert into passages (slug, kind, readiness) values ('maybe', 'hadith', 'maybe')$q$), 'ERR:23514');
select pg_temp.chk('a passage kind is quran or hadith',
  pg_temp.run_as('postgres', null, $q$insert into passages (slug, kind) values ('sira', 'sira')$q$), 'ERR:23514');

\o
\pset format aligned
select n, case when ok then 'PASS' else 'FAIL' end as result, label, got from results order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from results;
rollback;
