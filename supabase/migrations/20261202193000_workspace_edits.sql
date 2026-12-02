-- M20: the workspace edit service's database side.
--
-- Follows ADR 0002 (schema) and ADR 0004 (access model). Two changes:
--   1. FU-1 (from M8): containment is "whole event in whole event" (plan 5.8), so it has
--      `event_b_id` and no endpoints. M6's single endpoint check required endpoints for it.
--   2. `tw_apply_workspace_edit`, the one transaction every workspace edit is written in. An
--      identity row and its revision 1 (and an entity with its lifespan event) must be written
--      together, because the deferred checks run at commit, and one PostgREST request cannot
--      do that. The service in src/server/workspace computes the rows; this function only
--      writes them, in the order given, and then the revision-log row.

-- 1. Containment has no endpoints ------------------------------------------------------------

alter table public.timing_rule_versions drop constraint timing_rule_versions_check;

alter table public.timing_rule_versions
  add constraint timing_rule_versions_endpoints_by_kind check (
       (kind in ('occurrence_window','duration')
          and event_a_endpoint is null and event_b_id is null and event_b_endpoint is null)
    or (kind = 'endpoint_window'
          and event_a_endpoint is not null and event_b_id is null and event_b_endpoint is null)
    or (kind = 'containment'
          and event_a_endpoint is null and event_b_id is not null and event_b_endpoint is null)
    or (kind not in ('occurrence_window','duration','endpoint_window','containment')
          and event_a_endpoint is not null and event_b_id is not null and event_b_endpoint is not null)
  );

-- 2. The write function ----------------------------------------------------------------------

-- `p_edit` is {"edit": {...}, "steps": [...]}:
--   edit   the workspace_edits row: created_at, summary, changed_records, readiness_changes,
--          undoes_edit_id. It is written first; the new id is returned.
--   steps  run in order, each one of
--            {"op":"insert", "table": T, "row": {column: value, ...}}
--            {"op":"update", "table": T, "id": uuid, "set": {column: value, ...}}
--            {"op":"delete_working_copies", "target_type": T, "target_id": uuid}
--
-- Only the tables and columns named below can be written, so a bad plan cannot touch releases,
-- results, site state, roles, or any column that must never change. Version tables take inserts
-- only (their append-only triggers refuse anything else anyway). Security invoker: row-level
-- security applies, so only the author can run an edit, and every trigger fires as usual.
create function public.tw_apply_workspace_edit(p_edit jsonb) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_edit_id   uuid;
  v_step      jsonb;
  v_table     text;
  v_columns   text;
  v_allowed   text[];
  v_set       text;
  v_rows      bigint;
begin
  insert into public.workspace_edits (created_at, summary, changed_records, readiness_changes, undoes_edit_id)
  values (
    (p_edit #>> '{edit,created_at}')::timestamptz,
    p_edit #>> '{edit,summary}',
    p_edit #> '{edit,changed_records}',
    p_edit #> '{edit,readiness_changes}',
    (p_edit #>> '{edit,undoes_edit_id}')::uuid
  )
  returning id into v_edit_id;

  for v_step in
    select s.step from jsonb_array_elements(p_edit -> 'steps') with ordinality as s(step, n) order by s.n
  loop
    v_table := v_step ->> 'table';

    if v_step ->> 'op' = 'insert' then
      if v_table is null or v_table <> all (array[
           'places', 'place_versions', 'sources', 'source_versions', 'source_links',
           'entities', 'entity_versions', 'events', 'event_versions', 'event_assets',
           'participations', 'participation_versions',
           'reading_paths', 'reading_path_versions', 'reading_path_items',
           'timing_rules', 'timing_rule_versions']) then
        raise exception 'tw_apply_workspace_edit: insert into % is not allowed', v_table
          using errcode = '22023';
      end if;
      -- The columns named in the row are the ones written; the rest take their defaults.
      select string_agg(quote_ident(k), ', ') into v_columns from jsonb_object_keys(v_step -> 'row') as k;
      execute format(
        'insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1)',
        v_table, v_columns, v_columns, v_table)
        using v_step -> 'row';

    elsif v_step ->> 'op' = 'update' then
      v_allowed := case v_table
        when 'entities'       then array['readiness', 'archived_at', 'redirect_to_entity_id']
        when 'events'         then array['readiness', 'archived_at', 'redirect_to_event_id']
        when 'reading_paths'  then array['readiness', 'archived_at']
        when 'participations' then array['archived_at']
        when 'timing_rules'   then array['archived_at']
        when 'sources'        then array['archived_at']
        when 'places'         then array['archived_at']
        else null
      end;
      if v_allowed is null then
        raise exception 'tw_apply_workspace_edit: update of % is not allowed', v_table
          using errcode = '22023';
      end if;
      if exists (select 1 from jsonb_object_keys(v_step -> 'set') as k where k <> all (v_allowed)) then
        raise exception 'tw_apply_workspace_edit: % may only change %', v_table, v_allowed
          using errcode = '22023';
      end if;
      select string_agg(format('%I = (select r.%I from jsonb_populate_record(null::public.%I, $1) as r)', k, k, v_table), ', ')
        into v_set from jsonb_object_keys(v_step -> 'set') as k;
      execute format('update public.%I set %s where id = $2', v_table, v_set)
        using v_step -> 'set', (v_step ->> 'id')::uuid;
      get diagnostics v_rows = row_count;
      if v_rows <> 1 then
        raise exception 'tw_apply_workspace_edit: % % not found', v_table, v_step ->> 'id'
          using errcode = 'P0002';
      end if;

    elsif v_step ->> 'op' = 'delete_working_copies' then
      delete from public.rich_text_working_copies
       where target_type = v_step ->> 'target_type'
         and target_id = (v_step ->> 'target_id')::uuid;

    else
      raise exception 'tw_apply_workspace_edit: unknown step %', v_step ->> 'op'
        using errcode = '22023';
    end if;
  end loop;

  return v_edit_id;
end;
$$;

revoke all on function public.tw_apply_workspace_edit(jsonb) from public, anon, service_role;
grant execute on function public.tw_apply_workspace_edit(jsonb) to authenticated;
