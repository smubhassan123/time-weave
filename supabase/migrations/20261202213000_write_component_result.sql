-- M21: the release builder's database side.
--
-- Follows ADR 0002 (schema) and ADR 0004 (access model). One function, `tw_write_component_result`,
-- writes a component result with its resolved events and bound explanations in one transaction.
-- Three separate requests could crash between them and leave a result with no events, which a
-- later build would find by its input hash and reuse. One call cannot: either all three tables
-- get their rows, or none does. The builder in src/server/release computes the rows; this
-- function only writes them.

-- `p_result` is {"result": {...}, "events": [...], "explanations": [...]}:
--   result        the component_results row: input_hash, normalizer_version, compiler_version,
--                 solver_version, point_count, edge_count, graph_artifact_key. Its id is new.
--   events        the resolved_events rows (without component_result_id): event_id, start_window,
--                 end_window, start_bound_kind, end_bound_kind, possible_extent, definite_core.
--                 The windows are numrange text, such as '[10,20)'.
--   explanations  the bound_explanations rows (without component_result_id): event_id, endpoint,
--                 side, chain. Each one refers to an event written by the same call.
--
-- Only these three tables can be written, and only the columns named below, so a bad payload
-- cannot reach releases, site state, or any other column. The tables' own checks (finite and
-- non-empty windows, bound kinds that match their windows, one row per event and side, unique
-- input hash and versions) all apply. Security invoker: row-level security applies, so only the
-- author can run it, and every trigger fires as usual. The result is not linked to a release
-- here, so nothing it writes is visible to readers (M22 moves the pointer).
create function public.tw_write_component_result(p_result jsonb) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_result is null or jsonb_typeof(p_result) <> 'object'
     or jsonb_typeof(p_result -> 'result') is distinct from 'object'
     or jsonb_typeof(p_result -> 'events') is distinct from 'array'
     or jsonb_typeof(p_result -> 'explanations') is distinct from 'array'
     or exists (select 1 from jsonb_object_keys(p_result) as k where k <> all (array['result', 'events', 'explanations']))
  then
    raise exception 'tw_write_component_result: the payload must be {result, events, explanations} and nothing else'
      using errcode = '22023';
  end if;

  insert into public.component_results
    (input_hash, normalizer_version, compiler_version, solver_version, point_count, edge_count, graph_artifact_key)
  select r.input_hash, r.normalizer_version, r.compiler_version, r.solver_version,
         r.point_count, r.edge_count, r.graph_artifact_key
    from jsonb_to_record(p_result -> 'result') as r(
      input_hash text, normalizer_version text, compiler_version text, solver_version text,
      point_count integer, edge_count integer, graph_artifact_key text)
  on conflict (input_hash, normalizer_version, compiler_version, solver_version) do nothing
  returning id into v_id;

  -- Another build wrote the same inputs first (two open tabs). Its result is complete, because
  -- it was written by this same function in one transaction, so it is returned as it is.
  if v_id is null then
    select c.id into v_id
      from public.component_results c, jsonb_to_record(p_result -> 'result') as r(
        input_hash text, normalizer_version text, compiler_version text, solver_version text)
     where c.input_hash = r.input_hash and c.normalizer_version = r.normalizer_version
       and c.compiler_version = r.compiler_version and c.solver_version = r.solver_version;
    return v_id;
  end if;

  insert into public.resolved_events
    (component_result_id, event_id, start_window, end_window, start_bound_kind, end_bound_kind,
     possible_extent, definite_core)
  select v_id, e.event_id, e.start_window, e.end_window, e.start_bound_kind, e.end_bound_kind,
         e.possible_extent, e.definite_core
    from jsonb_to_recordset(p_result -> 'events') as e(
      event_id uuid, start_window numrange, end_window numrange, start_bound_kind text,
      end_bound_kind text, possible_extent numrange, definite_core numrange);

  insert into public.bound_explanations (component_result_id, event_id, endpoint, side, chain)
  select v_id, x.event_id, x.endpoint, x.side, x.chain
    from jsonb_to_recordset(p_result -> 'explanations') as x(
      event_id uuid, endpoint text, side text, chain jsonb);

  return v_id;
end;
$$;

revoke all on function public.tw_write_component_result(jsonb) from public, anon, service_role;
grant execute on function public.tw_write_component_result(jsonb) to authenticated;
