-- Hand checks for migration 20261206230000_rls_initplan.sql: no policy on a public table still
-- calls `is_author()` once per row, and the rewritten policies keep their command, roles, and
-- meaning.
--
-- Run against the LOCAL stack only, as the postgres role, after the migrations are applied:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 \
--        -f supabase/checks/perf_rls_initplan_checks.sql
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

create function pg_temp.chk(p_label text, p_got text, p_want text) returns void
language plpgsql as $$
begin
  insert into results (label, ok, got) values (p_label, p_got = p_want, p_got);
end;
$$;

-- A policy calls `is_author()` bare when its text has the call but no subselect around it. The
-- stored text shows the call as `is_author()` or `public.is_author()`.
select pg_temp.chk('no public policy has a bare is_author() in its using clause',
  (select coalesce(string_agg(tablename || '.' || policyname, ', ' order by tablename, policyname), 'none')
     from pg_policies
    where schemaname = 'public' and qual ~ 'is_author\(\)' and qual !~* 'select'),
  'none');
select pg_temp.chk('no public policy has a bare is_author() in its with check clause',
  (select coalesce(string_agg(tablename || '.' || policyname, ', ' order by tablename, policyname), 'none')
     from pg_policies
    where schemaname = 'public' and with_check ~ 'is_author\(\)' and with_check !~* 'select'),
  'none');

-- The rewrite kept the policies, and kept what each one is for.
select pg_temp.chk('the policies of the author are still there',
  (select (count(*) > 0)::text from pg_policies
    where schemaname = 'public' and (qual ~ 'is_author\(\)' or with_check ~ 'is_author\(\)')),
  'true');
select pg_temp.chk('every author_all policy is for all commands, to authenticated, with both clauses',
  (select (count(*) > 0 and bool_and(cmd = 'ALL' and roles = '{authenticated}'
                                     and qual ~* 'select' and with_check ~* 'select'))::text
     from pg_policies where schemaname = 'public' and policyname = 'author_all'),
  'true');
select pg_temp.chk('the select-only policies have no with check clause',
  (select (count(*) > 0 and bool_and(with_check is null and qual ~* 'select'))::text
     from pg_policies
    where schemaname = 'public' and cmd = 'SELECT' and policyname <> 'author_all'
      and qual ~ 'is_author\(\)'),
  'true');
select pg_temp.chk('the roles policies keep their row test on built-in roles',
  (select (count(*) = 2 and bool_and((qual is null or qual ~* 'is_builtin')
                                      and with_check ~* 'is_builtin'))::text
     from pg_policies where schemaname = 'public' and tablename = 'roles'
      and policyname in ('roles_insert', 'roles_update')),
  'true');

\o
\pset format aligned
select n, case when ok then 'PASS' else 'FAIL' end as result, label, got from results order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from results;
rollback;
