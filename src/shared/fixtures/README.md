# Fixtures module

The plan's worked examples (section 3) and the correctness matrix (section 14.1) as data, each with the result the engine must give. Only `*.test.ts` files import this module (lint enforces it), through `@/shared/fixtures`. It imports the model, the conventions, and the calendar.

All dates are **illustrative** (plan 3). The expected values are exact windows, order answers, and contradictions, never a midpoint.

## What is here

| File                                          | Holds                                                                               |
| --------------------------------------------- | ----------------------------------------------------------------------------------- |
| `types.ts`                                    | The fixture shapes.                                                                 |
| `all-fixtures.ts`, `index.ts`                 | `fixtures` (every scenario), `workedExamples`, and the exports below.               |
| `hijra.ts`, `badr.ts`, `phases.ts`, `uhud.ts` | The four worked examples of plan 3.                                                 |
| `order-fixtures.ts`, `role-fixtures.ts`       | The abstract and role/age rows of 14.1, with small numbers.                         |
| `date-cases.ts`, `dates.ts`                   | Accepted dates and their hand-derived windows. `dates.ts` holds the shared windows. |
| `unsupported.ts`                              | Every input the app does not turn into a bound, and its saved or pending behaviour. |
| `matrix.ts`                                   | `correctnessMatrix`: every row of 14.1, classified.                                 |
| `meanings.ts`                                 | What each rule kind, precision, calendar, and normalization state means.            |
| `cast.ts`, `build.ts`, `ids.ts`               | The people of the worked examples, builders, and deterministic ids.                 |
| `testing/scenario.ts`                         | Test support: the rules of a fixture and the scenario after its edit.               |

## A fixture

`Fixture = { id, title, plan, input, expected, afterEdit?, perspectives? }`.

- `input` is what the author saved, as M8 records: entities, events (a lifespan is a duration event with display class `lifespan`), participations (roles are conventions keys), and stored timing rules (`TimingRule`, built with `normalizeProductRule`, each with a stable id).
- `expected` is `{ consistent: false, contradiction }` or `{ consistent: true, ... }` with any of: `windows` (feasible window of a point, with its bound kind), `order` (`before | after | same_time | unknown`, strict), `entailments` (`a <= b` or `a < b` holds in every solution, with the rules or participations that must explain it), `differences` (bounds on `to - from`), `groups` (a complete partition of the scenario's events), `absentPoints`, `crossSection`, `periodMembership`, `arrangement` (a witness and a rejected assignment), and `occupancy` (extent, core, queries). **A field that is absent is not asserted.**
- `afterEdit` replaces rules (same id, new content), removes rules, or adds rules, and gives the answer for the edited scenario.
- A contradiction names `authorRuleIds` and `participations` that must be in the reported incompatible set, which must be inconsistent alone. `builtIn` lists only built-in rules whose use is certain whichever way the compiler encodes the author's rules.
- Axis values are decimal strings of seconds from 1970-01-01 (ADR 0003). Abstract rows use second 0 to 100 and days of January 1970. Real dates use the calendar's windows.

## Expected-result types

The order, status, and membership words are the model's (`OrderAnswer`, `CrossSectionStatus`, `MembershipAnswer`, in `engine-answers.ts`). The arrangement, occupancy, and cause shapes were settled by M19, which answers them.

## Engine-level rows

The docs do not say which rows of 14.1 are engine-level. **A row is engine-level when its expected behaviour is an output of date normalization or the timing engine**: bounds, bound kinds, order answers, contradictions, groups, derived status, age, or period membership, an example arrangement or witness, and query occupancy. Rows about publishing, releases, links, rich text, imagery, import, payload shape or pagination, and perspective presentation are not, and name the milestone that owns their test.

`correctnessMatrix` holds all 53 rows with `level: 'engine' | 'other'`. A test reads the table in `time-weave-plan.md`, so a new plan row fails until it is classified, and an engine row with no fixture fails too.

## How the data is checked

- Every record validates against its M8 schema and the conventions (names, honorific and imagery keys, roles).
- Every date window was derived by hand, without the calendar module (Julian day numbers and the tabular Hijri rules), and a test checks it against `normalizeDate`. Windows derived from rules (Hijra start, Uḥud ages, and so on) were proved by hand and checked against an independent strict-aware closure while writing them, and now against the reference solver.
- `src/shared/timing/fixtures.test.ts` runs every fixture, and its edited scenario, through the M15 compiler and both solvers: no compile issues, consistency, every expected window and bound kind, absent points, the group partition, and the conflicts of contradictions (one reported conflict holds every named rule and participation). It then asks the M18 queries on the production solve (cold, and warm after the edit): every order answer, every entailment (agreeing with the order answer), every difference bound, every cross-section entry (status, age, roles, `ageSolarYears` through the calendar's `elapsedToYears`, and that the status differs from `naiveStatus`), and every period membership. Then through M19: every `because` cause (the entailment's explanation names those author rules, participations, and built-ins), every conflict (an actual cycle of exactly the reported rules, which are inconsistent alone), the arrangement (the fixture's witness passes the rule checker, its midpoint fails it, and the engine's own witness passes it), and occupancy (extent, core, and the possible and definite window queries).
- Ids are unique, and a person has one record in every fixture that uses them.
- Every rule kind, source precision, calendar, and normalization state is used by at least one fixture and has a stated meaning (the Phase 0 exit gate), and every unsupported input keeps its original text and fabricates no bound.

## Adding a fixture

Pick an unused id block (`fixtureIds(n)`), build the scenario with `build.ts`, write the expected values by hand, and reference the fixture from its row in `matrix.ts`.
