---
name: build-feature-milestone
description: Build one Time Weave feature milestone (M8 and later) end to end — read its contract, run a subagent build and critical-review loop, apply migrations, open and merge the PR. Use when a thread is asked to implement a milestone from docs/milestones.
---

# Build a Time Weave feature milestone

AGENTS.md says **what the code must look like**. This skill says **how a thread gets one milestone from "start" to "merged"**. Read AGENTS.md first; nothing here overrides it. One thread builds one milestone.

## 0. Before you start

1. `git fetch origin main` and read `docs/milestones/README.md`. Confirm every milestone in the **Depends on** column is merged on `main` (check `git log origin/main`, not memory). If one isn't, stop and tell the person which one.
2. Check `docs/follow-ups.md` (create it if missing) and the PR bodies of the milestones you depend on for "Notes for later milestones". Anything addressed to your milestone is in scope. Before taking one on, check whether it's already done (search `main` for the fix, and look for a merged PR that did it). If it is, delete the entry in this milestone's PR and say which commit or PR fixed it. See "Follow-ups file" at the end of this skill for the format.
3. Check the last run of the **Database migrations** and **CI** workflows on `main`. If either is red, report it before building on top of it.
4. Post the checklist: Read contract → Build → Review loop → Hand checks → PR → Merge → Hosted apply verified.

## 1. Read the contract (you, not the subagent)

Build a short **contract brief** (keep it in your scratchpad, and paste it into the subagent prompt):

- The milestone file's scope, unit tests and acceptance criteria, copied verbatim.
- Every plan section it cites: `grep -n '^### 7.3' time-weave-plan.md`, then read that section and §1.5 (Invariants). Milestone files are ~20 lines; the real requirements are in the plan.
- ADRs that touch the scope (0002 for any table, 0003 for ranges/coordinates, 0004 + 0006 for access).
- For UI milestones: the design boards the milestone names (`docs/design/README.md` maps codes to `docs/design/canvas/*.dc.html`). The files don't render alone (no `support.js`); read the HTML for structure, copy, states and tokens. Names and dates in boards are sample data.
- The fixtures in `src/shared/fixtures` (from M13 on) that exercise this scope.
- **Conflicts and gaps.** List every place the sources disagree or are silent. Apply the precedence order from AGENTS.md §1. Then sort each gap:
  - _Smallest reasonable option exists and is reversible_ → decide, record it for the PR.
  - _Changes behaviour the person will see, security/access, data that's hard to migrate later, or spec-vs-ADR disagreement on a rule_ → put it to the person **now** with a decision card (recommend an option), and keep building on the recommendation. Don't wait until PR time (lesson from the aal2 question in M1–M5).

## 2. Build with a subagent

Spawn one implementing subagent (model `sonnet`, effort `high`), working on this thread's branch. Its prompt contains:

- The contract brief, plus "Read AGENTS.md first and follow it exactly."
- "Follow AGENTS.md §3 Code design: search for and reuse existing helpers, use the one shared implementation for each concern, and keep it simple."
- Exact scope boundaries: what belongs to the next milestone and must be left out.
- Required outputs: code, unit tests named in the milestone, doc updates for any decision changed, regenerated `src/shared/types/database.ts` if a migration was added, `conventions_version` bump if `src/shared/conventions` behaviour changed, `eslint-rules/module-boundaries.mjs` + AGENTS.md §2 together if a module boundary changed.
- "Run `npm run format:check && npm run lint && npm run typecheck && npm run test && npm run build` and report the output. Do not push, open a PR, or touch the hosted database."
- "Return: files changed, decisions you made that the docs don't, conflicts found, and anything you could not finish."

## 3. Critical review loop

Review the diff yourself (`git diff origin/main...`) — don't trust the subagent's summary. Send concrete findings back to the **same** subagent (SendMessage), repeat until clean. Stop after 3 rounds and fix the remainder yourself or report it.

**Review checklist** (beyond lint, which already enforces boundaries and banned globals):

Correctness against the contract

- [ ] Every acceptance criterion is met by code _and_ evidenced by a test or a hand check.
- [ ] Every unit test the milestone names exists and asserts the behaviour, not just that it runs.
- [ ] Worked examples from the cited plan sections / fixtures are used as test cases where they apply.
- [ ] Nothing from a later milestone slipped in; nothing listed was left out silently.

Plan invariants (§1.5)

- [ ] Missing dates stay missing, unknown order stays unknown; no midpoint is shown or stored as a date.
- [ ] Timing code is exact (BigInt/rational); property tests (fast-check) cover algebraic claims (monotonic, symmetric, idempotent, oracle-equal).
- [ ] Every boundary input is parsed with a `src/shared/model` Zod schema before use.

Server / database

- [ ] Multi-row writes that deferred triggers check (revision 1, lifespan) happen in one transaction (an RPC), not several PostgREST calls.
- [ ] Nothing writes to append-only/version tables except inserts; release children are written before linking (M6 rules).
- [ ] Repositories take an injected client; no new client factory. Errors surface as `RepoError`, nothing swallowed.
- [ ] Public routes never read workspace tables, cookies or auth; author routes all require the author.

UI (M24+)

