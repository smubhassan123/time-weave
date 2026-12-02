-- M6: timing rules, releases, results, operations, and assets.
--
-- Follows ADR 0002 (schema), ADR 0003 (ranges) and ADR 0004 (access model); the ADR wins over
-- the milestone file and the plan. Creates the tables ADR 0002 assigns to M6, their helper
-- functions, the immutability and append-only triggers, the one `site_state` row, and
-- row-level security for every table. `advance_site_state` belongs to M22 and is NOT created
-- here. M5's helpers are reused, not redefined: tw_numrange_finite, tw_reject_modification,
-- tw_reject_column_change, tw_check_first_revision and is_author.
--
-- Function conventions (as in M5): every function sets `search_path = ''` and fully qualifies
-- what it uses. The baseline revokes PUBLIC execute on new functions, so only a function that
-- a CHECK constraint must call (tw_bound_kind) gets an explicit grant. Trigger functions need
-- no execute grant for the trigger to fire and are locked down on purpose.
--
-- Sections:
--   1. Helper function: tw_bound_kind
--   2. Timing rules (identity + versions)
--   3. Assets and event attachments
--   4. Releases, release items, and the live-release pointer
--   5. Component results, resolved events, release components, bound explanations
--   6. Operations and release search documents
--   7. Deferred integrity checks (first revision, live release is published)
--   8. Immutability and append-only triggers
--   9. Row-level security and grants

-- 1. Helper function -----------------------------------------------------------------------

-- The bound kind of a window, derived by one rule (ADR 0003). resolved_events checks that its
-- stored kinds equal this. Immutable, so it can sit in a CHECK constraint.
create function public.tw_bound_kind(r numrange) returns text
language sql immutable set search_path = ''
as $$
  select case
    when lower_inf(r) and upper_inf(r) then 'unbounded'
    when upper_inf(r) then 'lower_only'
    when lower_inf(r) then 'upper_only'
    when lower(r) = upper(r) and lower_inc(r) and upper_inc(r) then 'exact'
    else 'bounded' end;
$$;

-- CHECK constraints run as the writing role, so the writers must be able to execute it.
revoke all on function public.tw_bound_kind(numrange) from public, anon;
grant execute on function public.tw_bound_kind(numrange) to authenticated, service_role;

-- 2. Timing rules --------------------------------------------------------------------------

create table public.timing_rules (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  archived_at timestamptz
);

create table public.timing_rule_versions (
  rule_id                      uuid     not null references public.timing_rules (id),
  revision                     integer  not null check (revision >= 1),
  kind                         text     not null check (kind in
      ('occurrence_window','endpoint_window','endpoint_order','elapsed_gap','duration',
       'equality','containment','age','elapsed_calendar_years')),
  definition_schema_version    smallint not null check (definition_schema_version >= 1),
  event_a_id                   uuid     not null references public.events (id),
  event_a_endpoint             text     check (event_a_endpoint in ('start','end')),
  event_b_id                   uuid     references public.events (id),
  event_b_endpoint             text     check (event_b_endpoint in ('start','end')),
  definition                   jsonb    not null check (jsonb_typeof(definition) = 'object'),
  original_text                text,
  source_calendar              text     check (source_calendar in ('gregorian','julian','hijri')),
  source_precision             text     check (source_precision in ('instant','day','month','year','window')),
  year_count_form              text     check (year_count_form in ('age','era')),
  normalization_state          text     not null check (normalization_state in
                                          ('normalized','pending','not_required')),
  normalization_policy_version text,
  created_at                   timestamptz not null default now(),
  primary key (rule_id, revision),
  check ((kind in ('occurrence_window','duration')
            and event_a_endpoint is null and event_b_id is null and event_b_endpoint is null)
      or (kind = 'endpoint_window'
            and event_a_endpoint is not null and event_b_id is null and event_b_endpoint is null)
      or (kind not in ('occurrence_window','duration','endpoint_window')
            and event_a_endpoint is not null and event_b_id is not null and event_b_endpoint is not null)),
  check ((kind in ('age','elapsed_calendar_years')) = (year_count_form is not null)),
  check (kind not in ('age','elapsed_calendar_years') or source_calendar is not null),
  check ((normalization_state = 'normalized') = (normalization_policy_version is not null))
);

-- Dependency discovery in both directions (plan section 6.7).
create index timing_rule_versions_event_a on public.timing_rule_versions (event_a_id);
create index timing_rule_versions_event_b on public.timing_rule_versions (event_b_id) where event_b_id is not null;

-- 3. Assets and event attachments ----------------------------------------------------------

