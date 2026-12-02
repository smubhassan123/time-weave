-- M22 hand checks: advance_site_state.
--
-- Run against the LOCAL stack only, as the postgres role:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 \
--        -f supabase/checks/m22_hand_checks.sql
--
-- Everything runs in one transaction that ends in ROLLBACK, so no data is left behind. Each
-- check goes through pg_temp.run_as(), which switches role (and the JWT claims PostgREST would
-- set), runs one statement inside a sub-transaction, and reports 'OK:<value>' or
-- 'ERR:<sqlstate>:<message>'. The results table at the end lists every check; any row with
-- ok = false is a failure. The same helpers as supabase/checks/m21_hand_checks.sql.
--
-- Not here (it needs two sessions): the lock. With two psql sessions, begin in the first, call
-- advance_site_state and leave the transaction open; the second call for another candidate of
-- the same parent waits, and after the first commits it returns advanced = false. A third
-- session reading `site_state` and `releases` meanwhile sees the old pointer and the candidate
-- unpublished, and after the commit the new pointer and the numbered release together.
-- REST/RPC over HTTP needs the full stack and curl: `POST $API_URL/rest/v1/rpc/advance_site_state`
-- with the anon key must answer 401 or 403 (permission denied).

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
  '00000000-0000-4000-8000-0000000000a1'::uuid as rel_a,    -- two candidates of the first parent (none)
  '00000000-0000-4000-8000-0000000000a2'::uuid as rel_b,
  '00000000-0000-4000-8000-0000000000a3'::uuid as rel_c,    -- a candidate of the release a
  '00000000-0000-4000-8000-0000000000a4'::uuid as rel_d,    -- another candidate of the release a
  '00000000-0000-4000-8000-0000000000a5'::uuid as rel_e,    -- a candidate whose parent is c
  '00000000-0000-4000-8000-0000000000c1'::uuid as op_a,
  '00000000-0000-4000-8000-0000000000c2'::uuid as op_b,
  '00000000-0000-4000-8000-0000000000c3'::uuid as op_c,
  '00000000-0000-4000-8000-0000000000c4'::uuid as op_e,
  '00000000-0000-4000-8000-0000000000ff'::uuid as nobody;
grant select on pg_temp.ids to public;

insert into auth.users (id, aud, role, email)
  select author_user, 'authenticated', 'authenticated', 'm22-author@example.test' from ids
  union all select other_user, 'authenticated', 'authenticated', 'm22-other@example.test' from ids;
insert into authors (user_id) select author_user from ids;
select set_config('app.author', format('{"sub":"%s","role":"authenticated","aal":"aal1"}', author_user), false) from ids;
select set_config('app.other', format('{"sub":"%s","role":"authenticated","aal":"aal1"}', other_user), false) from ids;

-- Candidates, as the builder writes them: no number, no publication time. a and b have no
-- parent (the first release); c and d follow a; e follows c. Each publish request has its operation.
insert into releases (id, parent_release_id, input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
  select rel_a, null::uuid, 'ha', 'c1', 'n1', 'k1', 's1' from ids
  union all select rel_b, null, 'hb', 'c1', 'n1', 'k1', 's1' from ids;
insert into releases (id, parent_release_id, input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
  select rel_c, rel_a, 'hc', 'c1', 'n1', 'k1', 's1' from ids
  union all select rel_d, rel_a, 'hd', 'c1', 'n1', 'k1', 's1' from ids
  union all select rel_e, rel_c, 'he', 'c1', 'n1', 'k1', 's1' from ids;
insert into operations (id, kind, parent_release_id) select op_a, 'publish', null::uuid from ids;
insert into operations (id, kind, parent_release_id) select op_b, 'publish', null::uuid from ids;
insert into operations (id, kind, parent_release_id) select op_c, 'publish', rel_a from ids;
insert into operations (id, kind, parent_release_id) select op_e, 'publish', rel_a from ids;   -- e's parent is c, so this one does not fit it

create function pg_temp.advance_as(p_role text, p_claims text, p_release uuid, p_operation uuid, p_report text default '{"durationMs": 12}') returns text
language sql as $$
  select pg_temp.run_as(p_role, p_claims,
    format($q$select public.advance_site_state(%L, %L, %L::jsonb)::text$q$, p_release, p_operation, p_report));
$$;

create function pg_temp.advance_author(p_release uuid, p_operation uuid) returns text
language sql as $$
  select pg_temp.advance_as('authenticated', current_setting('app.author'), p_release, p_operation);
$$;

-- The state of the tables, for the checks below: pointer, published releases, numbers.
create function pg_temp.state() returns text
language sql as $$
  select pg_temp.run_as('postgres', null, $q$select concat_ws(' ',
    coalesce((select r.number::text from site_state s join releases r on r.id = s.current_release_id), 'none'),
    (select count(*) from releases where published_at is not null),
    coalesce((select string_agg(number::text, ',' order by number) from releases where number is not null), '-'))$q$);
$$;

-- 1. Access --------------------------------------------------------------------------------
select pg_temp.chk('anon cannot execute the function',
  pg_temp.advance_as('anon', null, (select rel_a from ids), (select op_a from ids)), 'ERR:42501');
select pg_temp.chk('only authenticated can execute it (not anon, public, or service_role)',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',',
      has_function_privilege('authenticated', 'public.advance_site_state(uuid, uuid, jsonb)', 'execute'),
      has_function_privilege('anon', 'public.advance_site_state(uuid, uuid, jsonb)', 'execute'),
      has_function_privilege('service_role', 'public.advance_site_state(uuid, uuid, jsonb)', 'execute'),
      (select count(*) from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
        where p.proname = 'advance_site_state' and a.grantee = 0))$q$),   -- grantee 0 is PUBLIC
  'OK:t,f,f,0');
