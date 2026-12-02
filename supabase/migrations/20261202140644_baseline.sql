-- M3 baseline: extensions, default privileges, and the private attachments bucket.
--
-- Follows ADR 0004 (access model) and ADR 0002 (schema). This migration creates NO tables:
-- M5 and M6 create them, and each enables row-level security in its own migration.
--
-- Run order matters. The extensions come first, because the global function-privilege
-- revoke below would otherwise also strip PUBLIC execute from the extension's functions.

-- 1. Extensions ---------------------------------------------------------------------------
-- pgcrypto: gen_random_uuid() and hashing helpers. pg_trgm: trigram search indexes (M5).
-- btree_gist and unaccent are deliberately not installed (ADR 0002).
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- 2. Anonymous gets no grants (ADR 0004, point 2) -----------------------------------------
-- Supabase's image grants `anon` (and `authenticated`, `service_role`) on every new object in
-- `public` through default privileges owned by `postgres`, the role that runs migrations.
-- Revoke the `anon` part for tables, sequences, and functions created from now on, so a
-- request with the anon key is refused at the grant layer even before row-level security.
-- `authenticated` and `service_role` keep their defaults; row-level security limits them.
--
-- `supabase_admin` also has default privileges in `public`, but `postgres` is not allowed to
-- change them (and on the hosted project nobody is). Objects owned by `supabase_admin` are
-- not created by this app, so only the `postgres` defaults matter.
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke all on functions from anon;

-- Existing objects: none today, but keep the revoke so replays on a database that already
-- has objects in `public` end in the same state.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon;

-- PostgreSQL grants EXECUTE on every new function to PUBLIC, and `anon` is a member of PUBLIC,
-- so the revoke above is not enough for functions: `anon` could still call new `public`
-- functions (for example `security definer` ones) through /rest/v1/rpc. A schema-scoped
-- default cannot remove a global PUBLIC grant, so this one is global for objects `postgres`
-- creates. `public` functions still get explicit EXECUTE for `authenticated` and
-- `service_role` from the defaults above; functions in any other schema need an explicit grant.
alter default privileges for role postgres revoke execute on functions from public;

-- 3. The private attachments bucket (ADR 0004, point 6) ------------------------------------
-- Private, and no policy on storage.objects for `anon` or `authenticated`, so only the service
-- role reaches it. Idempotent: the local CLI also creates it from supabase/config.toml.
insert into storage.buckets (id, name, public)
values ('attachments', 'attachments', false)
on conflict (id) do nothing;
