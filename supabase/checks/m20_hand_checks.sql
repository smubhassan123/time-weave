-- M20 hand checks: the containment check (FU-1) and tw_apply_workspace_edit.
--
-- Run against the LOCAL stack only, as the postgres role:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 \
--        -f supabase/checks/m20_hand_checks.sql
--
-- Everything runs in one transaction that ends in ROLLBACK, so no data is left behind. Each
-- check goes through pg_temp.run_as(), which switches role (and the JWT claims PostgREST would
-- set), runs one statement inside a sub-transaction, and reports 'OK:<value>' or
-- 'ERR:<sqlstate>:<message>'. The results table at the end lists every check; any row with
-- ok = false is a failure. The same helpers as supabase/checks/m06_hand_checks.sql.
--
-- The plans below are written by hand in the shape src/server/workspace produces (the plan type
-- is WorkspaceEditPlan in src/server/repo/workspace-edits.ts). REST/RPC over HTTP needs the full
-- stack and curl, so it is not here: `POST $API_URL/rest/v1/rpc/tw_apply_workspace_edit` with the
-- anon key must answer 401 or 403 (permission denied for function).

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

-- The author at password level (aal1, ADR 0006), and someone who is not the author.
create temp table ids as select
  '00000000-0000-4000-8000-0000000000aa'::uuid as author_user,
  '00000000-0000-4000-8000-0000000000bb'::uuid as other_user,
  '00000000-0000-4000-8000-000000000e01'::uuid as ent1,
  '00000000-0000-4000-8000-000000000e02'::uuid as life1,
  '00000000-0000-4000-8000-000000000e03'::uuid as ent2,
  '00000000-0000-4000-8000-000000000e04'::uuid as life2,
  '00000000-0000-4000-8000-000000000e05'::uuid as ev1,
  '00000000-0000-4000-8000-000000000e06'::uuid as ev2,
  '00000000-0000-4000-8000-000000000e07'::uuid as rule1,
  '00000000-0000-4000-8000-000000000e08'::uuid as src1,
  '00000000-0000-4000-8000-000000000e09'::uuid as part1,
  '00000000-0000-4000-8000-000000000e0a'::uuid as edit_prev;
grant select on pg_temp.ids to public;

insert into auth.users (id, aud, role, email)
  select author_user, 'authenticated', 'authenticated', 'm20-author@example.test' from ids
  union all select other_user, 'authenticated', 'authenticated', 'm20-other@example.test' from ids;
insert into authors (user_id) select author_user from ids;
select set_config('app.author', format('{"sub":"%s","role":"authenticated","aal":"aal1"}', author_user), false) from ids;
select set_config('app.other', format('{"sub":"%s","role":"authenticated","aal":"aal1"}', other_user), false) from ids;

-- A plan is {"edit": {...}, "steps": [...]}. This builds one from step JSON (the log row is the same in each).
create function pg_temp.plan(p_summary text, p_steps jsonb) returns jsonb
language sql as $$
  select jsonb_build_object(
    'edit', jsonb_build_object('created_at', '2026-06-01T00:00:00Z', 'summary', p_summary,
                               'changed_records', '[]'::jsonb, 'readiness_changes', '[]'::jsonb,
                               'undoes_edit_id', null),
    'steps', p_steps);
$$;

