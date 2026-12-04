-- M31 hand checks: featured comparisons through tw_apply_workspace_edit (FU-19).
--
-- Run against the LOCAL stack only, as the postgres role:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 \
--        -f supabase/checks/m31_hand_checks.sql
--
-- Everything runs in one transaction that ends in ROLLBACK, so no data is left behind. Each
-- check runs one call in a sub-transaction and records 'OK:<value>' or 'ERR:<sqlstate>:<message>'.
-- The results table at the end lists every check; any row with ok = false is a failure.

\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = warning;
begin;

create temp table results (n serial, label text, ok boolean, got text);

create function pg_temp.try(p_sql text) returns text
language plpgsql as $$
declare v text;
begin
  execute p_sql into v;
  return 'OK:' || coalesce(v, '');
exception when others then
  return 'ERR:' || sqlstate || ':' || sqlerrm;
end $$;

create function pg_temp.edit(p_steps jsonb) returns text
language sql as $$
  select pg_temp.try(format(
    'select public.tw_apply_workspace_edit(%L::jsonb)::text',
    jsonb_build_object(
      'edit', jsonb_build_object('created_at', now(), 'summary', 'm31 check',
                                 'changed_records', '[]'::jsonb, 'readiness_changes', '[]'::jsonb),
      'steps', p_steps)))
$$;

-- 1. Create a featured comparison and its first version in one edit (deferred revision-1 check).
insert into results (label, ok, got)
select 'create comparison + version', got like 'OK:%', got from (select pg_temp.edit(jsonb_build_array(
  jsonb_build_object('op', 'insert', 'table', 'featured_comparisons', 'row',
    jsonb_build_object('id', '00000000-0000-4000-8000-000000000031', 'slug', 'm31-check')),
  jsonb_build_object('op', 'insert', 'table', 'featured_comparison_versions', 'row',
    jsonb_build_object('featured_comparison_id', '00000000-0000-4000-8000-000000000031',
      'revision', 1, 'title', 'Check', 'entity_ids', jsonb_build_array(gen_random_uuid()),
      'mode', 'lanes', 'view_window', '[0,100)', 'display_calendars', '{hijri,ce}')))) as got) s;

insert into results (label, ok, got)
select 'comparison is a draft', got = 'OK:draft', got from (select pg_temp.try(
  $q$select readiness from public.featured_comparisons where slug = 'm31-check'$q$) as got) s;

-- 2. Readiness and archive may change.
insert into results (label, ok, got)
select 'set readiness ready', got like 'OK:%', got from (select pg_temp.edit(jsonb_build_array(
  jsonb_build_object('op', 'update', 'table', 'featured_comparisons',
    'id', '00000000-0000-4000-8000-000000000031', 'set', jsonb_build_object('readiness', 'ready')))) as got) s;

insert into results (label, ok, got)
select 'archive', got like 'OK:%', got from (select pg_temp.edit(jsonb_build_array(
  jsonb_build_object('op', 'update', 'table', 'featured_comparisons',
    'id', '00000000-0000-4000-8000-000000000031', 'set', jsonb_build_object('archived_at', now())))) as got) s;

-- 3. The slug may not change, and other tables stay closed.
insert into results (label, ok, got)
select 'slug update refused', got like 'ERR:22023:%', got from (select pg_temp.edit(jsonb_build_array(
  jsonb_build_object('op', 'update', 'table', 'featured_comparisons',
    'id', '00000000-0000-4000-8000-000000000031', 'set', jsonb_build_object('slug', 'other')))) as got) s;

insert into results (label, ok, got)
select 'version update refused', got like 'ERR:22023:%', got from (select pg_temp.edit(jsonb_build_array(
  jsonb_build_object('op', 'update', 'table', 'featured_comparison_versions',
    'id', '00000000-0000-4000-8000-000000000031', 'set', jsonb_build_object('title', 'x')))) as got) s;

insert into results (label, ok, got)
select 'insert into releases refused', got like 'ERR:22023:%', got from (select pg_temp.edit(jsonb_build_array(
  jsonb_build_object('op', 'insert', 'table', 'releases', 'row', jsonb_build_object('number', 999)))) as got) s;

-- 4. A comparison without a first version is refused at commit (deferred check).
insert into results (label, ok, got)
select 'identity without version refused', got like 'ERR:%', got from (select pg_temp.try($q$
  with e as (select public.tw_apply_workspace_edit(jsonb_build_object(
    'edit', jsonb_build_object('created_at', now(), 'summary', 'x', 'changed_records', '[]'::jsonb, 'readiness_changes', '[]'::jsonb),
    'steps', jsonb_build_array(jsonb_build_object('op', 'insert', 'table', 'featured_comparisons',
      'row', jsonb_build_object('id', gen_random_uuid(), 'slug', 'm31-lonely'))))) as id)
  select id::text from e; set constraints all immediate; select 'unreached'$q$) as got) s;

select n, label, ok, got from results order by n;
rollback;
