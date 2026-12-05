-- M46: the one read behind the public asset route, /r/{release}/assets/{id} (plan 13.1).
--
-- Follows ADR 0004, "How the server reads released data": a public query starts from
-- `release_items` of one published release, so it can only reach pinned revisions. This answers
-- with the file's key and type only when a pinned event version has the asset attached
-- (`event_assets`), or a pinned event or entity version holds it in its rich text
-- (`body_refs.assets`); an asset no release holds is never served, whatever its id.
--
-- Read-only (`stable`), `security invoker`, and executable by the service role only: the server
-- reads released data with it, and the bucket has no policy for anyone else.

create function public.tw_released_asset(
  p_release_id uuid,
  p_asset_id   uuid
) returns table (
  storage_key  text,
  media_type   text,
  content_hash text
)
language sql stable security invoker set search_path = ''
as $$
  select a.storage_key, a.media_type, a.content_hash
  from public.assets a
  where a.id = p_asset_id
    and a.status = 'verified'
    and (
      exists (
        select 1
        from public.release_items ri
        join public.event_assets ea on ea.event_id = ri.item_id and ea.revision = ri.revision
        where ri.release_id = p_release_id and ri.item_type = 'event' and ea.asset_id = p_asset_id
      )
      or exists (
        select 1
        from public.release_items ri
        join public.event_versions ev on ev.event_id = ri.item_id and ev.revision = ri.revision
        where ri.release_id = p_release_id and ri.item_type = 'event'
          and ev.body_refs -> 'assets' @> jsonb_build_array(p_asset_id::text)
      )
      or exists (
        select 1
        from public.release_items ri
        join public.entity_versions nv on nv.entity_id = ri.item_id and nv.revision = ri.revision
        where ri.release_id = p_release_id and ri.item_type = 'entity'
          and nv.body_refs -> 'assets' @> jsonb_build_array(p_asset_id::text)
      )
    );
$$;

revoke all on function public.tw_released_asset(uuid, uuid) from public, anon, authenticated;
grant execute on function public.tw_released_asset(uuid, uuid) to service_role;
