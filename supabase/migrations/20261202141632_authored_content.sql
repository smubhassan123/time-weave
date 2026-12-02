-- M5: authored content and author access.
--
-- Follows ADR 0002 (schema), ADR 0003 (ranges) and ADR 0004 (access model); the ADR wins over
-- the milestone file and the plan. Creates the workspace tables for authored content, the
-- append-only and immutability triggers, the deferred integrity checks, the starter roles,
-- and row-level security for every table. M6 tables (timing rules, assets, releases, results)
-- are NOT created here.
--
-- Function conventions: every function sets `search_path = ''` and fully qualifies what it
-- uses. The baseline revokes PUBLIC execute on new functions, so a function that something
-- else must call (a policy or a CHECK constraint) gets an explicit grant below. Trigger
-- functions need no execute grant for the trigger to fire, and are locked down on purpose.
--
-- Sections:
--   1. Helper functions: tw_numrange_finite, tw_reject_modification, tw_reject_column_change
--   2. Access: authors, tw_author_aal_ok, is_author
--   3. Roles (with the 28 starter rows)
--   4. Places and sources (identity + versions)
--   5. Entities and events (mutually referring identity tables, then versions)
--   6. Participations
--   7. Source links
--   8. Reading paths and featured comparisons
--   9. Revision log and working copies
--  10. Deferred integrity checks (first revision, lifespan display class)
--  11. Append-only and immutability triggers
--  12. Row-level security and grants

-- 1. Helper functions ---------------------------------------------------------------------

-- A finite numrange: no NaN or infinite bound values. An unbounded side is `null` and is
-- allowed (ADR 0003: null means unbounded and nothing else). Used by featured comparisons
-- here and by M6. Immutable, so it can sit in a CHECK constraint.
create function public.tw_numrange_finite(r numrange) returns boolean
language sql immutable set search_path = ''
as $$
  select r is null or isempty(r) or (
        (lower(r) is null or lower(r) not in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric))
    and (upper(r) is null or upper(r) not in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)));
$$;

-- CHECK constraints run as the writing role, so the writers must be able to execute it.
revoke all on function public.tw_numrange_finite(numrange) from public, anon;
grant execute on function public.tw_numrange_finite(numrange) to authenticated, service_role;

-- Rejects any change. Attached to update and delete (row level) and to truncate (statement
-- level) on every append-only table. Applies to every role, the service role included.
create function public.tw_reject_modification() returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception '% on public.% is not allowed: its rows are append-only', tg_op, tg_table_name
    using errcode = 'restrict_violation';
end;
$$;

-- Rejects a change to any column named in the trigger arguments, for example
-- `execute function public.tw_reject_column_change('entity_type', 'created_at')`.
-- Compares through jsonb so one function serves every table.
create function public.tw_reject_column_change() returns trigger
language plpgsql set search_path = ''
as $$
declare
  col text;
begin
  foreach col in array tg_argv loop
    if to_jsonb(new) -> col is distinct from to_jsonb(old) -> col then
      raise exception 'column %.% is immutable', tg_table_name, col
        using errcode = 'restrict_violation';
    end if;
  end loop;
  return new;
end;
$$;

revoke all on function public.tw_reject_modification() from public, anon, authenticated, service_role;
revoke all on function public.tw_reject_column_change() from public, anon, authenticated, service_role;

-- 2. Access --------------------------------------------------------------------------------

