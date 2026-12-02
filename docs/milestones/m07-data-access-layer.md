# M7 — Generated DB types and data-access layer

[← M6](m06-migration-releases-results.md) · [All milestones](README.md) · [M8 →](m08-domain-schemas.md)

| Module | Plan phase | Depends on |
|---|---|---|
| server | 2 | M6 |

**Summary:** Generated database types, repositories, and codecs for ranges and exact decimals.

**Scope**
- `npm run db:types` wrapping `supabase gen types typescript`; committed to `src/shared/types/database.ts` (types only, so both server and client can use them), regenerated whenever a migration changes.
- Repositories in `src/server/repo/*` for every table group.
- Codecs: `numrange` text ⇄ bound objects, `numeric` ⇄ decimal strings.

**Unit tests:** the range codec round-trips every inclusivity combination, singletons, and `null` sides; the decimal codec rejects `NaN` and `Infinity` and keeps large values exact; repositories build the expected queries against a mocked client.

**Acceptance criteria**
- [ ] Nothing outside `src/server` imports the Supabase client.
