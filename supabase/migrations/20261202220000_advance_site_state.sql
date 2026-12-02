-- M22: atomic publish.
--
-- Follows ADR 0002 (releases, `site_state`, `operations`) and ADR 0004 (access model). One
-- function, `advance_site_state`, publishes a candidate release written by the builder (M21):
-- it moves the live-release pointer and finishes the publish operation in ONE transaction, so a
-- reader sees either the old release or the new one (plan 1.5, invariants 7 and 8; plan 7.5,
-- step 7), and an operation is never `succeeded` for a release that is not live.
--
-- It also closes the other way to publish: the trigger on `releases` allows the update that sets
-- `number` and `published_at` on a candidate, and the author's row-level policy covers updates,
-- so without a change the author session could publish a release by updating its row (ADR 0004:
-- only `advance_site_state` publishes). The last statement revokes UPDATE on `releases` from the
-- API roles, so only this function (owner rights) can do it.
--
--   p_release_id    the candidate: a release with number and published_at null.
--   p_operation_id  the running publish operation that asked for it. Its parent release must be
--                   the candidate's parent.
--   p_report        what the operation reports on success (plan 13.3: duration, largest group,
--                   totals, warnings), a JSON object. It is stored as the operation's `report`.
--
-- Returns jsonb:
--   {"advanced": true,  "number": n}                       the candidate is now release n and live.
--   {"advanced": false, "current_release_id": <uuid|null>} the live release is no longer the
--       candidate's parent (a double click, or two open tabs, published first). Nothing was
--       written; the caller finishes the operation as failed with `stale_parent`. This is an
--       expected outcome, so it is returned and not raised.
-- Anything else that is wrong (not the author, a release or operation that does not exist, a
-- release that is already published, an operation that is not a running publish for this
-- release's parent) is raised.
--
-- The `site_state` row is locked first, so publishes run one at a time. The release number is
-- one more than the highest, which is safe under that lock. The partial unique index
-- `releases_one_published_child` and the deferred trigger `site_state_release_published` remain
-- as backstops.
--
-- Security definer, owned by the migration role: the author session has no write access to
-- `site_state` or to the publishing update of `releases` (ADR 0004), so this function is the
-- only way to do either. It calls `is_author()` first, so only the author can run it.
create function public.advance_site_state(p_release_id uuid, p_operation_id uuid, p_report jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_current uuid;
  v_release public.releases;
  v_operation public.operations;
  v_number integer;
begin
  if not public.is_author() then
    raise exception 'advance_site_state: only the author may publish' using errcode = 'insufficient_privilege';
  end if;
  if p_report is null or jsonb_typeof(p_report) <> 'object' then
    raise exception 'advance_site_state: the report must be a JSON object' using errcode = 'invalid_parameter_value';
  end if;

  select s.current_release_id into v_current from public.site_state s where s.singleton for update;

  select * into v_release from public.releases r where r.id = p_release_id for update;
  if not found then
    raise exception 'advance_site_state: release % does not exist', p_release_id using errcode = 'invalid_parameter_value';
  end if;
  if v_release.published_at is not null then
    raise exception 'advance_site_state: release % is already published', p_release_id using errcode = 'invalid_parameter_value';
  end if;

  select * into v_operation from public.operations o where o.id = p_operation_id for update;
  if not found or v_operation.kind <> 'publish' or v_operation.status <> 'running'
     or v_operation.parent_release_id is distinct from v_release.parent_release_id then
    raise exception 'advance_site_state: operation % is not a running publish for the parent of release %',
      p_operation_id, p_release_id using errcode = 'invalid_parameter_value';
  end if;

  if v_current is distinct from v_release.parent_release_id then
    return jsonb_build_object('advanced', false, 'current_release_id', v_current);
  end if;

  select coalesce(max(r.number), 0) + 1 into v_number from public.releases r;
  update public.releases set number = v_number, published_at = now() where id = p_release_id;
  update public.site_state set current_release_id = p_release_id, updated_at = now() where singleton;
  update public.operations
     set status = 'succeeded', release_id = p_release_id, report = p_report, finished_at = now()
   where id = p_operation_id;

  return jsonb_build_object('advanced', true, 'number', v_number);
end;
$$;

revoke all on function public.advance_site_state(uuid, uuid, jsonb) from public, anon, service_role;
grant execute on function public.advance_site_state(uuid, uuid, jsonb) to authenticated;

-- Nothing in the app updates a release: the builder only inserts candidates and this function
-- publishes them, so the API roles need no UPDATE on `releases`. The foreign key's
-- `on delete set null` (pruning a parent, M48) is run by the table owner, so it is not affected.
revoke update on public.releases from authenticated, service_role;
