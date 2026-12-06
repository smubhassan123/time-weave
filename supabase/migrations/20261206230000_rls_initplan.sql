-- Row-level security: ask "is this the author?" once per query, not once per row.
--
-- Follows ADR 0004 (access model). Every policy on a `public` table is `is_author()`, either
-- alone (`author_all`, the select and write policies of the reference tables) or with a row test
-- (the `roles` policies add `not is_builtin`). Postgres calls a bare function in a policy for
-- every row it reads, and each call looks up `authors`: 263,000 lookups since 2026-12-02, for a
-- database that holds fewer than a thousand records. Written as `(select public.is_author())`
-- the call does not depend on the row, so Postgres runs it once for the query (an InitPlan) and
-- reuses the answer. Who may do what does not change.
--
-- One DO block rewrites each policy that still calls `is_author()` for every row, whatever its
-- command (`for all`, `select`, `insert`, `update`) and whichever of `using` and `with check` it
-- has: only the clauses it has are altered, and `alter policy` leaves its name, command, and
-- roles as they are. A clause that already has the select form is left alone, so running the
-- file twice changes nothing the second time. Policies created later (ADR 0004) are written in
-- the new form. Nothing here touches data, grants, or the `is_author()` function.

do $$
declare
  p record;
  call constant text := '(public\.)?is_author\(\)';
  wrapped constant text := '(select public.is_author())';
  using_text text;
  check_text text;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (qual ~ call or with_check ~ call)
    order by tablename, policyname
  loop
    -- Each clause is rebuilt from its stored text; one that already holds a subselect is kept.
    using_text := case
      when p.qual ~ call and p.qual !~* 'select' then regexp_replace(p.qual, call, wrapped, 'g')
    end;
    check_text := case
      when p.with_check ~ call and p.with_check !~* 'select'
        then regexp_replace(p.with_check, call, wrapped, 'g')
    end;
    if using_text is not null and check_text is not null then
      execute format('alter policy %I on %I.%I using (%s) with check (%s)',
        p.policyname, p.schemaname, p.tablename, using_text, check_text);
    elsif using_text is not null then
      execute format('alter policy %I on %I.%I using (%s)',
        p.policyname, p.schemaname, p.tablename, using_text);
    elsif check_text is not null then
      execute format('alter policy %I on %I.%I with check (%s)',
        p.policyname, p.schemaname, p.tablename, check_text);
    end if;
  end loop;
end;
$$;
