# Open follow-ups

Open items only, grouped by the milestone that should do them. Format and rules: `.claude/skills/build-feature-milestone/SKILL.md` ("Follow-ups file").

## M16

- **FU-18** (from M13) The expected results in `src/shared/fixtures` use small provisional types (`OrderAnswer`, `ExpectedEntailment`, `Cause`, and so on). Run every fixture through the solver, and when the engine's output types differ, change the fixture types and data together (also see FU-5). A fixture mismatch may be a data error: the numbers were proved by hand and checked once with a throwaway closure. → M16, M18

## M18

- **FU-5** (from M8, PR #15) The docs define no values for an event timing's `status` and `basis`, or for the relations in `orderSummary`. M8 uses `status` = the five bound kinds, `basis` = `source | inferred`, and any non-blank text for an order relation. Fix the vocabulary where the engine produces it. → M18

## M20

- **FU-7** (from M8, PR #15) The M6 `timing_rule_versions` check requires endpoints for `containment`. The model treats containment as whole event in whole event (`eventA` and `eventB`, no endpoints). Relax the check so containment has `event_b` but no endpoints. → M20
- **FU-13** (from M12, PR #18) The model's `entityNamesSchema` only checks `version`. On every entity write, parse `names` with the conventions' `entityNamesV1Schema`, check `honorific_key` and `imagery_policy` with `honorificKeySchema` and `imageryPolicySchema`, and reject a prophet with figurative images (`imageryPolicyIssue`). New author roles go through `customRoleSchema`. → M20

## M24

- **FU-14** (from M12, PR #18) The person editor's name-part fields, honorific and imagery choices and lifespan names come from `src/shared/conventions` (W14); don't hard-code them in the UI. → M24

## M25

- **FU-15** (from M10) The date rule's stored `original` has no intercalation-uncertain flag or day tolerance; add them when the editor offers the flag (calendar `normalizeDate` already supports them). → M25

## M27

- **FU-16** (from M26c) The renderer (`src/shared/editor/render.ts`) emits blocks without a direction and leaves Arabic typed as literal text un-isolated. Plan 7.9 "Mixed directions" (each block sets its direction from its content; Arabic phrases inside English text are isolated) is M27 scope: add it to the renderer so preview and public pages match, and update the v1 golden in `render.test.ts` in the same PR. → M27

## M32

- **FU-8** (from M8, PR #15) Per-route public response schemas (event detail, participants page, entity, cross-section, order, paths, unplaced, search) compose the M8 parts (`eventTimingSchema`, `participationSummarySchema`, `laneSchema`). → M32/M33
- **FU-6** (from M8, PR #15) Responses carry the release as a uuid (`idSchema`); the plan 9.5 example shows `release-42`. Settle the public release identifier (uuid, number, or both) when the routes are built. → M32

## M35

- **FU-1** (from M34, PR #16) Reading progress joins the one `tw_reader` cookie (`src/shared/model/reader-cookie.ts`, codec in `src/client/reader/reader-cookie.ts`). Bump `READER_COOKIE_VERSION` only if old settings may be dropped; otherwise add `progress` as an optional field so saved display settings survive. → M35

## M36

- **FU-2** (from M34, PR #16) The reading screen's "Aa" button (W2) and the weave's view options (M5) reuse `DisplaySettingsButton`; don't build a second panel. → M36, M38

## Any

- **FU-17** (from M26a, PR #19) The model's field schemas (`storyFieldSchema` and friends, used by `content.ts` for version rows) accept only the current `RICH_TEXT_SCHEMA_VERSION`. The milestone that bumps it to 2 makes reads of stored rows accept every registered version (`parseRichTextField`) and adds a v2 entry to `RICH_TEXT_DOC_SCHEMAS` beside v1. → first milestone that adds a rich-text node type
- **FU-3** (from M34, PR #16) The shell links to `/lives`, `/weaves`, `/how-dates-work`, `/search` and `/sources-and-method` (`src/client/components/public-routes.ts`), which 404 until their milestones add the pages. Change a path only in that file. → M36, M43, M48
- **FU-10** (from M9, PR #14) `src/shared/calendar` exports `AxisWindow`, the ADR 0003 bound object, and `src/shared/model/bounds.ts` (M8) declares its own. Make the model's bound type check against `AxisWindow` (model may import calendar) so the two can't drift. → next change to either module
