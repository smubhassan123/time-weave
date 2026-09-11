# Timeline platform: storage, timing, rendering, and implementation plan

**Status:** implementation proposal, incorporating the prototype review.
**Product assumption:** each shared event has one authoritative timing definition.
**Primary experience:** create timelines, add dated or relatively ordered events, and compare any number of accessible timelines on a common calendar.
**Terminology:** use “event timing,” “timing rules,” and “event order” in the product. “Simple Temporal Network,” or STN, names the internal mathematical model only.

## Contents

1. [Product scope and correctness rules](#1-product-scope-and-correctness-rules)
2. [Worked example: two timelines in one view](#2-worked-example-two-timelines-in-one-view)
3. [System architecture](#3-system-architecture)
4. [Date and timing semantics](#4-date-and-timing-semantics)
5. [Database artifacts and relationships](#5-database-artifacts-and-relationships)
6. [Physical storage and indexing](#6-physical-storage-and-indexing)
7. [Authoring, edits, and atomic publication](#7-authoring-edits-and-atomic-publication)
8. [Timing engine and derived artifacts](#8-timing-engine-and-derived-artifacts)
9. [Multi-timeline queries and API contracts](#9-multi-timeline-queries-and-api-contracts)
10. [Correct rendering](#10-correct-rendering)
11. [Files, exports, permissions, and operations](#11-files-exports-permissions-and-operations)
12. [Verification and release gates](#12-verification-and-release-gates)
13. [Implementation phases and sequence](#13-implementation-phases-and-sequence)
14. [Deferred features and explicit decisions](#14-deferred-features-and-explicit-decisions)
15. [Evidence and references](#15-evidence-and-references)

## 1. Product scope and correctness rules

### 1.1 The three product objects

- **Event:** something that happened. It has a stable identity, descriptive content, and one authoritative set of timing rules. It may be momentary or have duration.
- **Timeline:** a curated collection of event references. It supplies the narrative context, such as a person's life or the history of an expedition.
- **View:** a saved selection of timelines, display modes, lane order, and filters.

One event can belong to many timelines. A timeline may add contextual wording without changing the shared event's date. A view may draw a shared event in several lanes, but all those marks refer to one event ID.

An internal **history space** is the ownership and publication boundary for a timing graph. A space can contain many timelines and shared events. This is not another kind of historical chronology or an alternative interpretation. Comparisons may overlay accessible timelines from independent spaces; the response pins one published snapshot per space. Initially, timing relationships stay within a space. Connecting histories across spaces requires an explicit identity/access workflow and is deferred.

### 1.2 Invariants

1. Timeline selection changes visible content, not the authoritative timing of an event.
2. Missing dates stay missing. Unknown order stays unknown.
3. A date range for a momentary event represents possible occurrence, not duration.
4. All calendar lanes use the same coordinate system and scale.
5. Input timing rules, inferred bounds, and display coordinates are separate artifacts.
6. Shared events deduplicate by ID, never automatically by title or date.
7. Published timing graphs must be consistent. Failed edits remain drafts or are rejected.
8. A response must not combine input rules from one revision with solver output from another.
9. Offscreen events may constrain onscreen events. Viewport filtering happens after timing resolution.
10. The UI does not infer probability from a possible-date range.
11. Permissions apply to event content, relationships, explanations, and derived results.
12. Computational limits produce an explicit pending/failed operation, never guessed bounds.

### 1.3 Initial scope

Support momentary events, duration events, precise and partial dates, explicit date windows, before/after, at-or-before, simultaneous points, duration bounds, elapsed minimum/maximum gaps, and inclusive containment. Introduce advanced input controls progressively, using one internal engine.

Keep competing claims, alternative chronologies, automatic event merging, and probability estimates outside the first release. Citations and edit history remain useful without a claims-resolution system.

## 2. Worked example: two timelines in one view

The following uses synthetic exact coordinates measured in days from a known reference. They are chosen to illustrate the rules without implying that a year-only historical date is an exact instant.

| Timeline | Members | Authoritative timing rules |
|---|---|---|
| Person A | A1, X, Shared meeting | A1 at day 0; A1 before X; X before Shared meeting |
| Person B | B1, Y, Shared meeting | B1 at day 20; B1 before Y; Y before Shared meeting |
| Shared event | Shared meeting | At day 60 |

The solver returns `0 < X < 60` and `20 < Y < 60`. It does not establish an order between X and Y. Adding a rule that X precedes Y establishes that order, even if their individual possible-date windows still overlap.

```mermaid
flowchart LR
    A1["A1: day 0"] -->|before| X["X: date unknown"]
    B1["B1: day 20"] -->|before| Y["Y: date unknown"]
    X -->|before| M["Shared meeting: day 60"]
    Y -->|before| M
```

Arrows encode known order. Diagram spacing does not encode elapsed time.

```text
Shared calendar      day 0          day 20                       day 60
                       |               |                           |
Person A              A1●   (······ X could occur ···············)  ●Meeting
Person B                              B1● (·· Y could occur ·····)  ●Meeting
```

The two meeting marks have the same event ID. In merged-history mode, draw one meeting with both timeline memberships. If X is selected, show its entire possible-date band and the two rules that bound it. Do not report an estimated midpoint as its date.

## 3. System architecture

Use PostgreSQL as the system of record, a backend timing engine, a background job worker, object storage for uploaded/generated files, and a browser renderer. The initial backend can be one deployable service plus a worker process; these boxes do not require microservices.

```mermaid
flowchart TD
    Editor["Event and timeline editor"] --> API["Authoring API"]
    API --> Draft["Candidate edit and immutable input versions"]
    Draft --> Normalize["Normalize dates and compile timing rules"]
    Normalize --> Solver["Check consistency and resolve affected groups"]
    Solver -->|consistent| Publish["Publish snapshot atomically"]
    Solver -->|invalid| Feedback["Explain conflicting rules; retain last valid snapshot"]
    Publish --> DB["PostgreSQL: published inputs and resolved artifacts"]
    Publish --> Outbox["Transactional outbox"]
    Outbox --> Jobs["Cache, export, and media jobs"]
    DB --> ReadAPI["View query API"]
    ReadAPI --> Calendar["Calendar lanes and merged history"]
    ReadAPI --> Order["Relative-order view"]
    Jobs --> Objects["Object storage"]
```

Separate these responsibilities:

| Layer | Owns | Must not do |
|---|---|---|
| Authoring | Input validation, permissions, edit conflicts | Assign convenient dates to undated events |
| Normalization | Calendars, precision, units, explicit assumptions | Convert an unknown zone or “circa” into unjustified hard bounds |
| Timing engine | Consistency, feasible bounds, witnesses, explanations | Decide label positions or lane colors |
| Storage/query | Snapshot selection, indexes, pagination, access | Re-solve a different history for each viewport |
| Renderer | Pixels, lanes, labels, selection, aggregation | Persist its coordinates as historical dates |

## 4. Date and timing semantics

Implement this section first. Schema fields, solver behavior, queries, and rendering must share the same definitions.

### 4.1 Canonical coordinates and source precision

**Proposed engine representation:** signed exact decimal seconds relative to a declared epoch, on a proleptic Gregorian comparison axis. Use PostgreSQL `numeric` for finite bounds and decimal strings in APIs. Finite input constants and shortest-path sums remain exact decimals. Use exact arithmetic in the engine; convert to floating point only after subtracting a nearby viewport origin for drawing.

Time is logically dense: a strict ordering can exist without specifying a minimum elapsed second or day. This requires explicit strict inequalities, described below. There is no fixed “one tick” replacement for before.

The epoch is a coordinate convention, not a statement that UTC existed in ancient history. Store a versioned normalization policy that defines supported calendars, source reference frames, and conversions. For modern timestamp input, support a known UTC offset first. Unsupported leap-second inputs and unresolved reference frames remain unnormalized until a supported interpretation is supplied.

For date-only input, require a declared calendar/reference convention. A civil date without a zone is not silently an exact UTC midnight. Under a selected common civil-calendar convention, represent the whole date bucket and retain that convention as an explicit assumption. If it cannot be compared safely to another reference frame, retain the original text and show normalization pending; relative order can still be stored and resolved.

Examples after reference-frame normalization:

| User input | Engine interpretation | Display precision |
|---|---|---|
| Exact instant | Singleton `[t,t]` | Stated instant precision |
| Known calendar day | `[start of day, start of next day)` | Day |
| Known calendar month | `[start of month, start of next month)` | Month |
| Known calendar year | `[start of year, start of next year)` | Year |
| “Between these dates” | Explicit window with documented endpoint interpretation | Original wording plus normalized window |
| “Around 1250,” no tolerance | Approximate label; no fabricated hard interval | “Around 1250” |
| Unknown date | No calendar bound | “Date unknown” or inferred relational bounds |

Year numbering uses astronomical years internally; the UI converts to BCE/CE explicitly: internal year 0 is 1 BCE, internal year -1 is 2 BCE. Preserve the source's convention. Date conversion must validate real month/day combinations and be tested against an independent oracle, not only round trips.

The launch normalizer supports a documented subset, initially Gregorian and Julian dates with full-date conversion. Unknown calendars, regnal dates, and unsupported EDTF expressions can be saved as source text without becoming active numeric rules. Do not flatten a disjoint date set into a continuous window that silently admits excluded dates.

### 4.2 Event endpoints

Every event contributes start and end points:

- **Momentary:** `start = end`. An occurrence window constrains both through this equality.
- **Duration:** `start < end`. A duration may additionally have a minimum and maximum elapsed length.

Treat an actual duration as `[start,end)` for occupancy and viewport semantics. The uncertainty ranges of its endpoints have their own inclusive/exclusive flags. These are different concepts.

Zero-duration activities use the momentary kind. “Ends on 5 March,” inclusive, needs a deliberate conversion to an exclusive ending boundary appropriate to the source precision; it must not be passed through as midnight at the start of 5 March.

### 4.3 Rule vocabulary and compilation

| Product rule | Exact meaning | Compiled constraint |
|---|---|---|
| X before Y | X finishes strictly before Y begins | `X.end < Y.start` |
| X after Y | Reverse of before | Normalize to `Y.end < X.start` |
| X starts before Y | Start-to-start order | `X.start < Y.start` |
| X at or before Y | Non-strict endpoint order | `X.point <= Y.point` |
| Same occurrence time | Equality between point events | `X.start = Y.start` |
| X meets Y | X ends when Y starts | `X.end = Y.start` |
| X contained in Y | Inclusive containment | `Y.start <= X.start` and `X.end <= Y.end` |
| X strictly during Y | Both boundaries strictly inside | Defer UI until supported; do not alias to inclusive containment |
| Gap between X and Y | Explicit elapsed separation | `min <= Y.start - X.end <= max` |
| Duration of X | Explicit elapsed duration | `min <= X.end - X.start <= max` |

The UI must say which endpoints are compared for duration events. A generic “before” control uses end-to-start semantics and explains that in its help text.

Minimum/maximum gaps initially accept elapsed seconds, minutes, hours, and days. Calendar months and years require calendar arithmetic; they are not `n * 365.2425` days. Do not expose them as exact elapsed constraints until those semantics are designed.

### 4.4 Strict inequalities

Closed STNs alone are insufficient for same-day unknown ordering and half-open calendar buckets. Extend the engine to preserve strictness, using a verified symbolic-infinitesimal or equivalent exact difference-logic method. Research supports tractable handling of this restricted extension; arbitrary Boolean combinations remain outside our input language. [Strict-inequality reference](https://research.unipd.it/retrieve/fedf328d-6457-4eac-b858-c45de406285f/AAAI-2021-ESTP.pdf).

For example, two unknown instants inside the same day plus `A < B` are consistent. Two exact equal instants plus `A < B` are inconsistent. Neither case should be decided by subtracting a day or choosing a floating-point epsilon.

The correctness gate for strict handling includes zero-sum cycles containing a strict edge. If symbolic shortest-path weights are used, carry their strict contribution through path addition and cycle checking; do not assume ordinary floating-point Bellman–Ford plus a tolerance suffices. This extension was not validated by the previous closed-STN prototype and is a required early engineering spike.

### 4.5 Bound representation

Represent a possible endpoint window as:

```json
{
  "lower": "1728000",
  "lowerInclusive": false,
  "upper": "5184000",
  "upperInclusive": false
}
```

Use `null` only for an unbounded endpoint. Never use JavaScript `Infinity`, the current time, the viewport boundary, or epoch zero as a substitute for an unknown date. Missing normalization is separately labeled; it is not an empty feasible window.

## 5. Database artifacts and relationships

### 5.1 Storage categories

| Artifact | Authority | Storage | Lifetime / rebuild policy |
|---|---|---|---|
| Event identity | Authoritative | PostgreSQL `events` | Stable ID; archive rather than silently reuse |
| Event content version | Authoritative | `event_versions` | Immutable versions referenced by snapshots |
| Timing rule version | Authoritative | `timing_rule_versions` | Immutable current/past definitions; no competing published claims |
| Timeline and memberships | Authoritative | `timelines`, `timeline_versions`, `timeline_memberships` | Membership versions pinned by a view response |
| Saved view | Authoritative preferences | `views`, `view_timelines` | Revisioned configuration; contains no inferred dates |
| Candidate edit | Authoritative draft | `change_sets` | Retained according to audit policy |
| Published graph snapshot | Authoritative manifest | `graph_snapshots` and membership tables | Immutable consistent input selection |
| Compiled constraint edges | Derived | Worker memory; optional versioned object artifact | Recompile from rule and engine versions |
| Connected-group result | Derived | `component_results`, `resolved_events` | Immutable, keyed by exact inputs and engine versions |
| Bound/conflict explanation | Derived | `bound_explanations`; optional larger object payload | Rebuildable; references immutable rule versions |
| Example arrangement | Derived presentation | Short-lived cache or object artifact | Never authoritative; keyed by snapshot and algorithm |
| Screen coordinates | Presentation only | Browser memory | Discard on layout/viewport change |
| Uploaded images/documents | Authoritative attachment bytes | Object storage + `assets` metadata | Retained while referenced; backup policy applies |
| CSV/JSON/image export | Generated artifact | Object storage + `exports` metadata | Immutable, snapshot-pinned, expiration recorded |

### 5.2 Shared events, timelines, and views

```mermaid
erDiagram
    HISTORY_SPACES ||--o{ EVENTS : owns
    EVENTS ||--o{ EVENT_VERSIONS : has
    EVENTS ||--o{ TIMELINE_MEMBERSHIPS : appears_in
    TIMELINES ||--o{ TIMELINE_VERSIONS : has
    TIMELINE_VERSIONS ||--o{ TIMELINE_MEMBERSHIPS : includes
    VIEWS ||--o{ VIEW_TIMELINES : selects
    TIMELINES ||--o{ VIEW_TIMELINES : displayed_in
    EVENTS ||--o{ EVENT_ASSETS : references
    ASSETS ||--o{ EVENT_ASSETS : attached_to
```

`timeline_memberships` uses `(timeline_id, timeline_revision, event_id)` as its unique identity. Store contextual title/body overrides and editorial ordering there. It must not contain an alternative event date.

A view stores timeline IDs, lane ordering, mode, date-window preferences, and optional pinned revisions. “Latest” is a saved preference resolved to explicit revisions for each response, not an excuse to mix versions while paginating.

### 5.3 Versioned inputs and resolved results

```mermaid
erDiagram
    HISTORY_SPACES ||--o{ GRAPH_SNAPSHOTS : publishes
    GRAPH_SNAPSHOTS ||--o{ SNAPSHOT_EVENTS : selects
    EVENT_VERSIONS ||--o{ SNAPSHOT_EVENTS : referenced_by
    GRAPH_SNAPSHOTS ||--o{ SNAPSHOT_RULES : selects
    TIMING_RULE_VERSIONS ||--o{ SNAPSHOT_RULES : referenced_by
    GRAPH_SNAPSHOTS ||--o{ SNAPSHOT_COMPONENTS : selects
    COMPONENT_RESULTS ||--o{ SNAPSHOT_COMPONENTS : reused_by
    COMPONENT_RESULTS ||--o{ RESOLVED_EVENTS : contains
    RESOLVED_EVENTS ||--o{ BOUND_EXPLANATIONS : explained_by
    CHANGE_SETS }o--|| GRAPH_SNAPSHOTS : based_on
```

One published snapshot selects one version of each event and timing rule. Earlier versions provide audit history, not competing interpretations. A component result may be reused by later snapshots when its timing inputs are unchanged. Its input hash includes event kind, active normalized rules, and policy/engine versions; it excludes titles, descriptions, and lane memberships so editorial changes do not force re-solving.

### 5.4 Required fields

**Event identity and content**

```text
events: id, history_space_id, created_by, created_at
event_versions: event_id, revision, title, body, kind, source_notes,
                is_archived, created_by, created_at
```

**Timing rule**

```text
timing_rule_versions:
  rule_id, revision, history_space_id
  kind, definition_schema_version
  event_a_id, event_b_id (optional)
  definition (validated structured payload)
  original_text, source_calendar, source_precision, source_reference_frame
  normalization_state, normalization_policy_version
  citation, created_by, created_at
```

Rule kinds have separate validated payload schemas: occurrence window, endpoint window, endpoint order, elapsed gap, duration, equality, containment. A date rule's payload includes original date components and normalized bounds when available. A relation rule declares its endpoint choices. The compiler produces one or more primitive inequalities from one user rule.

Typed API schemas and write-time validation are mandatory; unvalidated JSON is not a general-purpose constraint language. Foreign keys establish event identity. The publishing service verifies that referenced endpoints and events exist in the selected candidate snapshot and within the allowed graph boundary.

**Publication and solving**

```text
graph_snapshots:
  id, history_space_id, generation, parent_snapshot_id
  input_hash, normalizer_version, compiler_version, solver_version
  created_at, published_at

component_results:
  id, history_space_id, input_hash
  normalizer_version, compiler_version, solver_version
  point_count, edge_count, created_at

resolved_events:
  component_result_id, event_id
  start_window, end_window
  start_bound_kind, end_bound_kind
  possible_extent, definite_core
  explanation references
```

Use endpoint classifications `exact`, `bounded`, `lower_only`, `upper_only`, and `unbounded`. Event display status combines these with kind and normalization status. A single `anchored` Boolean loses important distinctions.

`possible_extent` and `definite_core` follow Section 10's formulas. For momentary events, `definite_core` is empty except for special point representations; do not draw a duration bar.

## 6. Physical storage and indexing

### 6.1 Core SQL shape

The following is a schema sketch for the timing output path, not a complete migration. Implement the identities, input-version tables, snapshot manifests, authorization, and service validations described above alongside it. PostgreSQL continuous `numrange` preserves explicit inclusivity and exact singleton ranges. [Range documentation](https://www.postgresql.org/docs/current/rangetypes.html).

```sql
CREATE TABLE component_results (
  id uuid PRIMARY KEY,
  history_space_id uuid NOT NULL,
  input_hash text NOT NULL,
  normalizer_version text NOT NULL,
  compiler_version text NOT NULL,
  solver_version text NOT NULL,
  point_count integer NOT NULL CHECK (point_count >= 0),
  edge_count integer NOT NULL CHECK (edge_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (history_space_id, input_hash,
          normalizer_version, compiler_version, solver_version)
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

CREATE TABLE snapshot_components (
  snapshot_id uuid NOT NULL REFERENCES graph_snapshots(id),
  component_result_id uuid NOT NULL REFERENCES component_results(id),
  PRIMARY KEY (snapshot_id, component_result_id)
);

CREATE INDEX resolved_possible_extent_gist
  ON resolved_events USING gist (possible_extent);

CREATE INDEX resolved_start_window_gist
  ON resolved_events USING gist (start_window);

CREATE INDEX resolved_event_lookup
  ON resolved_events (event_id, component_result_id);
```

The publication validator guarantees exactly one component result for every active event in a snapshot, no component from another history space, and no missing/overlapping memberships. Those cross-row invariants are not established by the sketch's foreign keys alone. Add references to the space tables in the complete migration and reject non-finite numeric constants at the API/storage boundary.

### 6.2 Correct range construction

```sql
-- Exact instant: nonempty singleton.
SELECT numrange(100, 100, '[]');

-- A known normalized day: whole bucket, not an exact midnight.
SELECT numrange(0, 86400, '[)');

-- Strictly after an instant, with no known upper limit.
SELECT numrange(100, NULL, '()');

-- No absolute bounds; retained separately in unplaced queries.
SELECT numrange(NULL, NULL, '()');
```

Do not use a default half-open range for an exact point. When constructing ranges from solver output, preserve both inclusion flags. An empty possible window is an error and must block publication.

### 6.3 Index and manifest strategy

- Index timeline memberships by both `(timeline_id, timeline_revision)` and `event_id`.
- Index snapshot event/rule manifests by snapshot ID and stable object ID.
- Index rule references in both endpoint directions for dependency discovery.
- Use range indexes for calendar candidates, then apply the exact query semantics.
- Keep interval queries and unplaced queries separate. A fully unbounded range must not dominate every date search.
- Deduplicate IDs before pagination in merged mode. In lane mode, paginate event data separately from membership marks.

Start with explicit snapshot manifests containing references to immutable input versions and reusable component results. This is easier to verify than in-place mutation. It may require O(number of selected input records) manifest work per published edit. Measure that overhead; introduce structural sharing/checkpointed manifests only when necessary, preserving the same API contract.

### 6.4 Example viewport query

For a merged view within one pinned snapshot, `selected_memberships` is an authorized relation of selected timeline revisions and their event IDs:

```sql
WITH selected_events AS (
  SELECT DISTINCT event_id FROM selected_memberships
)
SELECT r.*
FROM selected_events e
JOIN resolved_events r ON r.event_id = e.event_id
JOIN snapshot_components sc
  ON sc.component_result_id = r.component_result_id
WHERE sc.snapshot_id = :snapshot_id
  AND NOT (r.start_bound_kind = 'unbounded'
           AND r.end_bound_kind = 'unbounded')
  AND r.possible_extent && numrange(:view_start, :view_end, '[)');
```

This is candidate retrieval. Order, permission checks, limits, exact filters, and an opaque revision-bound cursor belong to the read service. Fetch timeline memberships separately for all returned event IDs so a shared event can appear in each selected lane without duplicate event payloads.

## 7. Authoring, edits, and atomic publication

### 7.1 Editing experience

An event editor presents content, Date, Before/After, and optional Duration. Each rule has an inspectable explanation and optional citation. Adding an existing event references its ID; creating a new event allocates a new ID. Potential duplicates can be suggested, but merging requires an explicit action.

Before saving a shared timing edit, indicate the timelines affected. The user's save authorizes that edit; ordinary valid edits do not need an additional approval ceremony. A user who can curate a timeline may still lack permission to change a shared event.

Replacing a date or relation creates a replacement rule version. Removing a rule removes it from the candidate manifest. Never leave both old and new rules active accidentally.

### 7.2 Publication state machine

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Validating: Submit edit
    Validating --> Invalid: Contradictory or unsupported active rule
    Validating --> Ready: Complete consistent result
    Validating --> Failed: Worker or resource failure
    Ready --> Published: Expected parent still current
    Ready --> RebaseRequired: Parent changed
    RebaseRequired --> Validating: Rebuild on current parent
    Invalid --> Draft: User revises edit
    Failed --> Validating: Retry same operation
    Published --> [*]
```

### 7.3 Atomic write protocol

1. Receive a change set with an idempotency key and expected published snapshot ID.
2. Authorize the edit and validate payload shapes before accepting work.
3. Materialize candidate input versions and determine the old groups touched by every added, changed, or removed rule.
4. Build the new grouping over the union of affected old groups. An added cross-group edge can merge them; an edge removal can split them.
5. Normalize and compile all active rules in those candidate groups.
6. Check consistency across every point, including undated groups, then compute bounds and explanations.
7. Write immutable component results and the candidate manifest. Unaffected groups reuse previous results.
8. In a short database transaction, lock/check the publication pointer, verify its parent still matches, validate manifest completeness, and advance it to the candidate snapshot. Insert the outbox record in the same transaction.
9. If the parent changed, rebase and revalidate. Do not publish validation performed against a stale graph.
10. Workers invalidate caches and generate optional artifacts from the committed outbox record.

Candidate inputs and outputs can be stored before commit because they are unreachable from the published pointer. Readers see either the old complete snapshot or the new complete snapshot.

For larger edits, return an operation ID and keep the previous snapshot visible while validation runs. Invalid edits show the contradictory rule chain and remain unpublished. Worker timeouts show a processing failure, not a historical contradiction.

### 7.4 Membership, content, and deletion

- Adding/removing timeline membership does not change timing rules and does not require solving.
- A title/body edit does not require solving; it still produces a coherent content version in the publication/read model.
- Removing an event from a timeline removes only membership.
- Archiving a shared event requires checking its memberships and incoming/outgoing rules. Do not cascade-delete other people's histories or silently discard constraints.
- Deleting a timing rule rebuilds affected groups from retained authoritative versions; the prototype's tightest-edge cache is insufficient for this operation.
- Asset deletion is separate from event deletion and respects references, retention, and permissions.

## 8. Timing engine and derived artifacts

### 8.1 Engine contract

```text
Input:
  exact selected input versions
  normalized date constants and explicit endpoint strictness
  engine and normalization-policy versions

Output on success:
  connected-group membership
  feasible start/end windows, including open/unbounded endpoints
  references to rules explaining each bound
  retained point relationships for order queries
  optional validated feasible assignment

Output on inconsistency:
  a concrete incompatible set of rule versions and point relationships
  no publishable feasible windows for the affected candidate group
```

### 8.2 Compilation and grouping

For `lo <= B - A <= hi`, a closed upper bound contributes `A -> B` with weight `hi`; a closed lower bound contributes `B -> A` with weight `-lo`. Preserve strictness on the corresponding inequality. Generate momentary equality and duration positivity as named built-in rules so explanations can distinguish them from user-entered rules.

Compute connected groups from **all** event-to-event constraints: before, equality, gaps, containment, and any later supported relations. Exclude the fixed calendar origin from grouping. Every group receives its own origin during solving; unrelated dated events do not form one enormous group merely because both have dates.

The strict-before event graph and the solver's weighted point graph are different. The point graph can have legitimate cycles. Check inconsistent weighted cycles rather than rejecting every graph cycle.

### 8.3 Solver progression

1. Build a small exact reference solver with strictness-aware all-pairs closure.
2. Keep it as the oracle for bounded-size randomized tests.
3. Implement the optimized calendar-bound path only after equivalence testing.
4. Its consistency pass must reach all points: use a synthetic super-source or equivalent initialization. Do not check only nodes reachable from dated anchors.
5. After consistency succeeds, compute distances from and to the fixed origin for endpoint bounds. Handle strictness and unattained infima/suprema explicitly.
6. Answer pairwise questions from the point graph on demand; calendar windows alone cannot distinguish all known orderings.
7. Cache output by input hash, graph boundary, and engine/normalizer versions.

Do not select an algorithm based on the supplied benchmark's speedup ratios. Benchmark identical graphs, shuffled insertion orders, dense and sparse cases, partially anchored groups, and realistic edits. Track total work across groups as well as the largest group; all-pairs work sums across component sizes.

### 8.4 Explanations

Each finite bound returns a derivation such as:

```text
X is after day 20 because:
  B1 is at day 20.
  B1 occurs before X.
```

Store the immutable rule-version references and predecessor/witness information required to reconstruct that result. Cache readable text separately from the underlying proof so localization does not change the mathematical artifact. A conflict witness should show an actual incompatible chain; do not claim that a list of negative-diagonal nodes is the smallest possible conflict.

### 8.5 Example arrangements

Use the label **“One possible arrangement”**. This mode chooses a complete feasible assignment, verifies every active rule against it, and uses its coordinates solely for display.

The bounded midpoint guarantee applies to fully bounded closed STNs. It does not apply unchanged to strict/open constraints. For example, `0 <= X < Y <= 1` has individual limiting windows whose midpoints coincide, violating strict order. Therefore the launch contract uses a validated joint witness from the strict-aware engine; a midpoint heuristic is acceptable only if the result passes the full rule checker.

If the witness uses exact rational coordinates, store numerator/denominator strings in the derived artifact. Keep approximations for pixels separate. A fully unbounded group has no calendar anchor and stays in a relative-order panel. A layout-only origin may organize that panel, but cannot become a stored historical date.

## 9. Multi-timeline queries and API contracts

### 9.1 View assembly

```mermaid
flowchart LR
    Selection["Selected timeline IDs"] --> Access["Resolve access and timeline revisions"]
    Access --> Pin["Pin published snapshot vector"]
    Pin --> Members["Load memberships and deduplicate event IDs"]
    Members --> Results["Load resolved timing; query visible candidates"]
    Results --> Payload["Events plus lane memberships and order summaries"]
    Payload --> Render["Compute screen layout"]
```

For independent spaces, compare normalized calendar coordinates on the same axis. Unrelated undated groups retain unknown alignment. Snapshot IDs may differ by space; return an explicit snapshot vector and pin it for subsequent pages. Do not attempt to merge hidden graphs or create cross-space timing rules during a read.

Membership changes have their own revisions. A newly added event awaiting timing publication should appear as pending in editing mode; a published view must not quietly omit it or draw guessed timing. A saved historical view pins both membership revisions and graph snapshots.

### 9.2 API shape

Proposed endpoints:

| Endpoint | Responsibility |
|---|---|
| `POST /change-sets` | Submit event/timing edits with expected snapshot and idempotency key |
| `GET /operations/{id}` | Inspect validation/publication status |
| `POST /timelines` | Create a timeline |
| `POST /timelines/{id}/memberships` | Add references to existing or newly created events |
| `POST /views` | Save selection and presentation settings |
| `POST /view-query` | Retrieve a viewport or relative-order projection |
| `GET /events/{id}/timing` | Fetch bounds and explanations at a specified snapshot |
| `POST /order-query` | Ask what is known about a pair of event endpoints |
| `POST /exports` | Generate a snapshot-pinned export |

Representative view response, using the synthetic example:

```json
{
  "viewRevision": 3,
  "snapshotVector": {"history-space-1": "snapshot-12"},
  "timelineRevisions": {"person-a": 4, "person-b": 2},
  "axis": {"unit": "second", "policyVersion": "civil-axis-v1"},
  "events": [{
    "id": "event-x",
    "title": "X",
    "kind": "momentary",
    "timing": {
      "start": {"lower": "0", "upper": "5184000",
                "lowerInclusive": false, "upperInclusive": false},
      "end": {"lower": "0", "upper": "5184000",
              "lowerInclusive": false, "upperInclusive": false},
      "status": "bounded",
      "basis": "inferred",
      "explanationId": "explanation-x-12"
    }
  }],
  "memberships": [{"timelineId": "person-a", "eventId": "event-x"}],
  "orderSummary": {"event-x,event-y": "unknown"},
  "nextCursor": null
}
```

Identifiers above are illustrative, not proposed UUID literals. No `displayDate` is present in authoritative timing. A requested example arrangement is returned in a separate `arrangement` object labeled `illustrative`, with its own version and verified snapshot vector.

### 9.3 Query semantics

| Query | Meaning |
|---|---|
| Momentary event possibly in window | Its feasible occurrence set intersects the requested window |
| Momentary event definitely in window | Its entire feasible occurrence set lies inside the window |
| Duration possibly active in window | Some feasible interval overlaps the window |
| Duration definitely active at instant t | Every feasible interval contains t |
| Duration started in window | Apply possible/definite semantics to the start window |
| Unplaced | No usable absolute bounds; include separately |

For the current conjunction-only interval model, the possible occupancy envelope can drive “possibly active” retrieval. Define later “definitely overlaps a window” separately: it is not equivalent to checking the definite core, which can be empty even when every feasible interval overlaps a broad query window. Use a solver-backed predicate if that feature is added.

Return `before`, `after`, `same_time`, or `unknown` for momentary pairwise order. For duration events return the explicitly requested endpoint relation or a named interval relation. Do not claim all point-order semantics apply to whole intervals.

### 9.4 Pagination and scale

- Bind cursors to the selected timelines, membership revisions, snapshot vector, mode, and filters.
- Use a deterministic ordering within that snapshot. Include event ID as a final tie-breaker.
- Do not promise that an event's sort key stays unchanged when its inferred dates change.
- Return explicit totals or aggregate buckets when capping detail; do not silently hide overflow after an arbitrary `LIMIT`.
- Fetch relative-only groups through a separate paginated route/projection.
- Use dependency resolution from the published graph, even if a constraining event is not among the selected timeline members.

## 10. Correct rendering

### 10.1 Calendar lanes and merged history

Default to a linear calendar axis. Each selected timeline gets a lane, and every lane uses the same date-to-pixel function. A merged mode combines all memberships into one historical stream and shows timeline badges on shared events.

```mermaid
flowchart TD
    E["Resolved event"] --> K{"Momentary or duration?"}
    K -->|Momentary| M{"Calendar bounds?"}
    K -->|Duration| D["Possible extent and definite core"]
    M -->|Exact| Dot["Precise marker"]
    M -->|Bounded| Band["Possible-date band"]
    M -->|One-sided| Arrow["Open-ended band"]
    M -->|Unbounded| Order["Unplaced order group"]
    D --> CalendarCheck{"Any calendar bounds?"}
    CalendarCheck -->|Yes| Duration["Duration extent with explicit uncertainty"]
    CalendarCheck -->|No| Order
```

### 10.2 Visual encoding contract

| Timing state | Mark | Required label/behavior |
|---|---|---|
| Exact instant | Point marker | Date/time at stated precision |
| Known day/month/year | Bucket or band | “In [period]”; no invented finer precision |
| Bounded uncertain occurrence | Outlined/dashed band | “Sometime between…” and optional inference badge |
| Lower bound only | Right-extending open band | “After…” or “On or after…” |
| Upper bound only | Left-extending open band | “Before…” or “On or before…” |
| Duration with certain endpoints | Solid interval | Duration styling, distinct from occurrence uncertainty |
| Duration with uncertain endpoints | Possible extent plus any definite core | Legend explains both regions |
| No absolute bounds | Branching order diagram | “Date unknown”; spacing is not elapsed time |
| Approximate wording without justified bounds | Approximate text badge | Keep separate from hard date placement |
| Normalization pending | Pending date interpretation indicator | Original text remains inspectable |
| Candidate edit invalid | Editor validation state | Continue displaying last valid published timing |

Open endpoints must remain distinguishable from inclusive endpoints at useful zoom levels, with accessible text available at every level. Clipping a band at the viewport edge does not create a new bound; show a continuation indicator. Never label the viewport boundary as the event's earliest/latest date unless it is an actual bound.

### 10.3 Possible extent and definite core for durations

Let start have infimum `s_lo` and supremum `s_hi`; let end have infimum `e_lo` and supremum `e_hi`. Actual occupancy is `[start,end)`.

- **Possible extent:** from `s_lo` to `e_hi`; its lower endpoint is included only if the earliest start is attainable. Its finite upper endpoint is excluded because actual duration ends are exclusive.
- **Definite core:** from finite `s_hi` to finite `e_lo`, if those values can form a nonempty interval. The lower endpoint is included: all starts are at or before their supremum. The upper endpoint is included only when the minimum end is not attainable, so every actual end is strictly later than that infimum.
- If `s_hi > e_lo`, the core is empty. If they are equal, endpoint inclusivity determines whether there is a one-instant core. Do not manufacture a positive-width core.
- If necessary bounds are unbounded, there may be no definite core. Preserve open-ended possible extent.

```text
Possible extent       (-------------------------------------------)
Definite core                    [================)
                                  every feasible duration
                                  includes this region
```

The diagram illustrates one case only; endpoint flags come from actual solver results. Use neutral uncertainty styling, not a probability gradient. For momentary events, use the occurrence window directly instead of these duration formulas.

### 10.4 Overlapping relative events

When X and Y have overlapping possible-date bands:

1. Preserve both full bands in their lanes.
2. If order is unknown, label it unknown on comparison/selection.
3. If X-before-Y is known, show a selected relationship connector or order label even though the bands overlap.
4. Do not move X's historical bounds merely to make its card sit to the left of Y's.
5. A card's label position is a layout decision; the band remains the timing mark.

Dated events from another timeline can sit inside X's possible band. This means X may be before or after those events unless another rule decides it. The interface should make that comparison available on selection.

### 10.5 Unplaced groups are partial orders

Use a branching graph, not a forced chain. For `A before B` and `A before C`, draw two branches; B and C have unknown mutual order. A shared vertical/horizontal rank does not mean simultaneous occurrence.

```mermaid
flowchart LR
    A["A: date unknown"] --> B["B: date unknown"]
    A --> C["C: date unknown"]
```

Separate disconnected groups and label their relative alignment unknown. When an anchor is added, some members may gain only one bound, while others remain unbounded depending on relationship direction. Do not assume every connected member becomes fully dated.

For a selected subset, preserve inferred paths through nonselected events where authorized. A visible A-before-C relation may be explained by hidden-from-selection B. “Not selected” and “not authorized” are different cases; Section 11 defines the permission boundary.

### 10.6 Dense timelines and layout stability

Use level of detail before collapsing uncertainty:

1. Draw bands without all labels at distant zoom.
2. Expand labels, rules, and full uncertainty on selection/focus.
3. Aggregate dense marks into calendar buckets at overview scale.
4. Virtualize lanes and event details outside the viewport.
5. Offer the optional “One possible arrangement” mode from Section 8.5.

An aggregate representing uncertain events must say “events that could fall in this period,” not “events that happened here.” One event may contribute to multiple possible-period buckets, so bucket totals are not necessarily additive. Distinguish this from counting exact dated occurrences.

For label packing, include measured label bounds and hit-target sizes. Use a deterministic layout seed and preserve selection and scroll anchors by event ID between revisions. Sorting by earliest bound is deterministic within a revision but can legitimately change after a timing edit.

A nonlinear or compressed axis is optional later. It must have visible breaks/scale labeling and apply identically to every lane. Do not use independent per-lane scales in a shared-calendar comparison.

### 10.7 Accessibility and display verification

- Provide keyboard selection and a textual/table projection of the same timing data.
- Do not use color alone for exact, uncertain, duration, or shared-event identity.
- Keep selected-event timing and order understandable without hover.
- Test narrow screens, large text, light/dark appearance, overlapping labels, BCE labels, and clipped open bands.
- Distinguish illustrative arrangement coordinates from source/inferred dates in tooltips, accessibility labels, screenshots, and exports.
- Do not round two distinct witness coordinates to identical displayed dates and then imply simultaneity; retain a “known order within this period” cue when visual resolution is insufficient.

## 11. Files, exports, permissions, and operations

### 11.1 Uploaded artifacts

Store image/document bytes in object storage and metadata in PostgreSQL:

```text
assets:
  id, history_space_id, storage_key, content_hash, media_type, byte_size
  original_filename, status, created_by, created_at

event_assets:
  event_id, asset_id, caption, ordering, attached_in_revision

exports:
  id, requested_by, view_revision, snapshot_vector, timeline_revisions
  format, export_schema_version, status, storage_key, created_at, expires_at
```

Generate object keys from IDs, not user filenames. Upload to a temporary key, verify expected metadata/checksum and readiness, then attach it through an authorized edit. Use the existing application's required upload validation policy. An unfinished upload must not create a broken published attachment.

Store binary files outside event rows. Serve them through authorized routes or expiring URLs, and clean unreferenced temporary uploads after a defined retention period. Keep derived solver dumps, media thumbnails, and exports separate from original attachment objects so they can be regenerated or expired independently.

### 11.2 Export correctness

JSON preserves all timing rules, bounds, endpoint flags, event IDs, timeline memberships, and snapshot references. CSV uses explicit columns such as `start_lower`, `start_upper`, `start_lower_inclusive`, `start_upper_inclusive`, `timing_status`, and `timeline_ids`; never replace an unknown date with a guessed scalar.

Export schema includes units, epoch, calendar/reference policy, source precision, and the distinction between authoritative and inferred fields. If exporting an example arrangement, put coordinates in separately named `illustrative_*` fields and include a visible explanatory label. An export stays pinned to the snapshots requested even if an event is edited while the export is running.

### 11.3 Access boundaries

An event's timing is resolved once inside its authorized history space. Initially, all published rules in a space share a visibility boundary with the events they constrain. Do not support a public result whose bounds reveal a private anchor without a defined declassification policy.

Different authorized spaces can be overlaid as independent histories. Their undated groups do not acquire cross-space alignment. Creating cross-space constraints is deferred because it changes ownership, invalidation, and information-flow rules.

A timeline can reference a shared event only where the current access model permits it. Hiding/removing a timeline from a view does not revoke permission to event data; revoking actual access must invalidate relevant query and object-access caches. Explanations enforce the same access rules as their underlying inputs.

### 11.4 Jobs, recovery, and observability

- Workers use idempotency keys and immutable input hashes; duplicate jobs do not produce conflicting publication.
- Recover derived results from published manifests and input versions. Back up authoritative inputs, manifests, and original attachments.
- Garbage collection retains artifacts referenced by published or pinned snapshots and follows explicit retention for old drafts/exports.
- Measure normalization failures, consistency failures, solver latency, largest group, total points/edges processed, manifest cost, publication retries, query latency, cache hit rate, and rendered marks.
- Distinguish a normal user validation error from an engine crash or resource timeout.
- Verify restoration of a pinned view from backup as part of production readiness.

Performance targets should be set using representative fixtures during Phase 6. The earlier Python benchmark is not a capacity estimate. Add configurable limits on import size, group size, rule complexity, requested detail, and job runtime; report when those limits are reached.

## 12. Verification and release gates

### 12.1 Correctness matrix

| Area | Required case | Expected behavior |
|---|---|---|
| Exact dates | Singleton instant overlaps its viewport | Returned and drawn as a point |
| Precision | Year-only input | Full year window; no exact January 1 claim |
| Same-day order | A and B both inside one day, A before B | Consistent, with unknown exact instants |
| Strict contradiction | A and B exact same instant, A before B | Candidate rejected |
| Floating cycle | Undated A before B before A | Detected without any date anchor |
| Non-strict cycle | A equals B | Allowed |
| Gap contradiction | A at 0, B at 10, gap at least 20 | Rejected despite no before-graph cycle |
| Containment | Inner and outer connected only by containment | Same solver group |
| Open bounds | X strictly before a known instant | Exclusive upper bound preserved |
| Partial anchoring | Anchor added to a branching group | Only logically implied bounds appear |
| Edit replacement | Change exact date from 0 to 10 | Old rule removed from active snapshot |
| Rule removal | Delete bridge between groups | Groups split and bounds recompute |
| Shared event | Same event in two selected timelines | One payload, two memberships, same timing |
| Selection invariance | Add/remove a timeline from the view | Existing event bounds unchanged |
| Hidden dependency | Nonselected B links visible A and C | Authorized inferred relation retained |
| Concurrent edits | Individually valid, jointly contradictory | At most one incompatible candidate publishes |
| Snapshot reads | Edit during pagination/export | Existing operation stays on pinned snapshots |
| BCE/calendar | Independent expected dates around era/leap boundaries | Conversion and ordering match oracle |
| Normalization | Unsupported calendar or unknown reference frame | Raw input retained; no fabricated bound |
| Example layout | Strict/open rules with overlapping windows | Every displayed witness satisfies all rules |
| Query occupancy | Uncertain duration with empty definite core | Possible/definite filters remain distinct |

### 12.2 Test strategy

- Unit tests cover conversion, endpoint compilation, strictness, range construction, and relation semantics.
- Property tests cover input-order independence, monotonic narrowing under added constraints, widening where appropriate after removal, redundant-rule invariance, and equivalence between reference and optimized engines.
- Closed integer fixtures can use exhaustive enumeration as an oracle. Strict dense-time tests need an exact independent difference-logic/SMT oracle or mathematically justified fixtures; a coarse integer grid can falsely reject valid dense-time solutions.
- PostgreSQL integration tests exercise actual range overlap, snapshots, deduplication, publication races, and event membership joins.
- Browser tests exercise geometry, accessible labels, dense bands, open endpoints, and pending/invalid states.
- End-to-end tests create two timelines, share an event, edit its timing, publish, compare, paginate, and export.

The supplied scripts remain example fixtures after their corrections. They do not replace these tests. Do not call a new engine production-ready merely because it reproduces the nine demonstrations.

## 13. Implementation phases and sequence

Implement semantics and a verified engine before optimizing storage or building a polished renderer. Storage and engine work meet at the publication contract; the product vertical slice follows as soon as both are usable.

```mermaid
flowchart LR
    P0["0. Contracts and fixtures"] --> P1["1. Timing engine"]
    P1 --> P2["2. Database and publication"]
    P2 --> P3["3. Authoring and view API"]
    P3 --> P4["4. Correct two-timeline renderer"]
    P4 --> P5["5. Explanations, files, exports"]
    P5 --> P6["6. Scale and dense views"]
    P6 --> P7["7. Production hardening"]
```

This is the default implementation order, not an estimate of calendar duration. Each phase has a concrete completion gate. Do not move an unresolved semantic decision into UI heuristics to advance a phase.

### Phase 0 — Fix the contracts and representative examples

**Implement/document first:** Sections 1, 2, and 4; acceptance fixtures from Section 12.

Deliver:

- Event, timeline, and view identities and invariants.
- Supported calendars/reference frames, BCE convention, exact coordinate representation, and precision rules.
- Strict before versus at-or-before and momentary versus duration semantics.
- Versioned API types for rule inputs and bound outputs.
- Fixtures covering two timelines, shared events, overlapping windows, same-day order, and entirely undated branches.

**Exit gate:** every accepted input example has an explicit expected meaning, and every unsupported input has a defined saved/pending/rejected behavior. Approve no database schema that requires inventing dates to fit the examples.

### Phase 1 — Build and verify the timing engine

**Implement:** Section 8 and the strictness contract in Section 4.4.

Deliver:

- Correct calendar normalization for the supported subset, independently verified.
- Rule compiler and complete group discovery.
- Small exact reference solver with strict/open bounds and unanchored consistency checking.
- Bound/explanation data structures and a complete feasible-assignment checker.
- Independent oracle/property tests; repair and retain useful supplied examples.

**Exit gate:** all core correctness cases pass, including undated cycles and same-day order. The engine returns no publishable windows after inconsistency. Strictness must be verified before claiming support for “before.”

### Phase 2 — Persist artifacts and publish consistent snapshots

**Implement:** Sections 5, 6, and 7.

Deliver:

- Database migrations for identities, immutable versions, manifests, results, and change sets.
- Idempotent candidate edit and atomic publication flow.
- Replacement/deletion behavior, split/merge handling, and component-result reuse.
- Transactional outbox and retryable worker.
- Real PostgreSQL range and concurrency integration tests.

**Exit gate:** readers cannot observe a mixed snapshot; an exact event survives viewport queries; a stale candidate cannot overwrite a newer publication; a failed edit leaves the last valid history intact.

### Phase 3 — Build the authoring and multi-timeline query slice

**Implement:** Sections 7.1, 7.4, and 9; initial access rules from Section 11.3.

Deliver:

- Create/edit events and timing rules through simple product controls.
- Create timelines and add an existing shared event.
- Save views selecting multiple timelines.
- Snapshot-pinned viewport and unplaced queries with explicit membership data.
- Pending/invalid edit responses and order-query endpoint.

**Exit gate:** an API integration test creates two timelines, shares an event, changes its timing, and receives consistent updated bounds in both. Selecting more timelines does not alter authoritative timing.

### Phase 4 — Render two timelines correctly

**Implement:** Sections 10.1 through 10.5 and 10.7.

Deliver:

- Common calendar axis and separate lanes.
- Exact markers, date buckets, occurrence bands, duration core/extent, and open-ended bands.
- Shared-event indicators and merged-history mode.
- Unplaced branching order groups.
- Selected-event explanations and accessible timing summaries.

**Exit gate:** browser tests and visual review cover every rendering state. A reader can distinguish an exact date, a possible period, duration, and unknown order without relying on color. Overlapping X/Y windows never imply an unsupported order.

**First usable milestone:** Phases 0–4 complete. Users can create and compare timelines with correct handling of uncertainty.

### Phase 5 — Complete explanations, attachments, and exports

**Implement:** Sections 8.4, 11.1, and 11.2.

Deliver:

- Navigable bound and conflict explanations.
- Uploaded document/image metadata and event attachments.
- JSON and CSV exports preserving uncertainty and snapshot references.
- Export worker status, expiration, and access controls.

**Exit gate:** a view and its export describe the same history while edits continue; attachments cannot leak through another space; exports retain endpoint flags and original precision.

### Phase 6 — Improve density and measured performance

**Implement:** Sections 6.3, 8.3 optimization, 8.5, 9.4, and 10.6.

Deliver:

- Representative benchmark datasets and explicit latency/detail budgets.
- Optimized solver checked against the reference on the same graphs.
- Membership/range query tuning, bounded pagination, lane virtualization, and aggregation.
- Optional validated “One possible arrangement” mode, after the default renderer is correct.
- UI preservation of selection and scroll position across valid revisions.

**Exit gate:** measured targets hold on the agreed data shapes. Dense views expose omitted detail or aggregates explicitly. Every illustrative arrangement passes the full constraint checker. If strict-aware witness generation is not ready, omit that optional mode rather than use unchecked midpoints.

### Phase 7 — Production readiness

**Implement:** Section 11.4 and the complete Section 12 release matrix.

Deliver:

- Multi-user publication race tests, idempotent recovery, and worker-failure handling.
- Access-control tests for content, timing, explanations, assets, caches, and exports.
- Backup/restore validation, artifact garbage collection, and pinned-history retention.
- Resource limits, monitoring, migration strategy, and documented operational procedures.
- Final accessibility and representative end-to-end verification.

**Exit gate:** a restored environment reproduces a pinned view; worker retries do not duplicate publication; no failed solver result becomes visible as valid history; release owners accept measured performance and supported-input limits.

### Section-to-phase checklist

| Plan section | First implemented | Expanded in |
|---|---|---|
| 1–2: product rules and examples | Phase 0 | All acceptance tests |
| 3: architecture boundaries | Phase 0 | Phases 2–3 |
| 4: date/timing semantics | Phase 0 | Phase 1 implementation |
| 5–6: storage and indexes | Phase 2 | Phase 6 optimization |
| 7: editing/publication | Phase 2 | Phase 3 authoring UI |
| 8: timing engine | Phase 1 | Phases 5–6 |
| 9: multi-timeline API | Phase 3 | Phase 6 |
| 10: rendering | Phase 4 | Phase 6 |
| 11: files/exports/operations | Access rules in Phase 2 | Phases 5 and 7 |
| 12: verification | Fixtures in Phase 0 | Every phase; release gate in Phase 7 |

## 14. Deferred features and explicit decisions

| Topic | Initial decision | Revisit when |
|---|---|---|
| Competing claims/scenarios | One authoritative published timing definition | Product scope explicitly changes |
| Probabilities | No most-likely dates or automatic priors | A separate statistical model and source semantics are designed |
| Arbitrary disjunctions | Unsupported active rules; retain source wording if useful | Actual requirements justify a richer solver |
| Unknown mutual order | Absence of an order rule | No feature work needed |
| Calendar month/year durations | Do not convert to average fixed days | Calendar arithmetic semantics and tests exist |
| Cross-space timing links | Independent overlay only | Ownership and information-flow rules are specified |
| Automatic entity resolution | Suggestions only | An explicit reviewed merge workflow exists |
| Nonlinear time axis | Linear default | User research establishes a useful overview mode |
| Graph database | PostgreSQL plus application solver | Measured needs justify different storage |
| Approximate “circa” windows | No automatic hard tolerance | An explicit user-selected normalization policy is available |
| Solver optimization | Correct reference first | Equivalent outputs and realistic benchmarks are available |

## 15. Evidence and references

This plan adopts the constraint-network idea and selected display improvements from the evaluated prototype, while incorporating corrections reproduced during that evaluation. The strict-inequality extension and full database/browser behavior still require implementation and verification; they were not proven by the prototype scripts.

The supporting evaluation compared the prototype with exhaustive enumeration over 120 small integer networks and reproduced edge cases involving unanchored contradictions, BCE conversion, component grouping, exact-point range queries, authoritative rule replacement, containment semantics, and illustrative midpoint placement. Those results informed the correctness matrix and phase gates in this document.

- Dechter, Meiri, and Pearl, [Temporal Constraint Networks](https://www.sciencedirect.com/science/article/pii/0004370291900066): foundational STN model.
- Ostuni and colleagues, [Faster and Better Simple Temporal Problems](https://research.unipd.it/retrieve/fedf328d-6457-4eac-b858-c45de406285f/AAAI-2021-ESTP.pdf): strict inequalities and exact difference-logic context. The proposed launch language uses only conjunctions of supported point constraints.
- PostgreSQL [range types](https://www.postgresql.org/docs/current/rangetypes.html): explicit bounds, continuous numeric ranges, and indexing.
- Howard Hinnant, [date algorithms](https://howardhinnant.github.io/date_algorithms.html): calendar conversion and negative-year division semantics.
- Library of Congress, [EDTF specification](https://www.loc.gov/standards/datetime/): interchange vocabulary; support only explicitly implemented constructs and preserve their meaning.
