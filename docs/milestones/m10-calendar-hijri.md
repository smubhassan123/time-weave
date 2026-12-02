# M10 — Calendar module: Hijri plug-in

[← M9](m09-calendar-core.md) · [All milestones](README.md) · [M11 →](m11-calendar-envelopes.md)

| Module | Plan phase | Depends on |
|---|---|---|
| calendar | 0 | M9 |

**Summary:** Arithmetic Hijri dates with the moon-sighting tolerance and AH/CE dual labels.

**Scope:** the §5.3 policy: arithmetic variant (civil epoch, 16 July 622 Julian, the standard leap pattern), the day tolerance (default ±2 days, versioned), month and year spans widened by the tolerance, dual labels such as "3 AH (624–625 CE)", the "intercalation uncertain" flag (widen by a chosen tolerance or stay pending), and no Hijri numbering before 1 AH.

**Unit tests:** conversions against an independent oracle around the epoch, month boundaries, and leap years; a Hijri day widens by exactly the tolerance; "3 AH" spans two CE years; intercalation-uncertain never adjusts silently.

**Acceptance criteria**
- [ ] The §14.1 Hijri day, Hijri year, and calendar-oracle rows pass.
