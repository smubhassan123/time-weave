# ADR 0003: Time coordinates and ranges

**Status:** Proposed (M1). Becomes Accepted when the author approves the PR.

## Context

Plan §5.1, §5.11, and §6.6 say that time is stored as exact decimal seconds from a declared epoch, that windows are `numrange` values with explicit inclusivity, and that `null` means only an unbounded side. They do not name the epoch, and they do not say how the values travel between PostgreSQL, the server, and JSON without passing through a JavaScript `number`. M6 (the tables), M7 (the codecs), M8 (the model schemas), M9 to M11 (calendar), and M14 (exact arithmetic) all depend on the answer.

## Decision

### The axis

- **Unit:** one second. Every point on the axis is a signed exact decimal number of seconds.
- **Epoch:** `1970-01-01T00:00:00` on the proleptic Gregorian calendar, with no time zone. This is the zero of the axis, nothing more: it is a coordinate convention, not a claim that any time standard existed in the 7th century. It was chosen because the calendar algorithms the plan cites (Hinnant's) count days from this date, so the conversion code has no extra offset to get wrong.
- **Days:** every day is exactly 86,400 seconds. There are no leap seconds, no time zones, and no daylight saving. A calendar day maps to `[midnight, next midnight)` on the axis.
- **Years:** astronomical numbering internally (year 0 is 1 BCE, year −1 is 2 BCE), converted to BCE/CE and AH only at the edges (plan §5.5).
- **Sign:** all of the history in scope is before the epoch, so coordinates are mostly negative. For example, 1 Muharram 1 AH in the civil tabular calendar is 16 July 622 Julian, which is 19 July 622 Gregorian, and the Gregorian day is `[-42521587200, -42521500800)`.
- **Policy id:** `civil-axis-v1`. It is part of the normalization policy that every normalized value records. Changing the epoch or the day length is a new policy id, which changes the component input hash and re-solves the affected groups. It is never a silent edit.

### Types in PostgreSQL

| What | Type | Notes |
|---|---|---|
| A point or a constant on the axis | `numeric` with no precision or scale | Exact for any length. |
| A possible window of a point, an event's possible extent, a definite core | `numrange` | Continuous, so it keeps exact singletons and explicit inclusivity. |
| An audit instant (`created_at`, `published_at`, `started_at`, `archived_at`, `updated_at`, `expires_at`) | `timestamptz` | Only for when the app did something. Never for a date in history. |

No column of type `date`, `timestamp`, `float`, or `real` holds a historical time. Rule payloads (`jsonb`) carry axis values as decimal strings, never as JSON numbers.

### Building ranges

These are the plan's §6.6 rules, kept as written:

| Meaning | Range |
|---|---|
| Exact instant | `numrange(t, t, '[]')`, a nonempty singleton. Never the default `'[)'`, which is empty. |
| A known day or other bucket | `numrange(start, next_start, '[)')`, the whole bucket, never an exact midnight. |
| Strictly after `t`, no known upper limit | `numrange(t, NULL, '()')` |
| No absolute bounds | `numrange(NULL, NULL, '()')`, retrieved separately as "unplaced". |

Both inclusion flags from the engine's output are stored as they are. An empty possible window is an error and blocks publishing. A `definite_core` may be empty (for a momentary event it always is).

### The bound object

In code and in JSON, a window is:

```json
{ "lower": "-42521587200", "lowerInclusive": true,
  "upper": "-42521500800", "upperInclusive": false }
```

- `lower` and `upper` are canonical decimal strings, or `null` for an unbounded side. **`null` means unbounded and nothing else.** It never stands for an unknown date, epoch zero, the current time, the viewport edge, or `Infinity`.
- An unbounded side has its inclusive flag `false` (PostgreSQL stores infinite bounds as exclusive). A bound object with a `null` side and a `true` flag is invalid.
- A window with both sides present has `lower <= upper`. If they are equal, both flags must be `true` (a singleton).
- An empty range is a separate value, `{ "empty": true }`. It is valid only for `definite_core`. Every other range is rejected if empty.
- "Normalization pending" is a separate state on the rule. It is not an empty window and not an unbounded one.

### The bound kind

`resolved_events.start_bound_kind` and `end_bound_kind` are derived from the window by one rule, which a database check enforces (see `tw_bound_kind` in [ADR 0002](0002-database-schema.md)):

| Window | Kind |
|---|---|
| Both sides unbounded | `unbounded` |
| Only the upper side unbounded | `lower_only` |
| Only the lower side unbounded | `upper_only` |
| Both sides present, equal, both inclusive | `exact` |
| Both sides present, otherwise | `bounded` |

### Decimal strings

- **Canonical form:** `^-?(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$`. No `+`, no exponent, no leading zeros, no trailing fractional zeros, no `-0`, no whitespace. `0`, `-1`, and `0.5` are canonical. `1.50`, `007`, `1e3`, `+4`, `NaN`, and `Infinity` are not.
- **Writing:** every API response, every `jsonb` payload, and every request encodes an axis value in canonical form.
- **Reading:** the decoder also accepts what PostgreSQL prints (`1.50`, `-0.0`) and converts it to canonical form. It rejects everything else, with a clear error.
- **No float on the way:** nothing between the database and the engine converts a coordinate with `Number`, `parseFloat`, `Math.*`, or JSON number parsing. Floating point is used only for drawing, after subtracting a nearby viewport origin from the exact value (plan §5.1).

### The codec contract for M7

M7 implements two pairs of functions and the model (M8) defines their types:

| Function | Contract |
|---|---|
| `parseDecimal(text)` and `formatDecimal(value)` | Exact. The value is a pair of `BigInt` unscaled digits and a scale (or an equivalent exact representation), never a `number`. Parsing follows the rules above. Formatting always gives the canonical form. Round trip: `formatDecimal(parseDecimal(s)) === s` for every canonical `s`. |
| `parseNumrange(text)` and `formatNumrange(range)` | `parseNumrange` reads PostgreSQL's text output: `empty`, or an opening `[` or `(`, an optional lower bound, a comma, an optional upper bound, and a closing `]` or `)`. It returns the bound object. `formatNumrange` writes the same grammar with no spaces, for example `[100,100]`, `(100,)`, `[0,86400)`, `(,)`. |

Rules for both:

- Every inclusivity combination, singleton, and unbounded side round-trips. `numrange` text `[5,5)` and `(5,5]` are empty, so `formatNumrange` refuses a singleton unless both flags are `true`, and refuses `lower > upper`. It never produces `empty` by accident.
- A `null` side with a `true` flag is refused, because PostgreSQL would silently turn it into an exclusive bound.
- `NaN`, `Infinity`, and `-Infinity` are refused in both directions. The database also refuses them (the `tw_numrange_finite` check in ADR 0002), but the codec is the first line.
- The decoder does not trim, lowercase, or otherwise repair its input. Malformed text is an error, not a guess.
- `src/shared/model` holds the Zod schemas for the decimal string and the bound object. `src/server` holds the mapper between range text and the bound object. The decimal primitives are generic and pure, so they belong in `src/shared/helpers` if `src/shared` also needs them (M14 will), and otherwise stay with the mapper. Whichever M7 picks, there is one implementation, not two.
- The decimal type must convert to M14's exact rational without a floating-point step.

### Reading and writing through Supabase

- PostgREST returns a `numeric` column as a JSON number, and `JSON.parse` turns it into a float. So **a `numeric` column is always selected as text** (`column::text`, or a function or view that returns text). Today the only `numeric` values the app reads are inside `numrange` columns (which PostgREST returns as text, so they are safe) and inside `jsonb` payloads (which hold strings). If a plain `numeric` column is added later, its repository must cast it.
- Coordinates in queries (the viewport in plan §6.8, for example) are passed as strings and cast in SQL: `numrange(:view_start::numeric, :view_end::numeric, '[)')`. They are never JavaScript numbers.
- Range overlap (`&&`) respects inclusivity, so `[0,5)` and `[5,10)` do not overlap and `[0,5]` and `[5,10)` do. The viewport window uses `'[)'` as in §6.8.

### What is never stored

No guessed date, no display date, no midpoint, no pixel coordinate, and no layout-only origin. Labels such as "3 AH (624–625 CE)" are computed from stored bounds and the author's original date components when a page is rendered. The API has no `displayDate` field (M32 tests this). ADR 0002 audits every column against this rule.

## Consequences

- M6 creates the `numrange` columns and the two helper functions. M7 writes the codecs and tests every inclusivity combination, singleton, and `null` side. M8 defines the model types and schemas. M9 to M11 produce windows in this form. M14 reads decimal strings into exact fractions.
- Every coordinate is an eleven-digit-or-longer decimal string, which is larger on the wire than a float. That is the price of exactness, and comparison payloads stay small because they carry no narratives (plan §9.5).
- Changing the epoch later is possible but expensive: it is a new axis policy, which re-solves every group. The 1970 epoch is therefore chosen once, here.