select pg_temp.chk('the function is security definer with an empty search_path',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',', prosecdef::text, (proconfig = array['search_path=""'])::text) from pg_proc where proname = 'advance_site_state'$q$),
  'OK:true,true');
select pg_temp.chk('a signed-in user who is not the author is refused',
  pg_temp.advance_as('authenticated', current_setting('app.other'), (select rel_a from ids), (select op_a from ids)), 'ERR:42501');
select pg_temp.chk('...a session with no user is refused too',
  pg_temp.advance_as('authenticated', '', (select rel_a from ids), (select op_a from ids)), 'ERR:42501');
select pg_temp.chk('...and nothing changed: no pointer, nothing published', pg_temp.state(), 'OK:none 0 -');
select pg_temp.chk('the author cannot write site_state directly',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$update site_state set current_release_id = %L$q$, (select rel_a from ids))), 'ERR:42501');

select pg_temp.chk('the author cannot publish a release by updating it directly (UPDATE is revoked)',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$update releases set number = 9, published_at = now() where id = %L$q$, (select rel_a from ids))), 'ERR:42501');
select pg_temp.chk('...nor can service_role',
  pg_temp.run_as('service_role', null,
    format($q$update releases set number = 9, published_at = now() where id = %L$q$, (select rel_a from ids))), 'ERR:42501');
select pg_temp.chk('...and nothing was published by the refused updates', pg_temp.state(), 'OK:none 0 -');

-- 2. The first publish ------------------------------------------------------------------------
select pg_temp.chk('the author publishes the first candidate: it becomes release 1',
  pg_temp.advance_author((select rel_a from ids), (select op_a from ids)), 'OK:{"number": 1, "advanced": true}');
select pg_temp.chk('...the pointer is on it and exactly one release is published', pg_temp.state(), 'OK:1 1 1');
select pg_temp.chk('...the pointer is the candidate that was advanced, and the release has its publication time',
  pg_temp.run_as('postgres', null, format($q$select (s.current_release_id = %L and r.published_at is not null)::text
      from site_state s join releases r on r.id = s.current_release_id$q$, (select rel_a from ids))), 'OK:true');
select pg_temp.chk('...the operation is succeeded, names the release, holds the report, and has a finish time',
  pg_temp.run_as('postgres', null, format($q$select concat_ws(',', status, (release_id = %L)::text, report::text, (finished_at is not null)::text)
      from operations where id = %L$q$, (select rel_a from ids), (select op_a from ids))),
  'OK:succeeded,true,{"durationMs": 12},true');

-- 3. Two publishes from the same parent: exactly one release -------------------------------------
select pg_temp.chk('a second candidate of the same parent (none) is not published: the pointer moved',
  pg_temp.advance_author((select rel_b from ids), (select op_b from ids)),
  'OK:{"advanced": false, "current_release_id": "00000000-0000-4000-8000-0000000000a1"}');
select pg_temp.chk('...nothing changed: still release 1, one published release', pg_temp.state(), 'OK:1 1 1');
select pg_temp.chk('...the loser stays an unnumbered candidate that readers cannot reach',
  pg_temp.run_as('postgres', null, format($q$select concat_ws(',', (number is null)::text, (published_at is null)::text) from releases where id = %L$q$, (select rel_b from ids))),
  'OK:true,true');
select pg_temp.chk('...and its operation is untouched: still running, for the caller to finish as stale_parent',
  pg_temp.run_as('postgres', null, format($q$select concat_ws(',', status, coalesce(release_id::text, 'none'), (finished_at is null)::text) from operations where id = %L$q$, (select op_b from ids))),
  'OK:running,none,true');
select pg_temp.chk('the caller finishes it as failed with stale_parent (the TS side, through the repository)',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$update operations set status = 'failed', failure_reason = 'stale_parent', finished_at = now() where id = %L$q$, (select op_b from ids))), 'OK:1');