-- At most one row (the single-row index below). The row is inserted by hand by the project
-- owner; no policy allows an insert, and the API roles have no grants on the table at all.
-- `is_author()` is security definer, so it can still read it.
create table public.authors (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create unique index authors_single_row on public.authors ((true));   -- exactly one author (Appendix A relaxes this)

-- THE aal2 SWITCH. is_author() requires a multi-factor (TOTP, aal2) session through this one
-- function (ADR 0004, point 8). To drop the requirement, a later migration replaces only this
-- function (`create or replace`) so that it returns true. Nothing else needs to change.
create function public.tw_author_aal_ok() returns boolean
language sql stable set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2';
$$;

comment on function public.tw_author_aal_ok() is
  'The aal2 switch: is_author() calls this to require a TOTP session. To drop the requirement, a later migration replaces only this function to return true.';

-- Called from is_author(), which is security definer and owned by the migration role, so the
-- API roles never need to execute it themselves.
revoke all on function public.tw_author_aal_ok() from public, anon, authenticated;

create function public.is_author() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.authors a where a.user_id = (select auth.uid()))
     and public.tw_author_aal_ok();
$$;

revoke all on function public.is_author() from public, anon;
grant execute on function public.is_author() to authenticated;

-- 3. Roles ---------------------------------------------------------------------------------

-- Starter roles are built-in rows; the author's own roles are rows with is_builtin = false.
-- key, timing_property and is_builtin never change (trigger below).
create table public.roles (
  key             text primary key check (key ~ '^[a-z]+(-[a-z]+)*$'),
  label           text not null check (btrim(label) <> ''),
  label_ar        text,
  timing_property text not null check (timing_property in
                    ('exists_during','ends_in_event','begins_in_event','after_end','none')),
  is_builtin      boolean not null default false,
  archived_at     timestamptz,
  created_at      timestamptz not null default now()
);

-- The 28 starter roles (ADR 0002, "Custom roles and the conventions version"). Display labels
-- are English only; label_ar stays null until the conventions supply Arabic forms.
insert into public.roles (key, label, timing_property, is_builtin) values
  ('leader',               'Leader',                  'exists_during',   true),
  ('commander',            'Commander',               'exists_during',   true),
  ('combatant',            'Combatant',               'exists_during',   true),
  ('participant',          'Participant',             'exists_during',   true),
  ('companion',            'Companion',               'exists_during',   true),
  ('witness',              'Witness',                 'exists_during',   true),
  ('emigrant',             'Emigrant',                'exists_during',   true),
  ('host',                 'Host',                    'exists_during',   true),
  ('stayed-behind',        'Stayed behind',           'exists_during',   true),
  ('negotiator',           'Negotiator',              'exists_during',   true),
  ('signatory',            'Signatory',               'exists_during',   true),
  ('caliph',               'Caliph',                  'exists_during',   true),
  ('governor',             'Governor',                'exists_during',   true),
  ('commander-of-a-front', 'Commander of a front',    'exists_during',   true),
  ('polity',               'Polity',                  'exists_during',   true),
  ('victor',               'Victor',                  'exists_during',   true),
  ('defeated',             'Defeated',                'exists_during',   true),
  ('subject',              'Subject',                 'exists_during',   true),
  ('resident',             'Resident',                'exists_during',   true),
  ('martyred',             'Martyred',                'ends_in_event',   true),
  ('killed',               'Killed',                  'ends_in_event',   true),
  ('died',                 'Died',                    'ends_in_event',   true),
  ('fell',                 'Fell',                    'ends_in_event',   true),
  ('born',                 'Born',                    'begins_in_event', true),
  ('founded',              'Founded',                 'begins_in_event', true),
  ('buried',               'Buried',                  'after_end',       true),
  ('commemorated',         'Commemorated',            'after_end',       true),
  ('mentioned',            'Mentioned',               'none',            true)
on conflict do nothing;

-- Built-in rows cannot be deleted or archived, and may not be truncated away. Other changes
-- to built-in rows are kept out by the row-level security policies (the author may only touch
-- is_builtin = false rows), so a migration can still correct a built-in label.
create function public.tw_guard_builtin_role() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.is_builtin then
      raise exception 'built-in role % cannot be deleted', old.key using errcode = 'restrict_violation';
    end if;
    return old;
  end if;
  if old.is_builtin and new.archived_at is not null then
    raise exception 'built-in role % cannot be archived', old.key using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