-- The steps of "create a person with a lifespan event", for one entity/lifespan pair.
create function pg_temp.create_person(p_entity uuid, p_life uuid, p_slug text) returns jsonb
language sql as $$
  select jsonb_build_array(
    jsonb_build_object('op', 'insert', 'table', 'events',
      'row', jsonb_build_object('id', p_life, 'slug', p_slug || '-lifespan', 'owner_entity_id', p_entity)),
    jsonb_build_object('op', 'insert', 'table', 'entities',
      'row', jsonb_build_object('id', p_entity, 'slug', p_slug, 'entity_type', 'person', 'lifespan_event_id', p_life)),
    jsonb_build_object('op', 'insert', 'table', 'entity_versions',
      'row', jsonb_build_object('entity_id', p_entity, 'revision', 1, 'display_name', 'Abu Bakr',
        'names', jsonb_build_object('version', 1), 'aliases', jsonb_build_array('Atiq', 'al-Siddiq'),
        'name_search', 'abu bakr atiq al-siddiq', 'summary', null,
        'about', jsonb_build_object('type', 'doc', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph'))),
        'about_schema_version', 1, 'about_text', '', 'about_search', '', 'about_refs', jsonb_build_object(),
        'is_ongoing', false, 'honorific_key', null, 'imagery_policy', 'default')),
    jsonb_build_object('op', 'insert', 'table', 'event_versions',
      'row', jsonb_build_object('event_id', p_life, 'revision', 1, 'title', 'Life of Abu Bakr',
        'title_search', 'life of abu bakr', 'kind', 'duration', 'display_class', 'lifespan',
        'place_id', null, 'look', 'default')));
$$;

-- 1. FU-1: containment is whole event in whole event --------------------------------------------
insert into events (id, slug) select ev1, 'm20-event-one' from ids union all select ev2, 'm20-event-two' from ids;
insert into event_versions (event_id, revision, title, kind, display_class)
  select ev1, 1, 'One', 'momentary', 'event' from ids union all select ev2, 1, 'Two', 'momentary', 'event' from ids;
insert into timing_rules (id) select rule1 from ids;

create function pg_temp.insert_rule(p_kind text, p_a_end text, p_b boolean, p_b_end text) returns text
language sql as $$
  select pg_temp.run_as('postgres', null, format(
    $f$insert into timing_rule_versions (rule_id, revision, kind, definition_schema_version, event_a_id,
         event_a_endpoint, event_b_id, event_b_endpoint, definition, normalization_state)
       select rule1, (select coalesce(max(revision), 0) + 1 from timing_rule_versions where rule_id = ids.rule1),
              %L, 1, ev1, %L, case when %L then ev2 end, %L, '{"strict":true}', 'not_required' from ids$f$,
    p_kind, p_a_end, p_b, p_b_end));
$$;

select pg_temp.chk('containment: event_b and no endpoints accepted', pg_temp.insert_rule('containment', null, true, null), 'OK:1');
select pg_temp.chk('containment: with endpoints rejected', pg_temp.insert_rule('containment', 'start', true, 'end'),
  'ERR:23514:new row for relation "timing_rule_versions" violates check constraint "timing_rule_versions_endpoints_by_kind"');
select pg_temp.chk('containment: with only event_a endpoint rejected', pg_temp.insert_rule('containment', 'start', true, null), 'ERR:23514');
select pg_temp.chk('containment: with only event_b endpoint rejected', pg_temp.insert_rule('containment', null, true, 'end'), 'ERR:23514');
select pg_temp.chk('containment: without event_b rejected', pg_temp.insert_rule('containment', null, false, null), 'ERR:23514');
select pg_temp.chk('endpoint_order: still needs both endpoints', pg_temp.insert_rule('endpoint_order', 'end', true, null), 'ERR:23514');
select pg_temp.chk('endpoint_order: both endpoints accepted', pg_temp.insert_rule('endpoint_order', 'end', true, 'start'), 'OK:1');
select pg_temp.chk('equality: without endpoints still rejected (only containment dropped them)', pg_temp.insert_rule('equality', null, true, null), 'ERR:23514');
select pg_temp.chk('occurrence_window: no endpoint and no event_b still accepted', pg_temp.insert_rule('occurrence_window', null, false, null), 'OK:1');
select pg_temp.chk('occurrence_window: with event_b still rejected', pg_temp.insert_rule('occurrence_window', null, true, null), 'ERR:23514');
select pg_temp.chk('the old unnamed check is gone, the named one exists',
  pg_temp.run_as('postgres', null, $q$select string_agg(conname, ',' order by conname) from pg_constraint
    where conrelid = 'public.timing_rule_versions'::regclass and conname in ('timing_rule_versions_check','timing_rule_versions_endpoints_by_kind')$q$),
  'OK:timing_rule_versions_endpoints_by_kind');

-- 2. tw_apply_workspace_edit: access -------------------------------------------------------------
select pg_temp.chk('anon cannot execute the function',
  pg_temp.run_as('anon', null, format($q$select public.tw_apply_workspace_edit(%L::jsonb)::text$q$, pg_temp.plan('x', '[]'))),
  'ERR:42501');
select pg_temp.chk('only authenticated can execute it (not anon, public, or service_role)',
  pg_temp.run_as('postgres', null, $q$select concat_ws(',',
      has_function_privilege('authenticated', 'public.tw_apply_workspace_edit(jsonb)', 'execute'),
      has_function_privilege('anon', 'public.tw_apply_workspace_edit(jsonb)', 'execute'),
      has_function_privilege('service_role', 'public.tw_apply_workspace_edit(jsonb)', 'execute'),
      (select count(*) from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
        where p.proname = 'tw_apply_workspace_edit' and a.grantee = 0))$q$),   -- grantee 0 is PUBLIC
  'OK:t,f,f,0');
select pg_temp.chk('the function is security invoker, so row-level security applies',
  pg_temp.run_as('postgres', null, $q$select (not prosecdef)::text from pg_proc where proname = 'tw_apply_workspace_edit'$q$), 'OK:true');
select pg_temp.chk('a signed-in user who is not the author is refused by row-level security',
  pg_temp.run_as('authenticated', current_setting('app.other'),
    format($q$select public.tw_apply_workspace_edit(%L::jsonb)::text$q$, pg_temp.plan('x', '[]'))),
  'ERR:42501');

-- 3. tw_apply_workspace_edit: an entity, its lifespan event, and revision 1 of each, in one call -
select pg_temp.chk('the author writes an entity with its lifespan event, both revision 1, in one call',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$select public.tw_apply_workspace_edit(%L::jsonb)::text$q$,
      pg_temp.plan('Add Abu Bakr', pg_temp.create_person((select ent1 from ids), (select life1 from ids), 'abu-bakr')))),
  'OK:');
