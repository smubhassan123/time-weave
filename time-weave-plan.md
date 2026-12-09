# Siyar: platform plan

**Status:** revised implementation plan, November 2026. It replaces the earlier timeline-platform plan and is self-contained: nothing here depends on that document.
**Product:** a public website where people learn history by comparing lives (and the arcs of empires and eras) side by side on one shared calendar.
**First domain:** Islamic history. The engine and data model are domain-agnostic; Islamic history is the first set of *domain conventions* (Section 11).
**Authoring model:** one author curates all historical data and publishes releases. Readers browse published releases anonymously in MVP 1 and can create accounts in MVP 2. Multiple authors are a possible later evolution (Appendix A).
**Terminology:** the product says “timing rules,” “event order,” and “possible dates.” “Simple Temporal Network” (STN) names the internal mathematical model only and never appears in the UI.

## Contents

1. [Purpose, audience, and responsibilities](#1-purpose-audience-and-responsibilities)
2. [Product model](#2-product-model)
3. [Worked examples](#3-worked-examples)
4. [System architecture](#4-system-architecture)
5. [Date and timing semantics](#5-date-and-timing-semantics)
6. [Data model and storage](#6-data-model-and-storage)
7. [Authoring, checking, and publishing](#7-authoring-checking-and-publishing)
8. [Timing engine](#8-timing-engine)
9. [Public reading experience: queries and API](#9-public-reading-experience-queries-and-api)
10. [Rendering](#10-rendering)
11. [Domain conventions: Islamic history](#11-domain-conventions-islamic-history)
12. [Reader accounts (MVP 2): designing for them now](#12-reader-accounts-mvp-2-designing-for-them-now)
13. [Files, exports, and operations](#13-files-exports-and-operations)
14. [Verification](#14-verification)
15. [Implementation phases](#15-implementation-phases)
16. [Deferred features and explicit decisions](#16-deferred-features-and-explicit-decisions)
17. [Open decisions](#17-open-decisions)
- [Appendix A. Evolving to multiple authors](#appendix-a-evolving-to-multiple-authors)
- [Appendix B. Background and references](#appendix-b-background-and-references)

---

## 1. Purpose, audience, and responsibilities

### 1.1 What the app does

Readers choose people, and polities such as empires and caliphates, and see their lives in parallel lanes on one calendar. They can:

- see what each selected person was doing at a stage in history: at a date, during a period, or at a specific event;
- see a shared event once, with each participant's role in it (one person led, another accompanied, a third stayed behind), and read it from the point of view of whichever person is in focus;
- see each person's age, whether they were alive yet, which office they held, and which era it was;
- follow curated reading paths, and share any comparison as a link;
- (MVP 2) save progress, return to the last event they were reading, bookmark, and save comparisons.

Underneath, a generic timing engine resolves *when* things happened from the author's timing rules: exact dates where they are known, possible-date ranges where they are not, and known order even when no date is known. Because the engine knows nothing about any particular history, the same platform can host other historical domains later.

### 1.2 Users

| User | MVP 1 | MVP 2 | Later |
|---|---|---|---|
| **Author** (one person) | Signs in; curates entities, events, roles, timing rules, and sources; publishes releases | Same | Possibly several authors (Appendix A) |
| **Reader** (public) | No account; browses the latest release; shares links; progress kept in the browser | Optional account: progress, last-read event, bookmarks, saved comparisons across devices | Further personalization |

### 1.3 Responsibility boundary

- **The author owns historical truth.** Which events happened, when, who took part and in what role, and on what source. Sources may be books, articles, blogs, or transcribed videos. The app never judges historical accuracy and never overrides the author's choices.
- **The app owns logical faithfulness.** What readers see follows exactly from the author's rules. The app never invents a date, never narrows uncertainty beyond what the rules imply, never widens it except through the documented conservative conversions in Section 5.9, never implies an order the rules do not establish, and never publishes rules that cannot all be true at once.
- **Contradictions are proofreading, not rejection.** If the author's rules cannot all hold, the engine shows the exact conflicting rules and the author decides which to change. For example: “Abu Bakr died in 13 AH,” “ʿUmar became caliph after Abu Bakr died,” and “ʿUmar became caliph in 12 AH” admit no possible timeline; usually one is a typo. Saving is never blocked. Only *publishing* waits until the workspace is consistent (Section 7).
- Public pages make clear that dates and roles are the author's curation, with the sources cited.

### 1.4 Core platform and domain conventions

| Layer | Contains | Changes when a new historical domain is added? |
|---|---|---|
| **Core** | Entities, events, participations, timing rules, engine, publication, rendering, reader features | No |
| **Calendar plug-ins** | Conversion between a calendar and the engine axis; precision buckets; elapsed-year envelopes | Only if the domain needs a new calendar |
| **Domain conventions** | Entity types used, name schema, role vocabulary and implied rules, honorifics, era starter set, display calendars, imagery policy | A new set of conventions |
| **Dataset** | The author's entities, events, rules, and sources | New data |

The engine sees only numbers, strictness flags, and rule references. It never sees a calendar name, a role name, or any domain concept.

### 1.5 Invariants

1. Selecting, hiding, or reordering lanes changes what is visible, never an event's timing.
2. Missing dates stay missing. Unknown order stays unknown.
3. A date range for a momentary event represents possible occurrence, not duration.
4. All lanes use the same axis and the same scale.
5. Author rules, engine results, and screen coordinates are separate artifacts.
6. Shared events are deduplicated by ID, never automatically by title or date. A shared event's timing, title, and sources exist once; each participant's part is stored as that participant's own participation (Section 2.9).
7. Published releases are always consistent. Contradictions may exist in the workspace, never in a release.
8. A reader response never combines rules from one release with engine results from another.
9. Events outside the viewport or selection still constrain visible ones. Filtering happens after timing resolution.
10. The UI never presents a possible-date range as a probability and never reports a midpoint as a date.
11. Derived facts (ages, alive or not yet born, membership in a period, office held) come from the engine, not from hand tagging, and carry the same uncertainty as the rules behind them.
12. Computational limits produce an explicit pending or failed state, never guessed bounds.
13. Stable IDs are never reused. Archived items stay resolvable, so shared links and saved reader progress never break.

### 1.6 First-release scope

**In scope:** persons, polities, and groups; momentary and duration events; periods, phases, and tenures; participations with roles and implied timing rules; precise and partial dates in the Gregorian, Julian, and Hijri calendars; explicit date windows; before/after, at-or-before, simultaneous, meets, and inclusive containment; elapsed gaps and durations in seconds through days; ages and elapsed calendar years through conservative envelopes; the cross-section (“life at a moment”) view; reading paths; shareable comparison links; cited sources.

**Out of scope for the first release** (Section 16): competing accounts of the same event, probabilities, either/or rules, automatic merging of duplicates, reader accounts (MVP 2), and multiple authors.

## 2. Product model

### 2.1 Primitives

The platform has three primitives:

| Primitive | What it is | Examples |
|---|---|---|
| **Entity** | Something with a lifespan that takes part in events. Types: *person*, *polity* (empire, caliphate, dynasty, state), *group* (tribe, clan, movement). | ʿAlī, the Abbasid Caliphate, Quraysh |
| **Event** | Something that happened, either momentary or with duration. A duration event can be displayed as a *period*, *phase*, *tenure*, or *residence*. | The Hijra, the Battle of Badr, the Medinan phase, ʿUmar's caliphate |
| **Participation** | An entity's part in an event: a role plus that entity's own account of what it did. | Abu Bakr: *companion on the journey* (Hijra); Byzantine Empire: *defeated* (Yarmouk) |

They are organized and supported by:

| Object | Purpose |
|---|---|
| **Timing rule** | A statement about when an event, or an endpoint of it, happened: a date, an order, a gap, a duration, an age |
| **Source** | The author's citation for an entity, event, participation, or rule |
| **Place** | Optional location of an event or residence |
| **Reading path** | An author-curated sequence of events with narrative text |
| **Comparison** | A reader's selection of entities, cursor, zoom, and display options |

### 2.2 Lifespans

Every entity owns exactly one **lifespan**: a duration event created automatically with the entity. Its two endpoints can be targeted by timing rules like any other event endpoint. The domain conventions name them by entity type: *birth* and *death* for a person, *founding* and *end* for a polity, *emergence* and *end* for a group.

- A lifespan with no rules is unbounded. The engine may still bound it through the entity's participations (Section 2.4).
- An entity may be marked **ongoing**, for example a group that still exists. Its lifespan then has no end point; it renders open-ended and is labeled “continues.” This differs from an unknown end, which is drawn as an open uncertainty band.
- Lifespan endpoints carry their own description and sources (for example, the account of a birth). Other events can be related to them; for instance, “the beginning of revelation” can be dated relative to the Prophet's birth.

### 2.3 Periods, phases, tenures, and residences

These are all duration events. They differ only in how they are displayed and to whom they belong:

- **Period:** a named span of history, drawn as a background band across all lanes, such as the *Medinan phase*. Its boundaries are usually rules relative to other events: it starts at the Hijra and ends at the death of the Prophet ﷺ. If the author moves the Hijra, the period moves with it. Periods nest through containment rules: Prophetic era › Medinan phase.
- **Phase:** a period that belongs to one entity, drawn inside that entity's lane. The rise, consolidation, and decline of an empire are phases of that polity (participation role *subject*).
- **Tenure:** the holding of an office. “ʿUmar's caliphate” is a duration event with two participations: ʿUmar (*caliph*) and the Rashidun Caliphate (*polity*). It appears in both lanes.
- **Residence:** a span during which an entity lived somewhere (role *resident*, with a place). This lets the cross-section show location when it is known.

Fuzzy boundaries are allowed and expected. The “rise” of an empire with no agreed start gets an unbounded or loosely bounded start, never a fabricated date.

Whether an event falls *inside* a period is worked out by the engine, never tagged by hand. If the engine cannot decide, the answer is “possibly in this period.”

### 2.4 Participations, roles, and implied rules

A participation is `(entity, event, role)` plus that entity's **perspective content**: an optional short *headline* (“Commanded the Muslim army”), an optional *narrative* body describing what this entity did in the event, its own sources, and an editorial ordering among the event's participants. An entity may have several roles in one event; each role is its own participation, and a perspective view shows them together in editorial order. Section 2.9 explains why participations, not per-person copies of the event, carry this content.

Roles come from the domain conventions' vocabulary; a free-text label is also allowed. Each role declares which **implied timing rules** it carries. The compiler generates them as named built-in rules, so explanations can show them, and the author may switch them off for an individual participation.

| Role property | Implied rules | Example roles |
|---|---|---|
| `exists_during` (default) | `lifespan.start <= event.end` and `event.start <= lifespan.end`: the entity existed at some point during the event | combatant, commander, companion, witness, host, caliph |
| `ends_in_event` | `event.start <= lifespan.end <= event.end` | martyred, killed, died, fell (of a polity) |
| `begins_in_event` | `event.start <= lifespan.start <= event.end` | born, founded |
| `after_end` | `lifespan.end <= event.start` | buried, commemorated, posthumous honor |
| `none` | No implied rule | mentioned, subject of a later report |

Implied rules let the engine draw useful conclusions from the author's data with no extra work. For example: “ʿAlī was born before Badr because he took part in Badr (role: combatant).”

### 2.5 Sources

Each entity, event, participation, and rule may cite sources:

```text
source: kind (book | article | video | web | other), title, author,
        locator (page, chapter, timestamp), url, note
```

Sources are shown publicly. They record the author's basis and are never engine inputs. If the author wishes to mention alternative reports, they write them in a source note; alternative reports never become active rules.

### 2.6 Places

Places are optional records: a name, a name in its original script, and optional approximate coordinates. Events and residences may reference a place. A map view is deferred (Section 16).

### 2.7 Reading paths, entity timelines, and comparisons

- **Reading path:** an author-curated ordered sequence of events or lifespan endpoints with narrative text, such as “The life of ʿAlī” or “The road to Badr.” The order is editorial and asserts no timing unless timing rules do. A path, or an individual item in it, may name a **perspective entity**; shared events on that path then open from that entity's point of view (Section 2.9), so “The life of ʿAlī” shows his part in Badr first. Reader progress refers to a position in a path.
- **Entity timeline:** derived automatically. It contains the entity's lifespan, phases, tenures, residences, and every event the entity took part in. Its default order is deterministic within a release (earliest bound, then latest bound, then the before/after order the rules entail among events whose bounds tie, then the order the events were created, and the event ID only between events created in the same instant) and may legitimately change when timing is edited.
- **Comparison:** a reader's selection of entities, display mode, cursor, zoom window, and display calendars. In MVP 1 it lives entirely in the URL; in MVP 2 a reader can save it to their account. The author may publish featured comparisons.

### 2.8 Relationships between entities

Family, marriage, teacher–student, and alliance relationships are deferred as a dedicated feature. Relationships that happen in time can already be modeled now as events with two participants, such as the marriage of ʿAlī and Fāṭimah.

### 2.9 Shared events and perspectives

Many entities take part in the same event, each in a different way, and a reader following one person's life should read that event from that person's point of view. The model handles this with **one event and one participation per entity and role**:

| What | Stored once on | Example (Battle of Badr) |
|---|---|---|
| When it happened, where, what it was, general sources | The **event** | Date rules, place, the shared summary of the battle |
| Who took part, in what role, and what *they* did | Each **participation** | The Prophet ﷺ: *commander*, with his headline and narrative; ʿAlī: *combatant*, with his |

**Perspective view.** Opening an event “as” an entity shows, in order: that entity's role(s), headline, and narrative; then the shared event summary and body; then the other participants with their roles and headlines, paginated. Opening an event with no perspective (merged mode, search, a direct link) shows the shared summary first, then all participants with their roles and headlines, paginated. Timing, title, and sources are identical in every perspective; only which participation leads changes.

**Rejected alternatives.** This was an explicit design decision:

- *One event row holding an array of participants and their narratives* (for example a JSON column). The row grows with every participant, every narrative edit rewrites it, and every read loads every participant's text. Rejected.
- *A separate copy of the event for each participant, linked to the other copies.* The copies need a shared group ID or pairwise links to be found again, which recreates a shared event with its title, place, sources, and timing duplicated in every copy. Each copy needs the same timing rules, or equality rules tying the copies together, which multiplies the size of the engine's groups and turns a typo in one copy into a contradiction. Correcting a date becomes *N* edits and *N* new versions. The cross-section at an event, merged mode, deduplicated search, and reading-path items would all have to reassemble the group. Rejected.

With participations as their own rows, reading one entity's timeline touches only that entity's participations (indexed by `entity_id`), editing one narrative writes one row, and a large event's participant list is paginated by `event_id` (Sections 6.7 and 9.7). Narratives and headlines are not timing inputs, so editing them never forces re-solving (Section 6.3).

**When a participant's part becomes its own event.** A participation has no timing of its own; it shares its event's timing. If what one entity did has **its own time or order** (it happened at a different moment, or the author wants to place it before or after something), or it is **notable in its own right** (it would be linked to, bookmarked, or put on a reading path by itself), make it a separate event and relate it to the shared event with a timing rule, usually containment or order. ʿAlī's emigration is an example: it is its own event after the Hijra's start, not part of his *stayed behind* participation (Section 3.1). Everything else stays a participation.

## 3. Worked examples

These examples illustrate the model. All dates and windows are **illustrative**; the author's dataset is authoritative.

### 3.1 One shared event, different roles: the Hijra

| Item | Kind | Illustrative rules |
|---|---|---|
| Hijra (the Prophet's ﷺ emigration from Mecca to Medina) | Duration | Arrival in Rabīʿ al-Awwal 1 AH; journey lasted between 1 and 30 days |
| ʿAlī's emigration | Momentary (arrival) | After the Hijra starts |

| Participation | Role |
|---|---|
| The Prophet ﷺ → Hijra | Emigrant (leader) |
| Abu Bakr → Hijra | Companion on the journey |
| ʿAlī → Hijra | Stayed behind in Mecca (slept in the Prophet's bed; returned entrusted goods) |
| ʿAlī → ʿAlī's emigration | Emigrant |

```text
Shared calendar                     1 AH (622 CE)
                                          |
The Prophet ﷺ   ─────────────────●═══ Hijra · emigrant ═══●──────────────
Abu Bakr         ─────────────────●═══ Hijra · companion on the journey ═══●──
ʿAlī             ─────────────────●═══ Hijra · stayed behind in Mecca ═══●── ● his emigration
```

All three Hijra marks have the same event ID and the same timing; only the role labels differ. In merged mode, the Hijra is drawn once with three participant badges.

### 3.2 A period defined by rules: the Meccan and Medinan phases

```mermaid
flowchart LR
    R["Beginning of revelation"] -->|starts| MP["Meccan phase"]
    H["Hijra"] -->|ends| MP
    H -->|starts| MD["Medinan phase"]
    D["Death of the Prophet ﷺ"] -->|ends| MD
    PE["Prophetic era"] -->|contains| MP
    PE -->|contains| MD
```

The rules are: Meccan phase start equals the beginning of revelation; Meccan phase end equals the Hijra's start; Medinan phase start equals the Hijra's end (arrival); Medinan phase end equals the death of the Prophet ﷺ; the Prophetic era contains both. None of these periods carries a date of its own. Their bands move whenever their anchor events move, and an event whose window straddles a boundary is reported as “possibly in” either phase.

### 3.3 Cross-section at an event: the Battle of Uḥud

Illustrative rules: Uḥud took place in Shawwāl 3 AH. Abu Bakr was born within 572–574 CE. ʿAlī was born within 599–601 CE. Abu Bakr and ʿAlī were combatants at Uḥud. Ḥamzah's role at Uḥud is *martyred* (`ends_in_event`).

| Entity | Status at Uḥud | Age at Uḥud (solar years, from the illustrative windows) | Role |
|---|---|---|---|
| The Prophet ﷺ | Alive | From the author's rules | Commander |
| Abu Bakr | Alive (implied by participation) | Between about 50 and 53 | Combatant |
| ʿAlī | Alive (implied by participation) | Between about 23 and 26 | Combatant |
| Ḥamzah | Alive at the start; dies during the event | From the author's rules | Martyred |

Two points matter here:

- Status comes from **order**, not from comparing date windows. Even if a birth window were wide enough to overlap the battle, participation implies the person was born before it ended.
- Ages come from the engine's **difference bounds** (Section 8.5). If the author also records that ʿAlī was born *N* years after some other event, the age range tightens automatically, which subtracting two calendar windows could not achieve.

### 3.4 One event, two perspectives: the Battle of Badr

All content here is illustrative. There is one event, *Battle of Badr*, with its date rules, place, shared summary, and general sources. Its participations are:

| Participation | Role | Headline (illustrative) | Narrative |
|---|---|---|---|
| The Prophet ﷺ → Badr | Commander | Commanded the Muslim army | The author's account of his part |
| Abu Bakr → Badr | Companion | Stayed beside the Prophet ﷺ at the command shelter | The author's account of his part |
| ʿAlī → Badr | Combatant | Fought in the battle | The author's account of his part |

Reading the life of the Prophet ﷺ, Badr opens with *Commander · Commanded the Muslim army* and his narrative, then the shared account of the battle, then “Others at Badr.” Reading the life of ʿAlī, the same event, with the same date and the same shared account, opens with *Combatant* and his narrative instead.

If the author wants to place the opening single combats, in which ʿAlī took part, before the main engagement, that part has its own order and becomes a separate event, *Opening single combats at Badr*. A containment rule places it inside Badr, and the author can order it against any other part of the battle that is also modeled as its own event. ʿAlī and the other duelists take part in it as *combatant* (Section 2.9). ʿAlī's Badr participation keeps its role and narrative; the sub-event adds what is specific to the duels.

## 4. System architecture

### 4.1 Two sides: a private workspace and a public site

```mermaid
flowchart TD
    subgraph Author["Author workspace: private, signed in"]
        Editor["Entity, event, and rule editor"] --> AuthorAPI["Author API"]
        AuthorAPI --> Workspace["Workspace store: versioned entities, events, rules, sources"]
        AuthorAPI --> Check["Live check: normalize, compile, solve"]
        Check --> Status["Status: consistent, or contradiction with the rule chain"]
    end
    Workspace --> Publish["Publish: full validation and solve"]
    Publish -->|consistent| Release["Immutable release with precomputed results"]
    Publish -->|contradiction| Status
    Release --> ReadAPI["Public read API, cached"]
    ReadAPI --> Site["Public site: lanes, cross-section, reading paths"]
    Site --> Progress["Reader progress: browser in MVP 1, account in MVP 2"]
```

The deployment is one web service (author API and public read API), PostgreSQL, object storage for attachments and exports, and a CDN in front of the read API. There is no queue or worker in MVP 1: publishing runs inside the service as a job of its own. If publishing grows slow, it moves to a background job without changing its contract.

- **Why PostgreSQL:** a hosted public site, reader accounts in MVP 2, exact `numeric` values and `numrange` ranges with explicit endpoint inclusivity, and a transactional release pointer.
- **Why results are precomputed at publish time:** readers never trigger solving, so the read side is cheap and cacheable, consistent by construction, and immune to half-finished edits.

### 4.2 The engine as a library

The timing engine is a pure, deterministic library with no I/O and exact arithmetic. The same build runs in the author's browser for instant feedback while editing and in the publish step, where it is authoritative. The implementation language is an open decision (Section 17); it must run in both places with exact rational arithmetic.

### 4.3 Layer responsibilities

| Layer | Owns | Must not do |
|---|---|---|
| Authoring | Input validation, revisions, readiness flags, import | Assign convenient dates to undated events |
| Calendar plug-ins / normalization | Calendars, precision buckets, elapsed-year envelopes, explicit assumptions | Turn an unknown reference frame or “circa” into unjustified hard bounds |
| Compiler | Turn rules, roles, and lifespans into primitive constraints | Encode domain knowledge not declared by rules or the conventions |
| Timing engine | Consistency, feasible bounds, difference bounds, order, explanations, witnesses | Decide label positions, lanes, or colors |
| Release store / read API | Release pinning, manifests, indexes, pagination | Re-solve a different history for each viewport |
| Renderer | Pixels, lanes, labels, selection, aggregation, cross-section display | Persist its coordinates as historical dates |
| Reader state | Progress, bookmarks, saved comparisons | Influence authored data, solving, or publication |

## 5. Date and timing semantics

Implement this section first. Schema fields, engine behavior, queries, and rendering must share these definitions.

### 5.1 Canonical axis

**Engine representation:** signed exact decimal seconds relative to a declared epoch, on a proleptic Gregorian comparison axis. Use PostgreSQL `numeric` for finite bounds and decimal strings in APIs. Finite input constants and shortest-path sums stay exact. Convert to floating point only for drawing, after subtracting a nearby viewport origin.

Time is dense: a strict ordering can exist without any minimum elapsed second or day. This needs explicit strict inequalities (Section 5.10); there is no “one tick” substitute for *before*.

The epoch is a coordinate convention, not a claim that a modern time standard existed in the 7th century. A versioned **normalization policy** records the epoch, the supported calendars and their variants, tolerances, and conversion rules. Every normalized value records the policy version that produced it.

### 5.2 Calendar plug-ins

A calendar plug-in implements:

- validating a date in that calendar at day, month, or year precision, including real month/day combinations;
- converting a date bucket to an axis interval with endpoint inclusivity;
- converting axis values back to labels for display;
- the elapsed-year envelope: for *N* years in that calendar, the shortest and longest possible elapsed duration (Section 5.9);
- a policy version and its documented assumptions.

**Launch plug-ins:** Gregorian (proleptic), Julian, and Hijri.

**Display:** the reader chooses display calendars; the conventions set the default (AH / CE for Islamic history). CE labels follow the historians' convention of Julian dates before 15 October 1582 and Gregorian dates from then on; the legend says so. The internal axis is always proleptic Gregorian.

### 5.3 The Hijri calendar

- **Arithmetic versus observed months.** The arithmetic (tabular) Islamic calendar gives a definite day. Historically, months began with the sighting of the new crescent, which can differ from the arithmetic calendar by a day or two. The policy therefore maps a Hijri day to its arithmetic day *widened by a tolerance* (default ±2 days, versioned in the policy). The label still shows the source's Hijri date. The author may narrow a specific date when the source settles it, for instance with a stated weekday.
- **Variant.** The policy fixes one arithmetic variant (proposed: civil epoch, 16 July 622 Julian, with the common 30-year leap pattern 2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29). Modern Umm al-Qura tables are for modern civil use and are not applied to historical dates.
- **Month and year precision.** A Hijri month or year maps to its arithmetic span, widened by the tolerance at both ends.
- **A Hijri year spans parts of two CE years.** Labels never round one into the other: “3 AH (624–625 CE).”
- **Before 1 AH,** Hijri numbering does not apply. Sources usually date such events relative to others: “13 years before the Hijra,” “in the Year of the Elephant,” “in the third year of prophethood.” The author encodes these as rules relative to anchor events using elapsed-year envelopes (Section 5.9). The display may show derived “before Hijra” (BH) labels computed from engine bounds. A month known before 1 AH (“Rabīʿ al-Awwal, in the Year of the Elephant”) cannot be placed reliably, so the author keeps it as the date's **wording**: an optional note on any date rule (`definition.note`), shown to readers beside the date and never used to bound it.
- **Intercalation before 10 AH.** Some historians argue that early Hijri dates were affected by pre-Islamic intercalation (nasīʾ). The default policy treats all Hijri dates as arithmetic plus tolerance. The author may mark a date “intercalation uncertain”; it then either widens by a tolerance the author chooses or stays pending with its original text. It is never adjusted silently.
- **Oracle.** Conversions are tested against an independent implementation and hand-checked fixtures, not only round trips.

### 5.4 Precision and interpretation

| Author input | Engine interpretation | Display |
|---|---|---|
| Exact instant | Singleton `[t,t]` | At the stated precision |
| Known Gregorian or Julian day | `[start of day, start of next day)` | Day |
| Known Hijri day | Arithmetic day widened by the policy tolerance | Original Hijri date, with CE equivalent |
| Known month (any calendar) | Month span (Hijri: widened by tolerance) | Month |
| Known year (any calendar) | Year span (Hijri: widened by tolerance) | Year, with the other calendar's span |
| “Between these dates” | Explicit window with documented endpoint interpretation | Original wording plus normalized window |
| “Around 1250” with no tolerance | Approximate label only; no hard interval | “Around 1250” |
| Relative only (“after Badr”) | No calendar bound of its own; order rule | Bounds inferred by the engine, labeled as inferred |
| Unknown date | No calendar bound | “Date unknown,” or bounds inferred through rules |

### 5.5 Year numbering

Use astronomical years internally: year 0 is 1 BCE and year −1 is 2 BCE. The UI converts to BCE/CE and AH explicitly and preserves the source's convention in the original text. Date validation rejects impossible month/day combinations.

### 5.6 Unsupported input

Unknown calendars, regnal dates (“in the fifth year of the reign of …”, unless encoded as a relative rule), and unsupported EDTF expressions can be saved as source text without becoming active numeric rules. They show “date interpretation pending.” Never flatten a disjoint set of dates into a continuous window that silently admits excluded dates.

### 5.7 Event endpoints

Every event contributes a start point and an end point:

- **Momentary:** `start = end`. An occurrence window constrains both through this equality.
- **Duration:** `start < end`. A duration may also have a minimum and maximum elapsed length.

An actual duration is treated as `[start, end)` for occupancy and viewport semantics. The uncertainty windows of its endpoints have their own inclusive/exclusive flags; these are different concepts.

Zero-length activities use the momentary kind. “Ended on 5 March,” read inclusively, needs a deliberate conversion to an exclusive end boundary appropriate to the source precision. It must not become midnight at the start of 5 March.

### 5.8 Rule vocabulary and compilation

| Product rule | Exact meaning | Compiled constraint |
|---|---|---|
| X before Y | X finishes strictly before Y begins | `X.end < Y.start` |
| X after Y | Reverse of before | `Y.end < X.start` |
| X starts before Y | Start-to-start order | `X.start < Y.start` |
| X at or before Y | Non-strict endpoint order | `X.point <= Y.point` |
| Same time | Equality between points | `X.start = Y.start` |
| X meets Y | X ends exactly when Y starts | `X.end = Y.start` |
| X contained in Y | Inclusive containment | `Y.start <= X.start` and `X.end <= Y.end` |
| X strictly during Y | Both boundaries strictly inside | Deferred; never aliased to inclusive containment |
| Gap between X and Y | Explicit elapsed separation | `min <= Y.start - X.end <= max` |
| Duration of X | Explicit elapsed duration | `min <= X.end - X.start <= max` |
| Endpoint date | Endpoint lies in a normalized window | `lo <= X.point <= hi`, with strictness from the window |
| Age at event | Entity aged *N* completed years at E | Elapsed-year envelope (Section 5.9) on `E.start - birth` |
| *N* calendar years after | Elapsed calendar years between two points | Elapsed-year envelope (Section 5.9) |
| Participation | Role implies rules | As declared by the role (Section 2.4) |
| Lifespan | Built in | `birth < death` (duration positivity) |

For duration events, the UI says which endpoints are compared. The generic “before” control uses end-to-start semantics and explains this in its help text. Rules may target a lifespan endpoint directly: “birth of ʿAlī,” “death of Abu Bakr.”

Elapsed gaps and durations accept seconds, minutes, hours, and days as exact elapsed quantities. Calendar months and years go through envelopes; they are never `n × 365.2425` days or any other average.

### 5.9 Calendar years and ages: conservative envelopes

Historical lives are mostly dated by ages and year counts: “he died at 63,” “three years after the Hijra,” “in the tenth year of prophethood.” A calendar year is not a fixed number of days, and an age relates two points that may both be uncertain. Exact calendar arithmetic between two variables is not a difference constraint, so the engine cannot represent it directly. The rule compiles instead to the tightest constant bounds that are **guaranteed to contain** the truth:

- Each calendar plug-in provides `minElapsed(N)` and `maxElapsed(N)`: the shortest and longest possible elapsed duration of *N* consecutive years in that calendar under the current policy. For Hijri this includes the month-length variation and the sighting tolerance. For Julian and Gregorian solar years, it comes from the leap-year combinations.
- **Age at an event** (“aged *N* at E,” in completed years): `minElapsed(N) <= E.start − birth < maxElapsed(N + 1)`.
- **In the *N*th year of an era** (“in the 3rd year of prophethood,” counting from an anchor A): `minElapsed(N − 1) <= X − A < maxElapsed(N)`.
- **“*N* years after”** is ambiguous in sources. The editor makes the author choose between “*N* full years after” (age form) and “in the *N*th year after” (era form), and stores the choice.
- **“About *N* years”** is an approximate label with no hard bound unless the author supplies a tolerance.
- Every age or year rule records its calendar (lunar Hijri or solar). A missing calendar is a validation error, not a default.

The envelope can be wider than the exact truth by at most a few days per conversion. That is documented, labeled in explanations (“based on 63 lunar years: between A and B days”), and never narrower than the truth. Exact calendar arithmetic is deferred (Section 16).

Displayed ages are converted back from the engine's elapsed-time bounds conservatively: “between 23 and 26 solar years.” The reader chooses lunar or solar display.

### 5.10 Strict inequalities

A closed STN alone cannot represent same-day unknown ordering or half-open calendar buckets. The engine preserves strictness using a verified symbolic-infinitesimal method (weights are pairs: a value plus a count of strict steps, compared lexicographically) or an equivalent exact difference-logic method. Research supports tractable handling of this restricted extension. Arbitrary Boolean combinations stay outside the input language. See Appendix B.

- Two unknown instants within the same day plus `A < B` are consistent.
- Two exact equal instants plus `A < B` are inconsistent.
- Neither case may be decided by subtracting a day or by a floating-point epsilon.

The correctness gate for strictness includes zero-sum cycles containing a strict edge. If symbolic weights are used, carry the strict part through path addition and cycle checks. Ordinary floating-point Bellman–Ford with a tolerance is not sufficient. This extension has not been validated by any prototype and is a required early engineering spike (Phase 1).

### 5.11 Bound representation

A possible endpoint window:

```json
{
  "lower": "1728000",
  "lowerInclusive": false,
  "upper": "5184000",
  "upperInclusive": false
}
```

Use `null` only for an unbounded side. Never use JavaScript `Infinity`, the current time, the viewport edge, or epoch zero as a substitute for an unknown date. “Normalization pending” is labeled separately; it is not an empty window.

### 5.12 Approximate wording

“Circa,” “around,” and “about” produce an approximate label, not hard bounds. An author who wants such a date to constrain the engine supplies an explicit tolerance, and the label shows that the window came from it.

## 6. Data model and storage

### 6.1 Storage categories

| Artifact | Authority | Storage | Lifetime / rebuild policy |
|---|---|---|---|
| Entity identity | Authoritative | `entities` | Stable ID and slug; archive, never reuse |
| Entity content version | Authoritative | `entity_versions` | Immutable; referenced by releases |
| Event identity and version | Authoritative | `events`, `event_versions` | Immutable versions |
| Participation version | Authoritative | `participations`, `participation_versions` | Immutable versions |
| Timing rule version | Authoritative | `timing_rules`, `timing_rule_versions` | Immutable; one active version per rule |
| Source, place | Authoritative | `sources`, `source_links`, `places` | Versioned like content |
| Reading path | Authoritative | `reading_paths`, `reading_path_items` | Versioned; referenced by reader progress |
| Workspace revision log | Authoritative history | `workspace_edits` | Retained; powers undo and audit |
| Release manifest | Authoritative | `releases`, `release_items` | Immutable consistent selection of versions |
| Current release pointer | Authoritative | `site_state` | One row; advanced atomically |
| Compiled point graph and potentials | Derived | Object artifact keyed by input hash | Recompile from rule and engine versions |
| Component result | Derived | `component_results`, `resolved_events` | Immutable, keyed by exact inputs and engine versions |
| Bound/conflict explanation | Derived | `bound_explanations` (larger payloads as objects) | Rebuildable; references immutable rule versions |
| Example arrangement | Derived presentation | Short-lived cache or object | Never authoritative |
| Screen coordinates | Presentation only | Browser memory | Discarded on layout change |
| Attachments | Authoritative bytes | Object storage + `assets` | Retained while referenced |
| Exports | Generated | Object storage + `exports` | Release-pinned; expiration recorded |
| Reader state (MVP 1) | Reader-owned | Browser storage | Same schema as MVP 2 tables (Section 12) |
| Reader state (MVP 2) | Reader-owned | Separate `reader_*` tables | Deleted with the account |

### 6.2 Authored content

```mermaid
erDiagram
    ENTITIES ||--o{ ENTITY_VERSIONS : has
    ENTITIES ||--|| EVENTS : owns_lifespan
    EVENTS ||--o{ EVENT_VERSIONS : has
    ENTITIES ||--o{ PARTICIPATIONS : takes_part
    EVENTS ||--o{ PARTICIPATIONS : involves
    EVENTS ||--o{ TIMING_RULES : constrained_by
    TIMING_RULES ||--o{ TIMING_RULE_VERSIONS : has
    PLACES ||--o{ EVENT_VERSIONS : located_at
    SOURCES ||--o{ SOURCE_LINKS : cited_by
    READING_PATHS ||--o{ READING_PATH_ITEMS : contains
    EVENTS ||--o{ READING_PATH_ITEMS : appears_in
    EVENTS ||--o{ EVENT_ASSETS : references
    ASSETS ||--o{ EVENT_ASSETS : attached_to
```

### 6.3 Releases and results

```mermaid
erDiagram
    SITE_STATE ||--|| RELEASES : points_to
    RELEASES ||--o{ RELEASE_ITEMS : pins
    RELEASES ||--o{ RELEASE_COMPONENTS : uses
    COMPONENT_RESULTS ||--o{ RELEASE_COMPONENTS : reused_by
    COMPONENT_RESULTS ||--o{ RESOLVED_EVENTS : contains
    RESOLVED_EVENTS ||--o{ BOUND_EXPLANATIONS : explained_by
    RELEASES ||--o| RELEASES : parent
```

A release pins exactly one version of every included entity, event, participation, rule, source, and reading path. Earlier versions are audit history, not competing interpretations. A component result can be reused by later releases when its timing inputs are unchanged. Its input hash covers event kinds, active normalized rules, implied participation rules (role key and enabled flag), and the policy, compiler, and solver versions. It excludes titles, descriptions, participation headlines and narratives, and sources, so editorial changes never force re-solving.

### 6.4 Required fields

**Entities**

```text
entities: id, slug, entity_type, lifespan_event_id, created_at, archived_at,
          redirect_to_entity_id (set when archived as a duplicate)
entity_versions: entity_id, revision, display_name,
                 names (structured payload validated by the conventions' name schema),
                 aliases, summary, body, is_ongoing, honorific_key,
                 imagery_policy, created_at
```

**Events**

```text
events: id, slug, owner_entity_id (set for lifespans only), created_at,
        archived_at, redirect_to_event_id
event_versions: event_id, revision, title, summary, body,
                kind (momentary | duration),
                display_class (event | period | phase | tenure | residence | lifespan),
                place_id, created_at
```

**Participations**

```text
participations: id, created_at, archived_at
participation_versions: participation_id, revision, entity_id, event_id,
                        role_key, role_label, headline, narrative,
                        editorial_order, implied_rules_enabled, created_at
```

`headline` is a short plain-text line shown on lane marks and participant lists. `narrative` is the entity's own account of its part, in the same rich-text format as event bodies (Sections 7.9 and 7.10). Participation sources use `source_links` with `target_type = participation`. At most one current participation exists per `(entity_id, event_id, role_key)`.

Events never store a list of participants, and participants never get their own copy of an event (Section 2.9). The participant list of an event is always the set of participation rows that reference it.

**Timing rules**

```text
timing_rules: id, created_at, archived_at
timing_rule_versions:
  rule_id, revision
  kind, definition_schema_version
  event_a_id, event_a_endpoint, event_b_id (optional), event_b_endpoint
  definition (validated structured payload)
  original_text, source_calendar, source_precision, year_count_form (age | era)
  normalization_state, normalization_policy_version
  created_at
```

Rule kinds have separate validated payload schemas: occurrence window, endpoint window, endpoint order, elapsed gap, duration, equality, containment, age, and elapsed calendar years. A date rule's payload holds the original date components and, when available, the normalized bounds. A relation rule declares its endpoints. One author rule may compile to several primitive inequalities.

Typed API schemas and write-time validation are mandatory; the payload is not a general-purpose constraint language. Foreign keys establish event identity. The publish step verifies that every referenced event and endpoint is in the release.

**Sources, places, reading paths, revisions**

```text
sources: id, kind, title, author, locator, url, note, created_at
source_links: source_id, target_type, target_id, created_at
places: id, name, original_script_name, approx_lat, approx_lon, created_at
reading_paths: id, slug, title, summary, perspective_entity_id (optional),
               created_at, archived_at
reading_path_items: path_id, revision, position, target_type, target_id, narrative,
                    perspective_entity_id (optional; overrides the path's)
workspace_edits: id, created_at, summary, changed_records, readiness_changes
```

**Current revision and derived columns (M75)**

Every identity table that has versions (`entities`, `events`, `participations`, `timing_rules`, `sources`, `places`, `reading_paths`, `featured_comparisons`, `passages`) also has `current_revision`, the highest revision of its versions. The database keeps it (one trigger on each version table, so a save, an undo, and an import all keep it right), and a read of "the current version of these items" fetches one row per item through the table's `tw_current_*_versions` function instead of every revision of every item. A rich-text field is stored as the document, its schema version, and its references (`body`, `body_schema_version`, `body_refs`, and the same for `about`, `narrative`, and `note`). The plain-text and search copies that older versions also stored are gone, because nothing read them: reader search reads `release_search_documents` (Section 7.10), and the pickers read `name_search` and `title_search`. A participation keeps `narrative_text`, which the path editor shows an excerpt of. The identity rows and version tables above list the content columns, not these.

**Releases and results**

```text
releases:
  id, number, parent_release_id, input_hash
  conventions_version, normalizer_version, compiler_version, solver_version
  notes, created_at, published_at

release_items: release_id, item_type, item_id, revision

site_state: current_release_id, updated_at

component_results:
  id, input_hash, normalizer_version, compiler_version, solver_version
  point_count, edge_count, graph_artifact_key, created_at

resolved_events:
  component_result_id, event_id
  start_window, end_window, start_bound_kind, end_bound_kind
  possible_extent, definite_core
  explanation references
```

Endpoint classifications are `exact`, `bounded`, `lower_only`, `upper_only`, and `unbounded`. Display status combines these with the event kind and normalization status; a single “anchored” Boolean loses important distinctions. `possible_extent` and `definite_core` follow Section 10.4. For momentary events, `definite_core` is empty; no duration bar is drawn.

### 6.5 Core SQL shape

This is a sketch of the timing output path, not a complete migration. PostgreSQL continuous `numrange` preserves explicit inclusivity and exact singleton ranges.

```sql
CREATE TABLE component_results (
  id uuid PRIMARY KEY,
  input_hash text NOT NULL,
  normalizer_version text NOT NULL,
  compiler_version text NOT NULL,
  solver_version text NOT NULL,
  point_count integer NOT NULL CHECK (point_count >= 0),
  edge_count integer NOT NULL CHECK (edge_count >= 0),
  graph_artifact_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (input_hash, normalizer_version, compiler_version, solver_version)
);

CREATE TABLE resolved_events (
  component_result_id uuid NOT NULL REFERENCES component_results(id),
  event_id uuid NOT NULL REFERENCES events(id),
  start_window numrange NOT NULL,
  end_window numrange NOT NULL,
  start_bound_kind text NOT NULL CHECK (start_bound_kind IN
    ('exact', 'bounded', 'lower_only', 'upper_only', 'unbounded')),
  end_bound_kind text NOT NULL CHECK (end_bound_kind IN
    ('exact', 'bounded', 'lower_only', 'upper_only', 'unbounded')),
  possible_extent numrange NOT NULL,
  definite_core numrange NOT NULL,
  PRIMARY KEY (component_result_id, event_id),
  CHECK (NOT isempty(start_window)),
  CHECK (NOT isempty(end_window)),
  CHECK (NOT isempty(possible_extent))
);

CREATE TABLE release_components (
  release_id uuid NOT NULL REFERENCES releases(id),
  component_result_id uuid NOT NULL REFERENCES component_results(id),
  PRIMARY KEY (release_id, component_result_id)
);

CREATE INDEX resolved_possible_extent_gist
  ON resolved_events USING gist (possible_extent);

CREATE INDEX resolved_start_window_gist
  ON resolved_events USING gist (start_window);

CREATE INDEX resolved_event_lookup
  ON resolved_events (event_id, component_result_id);
```

The publish validator guarantees exactly one component result for every included event, and no missing or overlapping memberships. Foreign keys alone do not establish these cross-row invariants. Reject non-finite numeric constants at the API and storage boundary.

### 6.6 Correct range construction

```sql
-- Exact instant: nonempty singleton.
SELECT numrange(100, 100, '[]');

-- A known normalized day: the whole bucket, not an exact midnight.
SELECT numrange(0, 86400, '[)');

-- Strictly after an instant, with no known upper limit.
SELECT numrange(100, NULL, '()');

-- No absolute bounds; retrieved separately as unplaced.
SELECT numrange(NULL, NULL, '()');
```

Never use the default half-open range for an exact point. Preserve both inclusion flags from engine output. An empty possible window is an error and blocks publication.

### 6.7 Indexing

- Index participations by `entity_id` and by `(event_id, editorial_order, entity_id)`; the second index serves paginated participant lists on large events.
- Index release items by `(release_id, item_type, item_id)`.
- Index rule references in both endpoint directions for dependency discovery.
- Use range indexes to find calendar candidates, then apply exact query semantics.
- Keep interval queries and unplaced queries separate. A fully unbounded range must not match every date search.
- Deduplicate event IDs before pagination in merged mode. In lane mode, paginate event payloads separately from participation marks.
- Index slugs and name aliases for search, with diacritic-insensitive matching.

### 6.8 Example viewport query

For a comparison within one pinned release, `selected_participations` is the set of participations of the selected entities in that release:

```sql
WITH selected_events AS (
  SELECT DISTINCT event_id FROM selected_participations
)
SELECT r.*
FROM selected_events e
JOIN resolved_events r ON r.event_id = e.event_id
JOIN release_components rc
  ON rc.component_result_id = r.component_result_id
WHERE rc.release_id = :release_id
  AND NOT (r.start_bound_kind = 'unbounded'
           AND r.end_bound_kind = 'unbounded')
  AND r.possible_extent && numrange(:view_start, :view_end, '[)');
```

This is candidate retrieval only. Ordering, limits, exact filters, and a release-bound cursor belong to the read service. Fetch participations separately for the returned event IDs, so a shared event appears in each participant's lane without duplicating its payload. Periods are fetched as their own small set, since they are drawn across all lanes.

## 7. Authoring, checking, and publishing

### 7.1 Editing experience

- **Entity editor:** names following the conventions' name schema, type, summary, honorific, imagery policy, lifespan rules (birth and death, or founding and end), and an “ongoing” flag.
- **Event editor:** content, kind, display class, place, date, before/after, duration, participants with roles, and sources. Each rule shows a plain-language explanation of what it means. Each participant row expands to that participant's headline, narrative, and sources, and can be previewed as the event will read from that participant's perspective.
- **Splitting a part into its own event:** participations have no timing of their own. When the author wants to give one participant's part a date or an order, the editor offers to create a sub-event with that participant, contained in the shared event (Section 2.9), and to move the relevant narrative into it.
- Adding an existing event or entity references its ID; creating one allocates a new ID. Possible duplicates are suggested (similar names or titles), but merging is always an explicit action.
- Editing a shared event shows every entity lane and reading path it appears in.
- Bodies, narratives, and path notes are written in the rich-text editor described in Section 7.9.
- Replacing a date or relation creates a new rule version; removing a rule removes it from the workspace. Old and new versions are never both active.

### 7.2 Live checking

After each save, the engine re-checks the affected groups, in the author's browser for instant feedback, and reports:

- **Consistent:** everything can hold. The editor shows resulting bounds.
- **Contradiction:** the exact conflicting chain of rules, including any built-in rules from roles or lifespans, with each rule linked for editing.
- **Pending interpretation:** rules whose dates are saved as text but not yet normalized. These are inactive and do not block publishing; readers see “date interpretation pending.”

The workspace is saved regardless of the check result. Readers are unaffected until the next publish.

### 7.3 Revisions and undo

Every save writes immutable versions and one `workspace_edits` record. Undo creates a new revision that restores a prior state; it never deletes history. Kept history also makes later multi-author support straightforward (Appendix A).

### 7.4 Readiness

Each entity, event, and reading path is marked **ready** or **draft**. A publish includes only ready items; drafts let the author work on new material while publishing corrections elsewhere. Excluding a draft also excludes its participations and the rules that target it, and the release candidate is checked again. A ready rule that refers to a draft event blocks publishing with a clear message.

### 7.5 Publishing protocol

1. The author requests a publish, with optional release notes.
2. Build the candidate manifest from the current versions of all ready items.
3. Validate references: every rule target is in the manifest, every entity has a lifespan, and nothing references an archived item.
4. Normalize, compile (including implied role rules and lifespan rules), group, and solve every group. Reuse component results whose input hash matches.
5. If any contradiction or empty window remains, stop and show the list. Nothing is published.
6. Write immutable component results, explanations, graph artifacts, and the manifest. These are unreachable until the pointer moves.
7. In one short transaction, check that `site_state.current_release_id` still equals the candidate's parent (this guards against a double click or two open tabs), then advance it.
8. Purge the read API cache for release-independent routes. Generate optional artifacts such as exports and the sitemap.

Readers see either the old release or the new one, never a mix. A crash or timeout is reported as a processing failure, not a historical contradiction, and leaves the current release in place.

### 7.6 Workspace states

```mermaid
stateDiagram-v2
    [*] --> Saved
    Saved --> Consistent: Engine check passes
    Saved --> Contradiction: Rules cannot all hold
    Contradiction --> Saved: Author edits
    Consistent --> Saved: Author edits
    Consistent --> Publishing: Publish requested
    Publishing --> Released: Full check passes and pointer advances
    Publishing --> Contradiction: Full check finds a conflict
    Publishing --> Failed: Crash or timeout
    Failed --> Publishing: Retry
    Released --> Saved: Author edits
```

### 7.7 Content-only edits, archiving, and deletion

- Adding or removing a participation with role `none`, or editing titles, bodies, and sources, needs no solving. It still produces new versions in the next release.
- Removing an entity from an event removes only that participation.
- Archiving an entity or event checks its participations, reading paths, and rules first. Nothing is cascade-deleted, and no constraint is silently discarded.
- An archived item stays resolvable: its public URL shows a short notice, or redirects when it was archived as a duplicate of another item (`redirect_to_*`). Saved links and reader progress keep working.
- Deleting a rule rebuilds the affected groups from the remaining authoritative versions.
- Deleting an asset is separate from deleting an event and respects references.

### 7.8 Import

The author can bulk-import entities, events, participations, rules, and sources from JSON or CSV files that mirror the API schemas. This supports transcribing a source in a spreadsheet first. Imports land in the workspace as drafts and go through exactly the same validation and checks as manual edits. Imported IDs and slugs must be stable, so re-importing an updated file updates the records instead of duplicating them.

### 7.9 Rich text: what the author can write

Event and entity bodies, participation narratives, and reading-path notes are rich text. Titles, Arabic titles, headlines, summaries, place, and the page look are separate plain fields, edited with ordinary inputs.

**The editor.** Rich text is edited in Tiptap, an MIT-licensed editor library built on ProseMirror. The author sees formatted text as they type, not Markdown source. Tiptap provides the editing engine; the toolbar, pickers, and panels are built in the app's own design. No paid Tiptap services are used: there is one author, so real-time collaboration is not needed (Appendix A).

The design canvas has two versions of the event editor. The Tiptap screens, **W6t** (web) and **M8t** (mobile), are the ones to build. The earlier Markdown screens, **W6** and **M8**, stay on the canvas as reference only.

**Tools per field.** Each field gets only the tools that suit it. One editor setup per field defines both its toolbar and the content its schema accepts, so a tool that is absent cannot be pasted in either.

| Field | Screens | Tools available |
|---|---|---|
| Event body (“The story”) | W6t section 4, M8t | Text style (body, section heading, subheading), bold, italic, bulleted and numbered lists, person or group mention, event link, honorific, quotation, image, drawing, video, optional citation, undo and redo |
| Entity body | W14 | Same as the event body |
| Participation narrative (“His account of his part”) | W6t section 3 | Bold, italic, mention, event link, honorific. No headings, media, or quotations: a part stays short, and media belong to the shared event |
| Reading-path note | W15 | Bold, italic, mention, event link, honorific |

**Shortcuts.** Typing `##` starts a section heading, `###` a subheading, `>` a quotation, and `-` or `1.` a list. `@` or `[[` opens the people picker and `#` the event picker. Bold, italic, undo, and redo use the usual keyboard shortcuts. Every toolbar action can also be reached from the keyboard. Hints for these shortcuts appear under the editor.

**Mentioning people, polities, and groups.**

- The picker matches every name form and alias in any script, ignoring diacritics, using the same matcher as search (Section 6.7). Typing “siddiq” finds Abu Bakr.
- Each suggestion shows its thread color, kind, and a short line that tells same-named entities apart. M8t shows two people called Abū Sufyān.
- Choosing a suggestion inserts a mention that stores only the entity ID (Section 7.10). In the editor it appears as a chip with the thread color.
- Esc keeps the typed text as plain text. **+ New person** creates a draft entity with that name without leaving the editor. Like any draft, it must be marked ready before a release can include text that mentions it (Section 7.4).
- When a typed plain-text name matches a known entity, the editor marks it quietly and offers “Make this a mention”. It never converts names on its own: the author decides what the text says.

**Linking events.** `#`, the **Event** button, or selecting text and choosing **Link an event** opens the event picker. It shows each event's date range and placement. The link stores only the event ID.

**Honorifics.**

- A mention of an entity that has an honorific key (Section 11.3) carries its honorific automatically. Typing ﷺ, “(pbuh)”, or “peace be upon him” right after such a mention is absorbed rather than doubled.
- The same text typed after a plain name becomes an `honorific` node, so readers can switch its form in display settings (W12).
- The author can still type the honorific as literal text. If they do, readers' display settings cannot change it, and the editor says so.

**Quotations.** A quotation block holds the translation, an optional original in Arabic script, and a reference such as “Qur'an 33:10”. The reference may be a linked source. The original is laid out right to left in the Arabic typeface.

**Images and drawings.**

- **Adding an image:** use **Media**, drag a file in, or paste it. The upload follows Section 13.1: a placeholder appears at the cursor and becomes the image once the file is verified.
- **Before publishing,** every image needs a caption and a classification (map, place, manuscript, calligraphy, object, or photograph of a person). Saving is never blocked by a missing caption or classification.
- **Imagery policy:** a warning appears in the editor as soon as an image conflicts with an involved entity's policy (Section 11.7), and the publish step enforces the policy.
- **Image toolbar:** a selected image has its own toolbar to change the classification, switch between column width and full width, edit a drawing, or remove the image.
- **Drawings:** **Draw a sketch** opens a separate drawing tool that saves an SVG asset. **Edit drawing** reopens it. Tiptap only places the result in the text.
- **The event's media list** (W6t section 5) shows, for each asset, whether it appears in the story and where. **Insert at cursor** places it there. Removing an image from the text does not delete the asset (Section 7.7).
- **PDFs** attach to the event and can be cited, but they are not embedded in the text.

**Video.** Pasting a YouTube link inserts a video block, keeping the link's start time; the author can add an end time. Readers see a still image and play only the cited span. The same start and end time format is used to cite video sources (W2, W6).

**Citations.** Sources are cited mainly in the structured source lists (“Sources for his part”, “Sources for the battle”, “Cited for the date”). An inline citation marker is optional, for a claim that needs its source at that exact point. It refers to a source record and a locator, never free text.

**Pasting.** Pasted content is converted to the field's schema. Formatting the field does not allow is dropped, and links to outside websites become plain text; outside material is cited as a source instead. Pasted images go through the normal upload. The server validates every saved document against the schema again.

**Mixed directions.** Each block sets its direction from its content, and Arabic phrases inside English text are isolated, so punctuation and numbers stay in the right place (Section 10.9).

**Saving and undo.**

- Edits are kept in a working copy every few seconds, in the browser and on the server, so nothing is lost if the tab closes.
- A new immutable version (Section 7.3) is written when the author saves or leaves the editor. Autosaving does not create a version for every pause.
- Undo inside the editor covers the current editing session. Workspace undo restores earlier versions.
- A status line under the editor shows the save state, the word count, how many people are mentioned, and how many media items the text contains.

**Previews.**

- **Preview as a reader** renders the draft with the public renderer (Section 7.10). Display choices can be switched there: script, honorific form, and light or dark appearance.
- **Preview as ʿAlī** on a participant row shows the perspective view (Section 2.9) built from the draft.

**Moving text into a sub-event.** **Make a sub-event** (Section 7.1) moves the participant's narrative, or a selected part of it, into the new sub-event's participation. Mentions, links, and media travel with it unchanged.

**Mobile.** On a phone (M8t), the story opens as a full-screen editor reached from the event form, with **Edit** and **Preview as a reader** modes. The toolbar docks above the keyboard with touch targets of at least 44 px. Suggestions appear as a docked list rather than a floating menu. Every action is a visible button; nothing depends on a gesture.

**Attention list.** Missing captions or classifications, mentions or links to draft items, plain names that look like mentions, and unresolved `[[Name]]` text from imports appear in the workspace's attention list (W13). They never block saving.

### 7.10 Rich text: storage, checks, and rendering

**Storage.** Each rich-text field is stored as ProseMirror JSON in a `jsonb` column on its version row, with `*_schema_version` beside it, so every save remains one immutable version (Section 7.3). The schema allows only these node types:

| Node or mark | Stores | Rendered as |
|---|---|---|
| Paragraph, section heading, subheading, lists, bold, italic | Text | Standard HTML |
| `entityMention` | Entity ID only | The name and honorific in the reader's chosen script and form (Section 11); follows `redirect_to_entity_id` |
| `eventRef` (mark) | Event ID only | A release-pinned link; follows `redirect_to_event_id` |
| `honorific` | Honorific key | The reader's chosen form |
| `quotation` | Translation, optional original, reference text or source ID | A quotation block, with the original laid out right to left |
| `image` | Asset ID, caption, classification, width | A figure with a CDN `srcset` under release-pinned paths (Section 13.1) |
| `video` | Provider, video ID, start and end times | A still with a play button, playing only the cited span |
| `citation` (optional) | Source ID and locator | A note marker linked to the sources list |

Names, honorifics, and URLs are never stored inside the text. A new node type requires a schema version bump. The renderer never drops a node type that any retained release still uses.

**Derived on save.** The server walks the JSON and stores:

- the referenced entity, event, source, and asset IDs;
- for a participation's account only, a plain-text copy, which the path editor shows an excerpt of.

Until M75 every field also stored a plain-text copy and a normalized copy (diacritics and ʿ/ʾ removed) on its version row. Nothing read them, so they were dropped. The search index is built at publish time, from the field's JSON: mentions contribute every alias of the mentioned entity, so a Latin query also finds prose that names someone in Arabic script, and a renamed entity is searchable under its new name.

**Publishing checks.** The publish step (Section 7.5) applies the imagery policy and the reference checks to the asset and entity IDs found inside rich text, as well as to `event_assets`. A mention or link to an item that is not in the release candidate blocks publishing with a clear message, just as a rule targeting a draft does. So does an image without a caption or classification.

**One renderer.** A single renderer package turns JSON into HTML. It runs in the author's browser for “Preview as a reader” and “Preview as ʿAlī”, and on the server at publish time. Like the timing engine (Section 4.2), it must run in both places. Published HTML is cached per pinned version. Reader display choices (script, honorific form) are applied to marked-up mentions and honorifics in the browser, so one cached copy serves every reader.

**Import.** CSV and JSON imports (Section 7.8) accept Markdown in rich-text columns and convert it to JSON. `[[Name]]` resolves to a mention when exactly one entity matches; otherwise it is left as plain text and flagged on the import report and in the attention list.

## 8. Timing engine

### 8.1 Engine contract

```text
Input:
  exact selected input versions (rules, event kinds, participations with role properties)
  normalized constants with explicit endpoint strictness
  engine, compiler, and normalization-policy versions

Output on success:
  group membership
  feasible start/end windows, including open and unbounded sides
  references to the rules explaining each bound
  the compiled point graph and a feasible potential function, for order and difference queries
  optional validated feasible assignment

Output on inconsistency:
  a concrete incompatible set of rule versions (author rules and built-in rules)
  no publishable windows for the affected group
```

### 8.2 Compilation

For `lo <= B − A <= hi`, a closed upper bound contributes edge `A → B` with weight `hi`, and a closed lower bound contributes `B → A` with weight `−lo`. Strictness is preserved on each edge. Built-in rules are generated as named rules, so explanations can tell them apart from author rules:

- momentary equality (`start = end`);
- duration positivity (`start < end`), including lifespans;
- implied participation rules from role properties (Section 2.4);
- elapsed-year envelopes from age and year-count rules (Section 5.9).

### 8.3 Grouping

Connected groups are computed from **all** event-to-event constraints: before, equality, gaps, containment, ages, implied participation rules, and lifespans. The fixed calendar origin is excluded from grouping; each group gets its own origin during solving. Unrelated dated events do not form one group merely because both have dates.

Because participations link entities to everything they took part in, central figures will connect much of the dataset into one large group. Plan for that (Section 8.4) instead of relying on many small groups.

The before-graph between events and the engine's weighted point graph are different. The point graph legitimately has cycles; check for inconsistent weighted cycles rather than rejecting every graph cycle.

### 8.4 Solver progression

1. Build a small exact reference solver with strictness-aware all-pairs closure.
2. Keep it as the oracle for bounded-size randomized tests.
3. Build the production path with single-source shortest paths: a consistency pass from a synthetic super-source that reaches **every** point (not only points reachable from dated anchors), which also yields a feasible potential function; then shortest paths from and to the origin for calendar bounds.
4. Handle strictness and unattained infima and suprema explicitly. Verify that potential-based reweighting stays valid with symbolic strict weights.
5. Answer order and difference queries on demand from the point graph and potentials, using single-source shortest paths from the queried points (Section 8.5). Do not store full all-pairs closures for large groups.
6. For live checking, maintain the potential function incrementally so a single edit does not re-solve the whole group from scratch.
7. Cache results by input hash and engine, compiler, and normalizer versions.

Do not choose an algorithm from benchmark speedup ratios alone. Benchmark identical graphs, shuffled insertion orders, dense and sparse cases, partially anchored groups, one dominant large group, and realistic edits. Track total work across groups as well as the largest group.

**Planning assumptions (to be checked in Phase 6):** MVP 1 dataset of about 50 entities and 500 events; long-term up to about 1,000 entities, 10,000 events, and 30,000 rules.

### 8.5 Derived outputs for readers

| Output | How it is computed | Used by |
|---|---|---|
| Calendar windows per endpoint | Shortest paths from and to the group origin | Lanes, viewport queries |
| Pairwise order (`before`, `after`, `same_time`, `unknown`) | `X <= Y` is entailed when the tightest bound on `X − Y` is `<= 0` (strictly `< 0` for `X < Y`) | Order labels, cross-section status |
| Difference bounds | Tightest bounds on `Y − X` from shortest paths between the two points | Ages, “how long after” |
| Explanations | Predecessor and witness information from those paths | Explanation panels |

Cross-section queries at an event E need two single-source runs (forward and backward from E's start point). Those runs give bounds on every entity's birth and death relative to E. They are cheap, and their results are cached per release.

### 8.6 Explanations

Each finite bound has a derivation such as:

```text
ʿAlī was born before the Battle of Badr because:
  ʿAlī took part in the Battle of Badr (role: combatant).
  A combatant exists during the event (built-in rule).
```

Store the immutable rule-version references and the predecessor or witness information needed to reconstruct it. Keep readable text separate from the underlying proof, so localization never changes the mathematical artifact. A conflict explanation shows an actual incompatible chain and does not claim to be the smallest possible conflict.

### 8.7 One possible arrangement

An optional mode, labeled **“One possible arrangement,”** chooses a complete feasible assignment, verifies every active rule against it, and uses its coordinates only for display.

The midpoint shortcut that works for fully bounded closed networks fails with strict or open constraints. For example, `0 <= X < Y <= 1` gives X and Y individual windows with the same midpoint, which violates strict order. So this mode uses a validated joint witness from the strict-aware engine. A heuristic is acceptable only if its result passes the full rule checker.

If the witness uses exact rational coordinates, store numerator and denominator strings, and keep pixel approximations separate. A group with no calendar anchor stays in the relative-order panel. A layout-only origin may organize that panel but never becomes a stored date.

## 9. Public reading experience: queries and API

### 9.1 Release pinning

- A reader session fetches the current release ID once and uses it for every request in that session, so a publish never changes what a reader sees mid-session.
- A shared link without a release parameter resolves against the latest release. A link with a release parameter resolves against that release while it is retained (Section 13.3), and otherwise falls back to the latest release with a notice.
- All read responses are keyed by release ID, so they cache indefinitely.

### 9.2 Comparison assembly

```mermaid
flowchart LR
    Selection["Selected entity IDs"] --> Pin["Pin current release"]
    Pin --> Parts["Load participations, lifespans, phases, tenures"]
    Parts --> Dedupe["Deduplicate event IDs"]
    Dedupe --> Results["Load resolved timing; query visible candidates"]
    Results --> Periods["Add period bands"]
    Periods --> Payload["Lanes, events, participations, order summaries"]
    Payload --> Render["Compute screen layout"]
```

Constraining events outside the selection still determine bounds, because the bounds were computed over the whole release.

### 9.3 Cross-section (“life at a moment”)

The reader places a cursor at one of:

- **an event** (“at the Battle of Uḥud”), which uses engine order and difference bounds and is the most precise;
- **a calendar instant or day**, which uses calendar windows;
- **a calendar span** (“during 3 AH”), which uses possible/definite overlap semantics (Section 9.4).

For each selected entity, the cross-section reports:

| Field | Values |
|---|---|
| Status | `alive`; `not_yet_born`; `deceased`; `begins_during` / `ends_during` (for an event cursor with duration); `possibly` with what is known (for example, “born before; may have died before or after”) |
| Age | A range from difference bounds, converted conservatively to the chosen year type; omitted when no bound exists |
| Roles | The entity's participations in the cursor event, if any |
| Office and residence | Tenures and residences that definitely or possibly contain the cursor |
| Era | Periods that definitely or possibly contain the cursor |

For an event cursor E, an entity is `alive` when both `birth <= E.start` and `E.start <= death` are entailed. It is `not_yet_born` when `E.end < birth` is entailed, and `deceased` when `death < E.start` is entailed. Anything else is `possibly`, with the entailed parts stated. Ongoing entities have no death point, so only the birth side applies.

### 9.4 Query semantics

| Query | Meaning |
|---|---|
| Momentary event possibly in window | Its feasible occurrence set intersects the window |
| Momentary event definitely in window | Its entire feasible occurrence set lies inside the window |
| Duration possibly active in window | Some feasible interval overlaps the window |
| Duration definitely active at instant t | Every feasible interval contains t |
| Duration started in window | Possible/definite semantics applied to the start window |
| Event possibly / definitely in a period | Order and containment entailment between the event and the period's endpoints |
| Unplaced | No usable absolute bounds; returned separately |

The possible occupancy envelope can drive “possibly active” retrieval. “Definitely overlaps a window” is a different predicate and is not equivalent to checking the definite core, which can be empty even when every feasible interval overlaps a broad window. Add it only as an engine-backed predicate.

For momentary pairs, return `before`, `after`, `same_time`, or `unknown`. For duration events, return the requested endpoint relation; do not claim that point-order semantics apply to whole intervals.

### 9.5 API shape

**Author API** (authenticated, author role only):

| Endpoint | Responsibility |
|---|---|
| `POST /author/edits` | Save a batch of changes; returns the check status. With `?eventId=` (and optionally `entityId=`) it also returns what the rules solve that event to, from the same plan as the check (M74) |
| `POST /author/edits/unchecked` | The same save, returning no check: the workspace screen's Draft/Ready toggle, which reads a check when it refreshes (M74) |
| `GET /author/check` | Current consistency status, contradictions, and pending interpretations |
| `POST /author/imports` | Import a JSON or CSV file into the workspace as drafts |
| `POST /author/releases` | Publish; returns an operation ID |
| `GET /author/operations/{id}` | Publish progress or failure |
| `GET /author/releases` | Release history and notes |
| `GET /author/session` | `200` for the signed-in author, `401` for anyone else; the public weave asks it in the browser to show "New event", so public pages never read a cookie |

**Public read API** (anonymous, read-only, cacheable `GET` routes):

| Endpoint | Responsibility |
|---|---|
| `GET /releases/current` | The current release ID |
| `GET /r/{release}/search?q=` | Search entities and events by any name form |
| `GET /r/{release}/entities/{id}` | Entity summary, names, lifespan, phases, tenures, participations |
| `GET /r/{release}/comparison?entities=…&from=…&to=…&mode=…` | Lanes, events, participations, and period bands for a viewport |
| `GET /r/{release}/cross-section?entities=…&at=event:{id}` or `at=date:{value}` | Cross-section per entity |
| `GET /r/{release}/events/{id}?perspective={entityId}` | Timing, shared content, sources, explanations; the perspective entity's participations with narratives first; the first page of other participants with roles and headlines |
| `GET /r/{release}/events/{id}/participants?cursor=…` | Further pages of participants with roles and headlines |
| `GET /r/{release}/order?a=…&b=…` | What is known about the order of two endpoints |
| `GET /r/{release}/paths/{id}` | A reading path with narrative and resolved timing |
| `GET /r/{release}/unplaced?entities=…` | Relative-order groups with no calendar bounds |
| `GET /r/{release}/exports/{format}` | Release-pinned public export |

MVP 2 adds `/me/…` routes (Section 12) and changes none of these.

Representative comparison response, with synthetic axis values:

```json
{
  "release": "release-42",
  "axis": {"unit": "second", "policyVersion": "civil-axis-v1",
           "displayCalendars": ["hijri", "ce"]},
  "lanes": [
    {"entityId": "ali", "type": "person", "lifespanEventId": "ali-lifespan"},
    {"entityId": "abu-bakr", "type": "person", "lifespanEventId": "abu-bakr-lifespan"}
  ],
  "events": [{
    "id": "hijra",
    "title": "Hijra",
    "kind": "duration",
    "displayClass": "event",
    "timing": {
      "start": {"lower": "1728000", "upper": "4320000",
                "lowerInclusive": true, "upperInclusive": false},
      "end": {"lower": "1814400", "upper": "4406400",
              "lowerInclusive": true, "upperInclusive": false},
      "status": "bounded",
      "basis": "source",
      "explanationId": "explanation-hijra-42"
    }
  }],
  "participations": [
    {"entityId": "abu-bakr", "eventId": "hijra",
     "role": "companion", "roleLabel": "Companion on the journey",
     "headline": "Accompanied the Prophet ﷺ on the journey"},
    {"entityId": "ali", "eventId": "hijra",
     "role": "stayed-behind", "roleLabel": "Stayed behind in Mecca",
     "headline": "Slept in the Prophet's ﷺ bed; returned entrusted goods"}
  ],
  "periods": [{"id": "medinan-phase", "eventId": "medinan-phase"}],
  "dateNotes": {"hijra": {"precision": "day", "approximate": [], "pending": []}},
  "orderSummary": {"ali-emigration,hijra.start": "after"},
  "nextCursor": null
}
```

`dateNotes` lists, for the events that have something to say, what the release's date rules add to the timing: the source `precision` of a momentary event's own date (a known month or year is drawn as a bucket, not a placed range; it applies only while the timing's `basis` is `source`), approximate wording (`"around 595"`), and the text of a date still pending interpretation. None of it carries a bound.

Identifiers are illustrative. Comparison payloads carry participation headlines but never narratives, so a payload's size depends on the selection and viewport, not on how much has been written about each participant; narratives load with the event detail route. Authoritative timing has no `displayDate`. A requested example arrangement comes in a separate `arrangement` object labeled `illustrative`, with its own version and release ID.

### 9.6 Shareable URLs

A comparison URL encodes entity IDs (with slugs for readability), mode, cursor (`event:` or `date:`), zoom window, display calendars, year type for ages, the open event and its perspective entity if any, and optionally a release. Slugs may change; old slugs redirect to the canonical ID-based route. The same encoded state is what MVP 2 stores as a saved comparison.

As built (M39), the weave is `/r/{n}/weave?entities=…` with: `mode` (`lanes` or `merged`); `zoom`, a level from 0 (widest) to 100 (closest), each level a whole number of seconds to a pixel (8,000,000 at level 0, each level closing in by 10000/10475, so about 4 to 400 pixels a year), counted from a fixed origin so weaving a life in never moves anyone's events; `cursor=event:{id}`, the event the weave opens scrolled to; `shared=1`, shared moments only; `bands`, the bands of passages that are on (`revelation`, `hadith`, comma-separated; as built in M56, none is the default and a name that is not a band is off); and `from`/`to`, the window the view first shows (it scrolls the canvas and does not filter what is drawn). As built (M41), `open={id}` is the event open in the pane (the right pane on the web, a full sheet on a phone) and `as={id|everyone}` the entity it is read as; with no `as` the event is read as everyone, and opening an event sets `cursor` to it too. An `open` that is not drawn in the weave is ignored, and an `as` that does not take part in the open event reads as everyone. The address follows the view. "Compare with…" is `/r/{n}/compare?entities=…&event={id}&zoom=…`, which lists who took part in that event and who shared the most events with the first life, and opens the weave with the lives picked.

As built (M44), a link is the page's address with two changes, made by "Share this view" in the display settings panel (`shareLink`, `src/shared/model/share-link.ts`):

- **The edition.** Every page lives at `/r/{n}/…`. An unpinned link (the default) is `/latest/{page}?{query}`, which redirects (307, never stored) to the same page and query in the live release; "Keep this exact edition of the data" keeps `/r/{n}/…`. A `/r/{n}/…` page whose release is not published (retired) redirects to the same address in the latest release with `notice=edition`, and shows "This link was made for an earlier edition of the data…" until "Got it" takes the parameter out of the address.
- **The display choices.** `dates` (the display calendars) and `ages` (the year type for ages) are added from the reader's settings, always, so whoever opens the link sees the same calendar and age words. A page opened with them shows them for that view only and does not save them to the reader's cookie; choosing an option in the panel does. A featured weave's `display_calendars` become its link's `dates` unless they are the default pair (Hijri, then CE).

As built (M40), the reading line is a fixed red line across the canvas (`max(40%, 160px)` from its top), and the moment is the time under it. The pill, the "At the reading line" panel (the docked card on a phone), Earlier and Later (one event at a time, in the order the weave draws them) and the Jump input read it. The line is written to the address as the `cursor` parameter, which takes `event:{id}` as before and also `date:{seconds}` or `date:{from}..{to}` (the cross-section's `at`, M33), once the line has settled, as the event it is on or else the date or span it is at; the panel's text is the cross-section's `status`, `known`, `age`, `roles`, `office`, `residence` and `era` in words (`reading-words.ts`). A bare number in Jump is a year in the first calendar of the reader's dates setting (AH for `ah` and `ah-ce`, CE for `ce` and `ce-ah`); "5 AH", "625 CE" and "44 BCE" name the era, and anything else is matched against the titles of the events in the weave. The share summary adds "The reading line at {when}".

Notices and the parameters that make them (`notice`, `moved`) are never part of a shared link, and a parameter nobody knows is ignored. Old links never end in a missing page (§7.7): a slug in place of an id in a life or event path, or in the weave's `entities` or `cursor=event:`, redirects for good to the id; an id the release does not have but that was merged into one it has redirects there with `moved=entity:{id}` or `moved=event:{id}` and the notice "“{old title}” was merged into {new title}…" (the old title is the one the newest published release that had it gave it); an item retired with nothing to take its place, and not in the release, shows a short page with a way on; only an id no published release ever had is a 404.

### 9.7 Pagination and scale

- Bind cursors to the release, selection, mode, and filters.
- Use a deterministic order within a release, with the event ID as the final tie-breaker.
- Do not promise that an event's sort position survives a timing edit.
- When capping detail, return explicit totals or aggregate buckets; never silently drop overflow after an arbitrary limit.
- Fetch unplaced relative-order groups through their own route.
- Paginate an event's participants by editorial order, then entity ID. An event with hundreds of participants never loads every participant, or any narrative other than the perspective entity's, in one response.

## 10. Rendering

### 10.1 Lanes, shared events, and merged mode

The default is a linear calendar axis. Each selected entity (person, polity, or group) gets a lane, and every lane uses the same date-to-pixel function. A lane shows:

- the lifespan as a duration band (Section 10.4), open-ended for ongoing entities;
- phases, tenures, and residences inside the lane;
- the entity's participations as marks, each labeled with the role.

A shared event appears in every participant's lane with a shared-event indicator, labeled with that lane's role and headline. Selecting it highlights all its marks and lists every participant and role. **Merged mode** draws one stream with each shared event once and participant badges on it.

Opening a shared event **from a lane** opens it from that lane entity's perspective (Section 2.9): that entity's role, headline, and narrative first, then the shared account, then the other participants. Opening it from merged mode, search, or the period bands opens the neutral view. The reader can switch perspective to any listed participant without leaving the event, and the timing shown never changes when they do.

Periods are drawn as labeled background bands across all lanes; nested periods are drawn as stacked bands. A period band with uncertain boundaries uses the same uncertainty encoding as any duration.

```mermaid
flowchart TD
    E["Resolved event"] --> K{"Momentary or duration?"}
    K -->|Momentary| M{"Calendar bounds?"}
    K -->|Duration| D["Possible extent and definite core"]
    M -->|Exact| Dot["Precise marker"]
    M -->|Bounded| Band["Possible-date band"]
    M -->|One-sided| Arrow["Open-ended band"]
    M -->|Unbounded| Order["Unplaced order group"]
    D --> C{"Any calendar bounds?"}
    C -->|Yes| Dur["Duration with explicit uncertainty"]
    C -->|No| Order
```

### 10.2 Axis and labels

- Dual labels following the reader's display calendars (default AH above, CE below). The CE convention (Julian before 1582) is in the legend.
- A Hijri year label shows its CE span; a CE year label shows its Hijri span.
- BCE labels are explicit. Derived “before Hijra” labels are optional.
- An optional age ruler along a person's lane, which is itself uncertain when birth is uncertain.

A nonlinear or compressed axis is optional later. It must show visible breaks and scale labels and apply identically to every lane. Independent per-lane scales are never used.

### 10.3 Visual encoding contract

| Timing state | Mark | Required label / behavior |
|---|---|---|
| Exact instant | Point marker | Date at the stated precision, in display calendars |
| Known day/month/year | Bucket or band | “In [period]”; no invented finer precision |
| Bounded uncertain occurrence | Outlined or dashed band | “Sometime between …” and an inference badge if inferred |
| Lower bound only | Right-extending open band | “After …” or “On or after …” |
| Upper bound only | Left-extending open band | “Before …” or “On or before …” |
| Duration with certain endpoints | Solid interval | Duration styling, distinct from occurrence uncertainty |
| Duration with uncertain endpoints | Possible extent plus any definite core | Legend explains both regions |
| Lifespan | Lane-length duration band | Birth and death labels with their uncertainty |
| Ongoing entity | Lifespan band open at the right | “Continues” |
| Period | Background band across lanes | Name, with boundary uncertainty shown |
| Tenure / phase | Interval inside a lane | Office or phase name |
| Shared event | Mark in each participant lane | Shared indicator; role label and headline per lane |
| No absolute bounds | Branching order diagram | “Date unknown”; spacing is not elapsed time |
| Approximate wording | Approximate text badge | Kept separate from hard placement |
| Interpretation pending | Pending indicator | Original text inspectable |
| Cross-section cursor on an uncertain event | Cursor drawn as a band | “At [event]: sometime between …” |

Open endpoints remain distinguishable from inclusive endpoints at useful zoom levels, and accessible text is available at every level. Clipping a band at the viewport edge creates no new bound; show a continuation indicator. Never label the viewport edge as an event's earliest or latest date.

### 10.4 Possible extent and definite core for durations

Let the start have infimum `s_lo` and supremum `s_hi`, and the end have infimum `e_lo` and supremum `e_hi`. Actual occupancy is `[start, end)`.

- **Possible extent:** from `s_lo` to `e_hi`. Its lower endpoint is included only if the earliest start is attainable. Its finite upper endpoint is excluded, because actual ends are exclusive.
- **Definite core:** from finite `s_hi` to finite `e_lo`, if they form a nonempty interval. The lower endpoint is included, since every start is at or before its supremum. The upper endpoint is included only when the minimum end is not attainable, so every actual end is strictly later than that infimum.
- If `s_hi > e_lo`, the core is empty. If they are equal, endpoint inclusivity decides whether there is a one-instant core. Never manufacture a positive-width core.
- If a needed bound is missing, there may be no definite core; keep the open-ended possible extent.

```text
Possible extent       (-------------------------------------------)
Definite core                    [================)
                                  every feasible duration
                                  includes this region
```

The diagram shows one case only; endpoint flags come from actual engine results. Use neutral uncertainty styling, never a probability gradient. For momentary events, use the occurrence window directly.

### 10.5 Overlapping relative events

When X and Y have overlapping possible-date bands:

1. Keep both full bands in their lanes.
2. If their order is unknown, say so on selection or comparison.
3. If X-before-Y is known, show a relationship connector or order label, even though the bands overlap.
4. Never move X's bounds to make its card sit left of Y's.
5. A card's label position is a layout decision; the band is the timing mark.

Dated events in another lane may sit inside X's band. X may then fall before or after them unless a rule decides it. Selecting X offers that comparison.

### 10.6 Unplaced groups are partial orders

Draw a branching graph, not a forced chain. For `A before B` and `A before C`, draw two branches; B and C have unknown mutual order. A shared rank does not mean simultaneous.

```mermaid
flowchart LR
    A["A: date unknown"] --> B["B: date unknown"]
    A --> C["C: date unknown"]
```

Separate disconnected groups and label their alignment unknown. When an anchor is added, some members may gain only one bound while others stay unbounded; never assume every connected member becomes fully dated. Inferred paths through unselected events are kept: a visible A-before-C may be explained by B, which is not in the selection.

### 10.7 The cross-section display

- A vertical cursor line for an instant, or a band for an event or span with an uncertain window.
- A panel listing, per selected lane, the status, age range, roles, office, residence, and era (Section 9.3) in words, never by color alone.
- Moving the cursor to an event keeps it attached to that event across releases (by event ID), not to a date.

### 10.8 Dense views and layout stability

Use level of detail before collapsing uncertainty:

1. Draw bands without all labels when zoomed out.
2. Expand labels, rules, and full uncertainty on selection or focus.
3. Aggregate dense marks into calendar buckets at overview scale.
4. Virtualize lanes and event details outside the viewport.
5. Offer the optional “One possible arrangement” mode (Section 8.7).

An aggregate of uncertain events says “events that could fall in this period,” not “events that happened here.” One event may count in several buckets, so totals are not additive.

For label packing, use measured label bounds and hit-target sizes. Use a deterministic layout seed, and preserve selection and scroll anchors by event ID across releases.

As built (M47b, M47d), the layout is a pure function of what the response says, not of the order it says it in, so it needs no seed: events and parts are sorted by id before they are laid out, and every tie (label order, wash order) is broken by the event's id.

- **Aggregation** (`aggregate.ts`). A bucket is a period between two Gregorian ticks of the axis, taken at least 40 pixels apart (the same `axisTicks` the axis draws, coarser than its own 20), and counts the events whose possible window overlaps it, so an event across two buckets counts in both. A bucket of one life (of the one stream, when merged) becomes one dashed button, "{n} events could fall in this period", when it holds at least 5 events and a row of 24 pixels for each would be taller than the bucket; the button zooms in until the bucket fits a screen. An event is left out of the drawing only when every bucket it could fall in is gathered. Never gathered: the event open or under the reading line (it still counts), an event shared by two lives in lanes (its stitch stays), an event open on a side or that could fall in more than two buckets (drawn as a band), an event with no date, and anything at the closest zoom or outside the first and last tick. The note under the canvas says how many events are gathered and labels are left out, that an event that could fall in two periods counts in both, and links to the list view, which has every event.
- **Labels.** Bounds are estimated from the text, not measured in the page: 7 pixels a letter, 12 of padding, a badge its text and 18, at most a narrow lane (88 pixels) less 18, and a label that names each life's part takes the full width. A label may not cover another label or the link of any other event's mark (bead plus 14 by 6 pixels), in lanes or merged; it moves down to the first free place within 40 pixels or is left out and counted.
- **Virtualization** (`virtual.ts`). The canvas draws the marks, labels, stitches, washes, ticks and groups within a screen (at least 640 pixels) above and below the view, plus the marks of the open event, the reading-line event and the one in focus. The plane keeps its full height, the threads (one path for each life) are always drawn, each mark says its place among all of them (`aria-posinset`), and the list view is the whole of it. Until the view is measured (the page the server sends) everything is drawn.
- **Address** (M47d). `open` and `cursor=event:` follow a merge to the event it became (`openLink`, with the notice); an event retired with nothing to replace it, or not in the weave, is dropped and the weave opens at the link's date or window. The reading line on an event is written as `cursor=event:{id}` (M40), so a later release opens at that event wherever its dates moved; a line on no event stays a date, which the fixed-origin scale (M39) puts at the same place in every release. The reading progress cookie already holds event and step ids, never positions or dates.

### 10.9 Accessibility, language, and presentation

- Keyboard selection, plus a textual/table projection of the same timing data.
- Never use color alone for exact, uncertain, duration, period, or shared-event identity.
- Selected-event timing, roles, and order are understandable without hover.
- Test narrow screens, large text, light and dark appearance, overlapping labels, BCE and AH labels, clipped open bands, and right-to-left names.
- Arabic and other right-to-left names are rendered with bidirectional isolation; transliteration and original script can be toggled.
- Honorifics come from configuration (Section 11.3) and are never baked into stored names.
- Illustrative arrangement coordinates are distinguished from source and inferred dates in tooltips, accessibility labels, and exports.
- Never round two distinct coordinates to the same displayed date and thereby imply simultaneity. Keep a “known order within this period” cue.
- UI strings are localizable from the start; launch languages are an open decision (Section 17).

### 10.10 Rich text for readers

Event bodies and narratives render in the reading column of W2, M2, W8, and M10, as long-form articles. They use the published HTML from Section 7.10.

- **Headings and drop cap.** Section headings and subheadings give the text its structure, using real heading levels. The opening drop cap is styled with CSS; it is never stored in the text.
- **Mentions.** A mentioned person, polity, or group is a link to their page (W7, M9). It shows the name in the reader's chosen script (transliteration, Arabic script, or both) and their chosen honorific form (W12). Mentions of archived or merged entities follow their redirects.
- **Event links** open the linked event in the same release. When the reader arrived from someone's thread, the event keeps that perspective if that entity took part (Section 2.9).
- **Quotations** show the original in Arabic script, right to left, then the translation and the reference.
- **Images** are figures with their captions, sized for the screen (`srcset`) and loaded lazily. The caption is the accessible description. Figurative images that the imagery policy forbids can never reach a reader, because publishing blocks them (Section 7.10).
- **Videos** show a still and a play button. Nothing loads from the video provider until the reader presses play, and playback covers only the cited span.
- **Citation markers** link to the sources list beside the text (“How we know”, “Sources for his part”).
- **Excerpts.** Compact views such as M6 show the first part of the derived plain text with **Read in full**.
- **Search highlighting.** Search results (W11, M13) show a short snippet with the matched words highlighted. Opening a result highlights the same matches in the article, using the same normalization as the index, so “Ali” highlights “ʿAlī”. The highlight is drawn over the page without changing its text, and clears with Esc.
- **Appearance.** Light and dark appearance, browser text size, and narrow screens apply to rich text exactly as to the rest of the page (Section 10.9).
- **Exports** (Section 13.2) include each rich-text field both as its JSON and as plain text.

## 11. Domain conventions: Islamic history

The conventions are configuration plus data. The engine knows nothing in this section.

### 11.1 Entity types and lifespan names

| Type | Lifespan start / end | Notes |
|---|---|---|
| Person | Birth / death | Prophets, companions, family members, scholars, rulers |
| Polity | Founding / end | Caliphates, empires, dynasties, states |
| Group | Emergence / end | Tribes and clans (often ongoing), movements |

### 11.2 Name schema

- **ism** (given name), **nasab** (lineage chain, “ibn …” or “bint …”), **kunya** (“Abū …” or “Umm …”), **laqab** (title, such as al-Ṣiddīq or al-Fārūq), **nisba** (affiliation, such as al-Qurashī).
- The full name in Arabic script, a transliteration (scheme to be chosen; Section 17), and the common English form.
- Search matches every form, with diacritic-insensitive and transliteration-tolerant matching. Abu Bakr can be found by “Abu Bakr,” “Abū Bakr,” “al-Siddiq,” or “ʿAbd Allāh ibn ʿUthmān.”

### 11.3 Honorifics

Each entity may have an honorific key (for example ﷺ for the Prophet, or the forms used for other prophets, the family of the Prophet, and the companions). Conventions vary between traditions; the author configures which honorific applies to whom. Readers choose a display form: the Arabic ligature or phrase, an English rendering, or an abbreviation. Honorifics are never part of stored names.

### 11.4 Calendars and display

The Hijri plug-in follows the policy in Section 5.3; Julian and Gregorian plug-ins provide CE. The default display is AH / CE. Ages are shown in lunar or solar years at the reader's choice, defaulting to lunar, since most sources count that way.

### 11.5 Starter role vocabulary

| Role | Role property | Typical use |
|---|---|---|
| Leader, commander | `exists_during` | Expeditions, battles, delegations |
| Central figure | `exists_during` | An event that is mainly or only about one person; it can sit beside another role on the same person, and the public event page opens read as that person (Section 2.9) |
| Combatant, participant, companion, witness | `exists_during` | Battles, journeys, pledges |
| Emigrant, host | `exists_during` | Migrations |
| Stayed behind | `exists_during` | The Hijra (ʿAlī) |
| Negotiator, signatory | `exists_during` | Treaties |
| Caliph, governor, commander of a front | `exists_during` | Tenures |
| Polity, victor, defeated | `exists_during` | Polities in events and tenures |
| Martyred, killed, died | `ends_in_event` | Deaths in events |
| Fell (of a polity) | `ends_in_event` | End of a polity |
| Born, founded | `begins_in_event` | Lifespan starts tied to events |
| Buried, commemorated | `after_end` | Posthumous events |
| Mentioned | `none` | References without presence |

The author can add roles; each new role must declare its property.

### 11.6 Starter eras and periods

Pre-Islamic Arabia; the Prophetic era (Meccan phase, Medinan phase); the Rashidun era; the Umayyad era; the Abbasid era. Further eras are added by the author. All boundaries are rules relative to events, and the choice of those events is the author's.

### 11.7 Imagery policy

- No figurative depictions of prophets.
- Images of other historical figures are off by default and enabled per entity only by the author's deliberate choice.
- Calligraphy, maps, places, manuscripts, and objects are allowed.

The policy is enforced as an attachment rule per entity (Section 13.1).

### 11.8 Suggested starter dataset (MVP 1)

- **Persons:** the Prophet ﷺ, Khadījah, Abu Bakr, ʿUmar, ʿUthmān, ʿAlī, Fāṭimah, ʿĀʾishah, al-Ḥasan, al-Ḥusayn, Ḥamzah.
- **Polities and groups:** Quraysh, Aws, Khazraj, the Rashidun Caliphate, the Byzantine Empire, the Sasanian Empire, the Umayyad Caliphate.
- **Events:** the Year of the Elephant, the beginning of revelation, the migration to Abyssinia, the Hijra, Badr, Uḥud, the Trench, Ḥudaybiyyah, the conquest of Mecca, the Farewell Pilgrimage, the death of the Prophet ﷺ, Saqīfah, Yarmouk, Qādisiyyah, and the tenures of the four caliphs.

The final list is the author's.

### 11.9 Page looks

An event page has one of a few plain looks, stored as the event's `look` key (Section 7.9, W6t "The look of its page"): plain vellum (the default), night with a star pattern, and earth and dust. Patterns are geometric only. A look drawn from one of the event's images (with a darkening layer so the title reads) comes with the media tools (M46). The set is part of the conventions, so changing it bumps `conventions_version`.

## 12. Reader accounts (MVP 2): designing for them now

### 12.1 What MVP 2 adds

- Saved progress in reading paths, and “continue where you left off” at the last event read.
- Bookmarks on events, entities, and paths, with private notes.
- Saved comparisons.
- The same state across devices.
- Later possibilities: “what changed since your last visit” (from release diffs), and reading history.

### 12.2 MVP 1 decisions that keep MVP 2 cheap

1. **Authentication exists from day one,** because the author needs it. MVP 2 adds a reader role and sign-up to the same identity setup.
2. **All reader state is addressable by stable IDs:** entity, event, reading path, position, and release. Nothing refers to screen coordinates or array positions.
3. **Comparisons are URL state already.** A saved comparison is simply that state stored with a name.
4. **MVP 1 keeps progress in browser storage** using the same versioned schema as the MVP 2 tables. On first sign-in, the reader is offered an import of their local progress.
5. **IDs never break:** archived items stay resolvable or redirect (Section 7.7), so saved progress survives any edit or release.
6. **Progress records the release ID** it was made against, which later enables “what changed since you were here.”
7. **The public read API is the API signed-in readers use.** MVP 2 adds `/me/…` routes and does not change existing ones.
8. **Reader data is isolated:** separate tables (or schema), never read by the engine or publishing, and unable to affect authored content.

### 12.3 Reader data model sketch

```text
readers: id, auth_subject, display_name (optional), created_at, deleted_at
reader_progress: reader_id, path_id, target_type, target_id, position,
                 release_id, updated_at
reader_last_seen: reader_id, url_state, release_id, updated_at
reader_bookmarks: reader_id, target_type, target_id, note, created_at
reader_saved_comparisons: id, reader_id, name, url_state, created_at, updated_at
```

### 12.4 Privacy

Store the minimum: no reading data beyond what powers the features above. Deleting an account deletes all its reader rows. Reader data is never used to change authored content. Analytics, if any, are aggregate and follow the privacy policy chosen at launch.

## 13. Files, exports, and operations

### 13.1 Attachments

```text
assets:
  id, storage_key, content_hash, media_type, byte_size
  original_filename, status, created_at

event_assets:
  event_id, asset_id, caption, ordering, attached_in_revision
```

Generate object keys from IDs, never from filenames. Upload to a temporary key, verify the checksum and metadata, then attach through an edit. An unfinished upload never produces a broken published attachment. Attaching an image to an event involving an entity whose imagery policy forbids figurative images requires the asset to be classified (for example as calligraphy, map, place, or manuscript), and the publish step checks it. This applies equally to images placed inside rich text (Section 7.10). Uploaded and drawn SVGs are sanitized: scripts, embedded content, and external references are removed.

Serve files through the CDN using release-pinned paths. Clean up unreferenced temporary uploads after a defined retention period. Keep generated thumbnails and exports separate from original attachments.

### 13.2 Exports

- **JSON** preserves all timing rules, bounds, endpoint flags, entity and event IDs, participations with roles, headlines, and narratives, periods, sources, and the release ID.
- **CSV** uses explicit columns such as `start_lower`, `start_upper`, `start_lower_inclusive`, `start_upper_inclusive`, `timing_status`, `entity_ids`, and `roles`. It never replaces an unknown date with a guessed value.
- The export schema states units, epoch, calendar policy, source precision, and which fields are authored and which are inferred.
- Example-arrangement coordinates, if exported, go in separately named `illustrative_*` fields with an explanatory label.
- An export is pinned to its release.

```text
exports:
  id, release_id, format, export_schema_version, status,
  storage_key, created_at, expires_at
```

### 13.3 Operations

- **Backups:** workspace versions, the revision log, releases and manifests, attachments, and (in MVP 2) reader data. Derived results are rebuilt from manifests.
- **Restore check:** a restored environment reproduces a pinned release exactly. Verify this before launch.
- **Retention:** keep every release referenced by `site_state`, plus a configurable number of recent releases (or a configurable period) for pinned links. Older releases may be pruned once pinned links fall back to the latest release with a notice.
- **Observability:** normalization failures, contradictions found at publish, solver latency, largest group size, total points and edges, publish duration, read latency, cache hit rate, and rendered marks.
- **Limits:** configurable limits on import size, group size, requested detail, and publish runtime. Reaching a limit is reported, never silently truncated.
- Distinguish author validation results from engine crashes or timeouts.

### 13.4 Security basics

- The author account uses strong authentication with multi-factor sign-in.
- Author routes are never reachable without the author role. The public read API is read-only.
- Rate-limit public routes, and serve them through the CDN.
- Rich text is rendered only from schema-valid JSON. The renderer escapes all text and emits only the elements and attributes the schema maps to. Pasted HTML is converted in the editor and the result is validated again on the server (Section 7.10).

## 14. Verification

### 14.1 Correctness matrix

| Area | Case | Expected behavior |
|---|---|---|
| Exact dates | Singleton instant in its viewport | Returned and drawn as a point |
| Precision | Year-only input | Whole-year window; no exact 1 January claim |
| Hijri day | 12 Rabīʿ al-Awwal of a given year | Arithmetic day widened by the tolerance; label shows the Hijri source date |
| Hijri year | “3 AH” | Window spanning two CE years; label “624–625 CE” |
| Calendar oracle | Dates around the Hijri epoch, the 1582 switch, BCE/CE, and leap years | Matches an independent oracle |
| Lunar age | “Died at 63 lunar years” with a birth window | Death window widened conservatively, never narrower than exact arithmetic |
| Year-count form | “*N* full years after” versus “in the *N*th year after” | Different, documented envelopes |
| Same-day order | A and B inside one day, A before B | Consistent; exact instants unknown |
| Strict contradiction | A and B the same exact instant, A before B | Contradiction |
| Floating cycle | Undated A before B before A | Detected with no date anchor |
| Non-strict cycle | A equals B | Allowed |
| Gap contradiction | A at 0, B at 10, gap at least 20 | Contradiction despite no before-cycle |
| Containment | Inner and outer connected only by containment | Same group |
| Open bounds | X strictly before a known instant | Exclusive upper bound preserved |
| Partial anchoring | Anchor added to a branching group | Only logically implied bounds appear |
| Implied existence | Entity participates in Badr | Birth before Badr entailed; explanation names the built-in rule |
| Ends-in-event role | Ḥamzah martyred at Uḥud | Death within Uḥud's window |
| After-end role | Burial after death | No false contradiction |
| Implied rules off | Author disables them on one participation | No implied constraint for that participation |
| Period follows anchor | Move the Hijra | Meccan and Medinan bands move; no manual edit needed |
| Period membership | Event window straddles a period boundary | “Possibly in” either period |
| Cross-section by event | Overlapping windows but participation | Status “alive” from order, not windows |
| Age from difference bounds | “Born 2 years after X” plus other rules | Age range tighter than subtracting calendar windows |
| Ongoing entity | Group with no end | No death point; open band; status rule uses birth only |
| Edit replacement | Change an exact date from 0 to 10 | Old rule inactive |
| Rule removal | Delete the bridge between groups | Groups split; bounds recompute |
| Shared event | Same event in two lanes | One payload, two participations with roles, same timing |
| Perspective view | Badr opened as the Prophet ﷺ, then as ʿAlī | Same event ID, timing, title, and sources; each view leads with that entity's role, headline, and narrative |
| Several roles in one event | An entity with two participations in one event | The perspective view shows both, in editorial order |
| Narrative edit | Change a participation headline or narrative only | No re-solve; component results reused; new participation version in the next release |
| Large event | An event with several hundred participants | Comparison payload has headlines only; event detail paginates participants; no narrative except the perspective entity's is loaded |
| Sub-event split | A participant's part given its own order | Separate event contained in the shared one; a rule placing it outside the shared event is a contradiction |
| Path perspective | Reading path with a perspective entity | Shared events on the path open from that entity's perspective; an item-level perspective overrides it |
| Selection invariance | Add or remove a lane | Existing bounds unchanged |
| Hidden dependency | Unselected B links visible A and C | Inferred relation retained |
| Save with contradiction | Contradictory edit saved | Saved; publish blocked; public site unchanged |
| Draft exclusion | Ready rule targets a draft event | Publish blocked with a clear message |
| Double publish | Two publishes from the same parent | Exactly one release |
| Release pinning | Publish during a reader session or export | Session and export stay on their release |
| Archived link | Old link to an archived or merged event | Notice or redirect, never a missing page |
| Local progress | Release published after progress saved | Progress still resolves by ID |
| Normalization | Unsupported calendar or regnal date | Original text kept; no fabricated bound |
| Example arrangement | Strict/open rules with overlapping windows | Every displayed witness satisfies all rules |
| Query occupancy | Uncertain duration with empty definite core | Possible and definite filters stay distinct |
| Imagery policy | Figurative image attached for a prophet | Publish blocked |
| Image in rich text | Figurative image of a prophet placed inside an event body, not in `event_assets` | Publish blocked, exactly as for an attachment |
| Mention rename | Entity renamed after being mentioned in several bodies | Every body shows the new name in the next release; search finds the new name; no body version changes |
| Mention of a draft | Ready body mentions or links to a draft entity or event | Publish blocked with a clear message; saving still works |
| Reader display choices | Reader switches script and honorific form | Mentions and honorific nodes change; literal text typed by the author does not; the cached HTML is the same for every reader |
| Cross-script search | Search “siddiq” where a body mentions Abu Bakr only in Arabic script | The body is found through the mention's aliases, and the match is highlighted |
| Paste cleanup | Paste formatted text with external links, tables, and an image into a participation narrative | Only allowed formatting remains; links become plain text; the image is refused for that field |
| Old schema | Release made with schema version 1 viewed after version 2 ships | Renders identically |
| Import mentions | CSV row with `[[ʿAlī]]` and an ambiguous `[[Abū Sufyān]]` | The first becomes a mention; the second stays plain text and is flagged |

### 14.2 Test strategy

- **Unit tests:** calendar conversion, envelopes, endpoint compilation, implied role rules, strictness, range construction, and relation semantics.
- **Property tests:** input-order independence; monotonic narrowing as constraints are added; widening where appropriate after removal; redundant-rule invariance; equivalence between the reference and production engines.
- **Oracles:** closed integer fixtures can use exhaustive enumeration. Strict dense-time tests need an exact independent difference-logic or SMT oracle, or mathematically justified fixtures; a coarse integer grid can falsely reject valid dense-time solutions.
- **PostgreSQL integration tests:** range overlap, release manifests, deduplication, the publish pointer, and participation joins.
- **Editor and renderer tests:** each field's schema rejects tools it does not offer; the renderer gives identical HTML in the browser and on the server for a fixture set covering every node type; old schema versions render unchanged.
- **Browser tests:** geometry, accessible labels, dense bands, open endpoints, period bands, the cross-section panel, right-to-left names, and pending states.
- **End-to-end:** create two persons and a shared event with different roles and narratives; open the event from each lane and confirm each perspective; add a period; publish; compare; move the cross-section cursor; share a link; export; edit and republish; confirm the old link and local progress still resolve.

Reproducing a handful of demonstrations never makes an engine production-ready.

## 15. Implementation phases

Implement the semantics and a verified engine before optimizing storage or polishing rendering.

```mermaid
flowchart LR
    P0["0. Contracts, calendars, fixtures"] --> P1["1. Timing engine"]
    P1 --> P2["2. Workspace store and publishing"]
    P2 --> P3["3. Authoring tools and import"]
    P3 --> P4["4. Comparison lanes and cross-section"]
    P4 --> P5["5. Reading paths, explanations, sharing"]
    P5 --> P6["6. Density and performance"]
    P6 --> P7["7. Launch readiness: MVP 1"]
    P7 --> M2["MVP 2: reader accounts"]
```

This is the default order, not a schedule. Every phase has a completion gate. Never move an unresolved semantic decision into a UI heuristic to finish a phase.

### Phase 0: contracts, calendars, and fixtures

**Implement first:** Sections 1, 2, and 5, and the acceptance fixtures from Section 14.

- Entity, event, participation, period, and role identities and invariants.
- The calendar plug-in interface; the Hijri policy (variant, tolerance, intercalation handling); the Julian and Gregorian plug-ins; elapsed-year envelopes; the BCE/CE/AH conventions.
- Strict before versus at-or-before; momentary versus duration; the role properties.
- Versioned API types for rule inputs and bound outputs.
- The shared-event and perspective model (Section 2.9), including when a part becomes its own event.
- Fixtures: the Hijra with three roles; Badr read from two perspectives, with the opening single combats as a contained sub-event; Meccan and Medinan phases; the Uḥud cross-section; same-day order; undated branches; lunar ages.

**Exit gate:** every accepted input has an explicit expected meaning, and every unsupported input has a defined saved/pending behavior. No schema is approved that requires inventing dates.

### Phase 1: timing engine

**Implement:** Section 8 and the strictness contract in Section 5.10.

- Verified calendar plug-ins for the supported subset.
- A compiler for rules, lifespans, implied role rules, and envelopes; complete group discovery.
- A small exact reference solver with strict and open bounds and unanchored consistency checking.
- A production single-source path with potentials, checked for equivalence against the reference.
- Order and difference queries; bound and conflict explanations; a full feasible-assignment checker.
- A browser build of the engine for live checking.

**Exit gate:** every core correctness case passes, including undated cycles, same-day order, implied existence, and lunar ages. No publishable windows after an inconsistency. Strictness is verified before “before” is claimed as supported.

### Phase 2: workspace store and publishing

**Implement:** Sections 6, 7.3–7.7, and the storage part of 7.10.

- Migrations for identities, versions, the revision log, manifests, results, and `site_state`.
- Rich-text columns with schema versions, server-side schema validation, and the derived plain-text, normalized-text, and reference columns.
- Readiness flags and the publish protocol with an atomic pointer.
- Replacement and deletion behavior, group split/merge, component-result reuse.
- Archiving with redirects.
- Integration tests against real PostgreSQL.

**Exit gate:** readers can never observe a mixed release; an exact event survives viewport queries; a contradiction blocks publishing while the workspace keeps the edit; a double publish yields one release.

### Phase 3: authoring tools and import

**Implement:** Sections 7.1, 7.2, 7.8, 7.9, the renderer and publishing checks in 7.10, and the conventions configuration in Section 11.

- Entity and event editors with roles, per-participant headlines, narratives, and sources, a perspective preview, the split-into-sub-event action, and plain-language rule explanations.
- The Tiptap editor (W6t, M8t) with per-field tool sets, Markdown shortcuts, the people and event pickers, honorific handling, quotations, paste cleanup, working-copy autosave, and the attention list.
- The shared renderer package, used for “Preview as a reader” and “Preview as ʿAlī”, and the publish checks on mentions and links inside rich text.
- Live checking with contradiction chains.
- JSON/CSV import.
- Conventions configuration: name schema, roles, honorifics, eras, and imagery policy.
- Author authentication.

**Exit gate:** the author enters or imports the starter dataset, resolves contradictions in the editor, and publishes a release.

### Phase 4: comparison lanes and cross-section

**Implement:** Sections 9.1–9.4, 10.1–10.7, and 10.10.

- The public read API for comparison, cross-section, events, order, and unplaced groups.
- Shared axis with AH/CE labels; lanes for persons and polities; lifespans, phases, tenures, period bands.
- Exact markers, buckets, bands, duration core and extent, open bands, shared-event indicators, merged mode.
- The event detail view with perspectives and paginated participants, rendering bodies and narratives as rich text with reader display choices applied.
- The cross-section cursor and panel.
- Unplaced branching groups.

**Exit gate:** browser tests and visual review cover every rendering state. A reader can tell an exact date, a possible period, a duration, and unknown order apart without relying on color. Overlapping windows never imply unsupported order. The cross-section shows status and age ranges consistent with the engine.

**First private milestone:** Phases 0–4 complete. The author can see the curated history correctly.

### Phase 5: reading paths, explanations, and sharing

**Implement:** Sections 2.7, 8.6, 9.5, 9.6, 12.2 (items 2–5), 13.1, and 13.2.

- Reading paths with narrative and optional perspective entities.
- Navigable explanations, and sources on every public page.
- Shareable URLs and slug redirects.
- Local reader progress with the MVP 2 schema.
- Attachments with the imagery policy; image, drawing, and video blocks in rich text, with the media list in the event editor; JSON and CSV exports.
- Search across all name forms and rich text, with snippets and in-article highlighting (Section 10.10).

**Exit gate:** a reader can follow a path, leave, and return to the same event; a shared link reproduces the same comparison; an export matches the release it came from.

### Phase 6: density and performance

**Implement:** Sections 6.7, 8.4 (optimization and incremental checking), 8.7, 9.7, and 10.8.

- Benchmark datasets at the planning sizes, including one dominant large group.
- Explicit latency and detail budgets.
- Query tuning, bounded pagination, lane virtualization, and aggregation.
- The optional validated “One possible arrangement” mode, only after the default renderer is correct.
- Preservation of selection and scroll position across releases.

**Exit gate:** measured targets hold on the agreed data shapes. Dense views state omitted detail explicitly. Every illustrative arrangement passes the full rule checker; if strict-aware witnesses are not ready, the mode is omitted.

### Phase 7: launch readiness (MVP 1)

**Implement:** Sections 13.3, 13.4, and the complete Section 14 matrix.

- Backup and restore validation; release retention.
- Monitoring, limits, and documented operational procedures.
- A final accessibility review, right-to-left and honorific review, and representative end-to-end runs.

**Exit gate:** a restored environment reproduces a pinned release; no failed publish becomes visible; supported-input limits are documented; the public site launches.

### MVP 2: reader accounts

**Implement:** Section 12.

- Reader sign-up with the existing identity setup.
- The `/me/…` routes and reader tables; import of local progress.
- Cross-device progress, “continue where you left off,” bookmarks, and saved comparisons.
- Account deletion.

**Exit gate:** a reader's local progress imports correctly and continues to resolve across releases; deleting an account removes all reader data; public routes are unchanged.

### Section-to-phase checklist

| Section | First implemented | Expanded in |
|---|---|---|
| 1–3: purpose, model, examples | Phase 0 | All acceptance tests |
| 4: architecture | Phase 0 | Phases 2–3 |
| 5: date and timing semantics | Phase 0 | Phase 1 |
| 6: data model and storage | Phase 2 | Phase 6 |
| 7: authoring and publishing | Phase 2 | Phase 3 |
| 8: timing engine | Phase 1 | Phases 5–6 |
| 9: reading API | Phase 4 | Phases 5–6 |
| 10: rendering | Phase 4 | Phase 6 |
| 11: domain conventions | Phase 0 (calendars) | Phase 3 |
| 12: reader accounts | Phase 5 (local progress) | MVP 2 |
| 13: files, exports, operations | Phase 5 | Phase 7 |
| 14: verification | Fixtures in Phase 0 | Every phase; full gate in Phase 7 |

## 16. Deferred features and explicit decisions

| Topic | Initial decision | Revisit when |
|---|---|---|
| Competing accounts of an event | One timing per event, chosen by the author; alternatives may be noted in sources | The product explicitly needs switchable accounts |
| Storing shared events | One event plus one participation per entity and role, each with its own headline and narrative; no participant arrays on events and no per-participant event copies (Section 2.9) | A measured hot spot that indexes, pagination, and release-keyed caching cannot fix |
| Probabilities | No “most likely” dates or priors | A separate statistical model and source semantics are designed |
| Either/or rules | Unsupported as active rules; source wording kept | Real requirements justify a richer solver |
| Unknown mutual order | Simply the absence of an order rule | No feature work needed |
| Exact calendar arithmetic between uncertain points | Conservative envelopes (Section 5.9) | Envelopes prove too wide in practice |
| “Strictly during” | Not offered | Semantics and UI are designed |
| Automatic duplicate merging | Suggestions only; explicit merge with redirect | — |
| Entity relationships (family, teacher–student) | Model as events with two participants | A dedicated relationship view is designed |
| Map view | Places stored; no map | Location data is rich enough |
| Nonlinear axis | Linear default | User research shows an overview mode helps |
| Approximate “circa” windows | No automatic tolerance | The author supplies a tolerance |
| Reader accounts | MVP 2 (Section 12) | After MVP 1 launch |
| Multiple authors | Single author (Appendix A) | A real collaboration need appears |
| Graph database | PostgreSQL plus engine library | Measured needs justify it |
| Solver optimization | Correct reference first | Equivalent outputs and realistic benchmarks exist |

## 17. Open decisions

| Decision | Notes |
|---|---|
| Implementation language and frameworks | The engine must run in the browser and on the server with exact rational arithmetic. The rich-text editor is decided: Tiptap (Section 7.9). Its renderer, like the engine, must run in both places (Section 7.10) |
| Hosting and CDN | Must support PostgreSQL, object storage, and cache purging |
| Hijri policy details | Confirm the arithmetic variant and default tolerance; intercalation handling |
| Transliteration scheme | For example, a simplified academic scheme with full diacritics |
| Honorific conventions | Which forms, for whom, and reader display options |
| Final role vocabulary | Each role with its property (Section 2.4) |
| UI languages at launch | English first; Arabic and Urdu are candidates |
| Release retention period | How long pinned links resolve to their original release |
| Analytics and privacy policy | Needed before public launch and before MVP 2 |

## Appendix A. Evolving to multiple authors

MVP 1 has exactly one author, so the following are deliberately absent. Add them only if a real collaboration need appears:

| Addition | Why it would be needed |
|---|---|
| Workspaces with owners (“history spaces”) | Separate collections, each owned by a person or team, which could be shown side by side |
| Permissions | Who may edit which entities and events; who may publish |
| Concurrent-edit control | Two edits valid alone but contradictory together. Each edit records the version it was based on; if another edit landed first, it must be re-checked (rebased) before it can be applied |
| Idempotency keys | A retried request must not apply an edit twice |
| Background jobs with a transactional outbox | Reliable follow-up work after commits on a busier system |
| Review workflow | Proposed edits approved before publishing |
| Information-flow rules | Private drafts in one workspace must not leak through dates inferred in a public one |
| Cross-workspace links | Rules connecting histories owned by different people |
| Per-user audit | Who changed what |

What MVP 1 already provides toward this: stable IDs, immutable versions and a revision log, the separation of rules from engine results, the release pointer check against its parent, and the engine as a separate library.

## Appendix B. Background and references

**Background.** The constraint-network approach was evaluated with an earlier prototype. That evaluation compared the prototype against exhaustive enumeration over 120 small integer networks. It reproduced edge cases that shaped this plan: contradictions with no date anchor, BCE conversion, component grouping, exact-point range queries, replacing an authoritative rule, containment semantics, and illustrative midpoint placement. The strict-inequality extension, the Hijri calendar, envelopes, implied role rules, and the full database and browser behavior were not covered by the prototype and still need implementation and verification.

**References**

- Dechter, Meiri, and Pearl, [Temporal Constraint Networks](https://www.sciencedirect.com/science/article/pii/0004370291900066): the foundational STN model.
- Ostuni and colleagues, [Faster and Better Simple Temporal Problems](https://research.unipd.it/retrieve/fedf328d-6457-4eac-b858-c45de406285f/AAAI-2021-ESTP.pdf): strict inequalities and exact difference-logic context. The launch language uses only conjunctions of supported point constraints.
- PostgreSQL [range types](https://www.postgresql.org/docs/current/rangetypes.html): explicit bounds, continuous numeric ranges, and indexing.
- Howard Hinnant, [date algorithms](https://howardhinnant.github.io/date_algorithms.html): calendar conversion and negative-year division semantics.
- Library of Congress, [EDTF specification](https://www.loc.gov/standards/datetime/): interchange vocabulary; support only explicitly implemented constructs and preserve their meaning.
- Reingold and Dershowitz, *Calendrical Calculations* (Cambridge University Press): arithmetic Islamic, Julian, and Gregorian calendar algorithms, suitable as an independent conversion oracle.