create function public.tw_reject_roles_truncate() returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception 'truncate on public.roles is not allowed: it holds the built-in roles'
    using errcode = 'restrict_violation';
end;
$$;

revoke all on function public.tw_guard_builtin_role() from public, anon, authenticated, service_role;
revoke all on function public.tw_reject_roles_truncate() from public, anon, authenticated, service_role;

create trigger roles_immutable_columns
  before update on public.roles
  for each row execute function public.tw_reject_column_change('key', 'timing_property', 'is_builtin');
create trigger roles_guard_builtin
  before update or delete on public.roles
  for each row execute function public.tw_guard_builtin_role();
create trigger roles_no_truncate
  before truncate on public.roles
  for each statement execute function public.tw_reject_roles_truncate();

-- 4. Places and sources --------------------------------------------------------------------

create table public.places (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  archived_at timestamptz
);

create table public.place_versions (
  place_id             uuid    not null references public.places (id),
  revision             integer not null check (revision >= 1),
  name                 text    not null check (btrim(name) <> ''),
  original_script_name text,
  approx_lat           double precision check (approx_lat between -90 and 90),
  approx_lon           double precision check (approx_lon between -180 and 180),
  created_at           timestamptz not null default now(),
  primary key (place_id, revision),
  check ((approx_lat is null) = (approx_lon is null))
);

create table public.sources (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  archived_at timestamptz
);

create table public.source_versions (
  source_id  uuid    not null references public.sources (id),
  revision   integer not null check (revision >= 1),
  kind       text    not null check (kind in ('book','article','video','web','other')),
  title      text    not null check (btrim(title) <> ''),
  author     text,
  locator    text,                      -- page, chapter, or timestamp
  url        text    check (url ~ '^https?://'),
  note       text,
  created_at timestamptz not null default now(),
  primary key (source_id, revision)
);

-- 5. Entities and events -------------------------------------------------------------------
-- entities and events refer to each other, so both identity tables are created first and the
-- two deferred foreign keys are added afterwards.

create table public.entities (
  id                    uuid primary key default gen_random_uuid(),
  slug                  text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  entity_type           text not null check (entity_type in ('person','polity','group')),
  lifespan_event_id     uuid not null,
  readiness             text not null default 'draft' check (readiness in ('ready','draft')),
  created_at            timestamptz not null default now(),
  archived_at           timestamptz,
  redirect_to_entity_id uuid references public.entities (id),
  check (redirect_to_entity_id is null or (archived_at is not null and redirect_to_entity_id <> id))
);

create table public.events (
  id                   uuid primary key default gen_random_uuid(),
  slug                 text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  owner_entity_id      uuid unique,     -- set only for lifespans; foreign key added below
  readiness            text not null default 'draft' check (readiness in ('ready','draft')),
  created_at           timestamptz not null default now(),
  archived_at          timestamptz,
  redirect_to_event_id uuid references public.events (id),
  check (redirect_to_event_id is null or (archived_at is not null and redirect_to_event_id <> id)),
  unique (id, owner_entity_id)          -- target of the entity's composite foreign key
);

-- An entity's lifespan event must be owned by that same entity. Deferred, so an entity and its
-- lifespan event can be inserted in one transaction. This is "every entity requires a
-- lifespan event".
alter table public.entities
  add constraint entities_lifespan_event_fkey
  foreign key (lifespan_event_id, id) references public.events (id, owner_entity_id)
  deferrable initially deferred;

alter table public.events
  add constraint events_owner_entity_id_fkey
  foreign key (owner_entity_id) references public.entities (id)
  deferrable initially deferred;