select pg_temp.chk('...and the call left the entity, lifespan, versions, and one log row',
  pg_temp.run_as('postgres', null, format($q$select concat_ws(',',
      (select count(*) from entities where id = %1$L and lifespan_event_id = %2$L and readiness = 'draft' and archived_at is null),
      (select count(*) from events where id = %2$L and owner_entity_id = %1$L),
      (select count(*) from entity_versions where entity_id = %1$L and revision = 1 and aliases = array['Atiq','al-Siddiq']
          and about ->> 'type' = 'doc' and names ->> 'version' = '1'),
      (select count(*) from event_versions where event_id = %2$L and revision = 1 and display_class = 'lifespan'),
      (select count(*) from workspace_edits where summary = 'Add Abu Bakr' and created_at = '2026-06-01T00:00:00Z'))$q$,
    (select ent1 from ids), (select life1 from ids))),
  'OK:1,1,1,1,1');
select pg_temp.chk('the deferred checks pass for what the call wrote',
  pg_temp.run_as('postgres', null, 'set constraints all immediate'), 'OK:');
set constraints all deferred;

select pg_temp.chk('a lifespan event row that is missing is refused (foreign key)',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$select public.tw_apply_workspace_edit(%L::jsonb)::text; set constraints all immediate$q$,
      pg_temp.plan('Broken', (pg_temp.create_person((select ent2 from ids), (select life2 from ids), 'umar') - 0)))),
  'ERR:23503');
select pg_temp.chk('an entity and its lifespan event with no versions fail the first-revision check',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$select public.tw_apply_workspace_edit(%L::jsonb)::text; set constraints all immediate$q$,
      pg_temp.plan('Broken', (pg_temp.create_person((select ent2 from ids), (select life2 from ids), 'umar') - 3 - 2)))),
  'ERR:23514');
select pg_temp.chk('an entity without revision 1 fails the first-revision check',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$select public.tw_apply_workspace_edit(%L::jsonb)::text; set constraints all immediate$q$,
      pg_temp.plan('Broken', (pg_temp.create_person((select ent2 from ids), (select life2 from ids), 'umar') - 2)))),
  'ERR:23514');
select pg_temp.chk('a lifespan event that is not a lifespan class fails the lifespan check',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$select public.tw_apply_workspace_edit(%L::jsonb)::text; set constraints all immediate$q$,
      pg_temp.plan('Broken', replace(pg_temp.create_person((select ent2 from ids), (select life2 from ids), 'umar')::text,
                                      '"lifespan"', '"period"')::jsonb))),
  'ERR:23514');
select pg_temp.chk('a failed call writes nothing (the entity of the broken plans is not there)',
  pg_temp.run_as('postgres', null, format('select count(*) from entities where id = %L', (select ent2 from ids))), 'OK:0');
select pg_temp.chk('a failed call writes no log row either',
  pg_temp.run_as('postgres', null, $q$select count(*) from workspace_edits where summary = 'Broken'$q$), 'OK:0');

