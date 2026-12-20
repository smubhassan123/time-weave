# Siyar implementation milestones

**Source plan:** [`time-weave-plan.md`](../../time-weave-plan.md) (§ numbers refer to it). **Designs:** [`docs/design`](../design/README.md) (v2, "Read first, then weave"; W = web board, M = mobile board).

Each milestone is one pull request that can be reviewed and merged on its own, leaves `main` deployable, and keeps CI green. Every milestone has its own file with scope, unit tests, and acceptance criteria.

**Testing policy:** every PR ships **unit tests only** (Vitest). There is no database test suite: migrations, access rules, and SQL functions are checked by hand on the local Supabase stack against each milestone's acceptance criteria. No Playwright until the app is complete; browser flows are listed in [M49](m49-browser-flows.md).

## Architecture

The app is one Next.js deployment on Vercel, backed by Supabase (PostgreSQL, Auth, Storage). Inside it, code is split into modules with one-way dependencies, enforced by ESLint import rules ([M2](m02-repo-scaffold.md)). `src/` is split into `app` (Next.js routes), `client` (browser-only code), `server` (server-only code), and `shared` (pure code). `client` and `server` import only `shared`, never each other, and `shared` imports neither. The modules in `src/shared` have no I/O, so they run unchanged in the author's browser and on the server. [`AGENTS.md`](../../AGENTS.md) has the full import rules.

```mermaid
flowchart TB
    subgraph UI["Web app (src/app)"]
        Public["Public reading UI<br/>home, read a life, perspectives,<br/>weave canvas, reading line, search"]
        Author["Author tools<br/>editors, Tiptap, workspace, import"]
    end
    subgraph Routes["Route handlers"]
        ReadAPI["Public read API<br/>/r/{release}/… anonymous, cached"]
        AuthorAPI["Author API<br/>/author/… author only"]
    end
    subgraph Server["src/server"]
        Repo["Data access<br/>repositories, codecs"]
        Workspace["Workspace edits<br/>versions, undo, archive"]
        Release["Release builder<br/>and atomic publish"]
        Reads["Read services<br/>weave, perspectives, cross-section"]
    end
    subgraph Client["src/client: browser only"]
        ClientUI["src/client/components<br/>client components, Tiptap editor UI"]
        Reader["src/client/reader<br/>progress cookie"]
        ClientApi["src/client/api<br/>apiFetch, useApiAction"]
        ClientAuthor["src/client/author<br/>author shell and editors"]
    end
    subgraph Shared["src/shared: pure, browser and server"]
        Timing["src/shared/timing<br/>timing engine"]
        Editor["src/shared/editor<br/>rich-text schemas, renderer"]
        Model["src/shared/model<br/>schemas, types"]
        Conventions["src/shared/conventions<br/>Islamic history conventions"]
        Calendar["src/shared/calendar<br/>Gregorian, Julian, Hijri"]
        Types["src/shared/types<br/>generated DB types, shared types"]
        Strings["src/shared/strings<br/>UI strings, English"]
        Authoring["src/shared/authoring<br/>typed dates and names to stored fields"]
    end
    Fixtures["src/shared/fixtures<br/>acceptance fixtures, tests only"]
    DB[("Supabase<br/>Postgres, Auth, Storage")]
    Public --> ReadAPI
    Public --> ClientUI
    ClientUI --> Reader
    ClientUI --> Editor
    Public --> Editor
    Author --> AuthorAPI
    Author --> Timing
    Author --> ClientUI
    ReadAPI --> Reads
    AuthorAPI --> Workspace
    AuthorAPI --> Release
    Release --> Timing
    Release --> Editor
    Workspace --> Repo
    Release --> Repo
    Reads --> Repo
    Repo --> DB
    Repo --> Types
    Timing --> Calendar
    Timing --> Model
    Editor --> Model
    Editor --> Strings
    Conventions --> Model
    Authoring --> Model
    Authoring --> Conventions
    Authoring --> Calendar
    Authoring --> Strings
    Fixtures --> Model
    Fixtures --> Conventions
    Model --> Calendar
```

