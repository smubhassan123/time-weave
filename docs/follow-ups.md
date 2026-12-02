# Follow-ups

Open follow-ups only, grouped by the milestone that should do them. Format and rules are in the "Follow-ups file" section of `.claude/skills/build-feature-milestone/SKILL.md`.

## M11

- **FU-3** (from M8) A date at `instant` precision has day components and no time of day, so its singleton bound cannot be derived from the original. Decide whether the original gains a time-of-day part or `instant` is dropped. → M11

## M18

- **FU-5** (from M8) The docs define no values for an event timing's `status` and `basis`, or for the relations in `orderSummary`. M8 uses `status` = the five bound kinds, `basis` = `source | inferred`, and any non-blank text for an order relation. Fix the vocabulary where the engine produces it. → M18

## M20

- **FU-1** (from M8) The M6 `timing_rule_versions` check requires endpoints for `containment`. The model treats containment as whole event in whole event (`eventA` and `eventB`, no endpoints). Relax the check so containment has `event_b` but no endpoints. → M20

## M32

- **FU-2** (from M8) Per-route public response schemas (event detail, participants page, entity, cross-section, order, paths, unplaced, search) compose the M8 parts (`eventTimingSchema`, `participationSummarySchema`, `laneSchema`). → M32/M33
- **FU-6** (from M8) Responses carry the release as a uuid (`idSchema`); the plan 9.5 example shows `release-42`. Settle the public release identifier (uuid, number, or both) when the routes are built. → M32
