-- M50: the Sources editor and citing anywhere.
--
-- Follows ADR 0002 (schema). Two optional columns, both on rows that are append-only, so no
-- existing row changes:
--   1. `source_links.locator`: where in the source one citation points (a page, a chapter, a
--      hadith number). The primary key stays as it was, so a target cites a source once; one
--      book cited at different pages is two targets citing it (FU-80).
--   2. `source_versions.asset_id`: an uploaded PDF the source is, or is held in (FU-154). It
--      must be a verified asset, as an event's attachments must (`event_assets`).

-- 1. The locator of a citation ---------------------------------------------------------------

alter table public.source_links
  add column locator text,
  add constraint source_links_locator_text check (
    locator is null or (locator = btrim(locator) and locator <> '' and char_length(locator) <= 200)
  );

-- 2. The file a source points at -------------------------------------------------------------

alter table public.source_versions
  add column asset_id uuid references public.assets (id);

create index source_versions_asset on public.source_versions (asset_id) where asset_id is not null;

-- Security definer, so it sees the asset whatever the caller's row-level security.
create function public.tw_check_source_asset_verified() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.asset_id is not null
     and not exists (select 1 from public.assets a where a.id = new.asset_id and a.status = 'verified') then
    raise exception 'source_versions: asset % is not verified', new.asset_id using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke all on function public.tw_check_source_asset_verified() from public, anon, authenticated, service_role;

create trigger source_versions_asset_verified
  before insert on public.source_versions
  for each row execute function public.tw_check_source_asset_verified();