-- 4. tw_apply_workspace_edit: revisions, children, working copies, identity updates ------------------
insert into sources (id) select src1 from ids;
insert into source_versions (source_id, revision, kind, title) select src1, 1, 'book', 'Sira' from ids;
insert into rich_text_working_copies (target_type, target_id, field, doc, schema_version)
  select 'entity', ent1, 'about', '{"type":"doc"}', 1 from ids;
insert into rich_text_working_copies (target_type, target_id, field, doc, schema_version)
  select 'entity', ev1, 'about', '{"type":"doc"}', 1 from ids;

select pg_temp.chk('revision 2 of an entity, its source link, and the end of its working copy, in one call',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$select public.tw_apply_workspace_edit(%L::jsonb)::text$q$, pg_temp.plan('Rename', jsonb_build_array(
      jsonb_build_object('op', 'insert', 'table', 'entity_versions', 'row', jsonb_build_object(
        'entity_id', (select ent1 from ids), 'revision', 2, 'display_name', 'Abu Bakr as-Siddiq',
        'names', jsonb_build_object('version', 1), 'aliases', jsonb_build_array(), 'name_search', 'abu bakr',
        'is_ongoing', false, 'imagery_policy', 'default')),
      jsonb_build_object('op', 'insert', 'table', 'source_links', 'row', jsonb_build_object(
        'source_id', (select src1 from ids), 'target_type', 'entity', 'target_id', (select ent1 from ids), 'target_revision', 2)),
      jsonb_build_object('op', 'delete_working_copies', 'target_type', 'entity', 'target_id', (select ent1 from ids)))))),
  'OK:');
select pg_temp.chk('...revision 2 is current, revision 1 is untouched, the link is for revision 2, only that working copy is gone',
  pg_temp.run_as('postgres', null, format($q$select concat_ws(',',
      (select max(revision) from entity_versions where entity_id = %1$L),
      (select display_name from entity_versions where entity_id = %1$L and revision = 1),
      (select count(*) from source_links where target_id = %1$L and target_revision = 2),
      (select count(*) from rich_text_working_copies where target_id = %1$L),
      (select count(*) from rich_text_working_copies where target_id = %2$L))$q$, (select ent1 from ids), (select ev1 from ids))),
  'OK:2,Abu Bakr,1,0,1');
select pg_temp.chk('writing a revision twice is a unique violation',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$select public.tw_apply_workspace_edit(%L::jsonb)::text$q$, pg_temp.plan('Again', jsonb_build_array(
      jsonb_build_object('op', 'insert', 'table', 'entity_versions', 'row', jsonb_build_object(
        'entity_id', (select ent1 from ids), 'revision', 2, 'display_name', 'x',
        'names', jsonb_build_object('version', 1), 'aliases', jsonb_build_array(), 'name_search', 'x',
        'is_ongoing', false, 'imagery_policy', 'default')))))),
  'ERR:23505');
select pg_temp.chk('archive with a redirect, and a readiness change, through update steps',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$select public.tw_apply_workspace_edit(%L::jsonb)::text$q$, pg_temp.plan('Archive', jsonb_build_array(
      jsonb_build_object('op', 'update', 'table', 'events', 'id', (select ev1 from ids),
        'set', jsonb_build_object('archived_at', '2026-06-01T00:00:01Z', 'redirect_to_event_id', (select ev2 from ids))),
      jsonb_build_object('op', 'update', 'table', 'events', 'id', (select ev2 from ids),
        'set', jsonb_build_object('readiness', 'ready')))))),
  'OK:');
select pg_temp.chk('...both rows changed',
  pg_temp.run_as('postgres', null, format($q$select concat_ws(',',
     (select count(*) from events where id = %1$L and archived_at is not null and redirect_to_event_id = %2$L),
     (select readiness from events where id = %2$L))$q$, (select ev1 from ids), (select ev2 from ids))),
  'OK:1,ready');
select pg_temp.chk('an unarchive clears archived_at and the redirect together',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$select public.tw_apply_workspace_edit(%L::jsonb)::text$q$, pg_temp.plan('Unarchive', jsonb_build_array(
      jsonb_build_object('op', 'update', 'table', 'events', 'id', (select ev1 from ids),
        'set', jsonb_build_object('archived_at', null, 'redirect_to_event_id', null)))))),
  'OK:');
select pg_temp.chk('a redirect to itself is refused by the table check',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$select public.tw_apply_workspace_edit(%L::jsonb)::text$q$, pg_temp.plan('Bad', jsonb_build_array(
      jsonb_build_object('op', 'update', 'table', 'events', 'id', (select ev1 from ids),
        'set', jsonb_build_object('archived_at', '2026-06-01T00:00:01Z', 'redirect_to_event_id', (select ev1 from ids))))))),
  'ERR:23514');