create table public.assets (
  id                uuid primary key default gen_random_uuid(),
  storage_key       text not null unique,
  content_hash      text check (content_hash ~ '^[0-9a-f]{64}$'),    -- SHA-256, set when verified
  media_type        text not null,
  byte_size         bigint not null check (byte_size >= 0),
  original_filename text,                                            -- display only, never part of a key
  status            text not null default 'pending' check (status in ('pending','verified','rejected')),
  created_at        timestamptz not null default now(),
  check (status <> 'verified' or (content_hash is not null and storage_key like 'assets/%')),
  check (status =  'verified' or storage_key like 'tmp/%')
);

-- Child rows of an event version, copied forward into each new revision (ADR 0002).
create table public.event_assets (
  event_id       uuid    not null,
  revision       integer not null,
  asset_id       uuid    not null references public.assets (id),
  caption        text,
  classification text    check (classification in
                   ('map','place','manuscript','calligraphy','object','photograph_of_person')),
  ordering       integer not null default 0,
  primary key (event_id, revision, asset_id),
  foreign key (event_id, revision) references public.event_versions (event_id, revision)
);
create index event_assets_asset on public.event_assets (asset_id);

-- 4. Releases, release items, and the live-release pointer --------------------------------

-- A candidate has number and published_at null; both are set together by advance_site_state
-- (M22). The row triggers in section 8 let only that transition change a release row.
create table public.releases (
  id                  uuid primary key default gen_random_uuid(),
  number              integer unique check (number >= 1),
  parent_release_id   uuid references public.releases (id) on delete set null,
  input_hash          text not null,
  conventions_version text not null,
  normalizer_version  text not null,
  compiler_version    text not null,
  solver_version      text not null,
  notes               text,
  created_at          timestamptz not null default now(),
  published_at        timestamptz,
  check ((number is null) = (published_at is null))
);
-- Backstop: two published releases never share a parent. Failed candidates may share one.
create unique index releases_one_published_child
  on public.releases (parent_release_id) where parent_release_id is not null and published_at is not null;

-- The primary key is the (release_id, item_type, item_id) index of plan section 6.7. There is no
-- foreign key to the item tables, because the item is one of eight.
create table public.release_items (
  release_id uuid    not null references public.releases (id) on delete cascade,
  item_type  text    not null check (item_type in
               ('entity','event','participation','timing_rule','source','place','reading_path',
                'featured_comparison')),
  item_id    uuid    not null,
  revision   integer not null check (revision >= 1),
  primary key (release_id, item_type, item_id)
);

-- Exactly one row, inserted below. `singleton` is the primary key and must be true.
create table public.site_state (
  singleton          boolean primary key default true check (singleton),
  current_release_id uuid references public.releases (id) on delete restrict,   -- the live release cannot be pruned
  updated_at         timestamptz not null default now()
);
insert into public.site_state (singleton) values (true);

-- 5. Component results ---------------------------------------------------------------------

create table public.component_results (
  id                  uuid primary key default gen_random_uuid(),
  input_hash          text    not null,
  normalizer_version  text    not null,
  compiler_version    text    not null,
  solver_version      text    not null,
  point_count         integer not null check (point_count >= 0),
  edge_count          integer not null check (edge_count >= 0),
  graph_artifact_key  text    not null unique,          -- object under graphs/ (ADR 0002, Storage categories)
  created_at          timestamptz not null default now(),
  unique (input_hash, normalizer_version, compiler_version, solver_version)
);

-- Windows keep both inclusion flags as the engine produced them. definite_core may be empty;
-- the other three ranges may not. The kinds are derived from the windows (ADR 0003).
create table public.resolved_events (
  component_result_id uuid not null references public.component_results (id) on delete cascade,
  event_id            uuid not null references public.events (id),
  start_window        numrange not null,
  end_window          numrange not null,
  start_bound_kind    text not null check (start_bound_kind in ('exact','bounded','lower_only','upper_only','unbounded')),
  end_bound_kind      text not null check (end_bound_kind   in ('exact','bounded','lower_only','upper_only','unbounded')),
  possible_extent     numrange not null,
  definite_core       numrange not null,
  primary key (component_result_id, event_id),
  constraint resolved_events_windows_nonempty
    check (not isempty(start_window) and not isempty(end_window) and not isempty(possible_extent)),
  constraint resolved_events_ranges_finite
    check (public.tw_numrange_finite(start_window) and public.tw_numrange_finite(end_window)
       and public.tw_numrange_finite(possible_extent) and public.tw_numrange_finite(definite_core)),
  constraint resolved_events_kinds_match
    check (start_bound_kind = public.tw_bound_kind(start_window)
       and end_bound_kind   = public.tw_bound_kind(end_window))
);
create index resolved_possible_extent_gist on public.resolved_events using gist (possible_extent);
create index resolved_start_window_gist    on public.resolved_events using gist (start_window);
create index resolved_event_lookup         on public.resolved_events (event_id, component_result_id);

