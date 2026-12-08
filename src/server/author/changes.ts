import 'server-only';

import { compareText, normalizeSearchText, plural } from '@/shared/helpers';
import type { ChangeItem, Overview, WorkspaceItemKind } from '@/shared/model';
import { strings } from '@/shared/strings';

/** The most rows "Changed since release N" lists; the rest are counted. */
export const MAX_CHANGES = 100;

/** An entity, event, reading path, featured comparison, or passage as the workspace holds it now. */
export interface WorkspaceItem {
  readonly kind: WorkspaceItemKind;
  readonly type: ChangeItem['type'];
  readonly id: string;
  readonly title: string;
  readonly readiness: ChangeItem['readiness'];
  /** The current revision. */
  readonly revision: number;
}

/** The items that are drafts, only those of `type` when one is given. */
export function draftItems(
  items: readonly WorkspaceItem[],
  type?: WorkspaceItem['type'],
): WorkspaceItem[] {
  return items.filter(
    (item) => item.readiness === 'draft' && (type === undefined || item.type === type),
  );
}

/** How many items of each type are drafts, over all of them. */
export function draftCounts(items: readonly WorkspaceItem[]): Overview['changes']['draftCounts'] {
  const drafts = draftItems(items);
  const count = (type: WorkspaceItem['type']) => drafts.filter((item) => item.type === type).length;
  return {
    entity: count('entity'),
    event: count('event'),
    passage: count('passage'),
    reading_path: count('reading_path'),
    featured_comparison: count('featured_comparison'),
  };
}

const ORDER: readonly ChangeItem['what'][] = ['changed', 'removed', 'new'];

/**
 * What differs between the workspace and the live release (plan 7.5): an item the release does
 * not hold is `new`, one it holds at an older revision is `changed`, and one it holds that is a
 * draft now is `removed` (a publish includes only ready items). `pinned` is the revision the
 * release pins of each item, by `type:id`; an item of the same revision that is still ready is
 * not listed. Rows come grouped by what changed, then by title; `more` counts those over `limit`.
 * `ready` counts, over all of them and not only the listed rows, the ready items a publish would
 * add or update (`new` or `changed`): a `removed` item leaves the release, and a draft is not in it.
 */
export function changedSince(
  items: readonly WorkspaceItem[],
  pinned: ReadonlyMap<string, number>,
  limit = MAX_CHANGES,
): { readonly items: ChangeItem[]; readonly more: number; readonly ready: number } {
  const changed = items.flatMap((item): ChangeItem[] => {
    const held = pinned.get(`${item.type}:${item.id}`);
    const what =
      held === undefined
        ? 'new'
        : item.readiness === 'draft'
          ? 'removed'
          : held === item.revision
            ? null
            : 'changed';
    return what === null
      ? []
      : [
          {
            kind: item.kind,
            type: item.type,
            id: item.id,
            title: item.title,
            what,
            detail: null,
            readiness: item.readiness,
          },
        ];
  });
  const sorted = changed.sort(
    (a, b) =>
      ORDER.indexOf(a.what) - ORDER.indexOf(b.what) ||
      compareText(normalizeSearchText(a.title), normalizeSearchText(b.title)) ||
      compareText(a.id, b.id),
  );
  return {
    items: sorted.slice(0, limit),
    more: Math.max(0, sorted.length - limit),
    ready: sorted.filter((row) => row.readiness === 'ready' && row.what !== 'removed').length,
  };
}

/** The part of a stored step that decides whether it was edited (not where it stands). */
interface Step {
  readonly item_id: string;
  readonly position: number;
  readonly event_id: string;
  readonly endpoint: string | null;
  readonly narrative: unknown;
  readonly perspective_entity_id: string | null;
}

/** The length of the longest run of `order` that rises, so the rest are the ones that moved. */
function longestRise(order: readonly number[]): number {
  const best: number[] = [];
  order.forEach((value, index) => {
    best[index] =
      1 +
      Math.max(
        0,
        ...order.flatMap((before, earlier) =>
          earlier < index && before < value ? [best[earlier] ?? 0] : [],
        ),
      );
  });
  return Math.max(0, ...best);
}

/**
 * What changed between two revisions of a reading path, from its steps: "1 step added",
 * "2 steps reordered". A step is the same step across revisions by its `item_id`; it is edited
 * when its event, endpoint, note, or perspective differ, and reordered when it is not in the
 * longest run of steps that kept their relative order. `null` when no step changed (the title,
 * summary, or perspective of the path itself did).
 */
export function describePathChange(before: readonly Step[], after: readonly Step[]): string | null {
  const text = strings.author.workspace.changes.detail;
  const was = new Map(before.map((step) => [step.item_id, step]));
  const now = new Map(after.map((step) => [step.item_id, step]));
  const byPosition = (a: Step, b: Step) => a.position - b.position;
  const kept = [...after].sort(byPosition).filter((step) => was.has(step.item_id));
  const keptBefore = [...before].sort(byPosition).filter((step) => now.has(step.item_id));
  const wasAt = new Map(keptBefore.map((step, index) => [step.item_id, index]));
  const counts = {
    added: after.filter((step) => !was.has(step.item_id)).length,
    removed: before.filter((step) => !now.has(step.item_id)).length,
    edited: kept.filter((step) => {
      const earlier = was.get(step.item_id);
      return (
        earlier !== undefined &&
        JSON.stringify([
          step.event_id,
          step.endpoint,
          step.narrative,
          step.perspective_entity_id,
        ]) !==
          JSON.stringify([
            earlier.event_id,
            earlier.endpoint,
            earlier.narrative,
            earlier.perspective_entity_id,
          ])
      );
    }).length,
    reordered: kept.length - longestRise(kept.map((step) => wasAt.get(step.item_id) ?? 0)),
  };
  const parts = (['added', 'removed', 'edited', 'reordered'] as const).flatMap((what) =>
    counts[what] === 0 ? [] : [plural(counts[what], text[what])],
  );
  return parts.length === 0 ? null : parts.join(', ');
}