-- 5. tw_apply_workspace_edit: what a plan cannot do ------------------------------------------------
create function pg_temp.try_step(p_step text) returns text
language sql as $$
  select pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$select public.tw_apply_workspace_edit(%L::jsonb)::text$q$, pg_temp.plan('Blocked', jsonb_build_array(p_step::jsonb))));
$$;
select pg_temp.chk('insert into releases is not allowed', pg_temp.try_step(
  '{"op":"insert","table":"releases","row":{"input_hash":"h","conventions_version":"c","normalizer_version":"n","compiler_version":"k","solver_version":"s"}}'), 'ERR:22023');
select pg_temp.chk('insert into operations is not allowed', pg_temp.try_step(
  '{"op":"insert","table":"operations","row":{"kind":"publish"}}'), 'ERR:22023');
select pg_temp.chk('insert into roles is not allowed', pg_temp.try_step(
  '{"op":"insert","table":"roles","row":{"key":"x","label":"x","timing_property":"none"}}'), 'ERR:22023');
select pg_temp.chk('insert into workspace_edits through a step is not allowed', pg_temp.try_step(
  '{"op":"insert","table":"workspace_edits","row":{"summary":"x"}}'), 'ERR:22023');
select pg_temp.chk('insert with a column the table does not have fails', pg_temp.try_step(
  '{"op":"insert","table":"places","row":{"no_such_column":1}}'), 'ERR:42703');
select pg_temp.chk('update of site_state is not allowed', pg_temp.try_step(
  '{"op":"update","table":"site_state","id":"00000000-0000-4000-8000-000000000001","set":{"updated_at":null}}'), 'ERR:22023');
select pg_temp.chk('update of an entity column that must never change is not allowed', pg_temp.try_step(format(
  '{"op":"update","table":"entities","id":"%s","set":{"entity_type":"group"}}', (select ent1 from ids))), 'ERR:22023');
select pg_temp.chk('update of a slug is not allowed', pg_temp.try_step(format(
  '{"op":"update","table":"events","id":"%s","set":{"slug":"renamed"}}', (select ev2 from ids))), 'ERR:22023');
select pg_temp.chk('update of a row that does not exist fails', pg_temp.try_step(
  '{"op":"update","table":"places","id":"00000000-0000-4000-8000-0000000000ff","set":{"archived_at":null}}'), 'ERR:P0002');
select pg_temp.chk('an unknown step is refused', pg_temp.try_step('{"op":"truncate","table":"entities"}'), 'ERR:22023');
select pg_temp.chk('a version row cannot be updated or deleted through the function',
  pg_temp.try_step('{"op":"update","table":"entity_versions","id":"00000000-0000-4000-8000-0000000000ff","set":{"summary":"x"}}'), 'ERR:22023');
select pg_temp.chk('the missing-column and invalid-step failures wrote no log rows',
  pg_temp.run_as('postgres', null, $q$select count(*) from workspace_edits where summary = 'Blocked'$q$), 'OK:0');

-- 6. The revision log: undo is a log row that points at the edit it undoes ---------------------------
create temp table undo_plan as
  select jsonb_set(pg_temp.plan('Undo', '[]'), '{edit,undoes_edit_id}',
                   to_jsonb((select id from workspace_edits where summary = 'Rename'))) as p;
grant select on pg_temp.undo_plan to public;
select pg_temp.chk('an undo edit is a log row that points at the edit it undoes',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$select public.tw_apply_workspace_edit(%L::jsonb)::text$q$, (select p from undo_plan))),
  'OK:');
select pg_temp.chk('...and it is found through undoes_edit_id',
  pg_temp.run_as('postgres', null, $q$select count(*) from workspace_edits u join workspace_edits e on e.id = u.undoes_edit_id
     where e.summary = 'Rename' and u.summary = 'Undo'$q$), 'OK:1');
select pg_temp.chk('a second undo of the same edit is a unique violation',
  pg_temp.run_as('authenticated', current_setting('app.author'),
    format($q$select public.tw_apply_workspace_edit(%L::jsonb)::text$q$, (select p from undo_plan))),
  'ERR:23505');

\o
\pset format aligned
select n, case when ok then 'PASS' else 'FAIL' end as result, label, got from results order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from results;
rollback;
