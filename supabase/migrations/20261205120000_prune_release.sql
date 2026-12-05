-- M48a: pruning an old release (ADR 0001 "Release retention", ADR 0002 "Releases and results").
--
-- The cleanup script (`npm run cleanup -- --prune-releases`, run by hand) deletes a release one
-- row at a time through `tw_prune_release`. The foreign keys already give the intended result:
-- the release's items, component links, and search documents go with it (`on delete cascade`),
-- the `parent_release_id` of a later release and the two release links of an operation become
-- null (`on delete set null`), and the live release cannot be deleted (`site_state` restricts).
-- Only one thing stood in the way: a succeeded operation had to name its release
-- (`operations_check2`), so nulling the link broke the check and no release that had ever been
-- published could be pruned. The check is replaced by the same rule in the operation's guard
-- trigger, which applies it when an operation is written or finishes, and not when a pruned
-- release's link is set null.
--
-- Not pruned with the release, on purpose: component results (and their graphs in Storage).
-- A result is shared by every release whose group has the same inputs, and a later publish with
-- the same inputs reuses it, so deleting one with the last release that linked it would only
-- make the next publish solve it again. They are small, and cost nothing to keep.

alter table public.operations drop constraint operations_check2;

create or replace function public.tw_guard_operation() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'succeeded' and new.release_id is null then
      raise exception 'public.operations: a succeeded operation names its release' using errcode = 'check_violation';
    end if;
    return new;
  end if;
  if (to_jsonb(new) - 'status' - 'parent_release_id' - 'release_id' - 'notes' - 'failure_reason' - 'report' - 'finished_at')
       is distinct from
     (to_jsonb(old) - 'status' - 'parent_release_id' - 'release_id' - 'notes' - 'failure_reason' - 'report' - 'finished_at') then
    raise exception 'public.operations: id, kind and started_at are immutable' using errcode = 'restrict_violation';
  end if;
  if old.status <> 'running' then
    if (to_jsonb(new) - 'parent_release_id' - 'release_id') is distinct from (to_jsonb(old) - 'parent_release_id' - 'release_id')
       or (new.parent_release_id is distinct from old.parent_release_id and new.parent_release_id is not null)
       or (new.release_id is distinct from old.release_id and new.release_id is not null) then
      raise exception 'public.operations: a finished operation is immutable' using errcode = 'restrict_violation';
    end if;
  elsif new.status = 'succeeded' and new.release_id is null then
    raise exception 'public.operations: a succeeded operation names its release' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger operations_guard on public.operations;
create trigger operations_guard
  before insert or update on public.operations
  for each row execute function public.tw_guard_operation();

-- Deletes one release, which must not be the live one, and answers what went with it:
--   {"number": n|null, "items": n, "components": n, "searchDocuments": n, "operations": n}
-- `operations` counts the publish operations that named the release; they are kept, with their
-- reports, and no longer name it. Refuses (raises) the release that `site_state` points at, and
-- one that does not exist. Everything happens in one transaction.
--
-- Security invoker, executable by the service role only (the cleanup script's key): the delete
-- and the cascades need no more than the service role already has, and the author's session
-- cannot call it. It takes no row lock (`for update` would need the UPDATE privilege that
-- `service_role` no longer has on `releases`): were the release to become the live one meanwhile,
-- the delete itself is refused by `site_state`'s foreign key.
create function public.tw_prune_release(p_release_id uuid) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  v_release public.releases;
  v_items integer;
  v_components integer;
  v_search integer;
  v_operations integer;
begin
  select * into v_release from public.releases r where r.id = p_release_id;
  if not found then
    raise exception 'tw_prune_release: release % does not exist', p_release_id using errcode = 'invalid_parameter_value';
  end if;
  if exists (select 1 from public.site_state s where s.current_release_id = p_release_id) then
    raise exception 'tw_prune_release: release % is the live release and cannot be pruned', p_release_id
      using errcode = 'restrict_violation';
  end if;

  select count(*) into v_items from public.release_items where release_id = p_release_id;
  select count(*) into v_components from public.release_components where release_id = p_release_id;
  select count(*) into v_search from public.release_search_documents where release_id = p_release_id;
  select count(*) into v_operations from public.operations where release_id = p_release_id;

  delete from public.releases where id = p_release_id;

  return jsonb_build_object(
    'number', v_release.number,
    'items', v_items,
    'components', v_components,
    'searchDocuments', v_search,
    'operations', v_operations
  );
end;
$$;

revoke all on function public.tw_prune_release(uuid) from public, anon, authenticated;
grant execute on function public.tw_prune_release(uuid) to service_role;
