-- M32: release-pinned list reads for the public read API.
--
-- Follows ADR 0004, "How the server reads released data": a public query starts from
-- `release_items` of one published release, so it can only reach pinned revisions. Point
-- lookups (one entity, one event) are plain PostgREST queries. Three reads cannot be said that
-- way, because they list or page over version rows whose pinned revision lives in
-- `release_items`, which has no foreign key to the version tables (the item is one of eight):
--
--   tw_released_participations  the pinned participations of some entities (no narratives).
--   tw_released_participants    a keyset page of an event's pinned participations, ordered by
--                               (editorial_order, entity_id, participation_id), with the total.
--   tw_released_events          the pinned events of one display class (the period bands).
--
-- All three are read-only (`stable`), `security invoker`, return no narrative or body column,
-- and are executable by the service role only (the server reads released data with it).

create function public.tw_released_participations(
  p_release_id uuid,
  p_entity_ids uuid[],
  p_event_id   uuid default null
) returns table (
  participation_id uuid,
  revision         integer,
  entity_id        uuid,
  event_id         uuid,
  role_key         text,
  role_label       text,
  headline         text,
  editorial_order  integer
)
language sql stable security invoker set search_path = ''
as $$
  select pv.participation_id, pv.revision, pv.entity_id, pv.event_id, pv.role_key,
         pv.role_label, pv.headline, pv.editorial_order
  from public.release_items ri
  join public.participation_versions pv
    on pv.participation_id = ri.item_id and pv.revision = ri.revision
  where ri.release_id = p_release_id
    and ri.item_type = 'participation'
    and pv.entity_id = any (p_entity_ids)
    and (p_event_id is null or pv.event_id = p_event_id)
  order by pv.entity_id, pv.editorial_order, pv.event_id, pv.participation_id;
$$;

-- `total` counts every pinned participation of the event except the excluded entity's, whatever
-- the page. The three `p_after_*` arguments are left out for the first page.
create function public.tw_released_participants(
  p_release_id              uuid,
  p_event_id                uuid,
  p_limit                   integer,
  p_exclude_entity_id       uuid    default null,
  p_after_order             integer default null,
  p_after_entity_id         uuid    default null,
  p_after_participation_id  uuid    default null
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
    where ri.release_id = p_release_id
      and ri.item_type = 'participation'
      and pv.event_id = p_event_id
      and (p_exclude_entity_id is null or pv.entity_id <> p_exclude_entity_id)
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

create function public.tw_released_events(
  p_release_id    uuid,
  p_display_class text
) returns table (
  event_id uuid,
  revision integer
)
language sql stable security invoker set search_path = ''
as $$
  select ev.event_id, ev.revision
  from public.release_items ri
  join public.event_versions ev
    on ev.event_id = ri.item_id and ev.revision = ri.revision
  where ri.release_id = p_release_id
    and ri.item_type = 'event'
    and ev.display_class = p_display_class
  order by ev.event_id;
$$;

revoke all on function public.tw_released_participations(uuid, uuid[], uuid) from public, anon, authenticated;
revoke all on function public.tw_released_participants(uuid, uuid, integer, uuid, integer, uuid, uuid) from public, anon, authenticated;
revoke all on function public.tw_released_events(uuid, text) from public, anon, authenticated;
grant execute on function public.tw_released_participations(uuid, uuid[], uuid) to service_role;
grant execute on function public.tw_released_participants(uuid, uuid, integer, uuid, integer, uuid, uuid) to service_role;
grant execute on function public.tw_released_events(uuid, text) to service_role;
