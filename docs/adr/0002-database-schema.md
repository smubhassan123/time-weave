# ADR 0002: Database schema

**Status:** Proposed (M1). Becomes Accepted when the author approves the PR.

## Context

M3, M5, M6, M7, and M20 to M22 all build on one schema, and plan §6 sketches it in places and leaves gaps in others. This ADR fixes every table, column, type, key, constraint, and index for the tables in plan §6.4, §6.5, §12.3, and §13.1 (and the one export table in §13.2), says which milestone creates each, and settles the questions the plan leaves open: where custom roles live, how "current" is defined for versioned content, how releases are kept immutable, and where each of the plan's storage categories (§6.1) is kept.

The SQL below is a record of the decision, not the migration. The milestone that creates a table writes the real migration and may adjust names, but not the structure, without updating this ADR in the same PR.

## Decision

### Conventions used by every table

- **Ids** are `uuid primary key default gen_random_uuid()`. A stable id is never reused, and nothing authored is hard-deleted, except by the author's explicit permanent delete of an entity (see [Deleting an entity for good](#deleting-an-entity-for-good); plan §1.5 item 13 otherwise).
- **Enumerations** are `text` with a `check (... in (...))`, not PostgreSQL enums, so adding a value is a one-line migration. Sets that belong to the conventions (honorific keys, imagery policy keys, the page `look`) are plain `text` with a format check only. The database does not know them, and the Zod schemas do.
- **Slugs** are `text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')`. A slug is only for readable URLs. Routes resolve by id, so a changed slug never breaks a link (plan §9.6).
- **Audit instants** are `timestamptz`, and their names end in `_at`. No other column holds an instant (see [No guessed or display dates](#no-guessed-or-display-dates)).
- **Identity and version.** Content that the author edits is split in two. The *identity* row holds what never changes (id, type, owner, slug) and the workspace state that is not content (readiness, archive, redirect). The *version* row holds the content and is immutable. A version table has primary key `(<thing>_id, revision)` with `revision integer not null check (revision >= 1)`, and a trigger rejects `update`, `delete`, and `truncate` on it.
- **"Current" is the highest revision, and the identity row records it.** Saving writes revision *n + 1*, and undo writes a new revision that copies an earlier one (plan §7.3), so "highest revision" is always the current state. Since M75 each identity table that has versions (`entities`, `events`, `participations`, `timing_rules`, `sources`, `places`, `reading_paths`, `featured_comparisons`, `passages`) has `current_revision integer check (current_revision >= 1)`, kept by one trigger function, `tw_advance_current_revision`, which runs after every insert on the version tables and sets it to `greatest(current_revision, new.revision)`. It never goes down, and every writer (a save, an undo, an import) is covered without code changes. The column is nullable because an identity row is inserted before its first version in the same transaction (the version has a foreign key to it), and it is null only until then: `tw_check_first_revision` already refuses a commit with no revision 1, and that insert sets the column. A rule is "active" when it is its identity's current revision and the identity is not archived. Repositories read current versions with one request per batch, through `tw_current_<version table>(p_ids uuid[])`, a `security invoker` function that returns the version rows whose revision equals the identity's `current_revision` (the same columns as the table, one row per item, rows of the author only), so a read does not grow with edit history. The release path never needs it, because releases read pinned revisions.
- **Child rows are copied forward.** Rows that belong to a version (source links, event attachments, reading-path items) carry the parent's `(id, revision)` and are copied into the next revision when it is written. This keeps releases immutable, because a release pins `(id, revision)` and finds exactly the children that existed then.
- **Foreign keys are `on delete restrict`** unless a table below says otherwise. The only cascades are release pruning (release children), result children, reader data, and the `authors` and `readers` links to `auth.users`.
- **Rich-text fields** (written `rt(f)` below) are a group of columns, all null together or all present together:

  ```sql
  f                 jsonb,      -- ProseMirror document, {"type":"doc",...}
  f_schema_version  smallint,   -- version of the schema it was validated against
  f_refs            jsonb,      -- {"entities":[...],"events":[...],"sources":[...],"assets":[...]} uuids
  check (f is null or (jsonb_typeof(f) = 'object' and f ->> 'type' = 'doc')),
  check (f_refs is null or jsonb_typeof(f_refs) = 'object'),
  check (num_nonnulls(f, f_schema_version, f_refs) in (0, 3))
  ```

  The server fills `f_refs` when it writes the version (plan §7.10, M26b). Names, honorifics, and URLs are never stored inside the document. Until M75 the group also held a plain-text copy (`f_text`) and a normalized search copy (`f_search`), five columns in all. Nothing read them: reader search uses `release_search_documents`, which publishing rebuilds so that a renamed entity is found under its new name and a mention contributes its aliases, and the pickers use `name_search` and `title_search`. They were dropped from `entity_versions` (`about_text`, `about_search`), `event_versions` (`body_text`, `body_search`), `passage_versions` (`note_text`, `note_search`), and `reading_path_items` (`narrative_text`, `narrative_search`), and `participation_versions.narrative_search` was dropped too. **`participation_versions.narrative_text` stays**, because the path editor shows an excerpt of each account, so a participation's `rt(narrative)` is four columns, `num_nonnulls(narrative, narrative_schema_version, narrative_text, narrative_refs) in (0, 4)`.
- **Readiness** is `readiness text not null default 'draft' check (readiness in ('ready','draft'))` on `entities`, `events`, `reading_paths`, `featured_comparisons`, and `passages` (plan §7.4). It is workspace state, so it is on the identity row and changes are logged in `workspace_edits.readiness_changes`. New and imported items start as `draft`. A lifespan event's readiness always equals its owner's: M20 changes both in one edit, and the release validator (M21) rejects a manifest where they differ.
- **Archive and redirect** are `archived_at timestamptz` and, on entities and events, `redirect_to_*_id`, which may be set only when `archived_at` is set and never to the row itself.
- **Row-level security** is enabled on every table in the migration that creates it, and anonymous grants are revoked ([ADR 0004](0004-access-model.md)).
- **Helper functions** start with `tw_`, except `is_author()` and `advance_site_state`, whose names M5 and M22 already use.

### Deviations from the plan's sketches

Where the plan's field lists could not be built as written, this ADR refines them. The ADR takes precedence over the plan.

| Plan | This ADR | Why |
|---|---|---|
| §6.4 puts `entity_id`, `event_id`, and `role_key` in `participation_versions`, and says at most one current participation exists per `(entity, event, role)`. | The triple lives on the immutable `participations` row, where a partial unique index enforces the rule. The version rows repeat the triple, tied back by a composite foreign key. | The rule cannot be enforced across version rows. Repeating the triple keeps the paginated-participants index (§6.7) on one table. Changing a participant's role means archiving that participation and creating another, in one edit. |
| §6.4 shows `sources`, `places`, and `reading_paths` as single tables, while §6.1 says they are versioned like content. | `source_versions`, `place_versions`, and `reading_path_versions` exist, and `reading_paths` keeps only identity columns. | A release must not change when a source or path is edited afterwards (invariant 7). |
| §6.4 `source_links` has no revision. §13.1 `event_assets.attached_in_revision`. | `source_links.target_revision` and `event_assets.revision`: child rows are copied forward per parent revision. | A release pins a revision and must find exactly its links and attachments. |
| §6.4 `reading_path_items.target_type, target_id`. | `event_id` and an optional `endpoint`, plus a stable `item_id`. | Items are only events or lifespan endpoints, so a real foreign key works. M31 needs ids that survive reordering. |
| §2.4 and §11.5: `role_key` and a vocabulary in the conventions. | `participation_versions.role_key` is a foreign key to a `roles` table. | Custom roles need a home (see below). |
| §6.4 `releases` | `number` is assigned when the pointer moves, so it is null until `published_at` is set. | Failed candidates would otherwise leave gaps in the numbering. |
| §6.5 sketch | Adds consistency checks between each bound kind and its window. | The kind is derived, so the database can verify it (ADR 0003). |
| §6.4 `resolved_events: explanation references` | The reference is the foreign key from `bound_explanations`. | Matches the ER diagram in §6.3. |
| §12.3 `reader_progress.path_id` | `scope_type` and `scope_id` (a path or a life). | M35 stores the last event read "per life or path" in the cookie, and the cookie uses the same schema. |
| Not in §6.4 | `featured_comparisons` and its versions (plan §2.7 mentions the feature, §6.4 has no table), `rich_text_working_copies`, `operations`, `release_search_documents`, `roles`, `authors`, `workspace_edits.undoes_edit_id`, `name_search` and `title_search` on versions. | M5 and M6 list the first two. The rest are needed by M5, M20, M22, M26, and M43 and are the smallest shapes that work. |

### Access and roles

```sql
create table authors (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create unique index authors_single_row on authors ((true));   -- exactly one author (Appendix A relaxes this)

-- The authentication-level switch. Password-only since ADR 0006: aal1 or aal2.
create function tw_author_aal_ok() returns boolean
language sql stable set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') in ('aal1', 'aal2');
$$;
revoke all on function tw_author_aal_ok() from public, anon, authenticated;

create function is_author() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.authors a where a.user_id = (select auth.uid()))
     and public.tw_author_aal_ok();
$$;
revoke all on function is_author() from public, anon;
grant execute on function is_author() to authenticated;
```

- The author row is inserted by hand, once, by the person who owns the project (`scripts/grant-author.sql`, run on the local stack and on the hosted project). Nothing in the app can create an author, and no policy allows an insert into `authors`.
- `is_author()` is true for the one row in `authors` when the session is signed in with a password (`aal1`) or has also passed TOTP (`aal2`). Password-only authoring is the owner's decision of 2026-12-02 ([ADR 0006](0006-password-only-authoring.md)); the first migration (M5) created `tw_author_aal_ok()` requiring `aal2`, and migration `20261202163000_password_only_authoring.sql` replaced it. The route guard and the database both check the author, and the database still refuses every other user and the anon key.

```sql
create table roles (
  key             text primary key check (key ~ '^[a-z]+(-[a-z]+)*$'),
  label           text not null check (btrim(label) <> ''),
  label_ar        text,
  timing_property text not null check (timing_property in
                    ('exists_during','ends_in_event','begins_in_event','after_end','none')),
  is_builtin      boolean not null default false,
  archived_at     timestamptz,
  created_at      timestamptz not null default now()
);
```

Triggers: `key`, `timing_property`, and `is_builtin` never change after insert. Built-in rows cannot be deleted or archived. An archived role cannot be given to a new participation (checked by M20) but stays valid for existing ones. See [Custom roles](#custom-roles-and-the-conventions-version).

### Entities

```sql
create table entities (
  id                    uuid primary key default gen_random_uuid(),
  slug                  text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  entity_type           text not null check (entity_type in ('person','polity','group')),
  lifespan_event_id     uuid not null,
  readiness             text not null default 'draft' check (readiness in ('ready','draft')),
  created_at            timestamptz not null default now(),
  current_revision integer check (current_revision >= 1),   -- the highest revision of its versions; null until the first is inserted (M75)
  archived_at           timestamptz,
  redirect_to_entity_id uuid references entities (id),
  check (redirect_to_entity_id is null or (archived_at is not null and redirect_to_entity_id <> id)),
  foreign key (lifespan_event_id, id) references events (id, owner_entity_id)
    deferrable initially deferred
);

create table entity_versions (
  entity_id       uuid    not null references entities (id),
  revision        integer not null check (revision >= 1),
  display_name    text    not null check (btrim(display_name) <> ''),
  names           jsonb   not null default '{}' check (jsonb_typeof(names) = 'object'),
  aliases         text[]  not null default '{}',
  name_search     text    not null default '',     -- normalized names and aliases, for pickers
  summary         text,
  /* rt(about) */       -- named `about` since M51; it was `body`, and the rename kept every revision
  is_ongoing      boolean not null default false,
  honorific_key   text    check (honorific_key ~ '^[a-z][a-z0-9_-]*$'),
  avatar_key      text    check (avatar_key ~ '^[a-z][a-z0-9_-]*$'),   -- M82; null is the kind's default
  imagery_policy  text    not null default 'default' check (imagery_policy ~ '^[a-z][a-z0-9_-]*$'),
  created_at      timestamptz not null default now(),
  primary key (entity_id, revision)
);
create index entity_versions_name_search_trgm on entity_versions using gin (name_search gin_trgm_ops);
```

- `entity_type`, `lifespan_event_id`, and `created_at` never change (trigger).
- The composite foreign key makes a lifespan event belong to its own entity: it requires `events.owner_entity_id = entities.id`. It is deferred so an entity and its lifespan event can be inserted in one transaction. This is M5's "every entity requires a lifespan event" check.
- `names` holds the conventions' name schema payload (ism, nasab, kunya, laqab, nisba, Arabic script, transliteration, English form), carrying its own `version` key, validated by `src/shared/conventions` (M12). `honorific_key`, `avatar_key` (M82; null means the default avatar of the life's kind) and `imagery_policy` hold keys the conventions define.
- A deferred constraint trigger checks that every identity row has a revision 1 by the end of its transaction.

### Events

```sql
create table events (
  id                  uuid primary key default gen_random_uuid(),
  slug                text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  owner_entity_id     uuid unique references entities (id) deferrable initially deferred,
  readiness           text not null default 'draft' check (readiness in ('ready','draft')),
  created_at          timestamptz not null default now(),
  current_revision integer check (current_revision >= 1),   -- the highest revision of its versions; null until the first is inserted (M75)
  archived_at         timestamptz,
  redirect_to_event_id uuid references events (id),
  check (redirect_to_event_id is null or (archived_at is not null and redirect_to_event_id <> id)),
  unique (id, owner_entity_id)          -- target of the entity's composite foreign key
);

create table event_versions (
  event_id       uuid    not null references events (id),
  revision       integer not null check (revision >= 1),
  title          text    not null check (btrim(title) <> ''),
  title_ar       text,
  title_search   text    not null default '',      -- normalized titles, for pickers
  summary        text,
  /* rt(body) */
  kind           text    not null check (kind in ('momentary','duration')),
  display_class  text    not null check (display_class in
                   ('event','period','phase','tenure','residence','lifespan')),
  place_id       uuid    references places (id),
  look           text    not null default 'default' check (look ~ '^[a-z][a-z0-9_-]*$'),
  created_at     timestamptz not null default now(),
  primary key (event_id, revision),
  check (kind = 'duration' or display_class = 'event')
);
create index event_versions_title_search_trgm on event_versions using gin (title_search gin_trgm_ops);
```

- `entities` and `events` refer to each other, so the migration creates both tables first and adds the two deferred foreign keys afterwards.
- `owner_entity_id` is set only for lifespans, and unique, so each entity owns exactly one. `display_class = 'lifespan'` holds exactly when the event has an owner (a deferred constraint trigger checks this across the two tables). Lifespans are `duration`.
- There is no participant array and no per-participant copy of an event (plan §2.9). The participants of an event are the participation rows that reference it.
- A sub-event is an ordinary event placed inside its parent by a containment rule. It has no special column.
- `look` is the plain "page look" field (plan §7.9).

### Participations

```sql
create table participations (
  id          uuid primary key default gen_random_uuid(),
  entity_id   uuid not null references entities (id),
  event_id    uuid not null references events (id),
  role_key    text not null references roles (key),
  created_at  timestamptz not null default now(),
  current_revision integer check (current_revision >= 1),   -- the highest revision of its versions; null until the first is inserted (M75)
  archived_at timestamptz,
  unique (id, entity_id, event_id, role_key)
);
create unique index participations_one_current
  on participations (entity_id, event_id, role_key) where archived_at is null;
create index participations_entity on participations (entity_id);
create index participations_event  on participations (event_id);

create table participation_versions (
  participation_id      uuid    not null,
  revision              integer not null check (revision >= 1),
  entity_id             uuid    not null,
  event_id              uuid    not null,
  role_key              text    not null,
  role_label            text,                    -- optional display label, e.g. "Companion on the journey"
  headline              text    check (char_length(headline) <= 200),   -- plain text, one short line
  /* rt(narrative) */
  editorial_order       integer not null default 0,
  implied_rules_enabled boolean not null default true,
  created_at            timestamptz not null default now(),
  primary key (participation_id, revision),
  foreign key (participation_id, entity_id, event_id, role_key)
    references participations (id, entity_id, event_id, role_key)
);
create index participation_versions_event_order
  on participation_versions (event_id, editorial_order, entity_id, participation_id);   -- paginated participants (§6.7)
create index participation_versions_entity on participation_versions (entity_id);
```

- This is the shared-event model of plan §2.9. One event, and one participation per entity and role, each with its own headline, narrative, and sources (`source_links` with `target_type = 'participation'`). A participation has no timing of its own.
- A free-text role is a `role_key` (usually `participant`, or `mentioned` when the entity was not present) plus `role_label`. The timing property always comes from the role, never from the label.
- The last column of the participants index makes the order total when one entity holds two roles in an event. M32 pages by `(editorial_order, entity_id, participation_id)`.
- Editing a narrative writes one `participation_versions` row. It touches no event row, and it never forces re-solving (plan §6.3).

### Places, sources, and links

```sql
create table places (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  current_revision integer check (current_revision >= 1),   -- the highest revision of its versions; null until the first is inserted (M75)
  archived_at timestamptz
);
create table place_versions (
  place_id             uuid    not null references places (id),
  revision             integer not null check (revision >= 1),
  name                 text    not null check (btrim(name) <> ''),
  original_script_name text,
  approx_lat           double precision check (approx_lat between -90 and 90),
  approx_lon           double precision check (approx_lon between -180 and 180),
  created_at           timestamptz not null default now(),
  primary key (place_id, revision),
  check ((approx_lat is null) = (approx_lon is null))
);

create table sources (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  current_revision integer check (current_revision >= 1),   -- the highest revision of its versions; null until the first is inserted (M75)
  archived_at timestamptz
);
create table source_versions (
  source_id  uuid    not null references sources (id),
  revision   integer not null check (revision >= 1),
  kind       text    not null check (kind in ('book','article','video','web','other')),
  title      text    not null check (btrim(title) <> ''),
  author     text,
  locator    text,                      -- where in the work the source as a whole is, e.g. a volume
  asset_id   uuid    references assets (id),  -- M50: an attached PDF, verified before it is linked
  url        text    check (url ~ '^https?://'),
  note       text,
  created_at timestamptz not null default now(),
  primary key (source_id, revision)
);

create table source_links (
  source_id       uuid    not null references sources (id),
  target_type     text    not null check (target_type in ('entity','event','participation','timing_rule')),
  target_id       uuid    not null,
  target_revision integer not null check (target_revision >= 1),
  locator         text    constraint source_links_locator_text check (locator = btrim(locator) and locator <> '' and char_length(locator) <= 200),  -- M50: where in the source this record cites it
  created_at      timestamptz not null default now(),
  primary key (target_type, target_id, target_revision, source_id)
);
create index source_links_source on source_links (source_id);
```

`source_links` has no foreign key to its target, because the target is one of four tables. M20 writes a link only to a version it has just written, and the release validator (M21) checks that every link points to a version in the release. Sources are never engine inputs (plan §2.5). Latitude and longitude are `double precision` because they are not times.

**Citations carry a locator (M50).** `source_links.locator` is where in the source one record cites it ("vol. 2, p. 12", a hadith number), or null. It is trimmed, never blank, and at most 200 characters (`source_links_locator_text`). The primary key is unchanged, so a record cites a source once per revision, at one place; citing one book at two pages means two citations in one text or two records. A locator is copied forward with its link when the record gets a new revision. `source_versions.locator` stays, and means where the source as a whole is (for example a volume); a page shows "Title, author, source locator" and, beside it, the citation's own locator. `target_type` is `'entity'` for a person's own sources, and `'timing_rule'` for the sources of a birth, death, or other date rule. The edit operations carry citations as `{ sourceId, locator? }`.

**A source can point at a PDF (M50).** `source_versions.asset_id` names an asset. A trigger (`source_versions_asset_verified`, function `tw_check_source_asset_verified`, security definer, revoked from every role) refuses a version whose asset is not verified; the edit operation also checks it is a PDF. A source never publishes a file by itself: the reader's page links the PDF only when the release holds the file (`tw_released_asset`, because an event attached it or a text shows it), so the link never leads to a 404.

**Archiving a cited source (M50).** Archiving a source never removes its links, and a record that still cites an archived source is a release problem (`archived`, plan 1.5 invariant 7), reported by the workspace check and blocking publish; a new edit that cites an archived source is refused. The author takes the citation out, or undoes the archive.

### Passages (M52)

A passage is a Quran verse (or run of verses) or a hadith, tied to the events it was revealed or said in. It is not an entity: no lifespan, names, honorific, roles, or lane, and the timing engine does not read it. It takes its time from the events it links to.

```sql
create table quran_surahs (      -- seeded: 114 rows, names and counts only (Tanzil quran-data), no verse text
  number     smallint primary key check (number between 1 and 114),
  name_ar    text not null check (btrim(name_ar) <> ''),
  name_en    text not null check (btrim(name_en) <> ''),
  ayah_count smallint not null check (ayah_count >= 1),
  revelation text not null check (revelation in ('meccan','medinan'))
);
create table hadith_collections ( -- seeded: the six books, Muwatta, Musnad Ahmad; the author may add rows
  key        text primary key check (key ~ '^[a-z]+(-[a-z]+)*$'),
  name_en    text not null check (btrim(name_en) <> ''),   -- also how a reference reads: "Bukhari 3041"
  name_ar    text check (name_ar is null or btrim(name_ar) <> ''),
  created_at timestamptz not null default now()
);

create table passages (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind        text not null check (kind in ('quran','hadith')),
  readiness   text not null default 'draft' check (readiness in ('ready','draft')),
  created_at  timestamptz not null default now(),
  current_revision integer check (current_revision >= 1),   -- the highest revision of its versions; null until the first is inserted (M75)
  archived_at timestamptz,
  unique (id, kind)
);
create table passage_versions (
  passage_id      uuid    not null,
  revision        integer not null check (revision >= 1),
  kind            text    not null,
  surah           smallint references quran_surahs (number),
  first_ayah      smallint check (first_ayah >= 1),
  last_ayah       smallint check (last_ayah >= 1),
  collection_key  text    references hadith_collections (key),
  hadith_number   integer check (hadith_number >= 1),
  arabic          text    not null check (btrim(arabic) <> ''),
  transliteration text    check (transliteration is null or btrim(transliteration) <> ''),
  translation     text    not null check (btrim(translation) <> ''),   -- the author's own
  source_id       uuid    references sources (id),
  /* rt(note) */
  era_key         text    check (era_key in ('meccan-phase','medinan-phase')),
  created_at      timestamptz not null default now(),
  primary key (passage_id, revision),
  foreign key (passage_id, kind) references passages (id, kind),
  constraint passage_versions_reference_by_kind check (
       (kind = 'quran'  and surah is not null and first_ayah is not null and last_ayah is not null
          and last_ayah >= first_ayah and collection_key is null and hadith_number is null)
    or (kind = 'hadith' and collection_key is not null and hadith_number is not null
          and surah is null and first_ayah is null and last_ayah is null and transliteration is null))
);
create table passage_links (
  passage_id       uuid    not null,
  passage_revision integer not null check (passage_revision >= 1),
  event_id         uuid    not null references events (id),
  relation         text    not null check (relation in ('revealed_during','said_during','about')),
  note             text    check (note is null or (note = btrim(note) and note <> '' and char_length(note) <= 500)),
  created_at       timestamptz not null default now(),
  primary key (passage_id, passage_revision, event_id, relation),
  foreign key (passage_id, passage_revision) references passage_versions (passage_id, revision)
);
create index passage_links_event on passage_links (event_id);
```

- **Where a passage sits.** It has event links (`passage_links`), an `era_key`, or neither (then it is unplaced); never links and an era. The links are a child table copied forward per revision, so the database cannot see both at once: the edit service and the model schema check it.
- **The reference is checked twice.** `passage_versions_reference_by_kind` checks the columns that belong to each kind, the composite foreign key `(passage_id, kind)` ties a version to its passage's kind (immutable, like an entity's type), and the trigger `passage_versions_ayah_range` (function `tw_check_passage_ayah_range`, security definer, revoked from every role) refuses a last ayah past the surah's `ayah_count`. A `check` cannot read another table, hence the trigger.
- **Links have a real foreign key** to their version (the target is one table), unlike `source_links`.
- **Triggers and access.** `passage_versions` and `passage_links` are append-only (update, delete, truncate); `passages` rejects a change to `kind` and `created_at`; the first-revision check applies as for the other identities. `quran_surahs` never changes. `hadith_collections` is never deleted and its key never changes, but the author may add and rename rows. RLS: the author owns the three passage tables, reads the surahs, and reads, adds, and renames collections; anonymous has nothing (ADR 0004).
- **Readiness.** A passage is `draft` or `ready` like a reading path (see Readiness above), set with `set_readiness` and logged in `readiness_changes`. A new passage is a draft. A release holds the passages that are `ready` and not archived (M53), each pinned in `release_items` with `item_type = 'passage'` at its current revision, with the links of that revision; an unready or archived passage is left out. Its search document has `target_type = 'passage'`. The public reads of the pinned passages are `tw_released_passages`, `tw_released_passage_links` and `tw_released_surah_counts` (service role only, `security invoker`, `stable`, no note), since the pin has no foreign key to the version tables; the note is read by pinned revision.
- `tw_apply_workspace_edit` may insert into the three passage tables and set `passages.readiness` and `passages.archived_at`.

### Reading paths

```sql
create table reading_paths (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  readiness   text not null default 'draft' check (readiness in ('ready','draft')),
  created_at  timestamptz not null default now(),
  current_revision integer check (current_revision >= 1),   -- the highest revision of its versions; null until the first is inserted (M75)
  archived_at timestamptz
);
create table reading_path_versions (
  path_id               uuid    not null references reading_paths (id),
  revision              integer not null check (revision >= 1),
  title                 text    not null check (btrim(title) <> ''),
  summary               text,
  perspective_entity_id uuid    references entities (id),
  created_at            timestamptz not null default now(),
  primary key (path_id, revision)
);
create table reading_path_items (
  path_id               uuid    not null,
  revision              integer not null,
  item_id               uuid    not null,          -- stable across revisions and reordering
  position              integer not null check (position >= 0),
  event_id              uuid    not null references events (id),
  endpoint              text    check (endpoint in ('start','end')),   -- null: the whole event
  /* rt(narrative) */
  perspective_entity_id uuid    references entities (id),              -- overrides the path's
  primary key (path_id, revision, item_id),
  unique (path_id, revision, position),
  foreign key (path_id, revision) references reading_path_versions (path_id, revision)
);
```

The path's order is editorial and adds no timing (plan §2.7). Reader progress refers to a path by id and to a step by `item_id`, so reordering never breaks it.

### Featured comparisons

Plan §2.7 says the author may publish featured comparisons, and M35's home page shows them as "featured weaves". A comparison is a reader's selection of entities, display mode, zoom window, and display calendars (plan §2.7, §9.6). A featured one is the same selection, curated by the author, so it is versioned and pinned in releases like other content.

```sql
create table featured_comparisons (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  readiness   text not null default 'draft' check (readiness in ('ready','draft')),
  created_at  timestamptz not null default now(),
  current_revision integer check (current_revision >= 1),   -- the highest revision of its versions; null until the first is inserted (M75)
  archived_at timestamptz
);
create table featured_comparison_versions (
  featured_comparison_id uuid    not null references featured_comparisons (id),
  revision               integer not null check (revision >= 1),
  title                  text    not null check (btrim(title) <> ''),
  summary                text,
  entity_ids             uuid[]  not null check (cardinality(entity_ids) >= 1),   -- in lane order
  mode                   text    not null default 'lanes' check (mode in ('lanes','merged')),
  view_window            numrange check (view_window is null
                           or (not isempty(view_window) and tw_numrange_finite(view_window))),  -- null: let the app choose
  display_calendars      text[]  not null default '{hijri,ce}',
  created_at             timestamptz not null default now(),
  primary key (featured_comparison_id, revision)
);
```

- `entity_ids` is an array because the list is short, ordered, and read as a whole. It cannot carry foreign keys, so the release validator (M21) checks that every entity is in the release, as it does for rich-text references. The same applies to its readiness: a ready featured comparison naming a draft entity blocks publishing.
- `view_window` is a bound object in the form of ADR 0003, and null means "no stored window". The reading line and the open event are not stored: a featured weave opens at its start.
- It is pinned in `release_items` with `item_type = 'featured_comparison'`. The author edits it with the reading-path editor (M31), and M35 reads it.

### Revision log and working copies

```sql
create table workspace_edits (
  id                 uuid primary key default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  summary            text not null,
  changed_records    jsonb not null default '[]' check (jsonb_typeof(changed_records) = 'array'),
  readiness_changes  jsonb not null default '[]' check (jsonb_typeof(readiness_changes) = 'array'),
  undoes_edit_id     uuid unique references workspace_edits (id)
);

create table rich_text_working_copies (
  target_type    text    not null check (target_type in
                   ('entity','event','participation','reading_path_item','passage')),
  target_id      uuid    not null,
  field          text    not null check (field in ('body','narrative','about','note')),
  doc            jsonb   not null check (jsonb_typeof(doc) = 'object'),
  schema_version smallint not null,
  base_revision  integer check (base_revision >= 1),   -- null for a brand-new record
  updated_at     timestamptz not null default now(),
  primary key (target_type, target_id, field)
);
```

- Every edit is written by one function call, `tw_apply_workspace_edit(p_edit jsonb)` (M20, security invoker, `authenticated` only). It takes the log row and the ordered rows the service planned, writes them in one transaction, and returns the log row's id. It can insert only into the authored-content, version, and attachment tables and update only the readiness, archive, and redirect columns of identity rows, so it cannot reach releases, results, or site state. This is how an identity row, its revision 1, and an entity's lifespan event are written in one transaction.
- `changed_records` lists each record touched as `{type, id, revision, change}`, with `change` one of `created`, `revised`, `archived`, `unarchived`, or `restored`, and each record at most once per edit. An `archived` entry that set a redirect (a duplicate) also carries `redirectTo`, the entity or event readers are sent to; undoing the archive copies it onto the `unarchived` entry, so undoing that undo archives the record again with the same redirect. The derived columns of a version (`body_refs`, `name_search`, `title_search`, a participation's `narrative_text`, ...) are computed by the service with the shared editor functions (`deriveRichText`, `normalizeSearchText`), never copied from the client. `readiness_changes` lists `{type, id, from, to}`. Together with the version tables it is the full history, and undo is a new edit that writes new revisions (`undoes_edit_id` says which edit it reverses, and the unique constraint stops a second undo of the same edit). `workspace_edits` is append-only.
- A working copy is the editor's autosave (plan §7.9). It is overwritten in place, deleted when a version is written, and never read by releases.
- **Discarding changes (M83)** is the workspace operation `revert_to_release {type, id}` (an entity, event, passage, reading path or featured comparison). It reads the live release's `release_items` for the item and the parts it owns (a person's lifespan event and its rules, an event's participations and rules), and writes new `restored` revisions that copy the pinned ones, archiving a part made since and unarchiving one removed since, and sets readiness back to `ready`. It writes nothing in the release and never changes another item; Undo of the edit puts the discarded changes back. It needs no table or function of its own.

### Deleting an entity for good

Archiving is how an entity is retired, and a permanent delete builds on it: only an archived entity can be deleted (`tw_delete_entity(p_entity_id)`, security definer, `authenticated` only, and only while `is_author()`). Archiving has already refused while anything live depended on the entity, so the delete adds only two checks: it is refused while a kept release holds the entity or its lifespan event (`release_items`, which has no foreign key; release snapshots never change, so it can be deleted once the M48 cleanup has pruned the older releases), and the foreign keys refuse it while another item's history still refers to it (an archived duplicate that redirects here, an earlier revision of a reading path, rule, or passage). It cannot be undone and is not written to `workspace_edits`, which is kept as it is: an older edit that touched a deleted record can no longer be undone (`not_found`). The function sets the transaction-local setting `tw.deleting_entity` to `on`, which is the one thing that lets `tw_reject_modification()` pass a `DELETE` on an append-only table.

It deletes, in one transaction: the entity and its versions; the lifespan event, its versions, and their `event_assets` rows (the asset files stay for the cleanup script); the archived participations of the entity and in its lifespan, and the archived rules that name the lifespan, with their versions; the `source_links` and `rich_text_working_copies` of all of those; and the component results (cached engine results) that hold the lifespan.

### Timing rules

```sql
create table timing_rules (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  current_revision integer check (current_revision >= 1),   -- the highest revision of its versions; null until the first is inserted (M75)
  archived_at timestamptz
);

create table timing_rule_versions (
  rule_id                      uuid     not null references timing_rules (id),
  revision                     integer  not null check (revision >= 1),
  kind                         text     not null check (kind in
      ('occurrence_window','endpoint_window','endpoint_order','elapsed_gap','duration',
       'equality','containment','age','elapsed_calendar_years')),
  definition_schema_version    smallint not null check (definition_schema_version >= 1),
  event_a_id                   uuid     not null references events (id),
  event_a_endpoint             text     check (event_a_endpoint in ('start','end')),
  event_b_id                   uuid     references events (id),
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
  constraint timing_rule_versions_endpoints_by_kind check (
         (kind in ('occurrence_window','duration')
            and event_a_endpoint is null and event_b_id is null and event_b_endpoint is null)
      or (kind = 'endpoint_window'
            and event_a_endpoint is not null and event_b_id is null and event_b_endpoint is null)
      or (kind = 'containment'
            and event_a_endpoint is null and event_b_id is not null and event_b_endpoint is null)
      or (kind not in ('occurrence_window','duration','endpoint_window','containment')
            and event_a_endpoint is not null and event_b_id is not null and event_b_endpoint is not null)),
  check ((kind in ('age','elapsed_calendar_years')) = (year_count_form is not null)),
  check (kind not in ('age','elapsed_calendar_years') or source_calendar is not null),
  check ((normalization_state = 'normalized') = (normalization_policy_version is not null))
);
create index timing_rule_versions_event_a on timing_rule_versions (event_a_id);
create index timing_rule_versions_event_b on timing_rule_versions (event_b_id) where event_b_id is not null;
```

- Containment is whole event in whole event (plan §5.8: `Y.start <= X.start and X.end <= Y.end`), so it has `event_b_id` and no endpoints. M6 first required endpoints for it; M20's migration replaced that check with the named one above.
- A rule's *identity* never changes. Replacing a date or relation writes a new revision of the same rule, and the highest revision is the one active version (plan §7.1). Removing a rule sets `archived_at`.
- The two endpoint indexes serve dependency discovery in both directions (plan §6.7). Both join the identity table to keep only active revisions.
- Role-implied rules, momentary equality, duration positivity, and envelopes are not rows. The compiler generates them as named built-in rules (plan §8.2).
- `definition` holds the validated payload for the kind, including the author's original date components and, when available, the normalized bounds as decimal strings (ADR 0003). Normalization state `pending` means the date is saved as text and is inactive. `source_calendar` is required for age and elapsed-year rules, because a missing calendar is a validation error (plan §5.9). `year_count_form` is `age` or `era` and is required for exactly those two kinds.
- Per-rule sources, "Cited for the date", use `source_links` with `target_type = 'timing_rule'`.
- Whether an endpoint's own description is kept: plan §2.2 says lifespan endpoints carry "their own description and sources". They are carried by the lifespan event's summary, body, and sources and by the sources on the rules that target the endpoint. There is no separate endpoint-description column.

### Attachments

```sql
create table assets (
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

create table event_assets (
  event_id       uuid    not null,
  revision       integer not null,
  asset_id       uuid    not null references assets (id),
  caption        text,
  classification text    check (classification in
                   ('map','place','manuscript','calligraphy','object','photograph_of_person')),
  ordering       integer not null default 0,
  primary key (event_id, revision, asset_id),
  foreign key (event_id, revision) references event_versions (event_id, revision)
);
create index event_assets_asset on event_assets (asset_id);
```

- An asset is updated only while it is not yet verified: an upload moves from `tmp/{id}` to `assets/{id}` and gets its hash when `status` becomes `verified`. After that the row is immutable (trigger), and the file is never replaced. A trigger refuses an `event_assets` row whose asset is not `verified`.
- Caption and classification may be empty when saved. The publish step requires them, and checks the imagery policy (plan §13.1, M46). Images inside rich text carry their own caption and classification in the document, and their asset ids appear in `f_refs.assets`.
- The bucket and its prefixes are in [Storage categories](#storage-categories). Object keys come from ids, never from filenames.

### Releases and results

```sql
create table releases (
  id                  uuid primary key default gen_random_uuid(),
  number              integer unique check (number >= 1),
  parent_release_id   uuid references releases (id) on delete set null,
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
create unique index releases_one_published_child
  on releases (parent_release_id) where parent_release_id is not null and published_at is not null;

create table release_items (
  release_id uuid    not null references releases (id) on delete cascade,
  item_type  text    not null check (item_type in
               ('entity','event','participation','timing_rule','source','place','reading_path',
                'featured_comparison','passage')),
  item_id    uuid    not null,
  revision   integer not null check (revision >= 1),
  primary key (release_id, item_type, item_id)
);

create table site_state (
  singleton          boolean primary key default true check (singleton),
  current_release_id uuid references releases (id),            -- restrict: the live release cannot be pruned
  updated_at         timestamptz not null default now()
);
insert into site_state (singleton) values (true);              -- in the migration
```

- A **candidate** release is written by the builder (M21) with `number` and `published_at` null. It is unreachable: readers see a release only through `site_state` or a number, and public queries filter `published_at is not null`. M22's SQL function `advance_site_state(p_release_id, p_operation_id, p_report)` (security definer, author only) locks the `site_state` row, checks that `current_release_id` equals the candidate's parent, sets `number` (one more than the highest), sets `published_at`, moves the pointer, and finishes the publish operation as `succeeded` with its report, all in one transaction. When the pointer no longer equals the parent it writes nothing and returns `{advanced: false, current_release_id}`; the caller then finishes the operation as failed with `stale_parent`. A trigger lets only that transition (and the `set null` on pruning, below) change a release row.
- `parent_release_id` is `on delete set null`, so pruning an old release (M48a) leaves its children intact. The partial unique index is a backstop: two published releases never share a parent. Failed candidates may share one.
- **Pruning** (M48a) is the function `tw_prune_release(p_release_id uuid) returns jsonb`, callable by the service role only and run by the cleanup script (`npm run cleanup -- --prune-releases`, by hand; ADR 0001, "Release retention"). It deletes the release, which takes its `release_items`, `release_components` and `release_search_documents` with it, and returns how many of each (and how many operations lost their link). It refuses the release `site_state` points at, and a release that does not exist. It deliberately leaves component results and their graphs in Storage: a result is shared by every release whose group has the same inputs, and the next publish with those inputs reuses it, so deleting one would only make that publish solve it again (follow-up FU-162 covers the ones nothing will ever reuse). Version rows are never pruned, so a pruned release can still be rebuilt from what remains.
- `release_items` pins exactly one revision of every included entity, event, participation, rule, source, place, reading path, featured comparison, and passage (M53), and `(release_id, item_type, item_id)` is its primary key, the index §6.7 asks for. It has no foreign key to the item tables (the item is one of nine tables). The release validator checks every pin. Roles are not pinned (see [Custom roles](#custom-roles-and-the-conventions-version)). Attachments and links are pinned through the event revision they were copied into.
- The public id of a release in URLs is its `number`, so public routes are `/r/{number}/…` (for example `/r/42/events/{id}`), and a shared link that pins an edition carries the same number (plan §9.1, §9.6).

```sql
-- tw_numrange_finite is created by M5 (featured comparisons use it); shown here with its main use
create function tw_numrange_finite(r numrange) returns boolean
language sql immutable as $$
  select r is null or isempty(r) or (
        (lower(r) is null or lower(r) not in ('NaN'::numeric,'Infinity','-Infinity'))
    and (upper(r) is null or upper(r) not in ('NaN'::numeric,'Infinity','-Infinity')));
$$;

create function tw_bound_kind(r numrange) returns text
language sql immutable as $$
  select case
    when lower_inf(r) and upper_inf(r) then 'unbounded'
    when upper_inf(r) then 'lower_only'
    when lower_inf(r) then 'upper_only'
    when lower(r) = upper(r) and lower_inc(r) and upper_inc(r) then 'exact'
    else 'bounded' end;
$$;

create table component_results (
  id                  uuid primary key default gen_random_uuid(),
  input_hash          text    not null,
  normalizer_version  text    not null,
  compiler_version    text    not null,
  solver_version      text    not null,
  point_count         integer not null check (point_count >= 0),
  edge_count          integer not null check (edge_count >= 0),
  graph_artifact_key  text    not null unique,          -- object under graphs/, see Storage categories
  created_at          timestamptz not null default now(),
  unique (input_hash, normalizer_version, compiler_version, solver_version)
);

create table resolved_events (
  component_result_id uuid not null references component_results (id) on delete cascade,
  event_id            uuid not null references events (id),
  start_window        numrange not null,
  end_window          numrange not null,
  start_bound_kind    text not null check (start_bound_kind in ('exact','bounded','lower_only','upper_only','unbounded')),
  end_bound_kind      text not null check (end_bound_kind   in ('exact','bounded','lower_only','upper_only','unbounded')),
  possible_extent     numrange not null,
  definite_core       numrange not null,
  primary key (component_result_id, event_id),
  check (not isempty(start_window) and not isempty(end_window) and not isempty(possible_extent)),
  check (tw_numrange_finite(start_window) and tw_numrange_finite(end_window)
     and tw_numrange_finite(possible_extent) and tw_numrange_finite(definite_core)),
  check (start_bound_kind = tw_bound_kind(start_window) and end_bound_kind = tw_bound_kind(end_window))
);
create index resolved_possible_extent_gist on resolved_events using gist (possible_extent);
create index resolved_start_window_gist    on resolved_events using gist (start_window);
create index resolved_event_lookup         on resolved_events (event_id, component_result_id);

create table release_components (
  release_id          uuid not null references releases (id) on delete cascade,
  component_result_id uuid not null references component_results (id),
  primary key (release_id, component_result_id)
);
create index release_components_result on release_components (component_result_id);

create table bound_explanations (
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
    references resolved_events (component_result_id, event_id) on delete cascade
);
```

- These are the §6.5 tables with the §6.7 indexes: GiST on `possible_extent` and on `start_window`, the lookup index, and release items by `(release_id, item_type, item_id)`. The viewport query (plan §6.8) must keep its `not (start unbounded and end unbounded)` filter. A fully unbounded window never matches a date search, and unplaced events are fetched separately.
- `definite_core` may be empty and the other three ranges may not. `start_bound_kind` and `end_bound_kind` must agree with their windows.
- Results are immutable once written (trigger on update). A result can be deleted only when no release uses it (the foreign key from `release_components`).
- Contradictions never reach a release (invariant 7), so there is no conflict-explanation table. A blocked publish keeps its conflict chain in `operations.report`, and live checking keeps it in the author's browser. Explanations store only rule-version references and witnesses, never text (plan §8.6).
- The publish validator guarantees exactly one component result for every included event, with no missing or overlapping membership. Foreign keys cannot say that (plan §6.5), so M21 checks it, and the M6 hand checks include a query that finds violations.
- `release_components` is not listed in §6.4 but is in §6.5.
- A result is written by one call to `tw_write_component_result(jsonb)` (M21): the result, its resolved events and its explanations land in one transaction, so a crash can never leave a result with no events for a later build to reuse. When a result for the same inputs and versions already exists (two builds at once), the call writes nothing and returns that result. The builder links results to a release afterwards with `linkComponents`, last, because linking freezes a result's children.

```sql
create table operations (
  id                uuid primary key default gen_random_uuid(),
  kind              text not null check (kind in ('publish')),
  status            text not null default 'running' check (status in ('running','succeeded','blocked','failed')),
  parent_release_id uuid references releases (id) on delete set null,
  release_id        uuid references releases (id) on delete set null,
  notes             text,
  failure_reason    text check (failure_reason in
                      ('contradiction','validation','resource_limit','processing_error','stale_parent')),
  report            jsonb not null default '{}' check (jsonb_typeof(report) = 'object'),
  started_at        timestamptz not null default now(),
  finished_at       timestamptz,
  check ((status = 'running') = (finished_at is null)),
  check ((status in ('blocked','failed')) = (failure_reason is not null))
  -- a succeeded operation names its release: enforced by the guard trigger (M48a), not a check
);

create table release_search_documents (
  release_id  uuid not null references releases (id) on delete cascade,
  target_type text not null check (target_type in ('entity','event','place','reading_path','passage')),
  target_id   uuid not null,
  label       text not null,                  -- what a result shows
  name_search text not null,                  -- normalized names, aliases, titles
  body_search text not null default '',       -- normalized text, mention aliases included
  primary key (release_id, target_type, target_id)
);
create index release_search_name_trgm on release_search_documents using gin (name_search gin_trgm_ops);
create index release_search_body_trgm on release_search_documents using gin (body_search gin_trgm_ops);
```

- `operations` records the status of a publish that runs inside the request (plan §7.6). `blocked` means the author's data stops the release (reason `contradiction` or `validation`), and `failed` means the system did (`resource_limit`, `processing_error`, or `stale_parent`), so a crash never looks like a historical contradiction. The row is updated only by the request that created it, while `running`, and is immutable afterwards. A succeeded operation must name its release when it is written or finishes. That rule is in the operation's guard trigger (`tw_guard_operation`) and not a check constraint, because pruning an old release (M48a) sets `release_id` and `parent_release_id` to null, and a check would then refuse the prune: the operation stays, with its report, and no longer names the release. Nothing claims or polls these rows, so it is a log, not a queue. `report` holds the contradiction chains or validation messages shown to the author.
- `release_search_documents` is the publish-time rebuild of the search copies (plan §7.10), so a renamed entity is found under its new name and a mention contributes its aliases. The release builder (M21) writes it with the rest of the candidate. M43 reads it. Excerpts and highlights are made from the text of the search document itself, not from the version rows, which hold no plain-text copy. M43 may add a `tsvector` column without changing the structure.

### Reader tables (designed now, built in P2)

**Not created in MVP 1.** MVP 1 keeps reader progress in a cookie that uses the same versioned schema. P2 creates these tables and may refine them. Its screens are designed first.

```sql
create table readers (
  id           uuid primary key default gen_random_uuid(),
  auth_subject uuid not null unique references auth.users (id) on delete cascade,
  display_name text,
  created_at   timestamptz not null default now(),
  deleted_at   timestamptz
);
create table reader_progress (
  reader_id       uuid not null references readers (id) on delete cascade,
  scope_type      text not null check (scope_type in ('path','entity')),
  scope_id        uuid not null,
  target_event_id uuid not null,
  target_endpoint text check (target_endpoint in ('start','end')),
  position        integer not null check (position >= 0),
  release_id      uuid references releases (id) on delete set null,
  updated_at      timestamptz not null default now(),
  primary key (reader_id, scope_type, scope_id)
);
create table reader_last_seen (
  reader_id  uuid primary key references readers (id) on delete cascade,
  url_state  text not null check (char_length(url_state) <= 4096),
  release_id uuid references releases (id) on delete set null,
  updated_at timestamptz not null default now()
);
create table reader_bookmarks (
  reader_id   uuid not null references readers (id) on delete cascade,
  target_type text not null check (target_type in ('event','entity','reading_path')),
  target_id   uuid not null,
  note        text,
  created_at  timestamptz not null default now(),
  primary key (reader_id, target_type, target_id)
);
create table reader_saved_comparisons (
  id         uuid primary key default gen_random_uuid(),
  reader_id  uuid not null references readers (id) on delete cascade,
  name       text not null check (btrim(name) <> ''),
  url_state  text not null check (char_length(url_state) <= 4096),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reader_saved_comparisons_reader on reader_saved_comparisons (reader_id);
```

Deleting an account deletes the `readers` row, and the cascade removes every reader row (plan §12.4). Reader tables have **no foreign keys into authored tables**, because ids in them must survive archiving and redirects (invariant 13), and reader data must never be able to block or alter authored content. Their `release_id` is informational ("what changed since you were here") and becomes null if the release is pruned. The engine, the release builder, and publishing never read these tables. P2 chooses their row-level policies, and until then they deny everyone ([ADR 0004](0004-access-model.md)).

### Exports (P1, deferred)

**Not created in MVP 1 or any milestone before P1.** The README defers exports to P1 and the share dialog's data download stays hidden until then. P1 creates this table and decides how exports are generated.

```sql
create table exports (
  id                    uuid primary key default gen_random_uuid(),
  release_id            uuid not null references releases (id) on delete cascade,
  format                text not null check (format in ('json','csv')),
  export_schema_version smallint not null,
  status                text not null check (status in ('pending','ready','failed')),
  storage_key           text unique,                 -- under exports/
  created_at            timestamptz not null default now(),
  expires_at            timestamptz
);
```

There is no outbox, queue, job, or schedule table anywhere in MVP 1 (rule 8 in [`AGENTS.md`](../../AGENTS.md)). `operations` is a status log, as above.

### Custom roles and the conventions version

**Decision: author-added roles are stored in the `roles` table.** The table is seeded with 29 starter roles (the 27 in plan §11.5, which has `central-figure` since M51, plus `subject` and `resident`, which §2.3 uses; M51 added `central-figure` to a database that already had the other 28 with its own migration), and an author-added role is one more row with `is_builtin = false`. A participation refers to its role by foreign key (`participations.role_key`), so a role cannot be misspelled, cannot lose its timing property, and cannot be deleted while in use.

**Where the definitions live.**

- `src/shared/conventions` (M12) holds the **starter** roles as code: key, labels, and timing property. It is the source of truth for the built-ins, and it exports the validator that rejects a role without a property (also used by the author API when a custom role is added).
- The `roles` table holds the starter rows **and** the author's rows. The compiler gets its map from role key to timing property from this table, so a custom role works with no code change.
- The seed is plain `insert ... on conflict do nothing` SQL in the M5 migration, written to match the table below. When M12 lands, its unit test reads the migration files and fails if the built-in rows differ from the code (key set, label, or timing property). A starter role added later is a new migration plus a conventions change, and the same test covers it. This is a unit test in Vitest and needs no database.

| Property | Starter role keys |
|---|---|
| `exists_during` (20) | `leader`, `commander`, `combatant`, `participant`, `companion`, `witness`, `emigrant`, `host`, `stayed-behind`, `negotiator`, `signatory`, `caliph`, `governor`, `commander-of-a-front`, `polity`, `victor`, `defeated`, `subject`, `resident`, `central-figure` |
| `ends_in_event` (4) | `martyred`, `killed`, `died`, `fell` |
| `begins_in_event` (2) | `born`, `founded` |
| `after_end` (2) | `buried`, `commemorated` |
| `none` (1) | `mentioned` |

**What may change.** A role's `key`, `timing_property`, and `is_builtin` are immutable. Changing what a role implies would change solved results, so the answer to "this role should imply something else" is a new role key. Labels and `label_ar` are display text. An author may edit labels on custom roles, and a built-in label changes only by migration. Labels are not pinned into a release.

**Why this does not weaken release immutability.** The component input hash covers each participation's role key and enabled flag (plan §6.3), and a key always means the same timing property, so the hash fully determines the implied rules. Only display labels can drift.

**The conventions version.** `src/shared/conventions` exports `CONVENTIONS_VERSION`, and every release records it in `releases.conventions_version`. Bump it whenever the module's behaviour changes: the starter role list or a label, the name schema or its validator, honorific keys or display forms, the avatar keys of each kind (M82), the imagery policy, the default display calendars, or the page looks. It does not cover the author's records, including custom roles, which are data in the database and are pinned to a release through participations. A role's timing property can never change, so the version does not enter the component input hash, and a conventions bump never re-solves anything by itself. The version tells a reader of an old release which conventions built it, and tells the renderer which honorific forms and name layout to use for that release.

**Authorization.** Only the author can insert into `roles`, and only a row with `is_builtin = false` (a policy check). Built-in rows come from migrations.

### Storage categories

Plan §6.1 lists every kind of artifact. Each maps to exactly one place below. There is one private Storage bucket, `attachments` (M3). Everything in it is served only by the server, through release-pinned routes, with the service-role key ([ADR 0004](0004-access-model.md)). Object keys are built from ids and hashes, never from filenames.

| §6.1 artifact | Where it lives | Created by |
|---|---|---|
| Entity identity | table `entities` | M5 |
| Entity content version | table `entity_versions` | M5 |
| Event identity and version | tables `events`, `event_versions` | M5 |
| Participation version | tables `participations`, `participation_versions` | M5 |
| Timing rule version | tables `timing_rules`, `timing_rule_versions` | M6 |
| Source, place | tables `sources`, `source_versions`, `source_links`, `places`, `place_versions` | M5 |
| Passage (Quran verse, hadith) | tables `passages`, `passage_versions`, `passage_links`, with the reference tables `quran_surahs` and `hadith_collections` | M52 |
| Reading path | tables `reading_paths`, `reading_path_versions`, `reading_path_items` | M5 |
| Featured comparison (plan §2.7, not a §6.1 row) | tables `featured_comparisons`, `featured_comparison_versions` | M5 |
| Workspace revision log | table `workspace_edits` | M5 |
| Release manifest | tables `releases`, `release_items` | M6 |
| Current release pointer | table `site_state` | M6 |
| Compiled point graph and potentials | object prefix `graphs/{input_hash}/{normalizer}-{compiler}-{solver}.json` in `attachments` (the versions are in the key because the hash alone does not cover them), referenced by `component_results.graph_artifact_key` | M6 (column), written by M21 |
| Component result | tables `component_results`, `resolved_events`, `release_components` | M6 |
| Bound and conflict explanation | table `bound_explanations` (small payloads in `chain`, larger ones under object prefix `explanations/{id}`). Conflict chains are not kept in releases (none exist). A blocked publish keeps them in `operations.report`, and live checking keeps them in browser memory. | M6 |
| Example arrangement | Not stored in MVP 1. It is computed on request and cached by the release-keyed cache. If M47 builds the mode and needs an object, it uses the reserved prefix `arrangements/` and may delete it at will. Never authoritative. | M47, if at all |
| Screen coordinates | browser memory | not stored |
| Attachments | table `assets` and `event_assets`, with bytes under `assets/{asset_id}` (verified) and `tmp/{asset_id}` (unverified upload). **A verified file that nothing refers to is never pruned in MVP 1** (decided in M48a): `tw_guard_asset` keeps a verified row immutable and undeletable, and the cleanup script removes only unverified uploads (`tmp/`). An image dropped from a text is a few kilobytes to megabytes, a release may pin the revision that used it, and refusing every delete of a verified file is the property that stops a bug or a typo from losing an original. Revisit it only if storage cost shows (the free plan's Storage is far above an author's use). There is no thumbnail pipeline (decided in M46): the original is served from `assets/{asset_id}` with a long immutable cache, because a file is immutable once verified and its release-pinned URL names it. Image widths (`srcset`) are a follow-up that may add derived sizes under a separate prefix; they would never replace or sit in place of originals, and would not use a paid platform feature without the author's approval. A drawing is an SVG the server builds from the stroke model (the strokes travel inside the file so it can be edited again), never an accepted upload, and is served with a `Content-Security-Policy: sandbox` header. | M6 (tables), M3 (bucket) |
| Exports | table `exports` and object prefix `exports/{id}` | P1 |
| Reader state (MVP 1) | a first-party cookie, versioned with the MVP 2 schema (M35) | M35 |
| Reader state (MVP 2) | tables `readers`, `reader_progress`, `reader_last_seen`, `reader_bookmarks`, `reader_saved_comparisons` | P2 |

Rich-text working copies (autosave) are the table `rich_text_working_copies`, and the search copies rebuilt at publish are `release_search_documents`. Neither is in §6.1.

### Which milestone creates each table

M3 creates no tables. It creates the extensions, the bucket, and the auth settings. Each milestone below also creates the triggers, helper functions, and row-level-security policies for its tables.

| Milestone | Tables and functions |
|---|---|
| **M5** | `authors`, `roles` (with the starter rows), `entities`, `entity_versions`, `events`, `event_versions`, `participations`, `participation_versions`, `places`, `place_versions`, `sources`, `source_versions`, `source_links`, `reading_paths`, `reading_path_versions`, `reading_path_items`, `featured_comparisons`, `featured_comparison_versions`, `workspace_edits`, `rich_text_working_copies`. Functions: `is_author()`, `tw_numrange_finite()` (used by M5 and M6), `tw_reject_modification()` and the append-only triggers, the deferred lifespan and first-revision checks. |
| **M6** | `timing_rules`, `timing_rule_versions`, `assets`, `event_assets`, `releases`, `release_items`, `site_state` (with its one row), `component_results`, `resolved_events`, `release_components`, `bound_explanations`, `operations`, `release_search_documents`. Functions: `tw_bound_kind()` and the release and result immutability triggers. |
| **M22** | The SQL function `advance_site_state(p_release_id uuid, p_operation_id uuid, p_report jsonb) returns jsonb`. No tables. |
| **M48a** | The SQL function `tw_prune_release(p_release_id uuid) returns jsonb`, and `tw_guard_operation` now also enforces "a succeeded operation names its release" (the check `operations_check2` is dropped). No tables. |
| **M50** | `source_links.locator` (with `source_links_locator_text`), `source_versions.asset_id` (with `source_versions_asset` and the trigger `source_versions_asset_verified`). No tables. |
| **M52** | `quran_surahs` and `hadith_collections` (both seeded), `passages`, `passage_versions`, `passage_links`. Functions: `tw_check_passage_ayah_range()`; `tw_apply_workspace_edit` extended to the new tables. |
| **M53** | `release_items.item_type` and `release_search_documents.target_type` accept `passage`. Functions: `tw_released_passages(...)`, `tw_released_passage_links(...)`, `tw_released_surah_counts(...)`, all executable by the service role only. |
| **P1** | `exports` |
| **P2** | `readers`, `reader_progress`, `reader_last_seen`, `reader_bookmarks`, `reader_saved_comparisons` |

M7 creates no tables. It generates the TypeScript types for what M5 and M6 built.

### Indexes

Every index in plan §6.7, and where it is:

| §6.7 | Index |
|---|---|
| Participations by `entity_id` and by `(event_id, editorial_order, entity_id)` | `participations_entity`, `participation_versions_entity`, and `participation_versions_event_order` (with `participation_id` last) |
| Release items by `(release_id, item_type, item_id)` | the primary key of `release_items` |
| Rule references in both endpoint directions | `timing_rule_versions_event_a` and `_event_b` |
| Range indexes for calendar candidates | `resolved_possible_extent_gist` and `resolved_start_window_gist` |
| Interval and unplaced queries kept separate | The viewport query filter, and `resolved_event_lookup` for unplaced lookups by event |
| Deduplicate event ids before pagination | A query rule for M32, not an index |
| Slugs and name aliases, diacritic-insensitive | `slug` unique indexes, `entity_versions_name_search_trgm`, `event_versions_title_search_trgm`, and the two `release_search_*` indexes. The trigram indexes use `pg_trgm`, from M5 on. Normalization happens in the application (M26b), so no `unaccent` extension is needed, and GiST on `numrange` is built in, so `btree_gist` is not needed either. |

Partial and unique indexes that enforce rules: `participations_one_current`, `authors_single_row`, `releases_one_published_child`, and the unique constraints on slugs, `roles.key`, `assets.storage_key`, and `component_results` (inputs).

### No guessed or display dates

Acceptance criterion: no column stores a guessed or display date. This is true by construction, and this is the audit:

- **Instants.** Every `timestamptz` column is an audit instant: `created_at`, `archived_at`, `published_at`, `started_at`, `finished_at`, `updated_at`, `expires_at`, `deleted_at`. None says when anything happened in history.
- **Points and windows.** The only values on the history axis are the `numrange` columns of `resolved_events` (written by the engine from the author's rules) and the decimal strings inside `timing_rule_versions.definition`. Both are exact. An unknown date is the absence of a bound (`null` on an unbounded side, ADR 0003), never a filled-in value, an epoch-zero default, or a midpoint.
- **What the author typed.** `original_text` and the original date components inside `definition` hold exactly what the author wrote or chose (for example calendar `hijri`, year 3, month 7). Unknown parts stay absent. A date at `instant` precision also holds `secondOfDay` (0 to 86,399), because its singleton bound needs a time of day; the Hijri calendar has no `instant` precision, since its day is widened by a tolerance. A date at year precision may also hold `toleranceYears` (the whole years either side that an approximate date is widened by, plan §5.12), and a Hijri date holds `intercalationUncertain` with the optional `intercalationToleranceDays` the author chose (plan §5.3); without the days the date is pending. `source_calendar` and `source_precision` describe the source, and they derive nothing.
- **What is not stored.** There is no `display_date`, `label`, or `date_text` column, no midpoint, no pixel coordinate, and no layout origin. Labels such as "3 AH (624–625 CE)" are computed from bounds when a page renders (plan §5.12, §10.2). Titles, summaries, and bodies are the author's prose and may contain dates the author wrote, but no column treats them as dates.
- **Not time.** `approx_lat` and `approx_lon` are coordinates on earth.

### MVP 1 constraints reflected here

- No reader accounts, spaces, or invites. The reader tables above are P2.
- No background jobs, cron, queue, or outbox table. Publishing runs inside the request, and `operations` records its status. Maintenance is the hand-run cleanup script.
- No export table in MVP 1. `exports` is P1.
- Reader progress lives in a cookie. No reader data reaches the database in MVP 1 (M35 acceptance criterion).
- One author, and no multi-author tables (plan Appendix A). The single-row index on `authors` is the one place to relax later.

## Consequences

- M5 and M6 can be written from this ADR without further design work. M7 generates types for the tables above, and its repositories read "current" by highest revision (since M75, through `current_revision`). M20 must copy child rows forward on every revision and write both the new participation and the archive when a role changes.
- Featured weaves are stored as versioned `featured_comparisons`, so M35 has nothing to wait for. Authoring them is one small addition to M31.
- Every version row is kept forever, so storage grows with each save. For one author and about 500 events this is small. A save writes a new version only when the author saves or leaves an editor, not on each autosave (plan §7.9).
- Reading "current" costs one lookup per item (the identity row, then the version by its primary key), however many revisions the item has. Before M75 it read every revision of every item and kept the newest in memory. The release path never needs it, because releases read pinned revisions.
- The identity rows hold some mutable state (readiness, archive, redirect, slug) that is not part of a release. The public read API reads only the immutable and link-resolution columns of them (see ADR 0004), never readiness or any authored content.
- Several rules cannot be written as foreign keys (polymorphic targets, "one component result per included event", lifespan display class). They are enforced by deferred constraint triggers where the database can see the whole picture, and by the release validator (M21) where it cannot. M5 and M6 list the checks run by hand for each.