create table public.entity_versions (
  entity_id        uuid    not null references public.entities (id),
  revision         integer not null check (revision >= 1),
  display_name     text    not null check (btrim(display_name) <> ''),
  names            jsonb   not null default '{}' check (jsonb_typeof(names) = 'object'),
  aliases          text[]  not null default '{}',
  name_search      text    not null default '',     -- normalized names and aliases, for pickers
  summary          text,
  -- rt(body): five columns, all null together or all present together (ADR 0002)
  body                jsonb,       -- ProseMirror document, {"type":"doc",...}
  body_schema_version smallint,    -- version of the schema it was validated against
  body_text           text,        -- plain text
  body_search         text,        -- normalized search text
  body_refs           jsonb,       -- {"entities":[...],"events":[...],"sources":[...],"assets":[...]}
  is_ongoing       boolean not null default false,
  honorific_key    text    check (honorific_key ~ '^[a-z][a-z0-9_-]*$'),
  imagery_policy   text    not null default 'default' check (imagery_policy ~ '^[a-z][a-z0-9_-]*$'),
  created_at       timestamptz not null default now(),
  primary key (entity_id, revision),
  constraint entity_versions_body_is_doc check (body is null or (jsonb_typeof(body) = 'object' and body ->> 'type' = 'doc')),
  constraint entity_versions_body_refs_object check (body_refs is null or jsonb_typeof(body_refs) = 'object'),
  constraint entity_versions_body_all_or_none check
    (num_nonnulls(body, body_schema_version, body_text, body_search, body_refs) in (0, 5))
);
create index entity_versions_name_search_trgm
  on public.entity_versions using gin (name_search extensions.gin_trgm_ops);

create table public.event_versions (
  event_id            uuid    not null references public.events (id),
  revision            integer not null check (revision >= 1),
  title               text    not null check (btrim(title) <> ''),
  title_ar            text,
  title_search        text    not null default '',   -- normalized titles, for pickers
  summary             text,
  -- rt(body)
  body                jsonb,
  body_schema_version smallint,
  body_text           text,
  body_search         text,
  body_refs           jsonb,
  kind                text    not null check (kind in ('momentary','duration')),
  display_class       text    not null check (display_class in
                        ('event','period','phase','tenure','residence','lifespan')),
  place_id            uuid    references public.places (id),
  look                text    not null default 'default' check (look ~ '^[a-z][a-z0-9_-]*$'),
  created_at          timestamptz not null default now(),
  primary key (event_id, revision),
  check (kind = 'duration' or display_class = 'event'),
  constraint event_versions_body_is_doc check (body is null or (jsonb_typeof(body) = 'object' and body ->> 'type' = 'doc')),
  constraint event_versions_body_refs_object check (body_refs is null or jsonb_typeof(body_refs) = 'object'),
  constraint event_versions_body_all_or_none check
    (num_nonnulls(body, body_schema_version, body_text, body_search, body_refs) in (0, 5))
);
create index event_versions_title_search_trgm
  on public.event_versions using gin (title_search extensions.gin_trgm_ops);
create index event_versions_place on public.event_versions (place_id) where place_id is not null;

-- 6. Participations ------------------------------------------------------------------------
-- One event, and one participation per entity and role, each with its own headline, narrative
-- and sources. The (entity, event, role) triple is immutable and lives on the identity row,
-- where the partial unique index enforces "at most one current participation".

create table public.participations (
  id          uuid primary key default gen_random_uuid(),
  entity_id   uuid not null references public.entities (id),
  event_id    uuid not null references public.events (id),
  role_key    text not null references public.roles (key),
  created_at  timestamptz not null default now(),
  archived_at timestamptz,
  unique (id, entity_id, event_id, role_key)
);
create unique index participations_one_current
  on public.participations (entity_id, event_id, role_key) where archived_at is null;
create index participations_entity on public.participations (entity_id);
create index participations_event  on public.participations (event_id);

