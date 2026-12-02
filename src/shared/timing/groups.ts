import { compareText } from '@/shared/helpers';

import type { Edge, Group, Point } from './types';

/**
 * Connected groups of events (plan 8.3). Any edge between points of two different events joins
 * them; an edge to the origin joins nothing, so unrelated dated events stay apart. Every event
 * with a point is in exactly one group, named by its smallest event id.
 */
export function groupEvents(points: readonly Point[], edges: readonly Edge[]): Group[] {
  const eventOfPoint = new Map(points.map((point) => [point.id, point.eventId]));
  // Each event points at a smaller event of its group, or at itself when it is the smallest.
  const parent = new Map(points.map((point) => [point.eventId, point.eventId]));

  const find = (eventId: string): string => {
    let root = eventId;
    for (
      let next = parent.get(root);
      next !== undefined && next !== root;
      next = parent.get(root)
    ) {
      root = next;
    }
    parent.set(eventId, root);
    return root;
  };

  for (const edge of edges) {
    const from = eventOfPoint.get(edge.from);
    const to = eventOfPoint.get(edge.to);
    if (from === undefined || to === undefined) {
      continue;
    }
    const [a, b] = [find(from), find(to)];
    if (a !== b) {
      const smaller = compareText(a, b) < 0;
      parent.set(smaller ? b : a, smaller ? a : b);
    }
  }

  const groups = new Map<string, { eventIds: string[]; edges: Edge[] }>();
  for (const eventId of [...parent.keys()].sort(compareText)) {
    const id = find(eventId);
    const group = groups.get(id) ?? { eventIds: [], edges: [] };
    group.eventIds.push(eventId);
    groups.set(id, group);
  }
  for (const edge of edges) {
    const eventId = eventOfPoint.get(edge.from) ?? eventOfPoint.get(edge.to);
    const group = eventId === undefined ? undefined : groups.get(find(eventId));
    group?.edges.push(edge);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => compareText(a, b))
    .map(([id, group]) => ({ id, ...group }));
}
