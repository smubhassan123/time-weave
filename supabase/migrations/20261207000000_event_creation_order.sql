-- M59: a life's events that tie in time are read in the order they were created, which keeps an
-- import's file order. `now()` is the transaction's start, so every event of one import shared a
-- time; `clock_timestamp()` gives each insert its own, in the order the steps run.
alter table public.events alter column created_at set default clock_timestamp();