create table public.participation_versions (
  participation_id      uuid    not null,
  revision              integer not null check (revision >= 1),
  entity_id             uuid    not null,
  event_id              uuid    not null,
  role_key              text    not null,
  role_label            text,                    -- optional display label, e.g. "Companion on the journey"
  headline              text    check (char_length(headline) <= 200),   -- plain text, one short line
  -- rt(narrative)
  narrative                jsonb,
  narrative_schema_version smallint,
  narrative_text           text,
  narrative_search         text,
  narrative_refs           jsonb,
  editorial_order       integer not null default 0,
  implied_rules_enabled boolean not null default true,
  created_at            timestamptz not null default now(),
  primary key (participation_id, revision),
  foreign key (participation_id, entity_id, event_id, role_key)
    references public.participations (id, entity_id, event_id, role_key),
  constraint participation_versions_narrative_is_doc check
    (narrative is null or (jsonb_typeof(narrative) = 'object' and narrative ->> 'type' = 'doc')),
  constraint participation_versions_narrative_refs_object check
    (narrative_refs is null or jsonb_typeof(narrative_refs) = 'object'),
  constraint participation_versions_narrative_all_or_none check
    (num_nonnulls(narrative, narrative_schema_version, narrative_text, narrative_search, narrative_refs) in (0, 5))
);
-- Paginated participants (plan §6.7); participation_id last makes the order total.
create index participation_versions_event_order
  on public.participation_versions (event_id, editorial_order, entity_id, participation_id);
create index participation_versions_entity on public.participation_versions (entity_id);

-- 7. Source links --------------------------------------------------------------------------
-- No foreign key to the target: it is one of four tables. M20 writes a link only to a version
-- it has just written, and the release validator (M21) checks every link. Child rows are
-- copied forward per target revision, so a row never changes: the table is append-only.

create table public.source_links (
  source_id       uuid    not null references public.sources (id),
  target_type     text    not null check (target_type in ('entity','event','participation','timing_rule')),
  target_id       uuid    not null,
  target_revision integer not null check (target_revision >= 1),
  created_at      timestamptz not null default now(),
  primary key (target_type, target_id, target_revision, source_id)
);
create index source_links_source on public.source_links (source_id);

-- 8. Reading paths and featured comparisons ------------------------------------------------

create table public.reading_paths (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  readiness   text not null default 'draft' check (readiness in ('ready','draft')),
  created_at  timestamptz not null default now(),
  archived_at timestamptz
);

create table public.reading_path_versions (
  path_id               uuid    not null references public.reading_paths (id),
  revision              integer not null check (revision >= 1),
  title                 text    not null check (btrim(title) <> ''),
  summary               text,
  perspective_entity_id uuid    references public.entities (id),
  created_at            timestamptz not null default now(),
  primary key (path_id, revision)
);

-- Items are copied forward with each revision (append-only). item_id is stable across
-- revisions and reordering.
create table public.reading_path_items (
  path_id               uuid    not null,
  revision              integer not null,
  item_id               uuid    not null,
  position              integer not null check (position >= 0),
  event_id              uuid    not null references public.events (id),
  endpoint              text    check (endpoint in ('start','end')),   -- null: the whole event
  -- rt(narrative)
  narrative                jsonb,
  narrative_schema_version smallint,
  narrative_text           text,
  narrative_search         text,
  narrative_refs           jsonb,
  perspective_entity_id uuid    references public.entities (id),       -- overrides the path's
  primary key (path_id, revision, item_id),
  unique (path_id, revision, position),
  foreign key (path_id, revision) references public.reading_path_versions (path_id, revision),
  constraint reading_path_items_narrative_is_doc check
    (narrative is null or (jsonb_typeof(narrative) = 'object' and narrative ->> 'type' = 'doc')),
  constraint reading_path_items_narrative_refs_object check
    (narrative_refs is null or jsonb_typeof(narrative_refs) = 'object'),
  constraint reading_path_items_narrative_all_or_none check
    (num_nonnulls(narrative, narrative_schema_version, narrative_text, narrative_search, narrative_refs) in (0, 5))
);
create index reading_path_items_event on public.reading_path_items (event_id);

