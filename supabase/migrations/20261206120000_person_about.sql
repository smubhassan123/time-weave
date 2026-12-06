-- M51: a person's "About", and the Central figure role.
--
-- Follows ADR 0002 (schema), "Rich-text columns". Three changes:
--   1. A person's text is its "About", not its "Story": `entity_versions.body` and the four
--      columns derived from it are renamed `about_*`. A rename keeps every row and every
--      revision's text as it was. `event_versions.body*` keeps its name (an event has "The
--      story"), and so does `release_search_documents.body_search`, which holds the searchable
--      text of any kind of record.
--   2. The editor's working copy of that text is stored under the field `about`.
--   3. The `central-figure` role, for an event that is mainly or only about one person.

-- 1. About -----------------------------------------------------------------------------------

alter table public.entity_versions rename column body to about;
alter table public.entity_versions rename column body_schema_version to about_schema_version;
alter table public.entity_versions rename column body_text to about_text;
alter table public.entity_versions rename column body_search to about_search;
alter table public.entity_versions rename column body_refs to about_refs;

alter table public.entity_versions rename constraint entity_versions_body_is_doc to entity_versions_about_is_doc;
alter table public.entity_versions rename constraint entity_versions_body_refs_object to entity_versions_about_refs_object;
alter table public.entity_versions rename constraint entity_versions_body_all_or_none to entity_versions_about_all_or_none;

-- SQL-language functions are stored as text and parsed when they run, so the one read of a
-- person's text must be written again against the new column (everything else is as it was in
-- 20261205090000_released_asset.sql).
create or replace function public.tw_released_asset(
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
          and nv.about_refs -> 'assets' @> jsonb_build_array(p_asset_id::text)
      )
    );
$$;

revoke all on function public.tw_released_asset(uuid, uuid) from public, anon, authenticated;
grant execute on function public.tw_released_asset(uuid, uuid) to service_role;

-- 2. The working copy of About ---------------------------------------------------------------

alter table public.rich_text_working_copies
  drop constraint rich_text_working_copies_field_check;

update public.rich_text_working_copies
   set field = 'about'
 where target_type = 'entity' and field = 'body';

alter table public.rich_text_working_copies
  add constraint rich_text_working_copies_field_check check (field in ('body', 'narrative', 'about'));

-- 3. Central figure --------------------------------------------------------------------------

insert into public.roles (key, label, timing_property, is_builtin) values
  ('central-figure', 'Central figure', 'exists_during', true)
on conflict do nothing;
