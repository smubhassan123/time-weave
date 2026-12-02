# Timing module

Exact arithmetic (`rational.ts`, `weight.ts`, M14) and the rule compiler (M15). No floating point: values are `bigint` rationals in axis seconds. Import only through `@/shared/timing`.

## Rule compiler (M15)

`compileRules(input)` turns events, entities, role-implied rules, and author rules into edges and groups. It does not solve anything. `COMPILER_VERSION` is stored with solved results.

- **Input** is plain data the caller has already parsed with the model schemas: events (`id`, `kind`), entities (`id`, `lifespanEventId`, `isOngoing`), a `roles` map (role key to timing property, from the roles table), participations (with `impliedRulesEnabled`), and rules (`id` of the rule version, stored `TimingRule`). Ids are assumed unique. The output is the same for any input order.
- **Points**: every event has `<eventId>:start` and `<eventId>:end`. An ongoing entity's lifespan has no end point. The fixed origin (`ORIGIN`, axis 0) is used only by date windows and is not listed in `points`.
- **Edge** `{ from, to, weight, ruleId }` means `to - from <= weight.value`, and `<` when `weight.strict` is `1n`. For `lo <= B - A <= hi`: `A -> B` with `hi`, `B -> A` with `-lo`, strict on an open side (plan 8.2). `A <= B` is the edge `B -> A` with weight 0.
- **Compiled rules** (`rules`): each accepted author rule once (`kind: 'author'`), plus the built-in rules, named from the ids that cause them: `builtin:momentary:<eventId>`, `builtin:positive:<eventId>` (a duration or lifespan, start < end), `builtin:implied:<participationId>` (role property), and `builtin:envelope:<authorRuleId>` (the elapsed-year envelope of an age or year-count rule, which owns the edges). Every edge cites exactly one of them.
- **Date rules** with no normalized bound (pending, or approximate with no tolerance) add no edges and are listed in `pendingRuleIds`: a missing date stays missing.
- **Issues**: a rule, participation, or entity the compiler cannot use is reported as a `CompileIssue` (`unknown_event`, `missing_endpoint`, `occurrence_window_on_duration`, `unknown_role`, `unknown_entity`, `envelope_out_of_range`) and adds no edges. Nothing is thrown for bad input. An implied rule of a participation that switches them off is skipped before any lookup, so it reports nothing.
- **Ongoing entities**: `exists_during` keeps only `L.start <= E.end` (not an error); `ends_in_event` and `after_end` report `missing_endpoint`.
- **Groups** (plan 8.3): events joined by any edge between points of two different events. Edges to the origin join nothing. Each group is `{ id (smallest event id), eventIds, edges }`; its edges include the origin edges of its points. Groups and event ids are sorted.
