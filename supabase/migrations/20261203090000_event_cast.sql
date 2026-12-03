-- M37: the cast of an event, and the events inside it, for the perspective and people pages.
--
-- Follows ADR 0004 and extends the M32 reads (20261202230000_public_read.sql). Every function
-- starts from `release_items` of one published release, so it can only reach pinned revisions;
-- all are read-only (`stable`), `security invoker`, return no narrative or body column, and are
-- executable by the service role only.
--
--   tw_released_participations     adds `implied_rules_enabled`, so a page only says "taking part
--                                  means being alive" for a part whose implied rules are on.
--   tw_released_participants        adds two filters, a role key and a search text, and the total
--                                  of the filtered list. The search text is matched against the
--                                  pinned entity version's `name_search` and the role's labels.
--   tw_released_participant_counts  the participations of an event by role and entity type, for
--                                  the role chips and the "N people and M groups" line.
--   tw_released_sub_events          the pinned events an authored containment rule puts inside an
--                                  event (the rule's `event_a` is inside its `event_b`).

-- 1. Participations ------------------------------------------------------------------------

drop function public.tw_released_participations(uuid, uuid[], uuid);

create function public.tw_released_participations(
  p_release_id uuid,
  p_entity_ids uuid[],
  p_event_id   uuid default null
) returns table (
  participation_id       uuid,
  revision               integer,
  entity_id              uuid,
  event_id               uuid,
  role_key               text,
  role_label             text,
  headline               text,
  editorial_order        integer,
  implied_rules_enabled  boolean
)
language sql stable security invoker set search_path = ''
as $$
  select pv.participation_id, pv.revision, pv.entity_id, pv.event_id, pv.role_key,
         pv.role_label, pv.headline, pv.editorial_order, pv.implied_rules_enabled
  from public.release_items ri
  join public.participation_versions pv
    on pv.participation_id = ri.item_id and pv.revision = ri.revision
  where ri.release_id = p_release_id
    and ri.item_type = 'participation'
    and pv.entity_id = any (p_entity_ids)
    and (p_event_id is null or pv.event_id = p_event_id)
  order by pv.entity_id, pv.editorial_order, pv.event_id, pv.participation_id;
$$;

revoke all on function public.tw_released_participations(uuid, uuid[], uuid) from public, anon, authenticated;
grant execute on function public.tw_released_participations(uuid, uuid[], uuid) to service_role;

-- 2. Participants, filtered ----------------------------------------------------------------

-- `p_role_key` keeps one role. `p_query` is already normalized by the caller the way
-- `name_search` is (lowercase, no diacritics), and matches a name or a role label. `total`
-- counts every pinned participation that passes the filters, whatever the page. Both filters
-- are left out (or null) for the whole list.
drop function public.tw_released_participants(uuid, uuid, integer, uuid, integer, uuid, uuid);

create function public.tw_released_participants(
  p_release_id              uuid,
  p_event_id                uuid,
  p_limit                   integer,
  p_exclude_entity_id       uuid    default null,
  p_after_order             integer default null,
  p_after_entity_id         uuid    default null,
  p_after_participation_id  uuid    default null,
  p_role_key                text    default null,
  p_query                   text    default null
) returns table (
  participation_id uuid,
  revision         integer,
  entity_id        uuid,
  event_id         uuid,
  role_key         text,
  role_label       text,
  headline         text,
  editorial_order  integer,
  total            bigint
)
language sql stable security invoker set search_path = ''
as $$
  with pinned as (
    select pv.participation_id, pv.revision, pv.entity_id, pv.event_id, pv.role_key,
           pv.role_label, pv.headline, pv.editorial_order
    from public.release_items ri
    join public.participation_versions pv
      on pv.participation_id = ri.item_id and pv.revision = ri.revision
    left join public.release_items re
      on re.release_id = ri.release_id and re.item_type = 'entity' and re.item_id = pv.entity_id
    left join public.entity_versions ev
      on ev.entity_id = re.item_id and ev.revision = re.revision
    left join public.roles r
      on r.key = pv.role_key
    where ri.release_id = p_release_id
      and ri.item_type = 'participation'
      and pv.event_id = p_event_id
      and (p_exclude_entity_id is null or pv.entity_id <> p_exclude_entity_id)
      and (p_role_key is null or pv.role_key = p_role_key)
      and (p_query is null
           or position(p_query in coalesce(ev.name_search, '')) > 0
           or position(p_query in lower(concat_ws(' ', pv.role_label, r.label))) > 0)
  ), counted as (
    select count(*) as n from pinned
  )
  select p.participation_id, p.revision, p.entity_id, p.event_id, p.role_key, p.role_label,
         p.headline, p.editorial_order, c.n
  from pinned p
  cross join counted c
  where p_after_order is null
     or (p.editorial_order, p.entity_id, p.participation_id)
        > (p_after_order, p_after_entity_id, p_after_participation_id)
  order by p.editorial_order, p.entity_id, p.participation_id
  limit p_limit;
$$;

revoke all on function public.tw_released_participants(uuid, uuid, integer, uuid, integer, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.tw_released_participants(uuid, uuid, integer, uuid, integer, uuid, uuid, text, text) to service_role;

-- 3. Counts by role and entity type --------------------------------------------------------

-- One row per (role, entity type) with the number of pinned participations, not counting the
-- excluded entity's, and the editorial order of the first of them (the author's order of the
-- roles). The role chips sum the rows of a role; the line "N people and M groups" sums the rows
-- of a type.
create function public.tw_released_participant_counts(
  p_release_id        uuid,
  p_event_id          uuid,
  p_exclude_entity_id uuid default null
) returns table (
  role_key    text,
  entity_type text,
  n           bigint,
  first_order integer
)
language sql stable security invoker set search_path = ''
as $$
  select pv.role_key, e.entity_type, count(*), min(pv.editorial_order)
  from public.release_items ri
  join public.participation_versions pv
    on pv.participation_id = ri.item_id and pv.revision = ri.revision
  join public.entities e
    on e.id = pv.entity_id
  where ri.release_id = p_release_id
    and ri.item_type = 'participation'
    and pv.event_id = p_event_id
    and (p_exclude_entity_id is null or pv.entity_id <> p_exclude_entity_id)
  group by pv.role_key, e.entity_type
  order by pv.role_key, e.entity_type;
$$;

revoke all on function public.tw_released_participant_counts(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.tw_released_participant_counts(uuid, uuid, uuid) to service_role;

-- 4. Events inside an event ----------------------------------------------------------------

-- The events the release pins that a pinned containment rule of the author puts inside
-- `p_event_id`. Only authored rules count, never what the engine happens to entail.
create function public.tw_released_sub_events(
  p_release_id uuid,
  p_event_id   uuid
) returns table (
  event_id uuid
)
language sql stable security invoker set search_path = ''
as $$
  select distinct tv.event_a_id
  from public.release_items rr
  join public.timing_rule_versions tv
    on tv.rule_id = rr.item_id and tv.revision = rr.revision
  join public.release_items re
    on re.release_id = rr.release_id and re.item_type = 'event' and re.item_id = tv.event_a_id
  where rr.release_id = p_release_id
    and rr.item_type = 'timing_rule'
    and tv.kind = 'containment'
    and tv.event_b_id = p_event_id
    and tv.event_a_id <> p_event_id
  order by tv.event_a_id;
$$;

revoke all on function public.tw_released_sub_events(uuid, uuid) from public, anon, authenticated;
grant execute on function public.tw_released_sub_events(uuid, uuid) to service_role;
