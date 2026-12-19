# M95 — Periods of history: tidy the period events and their conventions

[← M94](m94-weave-v2-everyones-events.md) · [All milestones](README.md) · [M96 →](m96-reading-page-periods.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author UI, server (import), shared strings, data | 5 | M25, M30, M94 |

**Summary:** Mubashir (2026-12-19, thread "Make periods span across lives") wants periods such as Before prophethood, the Meccan period and the Medinan period to belong to history, so that every person's events fall inside them, not only the Prophet's ﷺ. The model already has this kind of event: display class `period` is "A period across all threads". The weave's washes, the cross-section's eras and M87/M94's period views all read every `period` of the release, whoever took part. The data doesn't use it that way yet, though. This milestone fixes the conventions and the data so that **`period` means a period of history** and **`phase` means a chapter of one life**. M96 and M97 then show periods on the reading page and on the weave.

**What the data looks like today** (workspace, 2026-12-19)
- 30 events are `period`. They are chapter-sized stories from the book import, such as "The boycott of the Banū Hāshim" or "The conquest of Khaybar", each with 2–16 people. They are periods only because the import sets every `duration` event to `period` (`src/server/author/import/plan.ts`, about line 832).
- "The Meccan period" and "The Medinan period" are `phase` events with one participant, the Prophet ﷺ (role `central-figure`). So only his reading page uses them as chapters, and the weave never lists them.
- "Arabia before Islam" is a `phase` with no calendar bound on either side and 3 participants.
- There is no "Before prophethood" event.
- Meccan's end and Medinan's start are both tied to "The Hijra" (slug `hijra`), which is right. But the Hijra has no date of its own, so it resolves to 620–623 CE. That is why, by date alone, 27 of release 1's 116 events are certainly Meccan and 27 only *might* be.

**Scope**
1. **Import default.** A `duration` event with no `displayClass` in the file is imported as `event`, not `period`. An explicit `displayClass` in the file and an existing event's class are kept as today. Update the import format notes (`docs/` import page and the editor's import help text) to say so.
2. **Editor wording** (`strings.author…what.displayClasses`, "Show it as"):
   - `period`: "A period of history, across all lives"
   - `phase`: "A chapter of one life"
   - The others are unchanged. Add one line of help under the field: "A period holds every event dated inside it, whoever took part. It needs no people."
3. **"Inside a period" offers periods.** In the event editor's rules section, the "Inside a period" picker lists only `phase` events today (`src/client/author/event-rules-section.tsx`, about line 58). Make it list `period` and `phase` events, periods first, in time order. The rule card (`event-rule-card.tsx`) already reads both.
4. **The data, as one import file the person checks and imports.** Build it from the live workspace (Supabase connector, SELECT only), match events by slug, and save it as `/mnt/project-files/tidy-periods/tidy-periods.json`. Also save a short `README.md` there that lists every change, one line each. Nothing is written to the database by the builder. The person imports the file on the author import page, looks at the drafts, and publishes. Drafts can be undone with Discard changes (M83).
   - Every `period` event from the book import becomes `event`. They have people and read as stories. List them in the README so the person can turn any of them into a `phase` (a chapter of one life) by hand.
   - "The Meccan period" and "The Medinan period" become `period`. Their participations and rules stay.
   - A new period **"Before prophethood"** (slug `before-prophethood`, `duration`, `period`) with two rules: its start equals the start of "The birth of the Prophet" (`birth-of-the-prophet`), and its end equals the start of "The Meccan period". No participants. Summary: "The years from the Prophet's birth to the first revelation."
   - "Arabia before Islam" becomes `event`. It has no dates, so as a period it would hold nothing.
   - **The Hijra's date:** add a date rule putting "The Hijra" in 622 CE (1 AH), with that original text. Then Meccan and Medinan meet at a known year and far fewer events "might" fall in both. The README says this rule is the builder's and asks the person to check it against their source.
   - Check the file with the import's dry run (the plan step, in a unit test or a local run against a copy of the rows). Record in the PR how many events, rules and participations it changes.
5. **Check after import (written in the README for the person):** the weave landing suggests Before prophethood, Meccan and Medinan. The Meccan period's header counts more certain events than before.

**Out of scope:** any reader or weave change (M96, M97). A new display class or a rename of `period` in the database. Nested periods (such as "Early Meccan"). Editing the 30 demoted stories' text.

**Unit tests**
- Import: a `duration` record with no `displayClass` plans as `event`. An explicit `period` stays `period`. An existing event keeps its class when the file leaves it out.
- "Inside a period" options include `period` and `phase` events, periods first, in time order, and leave out the event itself and periods it is already inside.
- The tidy file parses with the import's record schema and plans with no errors against fixtures built from its slugs.

**Acceptance criteria**
- [ ] A new duration event imported without a class shows as "An event on each thread".
- [ ] The editor's "Show it as" reads "A period of history, across all lives" and "A chapter of one life".
- [ ] In any event's rules, "Inside a period" offers The Meccan period and The Medinan period.
- [ ] `/mnt/project-files/tidy-periods/tidy-periods.json` imports with no errors and leaves exactly three `period` events: Before prophethood, The Meccan period and The Medinan period.