create table public.featured_comparisons (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  readiness   text not null default 'draft' check (readiness in ('ready','draft')),
  created_at  timestamptz not null default now(),
  archived_at timestamptz
);

create table public.featured_comparison_versions (
  featured_comparison_id uuid    not null references public.featured_comparisons (id),
  revision               integer not null check (revision >= 1),
  title                  text    not null check (btrim(title) <> ''),
  summary                text,
  entity_ids             uuid[]  not null check (cardinality(entity_ids) >= 1),   -- in lane order
  mode                   text    not null default 'lanes' check (mode in ('lanes','merged')),
  view_window            numrange check (view_window is null
                           or (not isempty(view_window) and public.tw_numrange_finite(view_window))),  -- null: let the app choose
  display_calendars      text[]  not null default '{hijri,ce}',
  created_at             timestamptz not null default now(),
  primary key (featured_comparison_id, revision)
);

-- 9. Revision log and working copies -------------------------------------------------------

create table public.workspace_edits (
  id                 uuid primary key default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  summary            text not null,
  changed_records    jsonb not null default '[]' check (jsonb_typeof(changed_records) = 'array'),
  readiness_changes  jsonb not null default '[]' check (jsonb_typeof(readiness_changes) = 'array'),
  undoes_edit_id     uuid unique references public.workspace_edits (id)
);

-- The editor's autosave: overwritten in place, deleted when a version is written, never read
-- by releases. The one table in this migration that is meant to be updated.
create table public.rich_text_working_copies (
  target_type    text     not null check (target_type in
                   ('entity','event','participation','reading_path_item')),
  target_id      uuid     not null,
  field          text     not null check (field in ('body','narrative')),
  doc            jsonb    not null check (jsonb_typeof(doc) = 'object'),
  schema_version smallint not null,
  base_revision  integer  check (base_revision >= 1),   -- null for a brand-new record
  updated_at     timestamptz not null default now(),
  primary key (target_type, target_id, field)
);

-- 10. Deferred integrity checks ------------------------------------------------------------
-- Both run at commit (initially deferred), so an entity, its lifespan event and its first
-- versions can be written in one transaction in any order. They are security definer so they
-- see every row whatever the caller's row-level security.

-- Every identity row must have a revision 1 by the end of its transaction. The trigger
-- arguments name the version table and its foreign key column.
create function public.tw_check_first_revision() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  has_first boolean;
begin
  execute format('select exists (select 1 from public.%I where %I = $1 and revision = 1)',
                 tg_argv[0], tg_argv[1])
    into has_first using new.id;
  if not has_first then
    raise exception 'public.% row % has no revision 1 in public.%', tg_table_name, new.id, tg_argv[0]
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

-- display_class = 'lifespan' holds exactly when the event has an owner entity, on every
-- revision. Checked from both sides: when an event row is inserted, and when a version is.
create function public.tw_check_event_lifespan_class() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_event_id uuid;
  v_owned    boolean;
  v_bad      boolean;
begin
  -- Two separate assignments: plpgsql resolves `new.event_id` at run time and a CASE would
  -- fail on the events row, which has no such column.
  if tg_table_name = 'events' then
    v_event_id := new.id;
  else
    v_event_id := new.event_id;
  end if;
  select e.owner_entity_id is not null into v_owned from public.events e where e.id = v_event_id;
  select exists (
    select 1 from public.event_versions v
    where v.event_id = v_event_id and (v.display_class = 'lifespan') is distinct from v_owned
  ) into v_bad;
  if v_bad then
    raise exception 'event %: display_class is lifespan if and only if the event has an owner entity', v_event_id
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

revoke all on function public.tw_check_first_revision() from public, anon, authenticated, service_role;
revoke all on function public.tw_check_event_lifespan_class() from public, anon, authenticated, service_role;

create constraint trigger entities_first_revision
  after insert on public.entities deferrable initially deferred
  for each row execute function public.tw_check_first_revision('entity_versions', 'entity_id');