| Module | Path | Owns | Must not | Milestones |
|---|---|---|---|---|
| Calendar | `src/shared/calendar` | Every date and calendar rule: Gregorian, Julian, Hijri, precision windows, age envelopes, labels | Import anything else in the app; use a date library | [M9](m09-calendar-core.md)–[M11](m11-calendar-envelopes.md) |
| Model | `src/shared/model` | Validated shapes for entities, events, participations, rules, bounds, API responses | Do I/O; import the conventions | [M8](m08-domain-schemas.md) |
| Conventions | `src/shared/conventions` | Islamic history configuration: name parts, roles and their implied rules, honorifics, eras, imagery policy, page looks | Be imported by the timing engine or the model | [M12](m12-conventions.md) |
| Authoring | `src/shared/authoring` | The mappings both the editor forms and the import use: a typed date to the fields of a date rule, a name to a slug, the operation that creates an entity with its lifespan event | Hold UI, or decide anything about Islamic history | [M24](m24-author-shell-person-editor.md), [M30](m30-import.md) |
| Fixtures | `src/shared/fixtures` | The plan's worked examples and §14.1 correctness rows as data, with expected results | Be imported by anything except test files | [M13](m13-acceptance-fixtures.md) |
| Timing engine | `src/shared/timing` | Consistency, possible-date windows, order, ages, cross-sections, explanations, exact arithmetic | Use floating point; know calendars, roles, or the database | [M14](m14-exact-arithmetic.md)–[M19](m19-explanations-checker.md) |
| Editor | `src/shared/editor` | Rich-text (Tiptap/ProseMirror) per-field schemas and extensions, validation, derived search text, name and text matching and ranking for search and the pickers, the one renderer for previews and public pages | Store names, honorifics, or URLs inside text | [M26](m26-rich-text-foundation.md) |
| Types | `src/shared/types` | Generated database types and plain types used by both server and client | Contain runtime code | [M7](m07-data-access-layer.md) |
| Strings | `src/shared/strings` | Every user-facing UI string, English at launch, as one plain object that later languages sit beside | Import anything; hold logic | [M34](m34-design-system-shell.md) |
| Client components | `src/client/components` | Every `'use client'` component, including the Tiptap editor UI and the weave canvas | Import `src/server` | [M27](m27-tiptap-editor.md), [M34](m34-design-system-shell.md)–[M46](m46-attachments-cleanup.md) |
| Reader state | `src/client/reader` | The versioned reader cookie: continue reading, read marks, display settings | Send reader data to the database (MVP 1) | [M34](m34-design-system-shell.md), [M35](m35-home-continue-reading.md) |
| Browser API | `src/client/api` | The one `apiFetch` utility and the one `useApiAction` hook; every browser call to the author API goes through them | Call `fetch` anywhere else | [M24](m24-author-shell-person-editor.md) |
| Author client | `src/client/author` | The author shell, entity form, and the pure form-to-payload mappings | Import `src/server` | [M24](m24-author-shell-person-editor.md), [M25](m25-event-editor.md) |
| Server | `src/server` | Repositories, workspace edits, release builder, atomic publish, read services | Be imported by `src/client` or client components | [M7](m07-data-access-layer.md), [M20](m20-workspace-edit-service.md)–[M22](m22-atomic-publish.md), [M32](m32-public-read-api.md)–[M33](m33-cross-section-api.md) |
| Author app | `src/app/author` | Author sign-in, editors, Tiptap, workspace, import, path editor | Be reachable without the author role | [M23](m23-author-api.md)–[M31](m31-path-editor.md) |
| Server start-up | `src/instrumentation.ts` | Runs once per server start: validates the server environment and checks the database ([ADR 0006](../adr/0006-password-only-authoring.md)). Counts as app code for imports | Run at build time; throw because the database is down | ADR 0006 |
| Public proxy | `src/proxy.ts` | Runs before every public page and API route (Next.js's `middleware`, renamed `proxy`): rate limiting by client address (M48, [`docs/operations.md`](../operations.md)). Counts as app code for imports | Read the database, cookies, or auth; limit `/author`, `/_next`, or the health check | M48 |
| Public app | `src/app/(public)` | Every reader screen from the designs, anonymous and release-pinned | Trigger solving or read workspace data | [M34](m34-design-system-shell.md)–[M46](m46-attachments-cleanup.md) |
| Database | `supabase/` | Migrations, access rules, the release pointer, storage buckets | Allow anonymous access to tables | [M3](m03-supabase-setup.md), [M5](m05-migration-authored-content.md), [M6](m06-migration-releases-results.md) |
| Scripts | `scripts/` | `npm run cleanup` (uploads and old releases), `npm run backup` and `npm run restore:attachments`, run by hand by the author only ([`docs/operations.md`](../operations.md)); `ensure-local-db.mjs` (the `predev` step) and `grant-author.sql` (ADR 0006) | Be deployed or scheduled | [M46](m46-attachments-cleanup.md), [M48](m48-launch-readiness.md) |

**Two sides, one rule.** The author edits a private workspace; readers only ever see immutable, fully checked releases. Publishing solves everything once and moves a single pointer, so readers never trigger solving and never see half a release (§4.1, §7.5).

## Decisions

The decision records in [`docs/adr`](../adr/README.md) give the detail, and take precedence over this table where they differ.

| Topic | Decision |
|---|---|
| Stack (§17 open decision) | Next.js (App Router) + TypeScript on Vercel; Supabase for PostgreSQL, Auth, and Storage. Vercel's CDN caches public routes keyed by release (§9.1). |
| Timing engine | Pure TypeScript library with exact `BigInt` arithmetic and no I/O, so the same build runs in the author's browser and in publishing (§4.2). |
| Live checking | The workspace check stays on the server: every save answers with `{edit, check}` from `checkWorkspace`, which runs the same `planRelease` as a publish, so the author's feedback and the publish never disagree. There is no browser build of the engine ([M29](m29-workspace-screen.md); changes §4.2 and §7.2 of the plan, which say the engine runs in the author's browser). |
| Dates and calendars | One standalone module, `src/shared/calendar`, with no dependencies and no imports from the rest of the app. It holds every calendar plug-in (Gregorian, Julian, Hijri), precision buckets, elapsed-year envelopes, and display labels. Lint rules ban date handling anywhere else. No third-party date library (JS `Date`, Luxon, date-fns, Temporal) fits the range, calendars, and uncertainty the plan needs. |
| Users | One author signs in with a password (TOTP is optional; [ADR 0006](../adr/0006-password-only-authoring.md) relaxes §13.4). Readers never sign in in MVP 1 and can read everything that is published. |
| Reader progress | "Continue reading", read marks, and display settings kept in a first-party cookie using the same versioned schema as the MVP 2 reader tables (§12.2). Bookmarks wait for MVP 2, as in the designs. |
| Background jobs | None. Publishing runs inside the request (§4.1). Maintenance is local scripts that only the author runs: `npm run cleanup` ([M46](m46-attachments-cleanup.md), [M48](m48-launch-readiness.md)) and `npm run backup` ([operations runbook](../operations.md)). |
| Exports | Deferred until after M49 ([P1](p1-exports.md)); the share dialog's data download stays hidden until then. |
| Reader accounts (MVP 2) | Deferred until after M49 ([P2](p2-reader-accounts.md)). |
| Rich text | Tiptap (§7.9) for event and entity bodies, participation narratives, and path notes, stored as schema-versioned ProseMirror JSON with one shared renderer for browser and server (§7.10). |
| Shared events | One event plus one participation per entity and role, each with its own headline, narrative, and sources (§2.9). |
| Import | `POST /author/imports` takes JSON or CSV text (the browser reads the file; no multipart; at most 2 MB and 5,000 records) and saves what it changes as **one workspace edit**, so it is all or nothing and goes through the same validation and check as any edit. A row with an error means nothing is written and the report lists each error by section, row, and column; "N rows need fixing" on a good import counts the rows whose `[[Name]]` found no single entity (plan 7.10), which stay as plain text and are listed with links. New records are drafts; existing records keep their readiness. Records match on id, else slug (a participation on its entity, event, and role; sources and rules on their id), so a re-import updates, and a file that says what the workspace says writes no edit. Markdown the field has no tool for keeps its words as plain text, as pasting does. Formats and columns: [`docs/import-format.md`](../import-format.md) ([M30](m30-import.md)). |
| Author preview | The author sees an edit as a reader would before publishing it ([M70](m70-preview-edits.md)): the workspace is planned in memory (`planRelease` with drafts) and read through the reader's own pages as release `PREVIEW_RELEASE` (0, at `/author/preview`), for the signed-in author only and never cached. Nothing is written to the database. [ADR 0004](../adr/0004-access-model.md) rule 4 records the exception. |
| Code quality | ESLint + Prettier with strict rules, a pre-commit hook, and CI that fails on any warning ([M2](m02-repo-scaffold.md)). |

