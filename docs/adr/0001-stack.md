# ADR 0001: Stack and defaults for the open decisions

**Status:** Proposed (M1). Becomes Accepted when the author approves the PR.

## Context

The plan leaves nine decisions open in §17. The milestones README settles the stack, but several other decisions (the Hijri variant, the transliteration scheme, honorifics, the starter roles, launch language, release retention, analytics) are still open, and later milestones need an answer to each. This ADR records the stack and picks a default for every open decision. Where a decision cannot be settled without the author, it says which milestone it blocks.

## Decision

### The stack

| Topic | Decision |
|---|---|
| Language and framework | TypeScript with `strict`, `noUncheckedIndexedAccess`, and `exactOptionalPropertyTypes`. Next.js (App Router) on Vercel. React Server Components by default. |
| Database, auth, files | Supabase: PostgreSQL (with `pgcrypto` and `pg_trgm`, the latter used for search from M5), Supabase Auth, and Supabase Storage (one private bucket, `attachments`; prefixes in [ADR 0002](0002-database-schema.md#storage-categories)). |
| Timing engine | Pure TypeScript with exact `BigInt` arithmetic and no I/O. The same build runs in the author's browser and in the publish step. |
| Dates and calendars | One module, `src/shared/calendar`, with no imports from the rest of the app. It holds the Gregorian, Julian, and Hijri plug-ins, precision buckets, envelopes, and labels. No date library, and no `Date` outside it (except audit timestamps in `src/server`). |
| Rich text | Tiptap (ProseMirror) for editing. Documents are stored as schema-versioned ProseMirror JSON and rendered only by the shared renderer in `src/shared/editor`. |
| Validation | Zod schemas in `src/shared/model` parse every boundary: requests, database rows, cookies, imports, and Tiptap JSON. |
| Tests and quality | Vitest and fast-check, ESLint and Prettier with zero warnings ([ADR 0005](0005-testing.md)). |
| Users | One author, signing in with a password (TOTP multi-factor available but optional, [ADR 0006](0006-password-only-authoring.md)). Readers never sign in in MVP 1 ([ADR 0004](0004-access-model.md)). |
| Reader progress | A first-party cookie with the same versioned schema as the MVP 2 reader tables (plan §12.2). The plan's wording "browser storage" (§1.2, §6.1) means this cookie: the milestones README and M35 name a cookie, and they take precedence over the plan. |
| Background jobs | None: no cron, queue, worker, or outbox. Publishing runs inside the request. Maintenance is `npm run cleanup`, run by hand by the author. |
| Exports | Deferred to P1. Its table is designed in ADR 0002 and built in P1. |
| Reader accounts | Deferred to P2. Its tables are designed in ADR 0002 and built in P2. |
| Hosting and CDN | Vercel for the app and its CDN, Supabase for data and files. Public routes are keyed by release, so they cache indefinitely and need no purging. Only `/releases/current` has a short cache lifetime. The Supabase region is chosen in M3 and recorded in [`docs/development.md`](../development.md), and the Vercel function region is set to match it. |

### Defaults for the open decisions in plan §17

| §17 decision | Default | Rationale |
|---|---|---|
| Implementation language and frameworks | TypeScript, Next.js, Supabase, Tiptap (above). | One language runs the exact engine and the renderer in both the browser and the server. |
| Hosting and CDN | Vercel and Supabase (above). | Supports PostgreSQL, object storage, and a CDN. Release-keyed URLs remove the need for cache purging. |
| Hijri variant | Arithmetic ("tabular") civil calendar. Epoch: Friday 16 July 622 Julian (19 July 622 proleptic Gregorian). 30-year cycle with leap years 2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29. Policy id `hijri-civil-tabular-v1`. | The variant the plan proposes. Umm al-Qura tables are modern civil data and are not applied to historical dates. |
| Moon-sighting tolerance | ±2 days around each arithmetic Hijri day, month, or year boundary, recorded in the policy version. The author may narrow a single date when the source settles it (for example a stated weekday). | Sighted months can differ from the arithmetic calendar by a day or two. Widening is conservative: the window never excludes a possible day. |
| Intercalation (nasīʾ) before 10 AH | Treated as arithmetic plus tolerance. The author may mark a date "intercalation uncertain", and it then widens by a tolerance the author chooses or stays pending with its original text. Never adjusted silently. | The plan's rule (§5.3). |
| Transliteration scheme | A simplified academic scheme in the style of IJMES, with full diacritics: macrons (ā ī ū), dotted letters (ḥ ṣ ḍ ṭ ẓ), ʿayn (ʿ) and hamza (ʾ), and the definite article written `al-` (not assimilated to the following letter). Scheme id `translit-academic-v1`. The common English form ("Abu Bakr", "Ali") is stored separately from the transliteration ("Abū Bakr", "ʿAlī"). | Matches the spelling in the plan and designs ("ʿAlī", "Uḥud", "Rabīʿ al-Awwal"). Search ignores diacritics and ʿ/ʾ, so readers can type either form. |
| Honorific conventions | The honorific is a key on the entity, never part of stored names. Starter keys: `saw` (ﷺ) for the Prophet Muḥammad, `as` (ʿalayhi al-salām) for other prophets, `ra` (raḍiya Allāhu ʿanhu, with the matching feminine and plural forms) for the family of the Prophet and the companions, and `rh` (raḥimahu Allāh) for later scholars. Everyone else has none. The author assigns the key per entity. Reader display forms: the Arabic ligature or phrase (default), an English rendering, or an abbreviation. M12 fixes the exact Arabic and English strings. | Conventions vary between traditions (§11.3), so the author chooses per entity and the reader chooses the display form. The Arabic form is the traditional one, which is why it is the default. |
| Final role vocabulary | The starter list in plan §11.5, plus `subject` and `resident` (both `exists_during`), which §2.3 uses but §11.5 omits, and `central-figure` (M51, `exists_during`). The 29 keys and their timing properties are listed in [ADR 0002](0002-database-schema.md#custom-roles-and-the-conventions-version). The author may add roles, each with a timing property. | Smallest list that covers every role the plan's examples use. |
| UI languages at launch | English only. Arabic names and Arabic text inside content are shown in Arabic script from day one (right-to-left, bidi-isolated). An Arabic or Urdu interface is deferred. No i18n framework in MVP 1. | The plan says "English first". Content already needs right-to-left support, but translating the interface is separate work. |
| Release retention | Keep the current release, every release from the last 24 months, and in any case the 20 most recent. Pruning is done by hand with the cleanup script (`npm run cleanup -- --prune-releases`, a dry run unless `--apply`; `--keep-months` and `--keep-recent` change the two numbers, M48a). A release that is a candidate (never published) is pruned only once it is older than the window. The runbook is [`docs/operations.md`](../operations.md). An older pinned link falls back to the latest release with a notice (§9.1). | A release costs little (result rows and pins; version rows are kept forever), and shared links are meant to last. |
| Analytics and privacy | *Superseded for readers by [ADR 0007](0007-reader-analytics.md) (cookieless PostHog, 2026-12-20).* MVP 1 has no analytics, no third-party scripts, and no cookie other than the reader-progress cookie (and the author's own sign-in cookie, which readers never receive). Operational metrics (§13.3) are aggregate and server-side. A short privacy page at launch states this (`/privacy`, M48b). **Blocks P2:** the privacy policy for reader accounts (what is stored, how long, deletion) must be written and approved by the author before P2 starts. | Reading data is not needed for any MVP 1 feature, so not collecting it is the simplest honest policy. |

No decision in §17 blocks a milestone before P2.

## Consequences

- M2 to M7 can start from these defaults. M9 and M10 implement the calendar policies above, and M12 turns the honorific, role, and transliteration defaults into code and data.
- Every default can be changed later. A change to a calendar or axis policy bumps its version, which changes the input hash and re-solves only the affected groups. A change to the conventions bumps `conventions_version` ([ADR 0002](0002-database-schema.md#custom-roles-and-the-conventions-version)).
- Choosing Vercel and Supabase together keeps all secrets on the server side and removes any need for a background worker, but it ties publish runtime to the platform's request time limit. M22 therefore enforces a configurable publish runtime and reports a limit breach as a resource failure, never as a contradiction.
