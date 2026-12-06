-- Permanent delete of an entity (person, polity, group) together with its lifespan event.
--
-- Follows ADR 0002 (schema) and ADR 0004 (access model). Archiving stays the normal way to
-- retire an entity; this is for a record made by mistake, and it cannot be undone. Two changes:
--   1. `tw_reject_modification` lets a DELETE through while the transaction-local setting
--      `tw.deleting_entity` is 'on', which only `tw_delete_entity` sets. Updates and truncates
--      are still always refused, and so is every delete outside that function.
--   2. `tw_delete_entity(p_entity_id)`, the one transaction that removes an entity.
--
-- What it refuses (and the service in src/server/workspace/delete-entity.ts checks the same
-- things first, to say why in words; this repeats them so nothing but this function's own rules
-- decide what is lost):
--   - the entity, its lifespan event, or one of the participations or rules it would delete is
--     an item of a kept release (`release_items`). Releases are pruned by the cleanup script
--     (M48), and after that the entity can be deleted; release snapshots are never modified.
--   - another entity or event redirects to it (an archived duplicate that leads here);
--   - an active participation has the entity as its entity or the lifespan as its event;
--   - a reading path version or item (any revision) has the entity as its perspective or the
--     lifespan as its event, a featured comparison version (any revision) lists the entity, or
--     a passage link (any revision) names the lifespan: those rows are other items' history,
--     which is never rewritten;
--   - a timing rule that is not archived names the lifespan and another event, or names the
--     lifespan only in a revision that is no longer its current one;
--   - a component result that holds the lifespan is used by a release.
--
-- What it deletes, all or nothing:
--   - the entity, its versions, the lifespan event, its versions and their attachments (the
--     asset rows and files stay: the cleanup script handles those);
--   - the entity's participations and those in its lifespan, which are all archived by now, with
--     their versions;
--   - the timing rules that name only the lifespan (the entity's birth, death, or age rules) and
--     the archived rules that name it, with their versions;
--   - the source links of all of those, and the editor's working copies for them;
--   - the component results that hold the lifespan (cached engine results; the next publish
--     solves the group again). Their graph files in Storage stay.
-- The workspace edit log (`workspace_edits`) is kept as it is: an older edit that touched a
-- deleted record can no longer be undone, and says so.
--
-- Security definer, owned by the migration role, because the append-only tables have no delete
-- policy for the author. It calls `is_author()` first, so only the author can run it, and the
-- setting it sets is transaction-local and reset before it returns.

-- 1. Append-only tables, except for tw_delete_entity -----------------------------------------

create or replace function public.tw_reject_modification() returns trigger
language plpgsql set search_path = ''
as $$
begin
  -- Only tw_delete_entity sets this, for its own transaction. There is no way to set it through
  -- the API, which calls functions of `public` only.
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
  v_participations uuid[];
  v_rules          uuid[];
  v_results        uuid[];
begin
  if not public.is_author() then
    raise exception 'tw_delete_entity: only the author may delete an entity' using errcode = 'insufficient_privilege';
  end if;

  select e.lifespan_event_id into v_event_id from public.entities e where e.id = p_entity_id for update;
  if not found then
    raise exception 'tw_delete_entity: entity % does not exist', p_entity_id using errcode = 'no_data_found';
  end if;

  -- What would go with the entity -----------------------------------------------------------

  -- Participations of the entity, and of other entities in its lifespan. Only archived ones can
  -- go: an active one is something the author still has to remove.
  if exists (
    select 1 from public.participations p
     where p.archived_at is null and (p.entity_id = p_entity_id or p.event_id = v_event_id)
  ) then
    raise exception 'tw_delete_entity: entity % still has an active participation', p_entity_id
      using errcode = 'restrict_violation';
  end if;
  select coalesce(array_agg(p.id), '{}') into v_participations
    from public.participations p
   where p.entity_id = p_entity_id or p.event_id = v_event_id;

  -- Rules that name the lifespan: an archived rule goes whatever it names; a rule that is not
  -- archived goes when its current revision names the lifespan and nothing else.
  select coalesce(array_agg(r.id), '{}') into v_rules
    from public.timing_rules r
   where r.id in (
           select v.rule_id from public.timing_rule_versions v
            where v.event_a_id = v_event_id or v.event_b_id = v_event_id)
     and (r.archived_at is not null
          or exists (
               select 1 from public.timing_rule_versions c
                where c.rule_id = r.id
                  and c.revision = (select max(m.revision) from public.timing_rule_versions m where m.rule_id = r.id)
                  and c.event_a_id = v_event_id
                  and (c.event_b_id is null or c.event_b_id = v_event_id)));
  if exists (
    select 1 from public.timing_rule_versions v
     where (v.event_a_id = v_event_id or v.event_b_id = v_event_id) and v.rule_id <> all (v_rules)
  ) then
    raise exception 'tw_delete_entity: a rule still names the lifespan of entity % with another event, or in an earlier revision', p_entity_id
      using errcode = 'restrict_violation';
  end if;

  -- Cached results that hold the lifespan.
  select coalesce(array_agg(distinct x.component_result_id), '{}') into v_results
    from public.resolved_events x where x.event_id = v_event_id;

  -- What stops the delete ------------------------------------------------------------------------

  if exists (
    select 1 from public.release_items i
     where (i.item_type = 'entity' and i.item_id = p_entity_id)
        or (i.item_type = 'event' and i.item_id = v_event_id)
        or (i.item_type = 'participation' and i.item_id = any (v_participations))
        or (i.item_type = 'timing_rule' and i.item_id = any (v_rules))
  ) then
    raise exception 'tw_delete_entity: entity % is in a kept release: prune the older releases first', p_entity_id
      using errcode = 'restrict_violation';
  end if;
  if exists (
    select 1 from public.release_components c where c.component_result_id = any (v_results)
  ) then
    raise exception 'tw_delete_entity: the timing result of entity % is used by a kept release: prune the older releases first', p_entity_id
      using errcode = 'restrict_violation';
  end if;

  if exists (select 1 from public.entities o where o.redirect_to_entity_id = p_entity_id and o.id <> p_entity_id)
     or exists (select 1 from public.events o where o.redirect_to_event_id = v_event_id and o.id <> v_event_id) then
    raise exception 'tw_delete_entity: another entity or event redirects to entity %', p_entity_id
      using errcode = 'restrict_violation';
  end if;

  if exists (select 1 from public.reading_path_versions v where v.perspective_entity_id = p_entity_id)
     or exists (
       select 1 from public.reading_path_items i
        where i.perspective_entity_id = p_entity_id or i.event_id = v_event_id)
     or exists (select 1 from public.featured_comparison_versions v where p_entity_id = any (v.entity_ids))
     or exists (select 1 from public.passage_links l where l.event_id = v_event_id) then
    raise exception 'tw_delete_entity: a reading path, featured comparison, or passage still points at entity %', p_entity_id
      using errcode = 'restrict_violation';
  end if;

  -- Delete ------------------------------------------------------------------------------------

  perform set_config('tw.deleting_entity', 'on', true);

  delete from public.source_links s
   where (s.target_type = 'entity' and s.target_id = p_entity_id)
      or (s.target_type = 'event' and s.target_id = v_event_id)
      or (s.target_type = 'participation' and s.target_id = any (v_participations))
      or (s.target_type = 'timing_rule' and s.target_id = any (v_rules));

  delete from public.rich_text_working_copies w
   where (w.target_type = 'entity' and w.target_id = p_entity_id)
      or (w.target_type = 'event' and w.target_id = v_event_id)
      or (w.target_type = 'participation' and w.target_id = any (v_participations));

  -- The results go first: their resolved events refer to the lifespan event.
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