## Milestones

### Foundation

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M1 | [Architecture and database schema decisions (ADRs)](m01-architecture-decisions.md) | docs | — | Write the decision records: stack, every table, date storage, access rules, testing policy, and defaults for the plan's open decisions. |
| M2 | [Repository scaffold, ESLint + Prettier rules, and CI](m02-repo-scaffold.md) | tooling | M1 | Next.js and TypeScript app with strict ESLint and Prettier rules, a pre-commit hook, Vitest, and CI. |
| M3 | [Supabase project and local stack](m03-supabase-setup.md) | database | M2 | Hosted and local Supabase, sign-ups off, optional multi-factor sign-in for the author, and the attachments bucket. |
| M4 | [Vercel project, environments, and caching baseline](m04-vercel-setup.md) | platform | M3 | Vercel project with preview links per PR, environment variables, a health check, and release-keyed caching. |
| M5 | [Migration: authored content and author access](m05-migration-authored-content.md) | database | M3 | Tables for entities, events, participations (with headlines and narratives), sources, paths, rich text, and author-only access. |
| M6 | [Migration: timing rules, releases, results, and assets](m06-migration-releases-results.md) | database | M5 | Tables for timing rules, releases, the live-release pointer, solved results, operations, and assets. |
| M7 | [Generated DB types and data-access layer](m07-data-access-layer.md) | server | M6 | Generated database types, repositories, and codecs for ranges and exact decimals. |

### Contracts, calendars, and fixtures (plan phase 0)

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M8 | [Model types and API schemas](m08-domain-schemas.md) | model | M2 | Validated shapes for entities, events, participations, every rule type, rich text, and API responses. |
| M9 | [Calendar module: core, Gregorian, and Julian](m09-calendar-core.md) | calendar | M2 | The reusable calendar module: Gregorian, Julian, BCE, precision windows, and every date label. |
| M10 | [Calendar module: Hijri plug-in](m10-calendar-hijri.md) | calendar | M9 | Arithmetic Hijri dates with the moon-sighting tolerance and AH/CE dual labels. |
| M11 | [Calendar module: elapsed-year envelopes and ages](m11-calendar-envelopes.md) | calendar | M9, M10 | Safe bounds for ages and year counts such as "died at 63 lunar years". |
| M12 | [Islamic history conventions](m12-conventions.md) | conventions | M8 | The Islamic history conventions: name parts, roles and their implied rules, honorifics, eras, imagery policy, page looks. |
| M13 | [Acceptance fixtures](m13-acceptance-fixtures.md) | fixtures | M8–M12 | The plan's worked examples and correctness table stored as data for every later test. |

