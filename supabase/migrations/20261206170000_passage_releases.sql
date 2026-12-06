-- M53: passages in releases, and the public reads behind the Quran and hadith routes.
--
-- Follows ADR 0002 (releases) and ADR 0004, "How the server reads released data": a public query
-- starts from `release_items` of one published release, so it can only reach pinned revisions.
-- Two changes:
--   1. A release can pin a passage (`release_items.item_type`) and hold a search document for one
--      (`release_search_documents.target_type`).
--   2. Three reads that cannot be a plain point lookup, because they list or count version rows
--      whose pinned revision lives in `release_items`, which has no foreign key to the version
--      tables (the item is one of nine):
--        tw_released_passages       the pinned passages of a release, with their reference and text
--                                   (no note), narrowed to a kind, a surah, a collection,
--                                   or some passages.
--        tw_released_passage_links  the event links of the pinned revision of each passage, of some
--                                   passages or some events.
--        tw_released_surah_counts   how many pinned Quran passages each surah has.
--      All are read-only (`stable`), `security invoker`, return no note, and are executable by the
--      service role only (the server reads released data with it).
-- A passage's note takes the tools of an account, which has no image, so `tw_released_asset`
-- (20261206120000_person_about.sql) needs no change. Pruning a release deletes its items and
-- search documents with it (`on delete cascade`), so `tw_prune_release` needs none either.

-- 1. The item and search types -------------------------------------------------------------------

alter table public.release_items drop constraint release_items_item_type_check;
alter table public.release_items add constraint release_items_item_type_check
  check (item_type in ('entity','event','participation','timing_rule','source','place','reading_path',
                       'featured_comparison','passage'));

alter table public.release_search_documents drop constraint release_search_documents_target_type_check;
alter table public.release_search_documents add constraint release_search_documents_target_type_check
  check (target_type in ('entity','event','place','reading_path','passage'));

-- 2. Public reads ----------------------------------------------------------------------------------

-- Every argument after the release narrows the list: a kind, one surah, one hadith collection, some
-- passages.
-- The order is a total one for paging only; the service sorts for the reader.
create function public.tw_released_passages(
  p_release_id     uuid,
  p_kind           text     default null,
  p_surah          smallint default null,
  p_collection_key text     default null,
  p_passage_ids    uuid[]   default null
) returns table (
  passage_id      uuid,
  revision        integer,
  slug            text,
  kind            text,
  surah           smallint,
  first_ayah      smallint,
  last_ayah       smallint,
  collection_key  text,
  hadith_number   integer,
  arabic          text,
  transliteration text,
  translation     text,
  source_id       uuid,
  era_key         text
)
language sql stable security invoker set search_path = ''
as $$
  select pv.passage_id, pv.revision, p.slug, pv.kind, pv.surah, pv.first_ayah, pv.last_ayah,
         pv.collection_key, pv.hadith_number, pv.arabic, pv.transliteration, pv.translation,
         pv.source_id, pv.era_key
  from public.release_items ri
  join public.passage_versions pv
    on pv.passage_id = ri.item_id and pv.revision = ri.revision
  join public.passages p
    on p.id = pv.passage_id
  where ri.release_id = p_release_id
    and ri.item_type = 'passage'
    and (p_kind is null or pv.kind = p_kind)
    and (p_surah is null or pv.surah = p_surah)
    and (p_collection_key is null or pv.collection_key = p_collection_key)
    and (p_passage_ids is null or pv.passage_id = any (p_passage_ids))
  order by pv.passage_id;
$$;

-- The links of the pinned revision of each passage. Leave an argument out (null) to not narrow by it.
create function public.tw_released_passage_links(
  p_release_id  uuid,
  p_passage_ids uuid[] default null,
  p_event_ids   uuid[] default null
) returns table (
  passage_id uuid,
  event_id   uuid,
  relation   text,
  note       text
)
language sql stable security invoker set search_path = ''
as $$
  select pl.passage_id, pl.event_id, pl.relation, pl.note
  from public.release_items ri
  join public.passage_links pl
    on pl.passage_id = ri.item_id and pl.passage_revision = ri.revision
  where ri.release_id = p_release_id
    and ri.item_type = 'passage'
    and (p_passage_ids is null or pl.passage_id = any (p_passage_ids))
    and (p_event_ids is null or pl.event_id = any (p_event_ids))
  order by pl.passage_id, pl.event_id, pl.relation;
$$;

-- Only a surah with a pinned passage has a row.
create function public.tw_released_surah_counts(
  p_release_id uuid
) returns table (
  surah smallint,
  n     bigint
)
language sql stable security invoker set search_path = ''
as $$
  select pv.surah, count(*)
  from public.release_items ri
  join public.passage_versions pv
    on pv.passage_id = ri.item_id and pv.revision = ri.revision
  where ri.release_id = p_release_id
    and ri.item_type = 'passage'
    and pv.kind = 'quran'
  group by pv.surah
  order by pv.surah;
$$;

revoke all on function public.tw_released_passages(uuid, text, smallint, text, uuid[]) from public, anon, authenticated;
revoke all on function public.tw_released_passage_links(uuid, uuid[], uuid[]) from public, anon, authenticated;
revoke all on function public.tw_released_surah_counts(uuid) from public, anon, authenticated;
grant execute on function public.tw_released_passages(uuid, text, smallint, text, uuid[]) to service_role;
grant execute on function public.tw_released_passage_links(uuid, uuid[], uuid[]) to service_role;
grant execute on function public.tw_released_surah_counts(uuid) to service_role;
