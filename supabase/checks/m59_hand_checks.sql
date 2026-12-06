-- M59 hand checks (rolled back): events created in one transaction get their own, increasing
-- created_at, so a life's tied events keep an import's order.
begin;
do $$
declare
  first_at timestamptz;
  second_at timestamptz;
begin
  insert into public.events (slug) values ('m59-check-first') returning created_at into first_at;
  insert into public.events (slug) values ('m59-check-second') returning created_at into second_at;
  if not second_at > first_at then
    raise exception 'created_at does not increase within a transaction: % then %', first_at, second_at;
  end if;
  raise notice 'ok: % < %', first_at, second_at;
end
$$;
rollback;
