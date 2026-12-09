-- M82: the author chooses a person's avatar.
--
-- A nullable `avatar_key` on the entity version, beside `honorific_key`. Null means the default
-- avatar of the life's kind. The keys belong to the conventions (`src/shared/conventions/avatars.ts`);
-- the database checks the format only, as for `honorific_key`, and the readiness check (not the
-- database) warns about a key that does not fit its kind.
--
-- Nothing else changes. A release names its entity versions by (entity_id, revision) in
-- `release_items`, so the avatar travels with the version it was written on, and no SQL
-- function names the columns of an entity version that this one would need to join.

alter table public.entity_versions
  add column avatar_key text check (avatar_key ~ '^[a-z][a-z0-9_-]*$');
