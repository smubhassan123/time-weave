-- Password-only authoring (ADR 0006).
--
-- The owner decided that the author's password alone is enough to edit. This replaces only
-- `tw_author_aal_ok()`, the one switch the first authored-content migration left for this
-- (ADR 0004, point 8): it now accepts a password session (aal1) and a TOTP session (aal2).
-- `is_author()` is unchanged: it still requires the single row in `authors`, so a signed-in user
-- who is not the author, and anyone using the anon key, stay refused.
--
-- TOTP stays enabled in supabase/config.toml as an optional extra. Nothing requires it.

create or replace function public.tw_author_aal_ok() returns boolean
language sql stable set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') in ('aal1', 'aal2');
$$;

comment on function public.tw_author_aal_ok() is
  'The authentication-level switch (ADR 0006): is_author() calls this, and it accepts a password session (aal1) or a TOTP session (aal2). To require TOTP again, a later migration replaces only this function to test for aal2.';

-- `create or replace` keeps the existing grants; stated again so the intent is explicit.
-- is_author() is security definer, so the API roles never need to execute this themselves.
revoke all on function public.tw_author_aal_ok() from public, anon, authenticated;