-- A result cannot be deleted while a release uses it (no cascade on component_result_id).
create table public.release_components (
  release_id          uuid not null references public.releases (id) on delete cascade,
  component_result_id uuid not null references public.component_results (id),
  primary key (release_id, component_result_id)
);
create index release_components_result on public.release_components (component_result_id);

create table public.bound_explanations (
  id                  uuid primary key default gen_random_uuid(),
  component_result_id uuid not null,
  event_id            uuid not null,
  endpoint            text not null check (endpoint in ('start','end')),
  side                text not null check (side in ('lower','upper')),
  chain               jsonb,                              -- rule-version references and witnesses, small payloads
  artifact_key        text,                               -- object under explanations/, larger payloads
  unique (component_result_id, event_id, endpoint, side),
  check (num_nonnulls(chain, artifact_key) = 1),
  foreign key (component_result_id, event_id)
    references public.resolved_events (component_result_id, event_id) on delete cascade
);

-- 6. Operations and release search documents -----------------------------------------------

create table public.operations (
  id                uuid primary key default gen_random_uuid(),
  kind              text not null check (kind in ('publish')),
  status            text not null default 'running' check (status in ('running','succeeded','blocked','failed')),
  parent_release_id uuid references public.releases (id) on delete set null,
  release_id        uuid references public.releases (id) on delete set null,
  notes             text,
  failure_reason    text check (failure_reason in
                      ('contradiction','validation','resource_limit','processing_error','stale_parent')),
  report            jsonb not null default '{}' check (jsonb_typeof(report) = 'object'),
  started_at        timestamptz not null default now(),
  finished_at       timestamptz,
  check ((status = 'running') = (finished_at is null)),
  check ((status in ('blocked','failed')) = (failure_reason is not null)),
  check (status <> 'succeeded' or release_id is not null)
);

create table public.release_search_documents (
  release_id  uuid not null references public.releases (id) on delete cascade,
  target_type text not null check (target_type in ('entity','event','place','reading_path')),
  target_id   uuid not null,
  label       text not null,                  -- what a result shows
  name_search text not null,                  -- normalized names, aliases, titles
  body_search text not null default '',       -- normalized text, mention aliases included
  primary key (release_id, target_type, target_id)
);
create index release_search_name_trgm on public.release_search_documents
  using gin (name_search extensions.gin_trgm_ops);
create index release_search_body_trgm on public.release_search_documents
  using gin (body_search extensions.gin_trgm_ops);

-- 7. Deferred integrity checks -------------------------------------------------------------

