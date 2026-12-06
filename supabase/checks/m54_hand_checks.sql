-- M54 hand checks: the working copy of a passage's note (FU-188) and the author's insert into
-- `hadith_collections` (FU-189), migration 20261206190000_passage_editor.sql.
--
-- Run against the LOCAL stack only, as the postgres role:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 \
--        -f supabase/checks/m54_hand_checks.sql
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

create temp table ids as select
  '00000000-0000-4000-8000-0000000000d1'::uuid as pas1,
  '00000000-0000-4000-8000-0000000000d2'::uuid as pas2,
  '00000000-0000-4000-8000-0000000000aa'::uuid as author_user,
  '00000000-0000-4000-8000-0000000000bb'::uuid as other_user;
grant select on pg_temp.ids to public;

-- Fixtures (as postgres): an author and another signed-in user --------------------------------
insert into auth.users (id, aud, role, email)
  select author_user, 'authenticated', 'authenticated', 'm54-author@example.test' from ids
  union all select other_user, 'authenticated', 'authenticated', 'm54-other@example.test' from ids;
insert into authors (user_id) select author_user from ids;
select set_config('app.author', format('{"sub":"%s","role":"authenticated","aal":"aal1"}', author_user), false) from ids;
select set_config('app.other', format('{"sub":"%s","role":"authenticated","aal":"aal2"}', other_user), false) from ids;

-- The working copy of a passage's note ---------------------------------------------------------
select pg_temp.chk('working copy: a passage note is accepted',
  pg_temp.run_as('postgres', null, format(
    $q$insert into rich_text_working_copies (target_type, target_id, field, doc, schema_version, base_revision)
       values ('passage', %L, 'note', '{"type":"doc"}', 2, 1)$q$, (select pas1 from ids))), 'OK');
select pg_temp.chk('working copy: a new passage has none to start from (base revision null)',
  pg_temp.run_as('postgres', null, format(
    $q$insert into rich_text_working_copies (target_type, target_id, field, doc, schema_version, base_revision)
       values ('passage', %L, 'note', '{"type":"doc"}', 2, null)$q$, (select pas2 from ids))), 'OK');
select pg_temp.chk('working copy: one per passage and field (primary key unchanged)',
  pg_temp.run_as('postgres', null, format(
    $q$insert into rich_text_working_copies (target_type, target_id, field, doc, schema_version, base_revision)
       values ('passage', %L, 'note', '{"type":"doc"}', 2, 1)$q$, (select pas1 from ids))), 'ERR:23505');
select pg_temp.chk('working copy: an unknown target type is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into rich_text_working_copies (target_type, target_id, field, doc, schema_version)
       values ('place', %L, 'note', '{"type":"doc"}', 2)$q$, gen_random_uuid())), 'ERR:23514');
select pg_temp.chk('working copy: an unknown field is refused',
  pg_temp.run_as('postgres', null, format(
    $q$insert into rich_text_working_copies (target_type, target_id, field, doc, schema_version)
       values ('passage', %L, 'summary', '{"type":"doc"}', 2)$q$, gen_random_uuid())), 'ERR:23514');
select pg_temp.chk('working copy: the earlier targets and fields are still accepted',
  pg_temp.run_as('postgres', null, format(
    $q$insert into rich_text_working_copies (target_type, target_id, field, doc, schema_version)
       values ('entity', %1$L, 'about', '{"type":"doc"}', 2),
              ('participation', %1$L, 'narrative', '{"type":"doc"}', 2),
              ('reading_path_item', %1$L, 'narrative', '{"type":"doc"}', 2)$q$, gen_random_uuid())), 'OK');

-- The edit function deletes a passage's working copy ------------------------------------------
select pg_temp.chk('edit function: delete_working_copies for a passage removes its note copy',
  pg_temp.run_as('postgres', null, format(
    $q$select public.tw_apply_workspace_edit(jsonb_build_object(
      'edit', jsonb_build_object('created_at', now(), 'summary', 'm54 check',
        'changed_records', '[]'::jsonb, 'readiness_changes', '[]'::jsonb),
      'steps', jsonb_build_array(
        jsonb_build_object('op', 'delete_working_copies', 'target_type', 'passage', 'target_id', %L))))$q$,
    (select pas1 from ids))), 'OK');
select pg_temp.chk('edit function: that passage has no copy left, and the other passage keeps its own',
  pg_temp.run_as('postgres', null, format(
    $q$select ((select count(*) from rich_text_working_copies where target_id = %L) = 0
            and (select count(*) from rich_text_working_copies where target_id = %L) = 1)::text$q$,
    (select pas1 from ids), (select pas2 from ids))), 'OK:true');

-- The author adds a hadith collection (FU-189) ------------------------------------------------
-- RLS (policy of M52): only the author inserts.
select pg_temp.chk('collection: the author adds one with an English name only',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    $q$insert into hadith_collections (key, name_en) values ('darimi', 'Darimi')$q$), 'OK');
select pg_temp.chk('collection: another signed-in user cannot add one',
  pg_temp.run_as('authenticated', current_setting('app.other'),
    $q$insert into hadith_collections (key, name_en) values ('daraqutni', 'Daraqutni')$q$), 'ERR:42501');
select pg_temp.chk('collection: anonymous cannot add one',
  pg_temp.run_as('anon', null, $q$insert into hadith_collections (key, name_en) values ('daraqutni', 'Daraqutni')$q$), 'ERR:42501');
select pg_temp.chk('collection: a taken key is a conflict',
  pg_temp.run_as('postgres', null, $q$insert into hadith_collections (key, name_en) values ('bukhari', 'Another')$q$), 'ERR:23505');
select pg_temp.chk('collection: a key with a digit or capital is refused',
  pg_temp.run_as('postgres', null, $q$insert into hadith_collections (key, name_en) values ('Sunan2', 'Sunan')$q$), 'ERR:23514');
select pg_temp.chk('collection: a blank English name is refused',
  pg_temp.run_as('postgres', null, $q$insert into hadith_collections (key, name_en) values ('blank', '  ')$q$), 'ERR:23514');
select pg_temp.chk('collection: the added one is there',
  pg_temp.run_as('postgres', null, $q$select (count(*) = 1)::text from hadith_collections where key = 'darimi'$q$), 'OK:true');

\o
\pset format aligned
select n, case when ok then 'PASS' else 'FAIL' end as result, label, got from results order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from results;
rollback;
