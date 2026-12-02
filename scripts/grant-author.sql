-- Grants author rights (a row in public.authors) to the existing auth user with a given email.
-- Idempotent and safe to re-run (ADR 0006, ADR 0004).
--
-- Local:
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--     -v email=author@example.com -f scripts/grant-author.sql
--
-- Hosted (Supabase SQL editor): paste this file, delete every line that starts with a backslash
-- (they are psql commands), replace :'email' in the select below with a quoted address
-- ('author@example.com'), and run it.
--
-- Result:
--   - the user is already the author      -> a notice, nothing changes
--   - the user exists, no author yet      -> inserted, with a notice
--   - no user has that email              -> an error, nothing changes
--   - a DIFFERENT user is the author      -> an error, nothing changes (one author at most)

\set ON_ERROR_STOP on
\if :{?email}
\else
\set email ''
\endif

begin;

-- psql does not substitute variables inside a DO body, so the email travels in a setting.
select set_config('tw.grant_author_email', :'email', true);

do $$
declare
  wanted    text := btrim(coalesce(current_setting('tw.grant_author_email', true), ''));
  matches   int;
  target_id uuid;
  current_author uuid;
begin
  if wanted = '' then
    raise exception 'grant-author: pass an email, e.g. -v email=author@example.com';
  end if;

  select count(*), min(u.id::text)::uuid into matches, target_id
    from auth.users u
   where lower(u.email) = lower(wanted) and u.deleted_at is null;

  if matches = 0 then
    raise exception 'grant-author: no auth user with email % exists yet. Create the user first (Dashboard, Authentication, Users, "Add user" with a password and Auto Confirm), then run this again.', wanted;
  elsif matches > 1 then
    raise exception 'grant-author: % auth users match email %; resolve the duplicate first', matches, wanted;
  end if;

  select user_id into current_author from public.authors;

  if current_author = target_id then
    raise notice 'grant-author: % (%) is already the author; nothing to do', wanted, target_id;
  elsif current_author is not null then
    raise exception 'grant-author: a different user (%) is already the author. There is one author at most; remove that row from public.authors first if it is a mistake.', current_author;
  else
    insert into public.authors (user_id) values (target_id);
    raise notice 'grant-author: % (%) is now the author', wanted, target_id;
  end if;
end;
$$;

commit;