create constraint trigger events_first_revision
  after insert on public.events deferrable initially deferred
  for each row execute function public.tw_check_first_revision('event_versions', 'event_id');
create constraint trigger participations_first_revision
  after insert on public.participations deferrable initially deferred
  for each row execute function public.tw_check_first_revision('participation_versions', 'participation_id');
create constraint trigger places_first_revision
  after insert on public.places deferrable initially deferred
  for each row execute function public.tw_check_first_revision('place_versions', 'place_id');
create constraint trigger sources_first_revision
  after insert on public.sources deferrable initially deferred
  for each row execute function public.tw_check_first_revision('source_versions', 'source_id');
create constraint trigger reading_paths_first_revision
  after insert on public.reading_paths deferrable initially deferred
  for each row execute function public.tw_check_first_revision('reading_path_versions', 'path_id');
create constraint trigger featured_comparisons_first_revision
  after insert on public.featured_comparisons deferrable initially deferred
  for each row execute function public.tw_check_first_revision('featured_comparison_versions', 'featured_comparison_id');

create constraint trigger events_lifespan_class
  after insert on public.events deferrable initially deferred
  for each row execute function public.tw_check_event_lifespan_class();
create constraint trigger event_versions_lifespan_class
  after insert on public.event_versions deferrable initially deferred
  for each row execute function public.tw_check_event_lifespan_class();

-- 11. Append-only and immutability triggers --------------------------------------------------

-- Append-only: version tables, plus the rows copied forward with a version (source links and
-- reading-path items, which never change once their revision is written) and the revision
-- log. Update and delete are row triggers; truncate needs its own statement trigger.
do $$
declare
  t text;
begin
  foreach t in array array[
    'entity_versions', 'event_versions', 'participation_versions', 'place_versions',
    'source_versions', 'reading_path_versions', 'featured_comparison_versions',
    'source_links', 'reading_path_items', 'workspace_edits'
  ] loop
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

-- Identity columns that never change. events.owner_entity_id is fully immutable (not just
-- "set once"): the owner is written in the same insert that creates the lifespan event, so
-- nothing needs to change it later.
create trigger entities_immutable_columns
  before update on public.entities
  for each row execute function public.tw_reject_column_change('entity_type', 'lifespan_event_id', 'created_at');
create trigger events_immutable_columns
  before update on public.events
  for each row execute function public.tw_reject_column_change('owner_entity_id', 'created_at');
create trigger participations_immutable_columns
  before update on public.participations
  for each row execute function public.tw_reject_column_change('entity_id', 'event_id', 'role_key', 'created_at');

-- 12. Row-level security and grants ----------------------------------------------------------
-- Anonymous gets nothing (ADR 0004): no grant, no policy. One `author_all` policy per table
-- for the author, except authors (no policy and no grants for the API roles) and roles (below).

alter table public.authors enable row level security;
revoke all on public.authors from anon, authenticated;

alter table public.roles enable row level security;
revoke all on public.roles from anon;
create policy roles_select on public.roles
  for select to authenticated
  using (public.is_author());
create policy roles_insert on public.roles
  for insert to authenticated
  with check (public.is_author() and not is_builtin);
create policy roles_update on public.roles
  for update to authenticated
  using (public.is_author() and not is_builtin)
  with check (public.is_author() and not is_builtin);
-- No delete policy: roles are archived, not deleted.

do $$
declare
  t text;
begin
  foreach t in array array[
    'places', 'place_versions', 'sources', 'source_versions', 'source_links',
    'entities', 'entity_versions', 'events', 'event_versions',
    'participations', 'participation_versions',
    'reading_paths', 'reading_path_versions', 'reading_path_items',
    'featured_comparisons', 'featured_comparison_versions',
    'workspace_edits', 'rich_text_working_copies'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format(
      'create policy author_all on public.%I for all to authenticated
         using (public.is_author()) with check (public.is_author())', t);
  end loop;
end;
$$;
