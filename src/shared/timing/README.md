# Timing module

Exact arithmetic (`rational.ts`, `weight.ts`, M14), the rule compiler (M15), and the reference solver (M16). No floating point: values are `bigint` rationals in axis seconds. Import only through `@/shared/timing`.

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

## Reference solver (M16)

`solveReference(compiled)` is the simple, trusted oracle for the faster solvers (M17, M18). It closes each group with plain Floyd-Warshall over `Weight` (`addWeight`, `compareWeight`), so a strict edge is never turned into an epsilon or a day. Clarity beats speed: never use it on a large group in a request.

- **Per group** (`solveGroupReference(group, points)`): the closure runs over every point of the group's events plus `ORIGIN`, including points with no edge. A missing entry is unbounded, the diagonal starts at zero, and parallel edges keep the tighter weight. The group is inconsistent when any diagonal entry is negative, which includes a zero-sum cycle with a strict edge.
- **Consistent** (`status: 'consistent'`): `windows` has one `EndpointWindow` per point of the group, in id order, and `bound(from, to)` is the tightest closure bound on `to - from` (`null` is unbounded). `bound` is what M17 and M18 compare against. A window side comes from the distances to and from `ORIGIN`: the value, inclusive only when the strict count is 0. A `null` side is unbounded and never inclusive (ADR 0003). An ongoing entity's lifespan has no end point, so it has no end window.
- **Inconsistent** (`status: 'inconsistent'`): `conflictRuleIds` is an irreducible incompatible set of compiled rule ids (author and built-in), found by a deletion filter: drop each rule in id order and keep it dropped when the rest are still incompatible. Removing any one rule of the result makes it consistent. It is an actual conflict, not necessarily the smallest (plan 8.6). The result has no `windows` field at all.
- **Whole compile**: `groups` holds one result per group, in id order, each with the `pendingRuleIds` of the date rules on its events. `pendingRuleIds` lists every rule that adds no bound ("normalization pending"; a window with no bound is unbounded, never empty). `publishable` is false when the compile has `issues` or any group is inconsistent. The windows of consistent groups are still returned so the author can see them, and they must not be published while `publishable` is false.
- **Bound kinds**: timing may import the model for types only, so it does not copy the rule that derives a bound kind. Callers write `boundKind(toNumrangeBounds(window))` with `boundKind` from `@/shared/model`. `toNumrangeBounds` writes the window as the model's bound object with canonical decimal strings.
- Not here: super-source and potentials, incremental updates, performance (M17), order labels and difference queries (M18), explanation text, the assignment checker and durations (M19), and writing results (M21).