- [ ] Matches the named boards: layout, copy, states (empty, loading, error, contradiction), tokens and type from the design README.
- [ ] Server components by default; client components small and in `src/client/components` with `'use client'`.
- [ ] Every action has a visible button; Arabic is bidi-isolated; keyboard reachable.

Simplicity and reuse (AGENTS.md §3, Code design)

- [ ] Each cross-cutting concern (data access, errors, API calls, validation) goes through its one shared implementation. No per-call lifecycle or error handling, and no second pattern for the same thing.
- [ ] No helper duplicates an existing one (grep for similar names and logic). Repeated code in the diff is extracted.
- [ ] No unneeded abstraction: no class, option, generic layer or wrapper that only one caller uses or that this milestone doesn't need.
- [ ] Could a new reader follow each function without jumping files? If not, simplify.

Hygiene

- [ ] No new dependency without a one-line reason; no `eslint-disable`/`@ts-*` without a stated reason; no dead code or `console.log`.
- [ ] Docs that state a changed decision are updated in this PR.

## 4. Migrations and hand checks

Only if the milestone adds or changes SQL.

1. New file in `supabase/migrations/` with a timestamp later than every file on `main` (re-check after merging `main`).
2. Apply locally (`supabase db reset`), regenerate types (`npm run db:types`), commit both.
3. Write the hand checks as a rolled-back SQL script in `supabase/checks/mNN_hand_checks.sql` (pattern: M6) so they can be re-run, and list the results in the PR.
4. **Cloud container limits:** start dockerd yourself with the proxy env and use `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io`; kong/postgrest images may still fail to pull, so REST/RPC paths can be unverifiable here. If a check needs the full stack, run it on the person's computer (Remote Control on the approved `time-weave` folder) instead of skipping it. Say in the PR exactly what was not verified.
5. **Never apply to hosted by hand.** The `Database migrations` workflow applies it on merge to `main`. Vercel **Preview** deployments use the same hosted database as Production, so a PR preview runs new code against the old schema until merge — don't treat a broken preview as a bug if it's only the missing migration, and never write test data through a preview.

## 5. Pull request

1. Merge `origin/main` into the branch right before opening (parallel milestones collide in `package.json`, `package-lock.json`, `database.ts`, module `index.ts` files). Resolve lockfile conflicts by re-running `npm install`, and `database.ts` by regenerating, never by hand. Re-run the full check set.
2. Title `MNN: <milestone name>`. Body follows AGENTS.md §5, plus:
   - **Notes for later milestones** — and also append each one to `docs/follow-ups.md` under the milestone it's for, in this PR, so it isn't lost in a PR body.
   - **Follow-ups closed** — each entry this PR deletes from `docs/follow-ups.md`, with its id and what resolved it (this PR, or an earlier commit or PR).
   - **Not verified** — explicit list, with why.
3. Push, open the PR with the project attribution lines, assign and request review from the person, subscribe to PR activity.
4. Wait for CI and the Vercel preview to go green. Fix failures on the branch.

## 6. Merge and after

- Merge the PR yourself once CI and the Vercel preview are green and your review is clean; don't ask the person first (their standing rule, 2026-12-04). If auto mode refuses the merge call, ask once with a decision card: "Merge MNN into main" (recommended) / "Hold for my review".
- After merge: if migrations changed, watch the `Database migrations` run on `main` and confirm it succeeded (the hosted `supabase_migrations.schema_migrations` has the new version via the Supabase connector, read-only SQL). Check the production `/api/health` is `ok`.
- Update project memory: milestone merged, PR number, decisions the person made, follow-ups for later milestones.
- Resolve the thread.

## When to stop and ask the person

- A dependency isn't merged, or `main` CI / migrations are red.
- A gap in §1 falls in the "ask now" bucket.
- A step needs something only they can do: a secret or env var (Vercel, GitHub), a Supabase dashboard setting, creating an account. Give the exact setting and a link; continue with the rest. Remember Vercel env changes need a redeploy.
- Anything that touches the hosted database outside the workflow, or a merge that auto mode refused.
- The review loop hits 3 rounds without converging, or the milestone turns out larger than one PR (propose a split like M26a/b/c).

## Follow-ups file

`docs/follow-ups.md` lists open follow-ups only, grouped by the milestone that should do them (or "Any" for small fixes not tied to one). Each entry has one line:

```
- **FU-7** (from M7, PR #9) Creating an entity/event needs one transaction (RPC); deferred revision-1 trigger. → M20
```

- **Adding:** take the next free `FU-N` number, never reuse one. Name the milestone and PR it came from and the milestone it's for.
- **Closing:** delete the entry in the same PR that does the work, and list it under "Follow-ups closed" in the PR body. Git history is the record, so don't keep a "done" section.
- **Closing one that's already done:** if you find an entry that an earlier commit or PR already fixed, delete it in your PR anyway, naming the commit or PR that did it. Check that the fix is really on `main` first, not just in an open PR.
- **Dropping:** if an entry no longer applies (a decision changed it), delete it and give the reason in the PR. If it's a behaviour change the person would notice, ask them first.
- **Moving:** if your milestone can't do an entry addressed to it, move it to the right milestone and say why in the PR. Don't leave it pointing at a merged milestone.