-- Every timing rule must have a revision 1 by the end of its transaction (M5's function).
create constraint trigger timing_rules_first_revision
  after insert on public.timing_rules deferrable initially deferred
  for each row execute function public.tw_check_first_revision('timing_rule_versions', 'rule_id');

-- The live release must be a published one. Deferred, so the same transaction can publish a
-- candidate and move the pointer in either order. Security definer, so it sees every release
-- whatever the caller's row-level security.
create function public.tw_check_site_state_release() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.current_release_id is not null and not exists (
    select 1 from public.releases r where r.id = new.current_release_id and r.published_at is not null
  ) then
    raise exception 'site_state.current_release_id % is not a published release', new.current_release_id
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

revoke all on function public.tw_check_site_state_release() from public, anon, authenticated, service_role;

create constraint trigger site_state_release_published
  after insert or update on public.site_state deferrable initially deferred
  for each row execute function public.tw_check_site_state_release();

-- 8. Immutability and append-only triggers -------------------------------------------------

-- A release row never changes, with two exceptions: a candidate becomes published (number and
-- published_at go from null to set together, nothing else changes), and pruning a parent sets
-- parent_release_id to null (the `on delete set null` action fires this trigger too).
create function public.tw_guard_release() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (to_jsonb(new) - 'parent_release_id' - 'number' - 'published_at')
       is distinct from (to_jsonb(old) - 'parent_release_id' - 'number' - 'published_at') then
    raise exception 'public.releases: only publishing a candidate and pruning a parent may change a release'
      using errcode = 'restrict_violation';
  end if;
  if new.parent_release_id is distinct from old.parent_release_id and new.parent_release_id is not null then
    raise exception 'public.releases: parent_release_id may only be set to null' using errcode = 'restrict_violation';
  end if;
  if new.number is distinct from old.number or new.published_at is distinct from old.published_at then
    if not (old.number is null and old.published_at is null
            and new.number is not null and new.published_at is not null) then
      raise exception 'public.releases: a release changes only by publishing a candidate (number and published_at set together) or pruning its parent' using errcode = 'restrict_violation';
    end if;
  end if;
  return new;
end;
$$;

-- A release is born a candidate: number and published_at are null on insert, so the only way
-- to publish is the update that advance_site_state (M22) performs.
create function public.tw_guard_release_insert() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.number is not null or new.published_at is not null then
    raise exception 'public.releases: a release is inserted as a candidate (number and published_at null)'
      using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

-- release_items, release_components and release_search_documents belong to a candidate until
-- it is published. Once published they cannot be inserted, changed or deleted, except by the
-- cascade that prunes the whole release (the parent row is already gone when it runs).
create function public.tw_guard_release_child() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if tg_op = 'INSERT' then
    v_ids := array[new.release_id];
  elsif tg_op = 'DELETE' then
    v_ids := array[old.release_id];
  else
    v_ids := array[old.release_id, new.release_id];
  end if;
  if exists (select 1 from public.releases r where r.id = any (v_ids) and r.published_at is not null) then
    raise exception '% on public.% is not allowed: the release is published', tg_op, tg_table_name
      using errcode = 'restrict_violation';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- Once a component result is linked to any release (release_components), its resolved events
-- and explanations can be neither inserted nor deleted, so what a release shows never shifts.
-- The builder (M21) writes a result's rows first and links it afterwards. Deleting the whole
-- result (only possible while no release uses it) cascades here after the parent row is gone,
-- which this check allows. Security definer, so it sees every link whatever the caller's RLS.
create function public.tw_guard_result_children() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_result_id uuid;
begin
  if tg_op = 'INSERT' then
    v_result_id := new.component_result_id;
  else
    v_result_id := old.component_result_id;
  end if;
  if exists (select 1 from public.component_results c where c.id = v_result_id)
     and exists (select 1 from public.release_components rc where rc.component_result_id = v_result_id) then
    raise exception '% on public.% is not allowed: component result % is used by a release', tg_op, tg_table_name, v_result_id
      using errcode = 'restrict_violation';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- An operation is updated only while it is running. Afterwards the only change allowed is the
-- `on delete set null` of its release links when a release is pruned. id, kind and started_at
-- never change.
create function public.tw_guard_operation() returns trigger
language plpgsql set search_path = ''
as $$
begin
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
  end if;
  return new;
end;
$$;

-- An asset changes only while it is not yet verified: upload (tmp/) to verified (assets/) with
-- a hash. A verified row is immutable and cannot be deleted; a rejected one cannot become
-- verified. id and created_at never change. Unverified rows may be deleted (the M46 cleanup).
create function public.tw_guard_asset() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'verified' then
      raise exception 'public.assets: a verified asset cannot be deleted' using errcode = 'restrict_violation';
    end if;
    return old;
  end if;
  if old.status = 'verified' then
    raise exception 'public.assets: a verified asset is immutable' using errcode = 'restrict_violation';
  end if;
  if old.status = 'rejected' and new.status = 'verified' then
    raise exception 'public.assets: a rejected asset cannot become verified' using errcode = 'restrict_violation';
  end if;
  if new.id is distinct from old.id or new.created_at is distinct from old.created_at then
    raise exception 'public.assets: id and created_at are immutable' using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

-- An attachment may only point at a verified asset. Security definer, so it sees the asset
-- whatever the caller's row-level security.
create function public.tw_check_event_asset_verified() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.assets a where a.id = new.asset_id and a.status = 'verified') then
    raise exception 'event_assets: asset % is not verified', new.asset_id using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke all on function public.tw_guard_release() from public, anon, authenticated, service_role;
revoke all on function public.tw_guard_release_insert() from public, anon, authenticated, service_role;
revoke all on function public.tw_guard_result_children() from public, anon, authenticated, service_role;
revoke all on function public.tw_guard_release_child() from public, anon, authenticated, service_role;
revoke all on function public.tw_guard_operation() from public, anon, authenticated, service_role;
revoke all on function public.tw_guard_asset() from public, anon, authenticated, service_role;
revoke all on function public.tw_check_event_asset_verified() from public, anon, authenticated, service_role;