### Timing engine (phase 1)

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M14 | [Exact arithmetic and strict weights](m14-exact-arithmetic.md) | timing | M2 | Fractions that never round, and weights that keep strict "before" exact. |
| M15 | [Rule compiler and group discovery](m15-rule-compiler.md) | timing | M8, M11, M14 | Turns rules, lifespans, and role-implied rules into constraints and groups connected events. |
| M16 | [Reference solver](m16-reference-solver.md) | timing | M15 | A simple, trusted solver used as the oracle for everything faster. |
| M17 | [Production solver with potentials](m17-production-solver.md) | timing | M16 | A fast solver with potentials, quick enough to check edits live. |
| M18 | [Order, difference bounds, cross-section, and period membership](m18-engine-queries.md) | timing | M17 | Before/after/unknown, age ranges, who was alive at a moment, and period membership. |
| M19 | [Explanations, rule checker, and duration ranges](m19-explanations-checker.md) | timing | M17 | "Why" chains for bounds and contradictions, an assignment checker, duration ranges, and a browser build. |

### Workspace and publishing (phase 2)

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M20 | [Workspace edit service, revisions, undo, and archiving](m20-workspace-edit-service.md) | server | M7, M8 | Saving edits as versions (even with contradictions), undo, drafts, and archiving with redirects. |
| M21 | [Release builder: manifest, validation, solve, and reuse](m21-release-builder.md) | server | M19, M20, M26 | Builds a release from ready items, checks references and rich text, and re-solves only what changed. |
| M22 | [Atomic publish, operations, and limits](m22-atomic-publish.md) | server | M21 | Switches the live release in one step, tracks publish status, and enforces limits. |

