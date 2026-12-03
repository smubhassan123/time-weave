/**
 * Events with no date, drawn by their order alone (plan 10.6). The order is a graph and not a
 * chain: for `A before B` and `A before C` there are two branches, and B and C have no known
 * order between them. Events of one rank are side by side because nothing is known about their
 * order, never because they are at the same time. Events that no order connects are drawn
 * apart, and nothing says how those separate groups line up.
 */

/** `before` is known to come before `after`. */
export interface OrderEdge {
  readonly before: string;
  readonly after: string;
}

/** One connected group: its events by rank (a rank has no order among its events) and its edges. */
export interface Branches {
  readonly ranks: readonly (readonly string[])[];
  /** Only the edges no other path implies: `A before B before C` has no edge from A to C. */
  readonly edges: readonly OrderEdge[];
}

export interface OrderLayout {
  /** Groups of two or more events that the order connects, in the order of their first event. */
  readonly branches: readonly Branches[];
  /** Events with no known order to any other event of the list. */
  readonly alone: readonly string[];
}

/**
 * The layout of `ids` (in the order they are to be listed) under the order `edges` state. An
 * edge may be implied by others, or name an event outside `ids`: the order is read through
 * those events and reduced to the order among `ids`, so leaving an event out never cuts what
 * its neighbours imply. Rank is the length
 * of the longest chain of events before one. The order is strict, so there is no cycle.
 */
export function branchingOrder(ids: readonly string[], edges: readonly OrderEdge[]): OrderLayout {
  const known = new Set(ids);
  const after = new Map<string, Set<string>>();
  for (const edge of edges) {
    after.set(edge.before, (after.get(edge.before) ?? new Set()).add(edge.after));
  }

  const reach = new Map<string, Set<string>>();
  const reachOf = (id: string): Set<string> => {
    const found = reach.get(id);
    if (found !== undefined) {
      return found;
    }
    const all = new Set<string>();
    reach.set(id, all);
    for (const next of after.get(id) ?? []) {
      all.add(next);
      reachOf(next).forEach((far) => all.add(far));
    }
    return all;
  };
  const reduced = ids.flatMap((before) => {
    const later = [...reachOf(before)].filter((id) => known.has(id));
    return later
      .filter((next) => !later.some((between) => reachOf(between).has(next)))
      .map((next) => ({ before, after: next }));
  });

  const before = new Map(ids.map((id) => [id, [] as string[]]));
  reduced.forEach((edge) => before.get(edge.after)?.push(edge.before));
  const ranks = new Map<string, number>();
  const rankOf = (id: string): number => {
    const found = ranks.get(id);
    if (found !== undefined) {
      return found;
    }
    const rank = Math.max(-1, ...(before.get(id) ?? []).map(rankOf)) + 1;
    ranks.set(id, rank);
    return rank;
  };

  // The group of an event is the first event of the list it is connected to.
  const groupOf = new Map<string, string>();
  const connected = (id: string): string[] => [
    ...reduced.filter((edge) => edge.before === id).map((edge) => edge.after),
    ...(before.get(id) ?? []),
  ];
  for (const id of ids) {
    if (!groupOf.has(id)) {
      const queue = [id];
      for (const next of queue) {
        if (!groupOf.has(next)) {
          groupOf.set(next, id);
          queue.push(...connected(next));
        }
      }
    }
  }

  const members = (head: string) => ids.filter((id) => groupOf.get(id) === head);
  const heads = ids.filter((id) => groupOf.get(id) === id);
  return {
    branches: heads.flatMap((head) => {
      const group = members(head);
      if (group.length < 2) {
        return [];
      }
      const top = Math.max(...group.map(rankOf));
      return [
        {
          ranks: Array.from({ length: top + 1 }, (_, rank) =>
            group.filter((id) => rankOf(id) === rank),
          ),
          edges: reduced.filter((edge) => groupOf.get(edge.before) === head),
        },
      ];
    }),
    alone: heads.filter((head) => members(head).length < 2),
  };
}
