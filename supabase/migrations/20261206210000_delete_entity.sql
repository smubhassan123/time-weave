-- Permanent delete of an archived entity (person, polity, group) with its lifespan event.
--
-- Follows ADR 0002 (schema) and ADR 0004 (access model). It builds on archiving: only an archived
-- entity can be deleted, and archiving already refused while anything live depended on it (an
-- active participation, rule, reading path, featured comparison, or passage link). This adds only
-- what archiving keeps:
--   - a kept release (`release_items`, which has no foreign key) that holds the entity or its
--     lifespan refuses the delete: release snapshots are never modified, so the entity can be
--     deleted once the older releases are pruned (M48);
--   - the history of other items (an archived duplicate that redirects here, an earlier version
--     of a reading path or rule that names it) is kept by the foreign keys, which refuse the
--     delete on their own.
--
-- What it deletes, all or nothing: the entity, its versions, the lifespan event, its versions and
-- attachments (asset rows and files stay for the cleanup script), the archived participations of
-- the entity and in its lifespan, the archived rules that name the lifespan, all with their
-- versions, source links, and working copies, and the cached component results that hold the
-- lifespan (the next publish solves the group again). The workspace edit log is kept as it is: an
-- older edit that touched a deleted record can no longer be undone, and says so.
--
-- Two changes:
--   1. `tw_reject_modification` lets a DELETE through while the transaction-local setting
--      `tw.deleting_entity` is 'on', which only `tw_delete_entity` sets. Updates and truncates are
--      still always refused, and so is every other delete.
--   2. `tw_delete_entity(p_entity_id)`: security definer, because the append-only tables have no
--      delete policy; it calls `is_author()` first.

-- 1. Append-only tables, except for tw_delete_entity -----------------------------------------

create or replace function public.tw_reject_modification() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and coalesce(current_setting('tw.deleting_entity', true), '') = 'on' then
    return old;
  end if;
  raise exception '% on public.% is not allowed: its rows are append-only', tg_op, tg_table_name
    using errcode = 'restrict_violation';
end;
$$;

-- 2. The delete ---------------------------------------------------------------------------------

create function public.tw_delete_entity(p_entity_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_event_id       uuid;
  v_archived_at    timestamptz;
  v_participations uuid[];
  v_rules          uuid[];
  v_results        uuid[];
begin
  if not public.is_author() then
    raise exception 'tw_delete_entity: only the author may delete an entity' using errcode = 'insufficient_privilege';
  end if;

  select e.lifespan_event_id, e.archived_at into v_event_id, v_archived_at
    from public.entities e where e.id = p_entity_id for update;
  if not found then
    raise exception 'tw_delete_entity: entity % does not exist', p_entity_id using errcode = 'no_data_found';
  end if;
  if v_archived_at is null then
    raise exception 'tw_delete_entity: entity % is not archived', p_entity_id using errcode = 'restrict_violation';
  end if;
  if exists (
    select 1 from public.release_items i
     where (i.item_type = 'entity' and i.item_id = p_entity_id)
        or (i.item_type = 'event' and i.item_id = v_event_id)
  ) then
    raise exception 'tw_delete_entity: entity % is in a kept release', p_entity_id using errcode = 'restrict_violation';
  end if;

  -- Archiving left only archived participations and rules here: they are history and go too.
  select coalesce(array_agg(p.id), '{}') into v_participations
    from public.participations p
   where (p.entity_id = p_entity_id or p.event_id = v_event_id) and p.archived_at is not null;
  select coalesce(array_agg(r.id), '{}') into v_rules
    from public.timing_rules r
   where r.archived_at is not null
     and exists (select 1 from public.timing_rule_versions v
                  where v.rule_id = r.id and (v.event_a_id = v_event_id or v.event_b_id = v_event_id));
  select coalesce(array_agg(distinct x.component_result_id), '{}') into v_results
    from public.resolved_events x where x.event_id = v_event_id;

  perform set_config('tw.deleting_entity', 'on', true);

  delete from public.source_links s
   where (s.target_type = 'entity' and s.target_id = p_entity_id)
      or (s.target_type = 'event' and s.target_id = v_event_id)
      or (s.target_type = 'participation' and s.target_id = any (v_participations))
      or (s.target_type = 'timing_rule' and s.target_id = any (v_rules));
  delete from public.rich_text_working_copies w
   where (w.target_type = 'entity' and w.target_id = p_entity_id)
      or (w.target_type = 'event' and w.target_id = v_event_id);
  -- Cached results; one a release still uses is kept by its foreign key, which refuses the delete.
  delete from public.component_results c where c.id = any (v_results);
  delete from public.participation_versions v where v.participation_id = any (v_participations);
  delete from public.participations p where p.id = any (v_participations);
  delete from public.timing_rule_versions v where v.rule_id = any (v_rules);
  delete from public.timing_rules r where r.id = any (v_rules);
  delete from public.event_assets a where a.event_id = v_event_id;
  delete from public.event_versions v where v.event_id = v_event_id;
  delete from public.entity_versions v where v.entity_id = p_entity_id;
  -- The two identity rows refer to each other through deferred foreign keys, checked at commit.
  delete from public.entities e where e.id = p_entity_id;
  delete from public.events e where e.id = v_event_id;

  perform set_config('tw.deleting_entity', 'off', true);
end;
$$;

revoke all on function public.tw_delete_entity(uuid) from public, anon, service_role;
grant execute on function public.tw_delete_entity(uuid) to authenticated;