-- 4. Numbers increment, from the live release ------------------------------------------------------
select pg_temp.chk('a candidate of the live release becomes release 2 and the pointer moves to it',
  pg_temp.advance_author((select rel_c from ids), (select op_c from ids)), 'OK:{"number": 2, "advanced": true}');
select pg_temp.chk('...two published releases, numbers 1 and 2, live is 2', pg_temp.state(), 'OK:2 2 1,2');
select pg_temp.chk('another candidate of the old parent is now stale (the live release is c)',
  pg_temp.advance_author((select rel_d from ids), (select op_c from ids)), 'ERR:22023');   -- op_c is finished
select pg_temp.chk('...its fresh operation answers advanced = false (the pointer is not its parent)',
  pg_temp.run_as('postgres', null, format($q$insert into operations (id, kind, parent_release_id) values (%L, 'publish', %L)$q$,
    '00000000-0000-4000-8000-0000000000c5', (select rel_a from ids))), 'OK:1');
select pg_temp.chk('...stale again',
  pg_temp.advance_author((select rel_d from ids), '00000000-0000-4000-8000-0000000000c5'),
  'OK:{"advanced": false, "current_release_id": "00000000-0000-4000-8000-0000000000a3"}');
select pg_temp.chk('...state unchanged', pg_temp.state(), 'OK:2 2 1,2');

-- 5. What is refused -------------------------------------------------------------------------------
select pg_temp.chk('an already published release cannot be advanced again',
  pg_temp.run_as('postgres', null, format($q$insert into operations (id, kind, parent_release_id) values (%L, 'publish', %L)$q$,
    '00000000-0000-4000-8000-0000000000c6', (select rel_a from ids))), 'OK:1');
select pg_temp.chk('...refused with a clear reason',
  pg_temp.advance_author((select rel_a from ids), '00000000-0000-4000-8000-0000000000c6'), 'ERR:22023:advance_site_state: release 00000000-0000-4000-8000-0000000000a1 is already published');
select pg_temp.chk('a release that does not exist is refused',
  pg_temp.advance_author((select nobody from ids), (select op_e from ids)), 'ERR:22023');
select pg_temp.chk('an operation that does not exist is refused',
  pg_temp.advance_author((select rel_e from ids), (select nobody from ids)), 'ERR:22023');
select pg_temp.chk('an operation of another parent is refused (e follows c, the operation follows a)',
  pg_temp.advance_author((select rel_e from ids), (select op_e from ids)), 'ERR:22023');
select pg_temp.chk('a finished operation is refused',
  pg_temp.advance_author((select rel_e from ids), (select op_a from ids)), 'ERR:22023');
select pg_temp.chk('a report that is not a JSON object is refused',
  pg_temp.advance_as('authenticated', current_setting('app.author'), (select rel_e from ids), (select op_e from ids), '[]'), 'ERR:22023');
select pg_temp.chk('...none of the refused calls changed anything', pg_temp.state(), 'OK:2 2 1,2');
select pg_temp.chk('...and the operation they used is still running',
  pg_temp.run_as('postgres', null, format($q$select status from operations where id = %L$q$, (select op_e from ids))), 'OK:running');

-- 5b. Revoking UPDATE leaves pruning alone: `on delete set null` runs with the table owner's rights.
insert into releases (id, parent_release_id, input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
  select '00000000-0000-4000-8000-0000000000b1', null::uuid, 'hp', 'c1', 'n1', 'k1', 's1' from ids;
insert into releases (id, parent_release_id, input_hash, conventions_version, normalizer_version, compiler_version, solver_version)
  select '00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000b1', 'hq', 'c1', 'n1', 'k1', 's1' from ids;
select pg_temp.chk('the author deletes an unpublished parent',
  pg_temp.run_as('authenticated', current_setting('app.author'), $q$delete from releases where id = '00000000-0000-4000-8000-0000000000b1'$q$), 'OK:1');
select pg_temp.chk('...and its child keeps existing with its parent set to null',
  pg_temp.run_as('postgres', null, $q$select (parent_release_id is null)::text from releases where id = '00000000-0000-4000-8000-0000000000b2'$q$), 'OK:true');

-- 6. The backstops hold even for the function's own mistakes --------------------------------------
select pg_temp.chk('two published releases cannot share a parent (partial unique index)',
  pg_temp.run_as('postgres', null, format($q$update releases set number = 3, published_at = now() where id = %L$q$, (select rel_d from ids))), 'ERR:23505');
select pg_temp.chk('the pointer cannot name an unpublished release (deferred trigger, checked at commit)',
  pg_temp.run_as('postgres', null, format($q$set constraints all immediate; update site_state set current_release_id = %L$q$, (select rel_d from ids))), 'ERR:23514');

\o
\pset format aligned
select n, case when ok then 'PASS' else 'FAIL' end as result, label, got from results order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from results;
rollback;