### Authoring tools (phase 3)

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M23 | [Author sign-in and author API](m23-author-api.md) | author | M20–M22 | Author sign-in (password; TOTP optional) and the author API routes. |
| M24 | [Author workspace shell and person editor (W14)](m24-author-shell-person-editor.md) | author | M23, M12 | The author workspace shell and the person/polity/group editor (W14). |
| M25 | [Event editor: what, when, and who (W6t sections 1–3)](m25-event-editor.md) | author | M24, M9–M11 | Event editor: what happened, "is this already here?", dates and rules with "Means: …" lines, participants (W6t). |
| M26 | [Rich text, part 1: schema, checks, and shared renderer (§7.10)](m26-rich-text-foundation.md) | editor | M8 | Rich-text schemas per field, search copies, and the shared renderer (three small PRs). |
| M27 | [Rich text, part 2: the Tiptap editor (W6t, M8t)](m27-tiptap-editor.md) | author | M26, M25 | The Tiptap editor: pickers, honorifics, quotations, paste cleanup, autosave, mobile editor (W6t, M8t). |
| M28 | [Participants' parts, perspectives, and sub-events (W6t section 3)](m28-participant-parts.md) | author | M27 | Per-participant headlines and narratives, "Preview as", and "Make a sub-event". |
| M29 | [Workspace screen: checking, readiness, and publishing (W13)](m29-workspace-screen.md) | author | M22, M28 | Live checking, the attention list, draft/ready, publishing, and release history (W13). |
| M30 | [JSON/CSV import (W13)](m30-import.md) | author | M29 | JSON/CSV import as drafts, with Markdown and [[Name]] mentions. |
| M31 | [Reading path editor (W15)](m31-path-editor.md) | author | M27 | Reading-path editor with order, notes, and perspective per path and per step (W15). |

### Public read API (phase 4)

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M32 | [Public read API](m32-public-read-api.md) | public API | M22, M26 | Anonymous, release-pinned API for lives, events by perspective, participants, weave data, order, unplaced. |
| M33 | [Cross-section API](m33-cross-section-api.md) | public API | M18, M32 | Who was alive, ages, roles, offices, and era at any moment. |

### Public reading experience (phases 4–5)

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M34 | [Design system and public shell](m34-design-system-shell.md) | public UI | M4 | Design tokens, fonts, public shell, and display settings (W12, M14). |
| M35 | [Home and "continue reading" (W1, M1)](m35-home-continue-reading.md) | public UI | M32, M34 | Home page and the reader-progress cookie behind "Continue reading" (W1, M1). |
| M36 | [Read one life (W2, M2, M3)](m36-read-one-life.md) | public UI | M35 | Reading a life event by event as articles, with contents and rich text (W2, M2, M3). |
| M37 | [Read an event from someone's side, and everyone in it (W8, M10, W2b, M2b)](m37-event-perspectives.md) | public UI | M36 | Reading an event as any participant, sub-events, the paged cast, and before/after (W8, M10, W2b, M2b). |
| M38 | [Weave canvas: threads and marks (W3, M5, Main)](m38-weave-canvas-marks.md) | public UI | M32, M34 | The top-to-bottom weave canvas with threads and every uncertainty mark (W3, M5, Main). |
| M39 | [Weave canvas: moving, zooming, and weaving in (W3, W4b, M5, M5b, M4)](m39-weave-canvas-interaction.md) | public UI | M38 | Scrolling, zooming, previews, filters, and weaving lives in (W3, W4b, M5, M5b, M4). |
| M40 | [Reading line and life at a moment (W3, M5)](m40-reading-line.md) | public UI | M33, M39 | The red reading line and the life-at-a-moment panel, with jump and step (W3, M5). |
| M41 | [Event opened from the weave (W4, M6)](m41-weave-event-pane.md) | public UI | M37, M39 | Opening an event from a thread, read as that person (W4, M6). |
| M42 | [Person page and undated events (W7, M9, W9, M11)](m42-person-page-undated.md) | public UI | M32, M34 | Person pages and undated events as branching order (W7, M9, W9, M11). |
| M43 | [List view and search (W10, M12, W11, M13)](m43-list-view-search.md) | public UI | M38, M26 | Accessible list view and search across names and story text, with highlighting (W10, M12, W11, M13). |
| M44 | [Sharing, editions, and old links (W12, M14)](m44-sharing-editions.md) | public UI | M39 | Share links that keep the view, edition pinning, and notices for old links (W12, M14). |
| M45 | [Reading paths for readers](m45-reader-paths.md) | public UI | M31, M36 | Reading paths for readers, with perspectives and progress. |
| M46 | [Attachments, imagery policy, and on-demand cleanup script](m46-attachments-cleanup.md) | media | M27, M21 | Images, drawings, video blocks, the imagery policy, and the author-run cleanup script. |

### Scale and launch (phases 6–7)

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M47 | [Density and performance](m47-density-performance.md) | cross-cutting | M41 | Benchmarks, dense weaves, optional "one possible arrangement", and layout stability (four PRs). |
| M48 | [Launch readiness (MVP 1)](m48-launch-readiness.md) | operations | M47 | Backups and restore check, retention, monitoring, rate limits, and final reviews. |

### Narration and passages (after M48; Mubashir, 2026-12-06)

Quran verses and hadith become their own records, **passages**, linked to events (not entities). The first two milestones come from the people and events to-do list.

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M50 | [Sources editor and citing anywhere](m50-sources-editor.md) | author | M24, M25, M27 | Create sources in the app and cite them on people, births, deaths and dates. |
| M51 | [A person's "About", adding their events, and the central figure role](m51-person-about-and-events.md) | author, public UI | M24, M42 | Rename Story to About, show it on the person page, an "Add events" button, and a "Central figure" role. |
| M52 | [Passages: model and schema](m52-passage-model.md) | model, database | M50 | Passage tables, links to events, seeded surahs and hadith collections, edit operations. |
| M53 | [Passages in releases and the public read API](m53-passage-releases-api.md) | server, public API | M52 | Publish passages and serve surahs, collections, passages, and passages per event. |
| M54 | [Passage editor and linking from events](m54-passage-editor.md) | author | M52, M50, M27 | Passage editor, a Passages section in the event editor, quotations that point at a passage. |
| M55 | [Quran and hadith pages for readers](m55-passage-reader-pages.md) | public UI | M53 | Browse by surah or collection, see when each passage was revealed or said; search. |
| M56 | [Passages on the weave](m56-passages-on-the-weave.md) | public UI | M55, M39, M41 | Passage markers on events and a "Revelation" band on the timeline. |
| M57 | [Importing passages](m57-passage-import.md) | author | M54, M30 | Passages in the JSON/CSV import, and markdown quotations that keep Arabic and reference. |
| M58 | [Drag a markdown file onto the new event page](m58-markdown-event-import.md) | author | M57, M30, M25 | Drop a `.md` file to fill one event, or add several events as drafts; a documented template for files made from PDFs. |

### Reader-screen review (after M58; Mubashir, 2026-12-06)

From comparing every public reader screen on production with the v2 boards ([report](https://claude.ai/artifact/5UMSvVRoBYPZv8sRgwew5S)) and Mubashir's feedback. Problems in the imported content (dates, lifespans, a telling for the Prophet ﷺ) are noted in each milestone and fixed in the content, not in code.

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M59 | [Reading order and contents](m59-reading-order.md) | server, public UI | M36, M18 | Read a life from its start; contents grouped by chapter. |
| M60 | [Dates, names, and the app name "Siyar"](m60-dates-names-app-name.md) | shared, public UI | M34, M9, M10 | One date label before 1 AH, clean initials and honorifics, rename to Siyar. |
| M61 | [Spacing scale, people rows, dialogs, and error pages](m61-spacing-and-shared-layout.md) | public UI | M34, M37 | Spacing tokens and pass, full-width people rows, split settings/share, 404 and error pages. |
| M62 | [Life rows on home and All lives](m62-life-cards-and-all-lives.md) | public UI | M35, M42, M60 | Small initials beside names, clamped summaries, All lives with a filter. |
| M63 | [Weaves as a playground, and Compare with…](m63-weaves-playground.md) | public UI, server | M39, M43, M44 | Pick lives and open the canvas from /weaves; suggested weaves; M4 picker. |
| M64 | [Weave canvas: full-screen layout (W3, M5)](m64-weave-canvas-layout.md) | public UI | M39, M40, M41 | The canvas fills the window under one toolbar, on laptops and phones. |
| M65 | [Weave readability with uncertain dates](m65-weave-readability.md) | public UI | M38, M47 | Brackets for wide windows, frayed threads for lives without dates, no label collisions. |
| M66 | [Reading page: the rest of W2 and M2](m66-reading-page-parts.md) | public UI, server | M36, M37, M33 | Top bar, life timeline, Also alive then, folding contents, phone reading chrome, person page. |
| M67 | [Search: best match, dates, and why it matched](m67-search-best-match.md) | shared, server, public UI | M43 | A best-match row across groups, dates and matched name on results. |
| M68 | [Reader details: How dates work, hadith index](m68-reader-details.md) | public UI | M48, M55 | Marks on How dates work, hadith breadcrumb and index. |
| M69 | [Phone sheets and no clipped text](m69-phone-sheets.md) | public UI | M61, M64, M66 | One bottom sheet for every phone overlay, scroll lock, no cut-off text, phone bars on reading paths. |

### Author workspace (Mubashir, 2026-12-08)

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M70 | [Preview edits as a reader sees them](m70-preview-edits.md) | server, public UI, author UI | M29, M38–M41, M64–M66 | Every reader page built in memory from the workspace (drafts included), for the author only, refreshed after each save. |
| M73 | [Author overview: what the next release changes](m73-author-overview-changes.md) | server, author UI | M29 | Count only what the next publish changes, list changes first, filter Needs attention by kind. |
| M74 | [Faster Draft/Ready toggles and editor saves](m74-faster-saves.md) | server, author UI | M29, M73 | Toggle saves without the check, optimistic locked toggle, one plan per editor save, narrow manifest reads, stage timing logs. |
| M75 | [Read only current revisions, drop unused derived columns](m75-current-revisions-and-columns.md) | server, database | M74 | `current_revision` on identity rows so current reads fetch one revision per item; drop derived text/search columns nothing reads. |
| M83 | [Discard changes, and say what Draft does to a published item](m83-discard-changes.md) | server, author UI, shared | M29, M73, M74, M75 | Discard saved changes back to the live release (item and its own parts) or unsaved form edits; editor and workspace say what readers will see; "Take off the site" asks first. Build after M81. |

### Brand (Mubashir, 2026-12-09)

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M76 | [Logo and avatars for each kind of life](m76-logo-and-avatars.md) | public UI, author UI, server | M62, M66 | Shared-moment logo in the headers and as favicon; an avatar per kind of life replaces the first-letter glyph. |
| M82 | [Choose a person's avatar in the editor](m82-choose-avatar.md) | author UI, server, database, public UI | M76, M24, M21 | Avatar picker in the entity editor offering only the avatars of the life's kind; stored per version and released. Companion groups use the jewel-by-rank colours. |

### Reader v2 (Mubashir, 2026-12-09)

A second event reading page at `/r/{n}/v2/lives/{id}/read/…`, beside the current reader, to compare the two. Design: [`docs/design/reader-v2`](../design/reader-v2/README.md). The current reader stays unchanged apart from a link to v2.

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M77 | [Reader v2: the page, its address, and the main column](m77-reader-v2-page.md) | public UI, shared | M66, M69, M76 | v2 address and switch links, site header + breadcrumb that stay on page turns, two columns, title plate, quiet part, story, passage cards, Previous/Next. |
| M78 | [Reader v2: the "In this life" card](m78-reader-v2-in-this-life.md) | public UI, shared | M77 | Periods that open and close, first 5 + more, sticky headers, small dots, ‹ N of M ›, weave button. |
| M79 | [Reader v2: People in this event, and Read as](m79-reader-v2-people-read-as.md) | public UI, server | M77 | People with avatars and an All people sheet; Read as pill offering only lives with an account. |
| M80 | [Reader v2: phones and share](m80-reader-v2-phone-share.md) | public UI | M77–M79 | One column on phones, Aa, share without "Keep this exact edition". |
| M81 | [Event editor: how an event's order was worked out](m81-event-order-explained.md) | author UI, server | M25, M19, M29 | "Before or after?" moves from the reader to the event editor. Independent of M77–M80. |

### Weave v2 (Mubashir, 2026-12-10)

A second weave at `/weaves/v2`, beside the current weave, to compare the two. It has one page: the Weaves landing (search and picks, periods, people-only suggestions) and the canvas, which is a vertical storyline the same on web and phone. Design: [`docs/design/weave-v2`](../design/weave-v2/README.md). The current weave (`/r/{n}/weave`) and `/weaves` stay unchanged apart from a link to v2. Replacing v1 is a later, unplanned milestone.

M84 and M85 are independent and can be built in parallel. M86 needs both. M87 and M88 both follow M86 and touch the same files, so build them one after the other.

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M84 | [Weave v2: the storyline layout](m84-weave-v2-storyline-layout.md) | client (pure) | M38, M47, M65 | Rows in time order with shortened gaps, one column per life, constant-size gilt knots, period bands, period mode. No drawing. |
| M85 | [Weave v2: the page, its address, and the landing](m85-weave-v2-page-and-landing.md) | public UI, server, shared | M63, M69, M76, M77 | `/weaves/v2` with the site header kept; landing with Show weave beside the search, periods list, suggestions of people only; canvas frame with toolbar and list. |
| M86 | [Weave v2: the storyline canvas on web and phone](m86-weave-v2-storyline-canvas.md) | public UI | M84, M85 | Draws the storyline: full titles, written dates, knots, period bands, selected row, nothing floating; links between v1 and v2. |
| M87 | [Weave v2: see one period](m87-weave-v2-periods.md) | public UI, server | M86 | `?period=`, its header, "Might fall in this period", previous and next periods. |
| M88 | [Weave v2: the event pane and the phone tray](m88-weave-v2-event-pane-tray.md) | public UI | M86 | Resizable right pane on the web, bottom tray on phones, earlier/later arrows beside the title. |

### Weave v2 polish (Mubashir, 2026-12-11)

Feedback on `/weaves/v2` after M84–M88. Item 7 (a Hijri switch on the weave) was dropped: the site's Display settings already choose AH or CE dates, and the weave follows them. M89 and M90 touch different files and can be built in parallel; M91 is independent of both.

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M89 | [Weave v2 polish: avatars on the lives, and the event pane's header](m89-weave-v2-pane-and-avatars.md) | public UI | M76, M82, M88 | Avatars instead of dots on the lives; earlier, later and close on one line; "Selected event"; Read this event in a new tab with an icon. |
| M90 | [Weave v2 polish: gap labels, dates without underline, and columns on phones](m90-weave-v2-rows-and-phone-columns.md) | client (pure), public UI | M84, M86 | Every gap of 2+ years labelled in a quiet grey sans-serif; no line under dates; phone thread spacing and width by number of lives. |
| M91 | [Search sheets keep one size while you type](m91-search-sheet-fixed-size.md) | public UI | M69, M85 | Add a life and the life switcher keep a fixed height set by the screen; results scroll inside; no layout shift. |

### Home page refresh (Mubashir, 2026-12-11)

Feedback on the public home page. One milestone: the copy and the cards share files, so they are built together. Independent of M89–M91.

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M92 | [Home page: new hero, plainer copy, aligned header and life cards](m92-home-page-refresh.md) | public UI, shared | M34, M61, M62, M76 | Hero "Siyar سِيَر" with its meaning; new intro, "Start reading", "Jump to any moment", footer line; wordmark level with the logo; life cards without the Arabic name line, taller avatar, width fits the name, even rows; no eyebrow. |

### Weave filters by period and years (Mubashir, 2026-12-11)

Weave v2 can show one period (M87) but no range of years and no list of everyone's events. M93 adds a range of years ("events before a date" is a range with only an end year). M94 lists every event of a period or range, whoever took part. Build M94 after M93: it uses M93's header and the shared `busiestIn`. Both are independent of M92. An "Alive then" filter on lives waits until more death dates are filled in: only 48 of 257 people have a dated death today.

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M93 | [Weave v2: see a range of years](m93-weave-v2-date-range.md) | public UI, server, shared | M87, M90, M91 | `?since=` / `?until=` in year words; "Years" dialog in the toolbar and on the landing; certain rows woven, the rest under "Might fall in these years"; busiest people when no lives. |
| M94 | [Weave v2: everyone's events in a period or range of years](m94-weave-v2-everyones-events.md) | public UI, server | M93 | `?everyone=1` lists every event of the window in time order, from one cached timeline per release; "Everyone's events (K)" on period and range headers. |

### Periods of history across lives (Mubashir, 2026-12-19)

Periods such as Before prophethood, Meccan and Medinan should hold every person's events, not only the Prophet's ﷺ. The model already has this kind of event (`period`: "a period across all threads"), but the data doesn't use it that way. The book import made 30 stories into periods, and Meccan/Medinan are one-life phases. The person picked "periods of history" (option A) over adding everyone as a participant. They also asked for a separate clean-up milestone. Readers see two words: *period* for history and *chapter* for one life, with one level of headings. Build M95 first. Its import file gives M96 and M97 real data. Then M96 and M97 can run in parallel.

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M95 | [Periods of history: tidy the period events and their conventions](m95-tidy-periods.md) | author UI, server, data | M25, M30 | Import defaults durations to `event`; "Show it as" says period = history, phase = one life's chapter; "Inside a period" offers periods; an import file that keeps only Before prophethood, Meccan and Medinan as periods and dates the Hijra. |
| M96 | [Reading page: every life read through the periods of history](m96-reading-page-periods.md) | public UI, server, shared | M59, M66, M77, M78, M95 | Contents API gives each event its period; lives with no chapters are grouped by period; chapters say which period they are in; "Where this sits" names the period. |
| M97 | [Weave v2: suggest and step through the periods of history](m97-weave-v2-history-periods.md) | public UI, server | M85, M87, M95 | Suggested periods are the top-level bounded periods in time order; previous/next skip nested periods (closes FU-245). |

### Reader analytics (Mubashir, 2026-12-20)

Mubashir asked for analytics to see daily and monthly visitors, the most read pages and popular weaves, and to improve reading flows. Agreed: PostHog Cloud (region picked by the owner), cookieless with no consent banner and **no session replay** (replay needs browser storage; owner chose "No banner, no replays"), served through Siyar's own address, never on `/author`, free plan with a $0 billing limit ([ADR 0007](../adr/0007-reader-analytics.md)). Both milestones merge safely before the owner has a PostHog key: with no key set, nothing loads. Build M98, then M99.

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M98 | [Analytics: cookieless PostHog page views from Siyar's own address](m98-analytics-foundation.md) | client, public UI, config, docs | M34, M48, ADR 0007 | `posthog-js` on public pages only, `/_sy` rewrites, proxy and robots skip `/_sy`, env key + region, `/privacy` rewritten, operations notes. |
| M99 | [Analytics: named reading events and the starter dashboard](m99-reading-insights.md) | shared, client, public UI, docs | M98 | Typed event catalogue, `<Track>`, events for reading, weaves, search, paths, sharing, settings; `docs/analytics.md` with the dashboard recipe. |

### Mobile web polish before the app (Mubashir, 2026-12-20)

From a phone walk-through of every reader flow on production (375px, findings and pictures in `/mnt/project-files/mobile-web-review/`), before a React Native / Expo app that reuses `src/shared` and the public API. Item numbers are the review's. Item 6 (event tray latency) is M107; item 7 ("Read this event" opens a new tab) stays as it is on the web and becomes a pushed screen in the app. Scrolling measured smooth, so no performance milestone. Item 5's reading bar replaces the tab bar on reading pages (Mubashir's pick). Build order: M100, M101, M102, M103, M106 and M107 can run in parallel (separate files; M100 and M101 both sit in `weave-v2` but touch different files); M104 after M103 (both change the phone's bottom bar); M105 after M104 (the card goes into M104's sheet).

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M100 | [Weave v2 on phones: rows make room for their titles](m100-weave-v2-phone-rows.md) | client (pure layout), public UI | M84, M86, M90 | Row steps grow to fit each row's measured title and date, so nothing overlaps on phones. |
| M101 | [Weave v2 on phones: a toolbar that fits](m101-weave-v2-phone-toolbar.md) | public UI | M85, M86, M89, M93 | Phone toolbar in two rows: chips alone, then Years, Share and View as icons; no gap under the header. |
| M102 | [Display settings on phones: options that fit their buttons](m102-display-settings-phone.md) | public UI | M34, M69 | Display settings options grow to fit their words; long groups stack as a list on phones. |
| M103 | [Phones: a More tab for the Qur’an, hadith and the rest](m103-phone-more-tab.md) | public UI | M34, M55, M68, M69 | Fifth tab "More": Qur'an, Hadith, How dates work, Sources, Privacy, Display settings. |
| M104 | [Reader v2 on phones: a reading bar for next and previous](m104-phone-reading-bar.md) | public UI | M66, M77, M78, M80, M103 | Phone reading bar: ‹ previous, In this life (sheet), next ›, hides on scroll down. |
| M105 | [Reader v2 on phones: a tidy In this life card](m105-in-this-life-phone.md) | public UI | M78, M96, M104 | In this life on phones: stacked period headings, unbroken dates, no inner scroll, short folded preview. |
| M106 | [Weaves landing: "Add people or a period", lives before periods](m106-weaves-landing-order.md) | public UI, strings | M85, M97 | "Add people or a period"; suggested pairs before periods; no floating Show weave until a pick. |
| M107 | [Weave v2: the event tray opens at once](m107-weave-v2-tray-speed.md) | public UI, server | M41, M88, M89, M48 | Tray shows title, dates and people from the weave at once; neighbours preloaded; every event warmed at publish. |

### Testing

| # | Milestone | Module | Depends on | What it does |
|---|---|---|---|---|
| M49 | [Browser user-flow test catalogue](m49-browser-flows.md) | testing | all | 67 browser user flows grouped by the nine design flows, for manual testing or later Playwright. |

### After M49 (deferred)

| # | Milestone | What it does |
|---|---|---|
| P1 | [Exports](p1-exports.md) | JSON and CSV downloads, turning on the share dialog's data download. |
| P2 | [Reader accounts (MVP 2)](p2-reader-accounts.md) | Reader sign-up, cross-device progress, bookmarks, saved comparisons. |