-- Timing rules: the version rows (and the attachment rows copied forward with an event
-- version) are append-only, like M5's version tables. Update and delete are row triggers;
-- truncate needs its own statement trigger.
do $$
declare
  t text;
begin
  foreach t in array array['timing_rule_versions', 'event_assets'] loop
    execute format(
      'create trigger %I before update or delete on public.%I
         for each row execute function public.tw_reject_modification()',
      t || '_append_only', t);
    execute format(
      'create trigger %I before truncate on public.%I
         for each statement execute function public.tw_reject_modification()',
      t || '_no_truncate', t);
  end loop;
end;
$$;

create trigger timing_rules_immutable_columns
  before update on public.timing_rules
  for each row execute function public.tw_reject_column_change('created_at');

create trigger event_assets_asset_verified
  before insert on public.event_assets
  for each row execute function public.tw_check_event_asset_verified();

create trigger assets_guard
  before update or delete on public.assets
  for each row execute function public.tw_guard_asset();
create trigger assets_no_truncate
  before truncate on public.assets
  for each statement execute function public.tw_reject_modification();

-- Releases: only the publish transition and the prune set-null change a row. Deleting a
-- release (pruning, M48) stays possible; the site_state foreign key protects the live one.
create trigger releases_guard
  before update on public.releases
  for each row execute function public.tw_guard_release();
create trigger releases_guard_insert
  before insert on public.releases
  for each row execute function public.tw_guard_release_insert();
create trigger releases_no_truncate
  before truncate on public.releases
  for each statement execute function public.tw_reject_modification();

do $$
declare
  t text;
begin
  foreach t in array array['release_items', 'release_components', 'release_search_documents'] loop
    execute format(
      'create trigger %I before insert or update or delete on public.%I
         for each row execute function public.tw_guard_release_child()',
      t || '_guard', t);
    execute format(
      'create trigger %I before truncate on public.%I
         for each statement execute function public.tw_reject_modification()',
      t || '_no_truncate', t);
  end loop;
end;
$$;

-- site_state: the one row is never deleted (so it can never be re-inserted with other values).
create trigger site_state_no_delete
  before delete on public.site_state
  for each row execute function public.tw_reject_modification();
create trigger site_state_no_truncate
  before truncate on public.site_state
  for each statement execute function public.tw_reject_modification();
create trigger site_state_immutable_columns
  before update on public.site_state
  for each row execute function public.tw_reject_column_change('singleton');

-- Results are immutable once written (update rejected). Deletion of a whole result stays
-- possible while no release uses it (the foreign key from release_components protects the
-- rest) and its children go with it; once a release uses it, its rows are also frozen against
-- insert and delete (tw_guard_result_children).
do $$
declare
  t text;
begin
  foreach t in array array['component_results', 'resolved_events', 'bound_explanations'] loop
    execute format(
      'create trigger %I before update on public.%I
         for each row execute function public.tw_reject_modification()',
      t || '_immutable', t);
    execute format(
      'create trigger %I before truncate on public.%I
         for each statement execute function public.tw_reject_modification()',
      t || '_no_truncate', t);
  end loop;
end;
$$;

create trigger resolved_events_guard_children
  before insert or delete on public.resolved_events
  for each row execute function public.tw_guard_result_children();
create trigger bound_explanations_guard_children
  before insert or delete on public.bound_explanations
  for each row execute function public.tw_guard_result_children();

create trigger operations_guard
  before update on public.operations
  for each row execute function public.tw_guard_operation();

-- 9. Row-level security and grants ---------------------------------------------------------
-- Anonymous gets nothing (ADR 0004): no grant, no policy. One `author_all` policy per table
-- for the author, except site_state (below).

do $$
declare
  t text;
begin
  foreach t in array array[
    'timing_rules', 'timing_rule_versions', 'assets', 'event_assets',
    'releases', 'release_items',
    'component_results', 'resolved_events', 'release_components', 'bound_explanations',
    'operations', 'release_search_documents'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format(
      'create policy author_all on public.%I for all to authenticated
         using (public.is_author()) with check (public.is_author())', t);
  end loop;
end;
$$;

-- site_state: the author may read it and nothing else. There is no insert, update or delete
-- policy, and the privileges are revoked too, so only advance_site_state (M22, security
-- definer, owned by the migration role) changes it.
alter table public.site_state enable row level security;
revoke all on public.site_state from anon;
revoke insert, update, delete, truncate on public.site_state from authenticated;
create policy site_state_select on public.site_state
  for select to authenticated
  using (public.is_author());
