# M33 — Cross-section API

[← M32](m32-public-read-api.md) · [All milestones](README.md) · [M34 →](m34-design-system-shell.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public API | 4 | M18, M32 |

**Summary:** Who was alive, ages, roles, offices, and era at any moment.

**Scope:** `/r/{release}/cross-section?entities=…&at=event:{id}|date:{value}` returning status, age range, roles, office, residence, and era per life, plus the nearest events above and below when nothing is on the line (§9.3), cached per release.

**Request and response** (decisions of this milestone, which the plan leaves open)
- `at` is `event:{id}`, `date:{seconds}` (an instant), or `date:{from}..{to}` (the half-open span `[from, to)`), all in axis seconds. Calendar text such as "5 AH" is read by the client (M40), which sends the day or year as a span.
- `ages=lunar|solar` defaults to the reader default (lunar). An age is the engine's bound on `E.start - birth` in seconds, plus the whole years it allows (Hijri years for lunar, Gregorian for solar, rounded outward). It is omitted when the engine has no bound, and `years` is `null` where the calendar has no reading of it (an age before birth).
- Status, what is known, and roles come straight from the engine's `crossSection`; office, residence, and era are the tenures and residences the life takes part in and the release's periods, kept when `membership` is `definitely` or `possibly`. Phases are not listed. They are named once each in `events`.
- Nothing on the line: for a date cursor, when no event (display class `event`) of the lives may be on it, `nearest` has the closest event before (`above`) and after (`below`) it, ordered by time and then event id. For an event cursor, or when an event may be on the line, `nearest` is `null`.
- A life or event the release does not pin is a 404. A life whose lifespan the release has not placed is `possibly`, with nothing known and no age.

**Unit tests:** the Uḥud fixture; date and span cursors; nearest-event lookup.

**Acceptance criteria**
- [ ] Responses match M18 results exactly.
