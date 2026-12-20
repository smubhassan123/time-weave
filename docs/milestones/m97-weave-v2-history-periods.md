# M97 — Weave v2: suggest and step through the periods of history

[← M96](m96-reading-page-periods.md) · [All milestones](README.md) · [M98 →](m98-analytics-foundation.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, server | 5 | M85, M87, M94, M95 |

**Summary:** Mubashir (2026-12-19) wants the weave's suggested periods to be the periods of history: Before prophethood, Meccan and Medinan. The weave already treats a `period` as spanning every life. Washes are drawn across all threads, and M87/M94 count anyone's events inside the period's window. So after M95's data tidy-up, this is mostly right already. This milestone makes the choice of periods hold up as more periods are added, and closes FU-245.

**Today**
- `suggestedPeriods` (`src/client/components/weaves-v2-side.tsx`) picks the `SUGGESTED_PERIODS` = 3 periods with the most events. A period open on one side has no years and counts everything on its open side, so it can win (M85 caveat: "Marriages to Ṣafiyyah" counted 115).
- "‹ previous" / "next ›" in the period view (M87) step through every released period in start order, so a nested period can sit next to its parent (FU-245).

**Scope**
1. **Suggest the top-level periods.** These are periods with years on both sides that are not inside another period (`extentWithin` against the others, with ties broken by start). Show them in time order, up to `SUGGESTED_PERIODS`, which is now 4. A period open on a side is never suggested. It's still found by search.
2. **Previous / next follow the top-level periods.** A nested period's previous and next are its siblings inside the same parent. Close FU-245 in `docs/follow-ups.md`.
3. **Washes:** no change, apart from checking that the three periods draw as full-width washes behind every thread and that a row's pane says its period (`periodOf`). Put a screenshot of a two-life weave across the Hijra in the PR.

**Out of scope:** the reading page (M96). New period visuals. Changing how "Might fall in this period" counts. Anything on v1.

**Unit tests**
- `suggestedPeriods`: a nested period and an open-sided period are left out, the rest come in time order, and at most 4.
- Previous/next over a top-level list with one nested period: the parent's neighbours skip the child, and the child's neighbours are its siblings.

**Acceptance criteria** (after M95's file is imported and published)
- [ ] The weave landing's Suggested weaves lists Before prophethood, The Meccan period and The Medinan period, in that order.
- [ ] From The Meccan period, "next ›" goes to The Medinan period.
- [ ] A weave of Abū Bakr and ʿUmar shows the Meccan and Medinan washes across both threads.
