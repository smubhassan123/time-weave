-- M31: featured comparisons go through the workspace edit service (FU-19).
--
-- `tw_apply_workspace_edit` (M20) may now insert into `featured_comparisons` and
-- `featured_comparison_versions`, and update the readiness and archive state of a
-- `featured_comparisons` row. Nothing else changes: the body below is the function of
-- 20261202193000_workspace_edits.sql with those two allow-lists extended. The signature, the
-- security mode, and the grants are unchanged, so `create or replace` keeps them and the
-- generated types do not change.

create or replace function public.tw_apply_workspace_edit(p_edit jsonb) returns uuid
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
           'featured_comparisons', 'featured_comparison_versions',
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
        when 'featured_comparisons' then array['readiness', 'archived_at']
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
