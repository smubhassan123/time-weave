# M11 — Calendar module: elapsed-year envelopes and ages

[← M10](m10-calendar-hijri.md) · [All milestones](README.md) · [M12 →](m12-domain-profile.md)

| Module | Plan phase | Depends on |
|---|---|---|
| calendar | 0 | M9, M10 |

**Summary:** Safe bounds for ages and year counts such as "died at 63 lunar years".

**Scope:** `minElapsed(N)` and `maxElapsed(N)` for Gregorian, Julian, and Hijri (§5.9); age-form and era-form envelopes; "about N years" stays a label; conversion of elapsed-time bounds back to "between X and Y lunar/solar years".

**Unit tests:** envelopes are never narrower than brute-force exact arithmetic over many start dates; age and era forms produce different, documented envelopes; age display rounds conservatively outward.

**Acceptance criteria**
- [ ] The §14.1 lunar-age and year-count-form rows pass.
