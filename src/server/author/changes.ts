import 'server-only';

import { compareText, normalizeSearchText } from '@/shared/helpers';
import type { ChangeItem, WorkspaceItemKind } from '@/shared/model';

/** The most rows "Changed since release N" lists; the rest are counted. */
export const MAX_CHANGES = 100;

/** An entity, event, or reading path as the workspace holds it now. */
export interface WorkspaceItem {
  readonly kind: WorkspaceItemKind;
  readonly type: ChangeItem['type'];
  readonly id: string;
  readonly title: string;
  readonly readiness: ChangeItem['readiness'];
  /** The current revision. */
  readonly revision: number;
}

const ORDER: readonly ChangeItem['what'][] = ['changed', 'removed', 'new'];

/**
 * What differs between the workspace and the live release (plan 7.5): an item the release does
 * not hold is `new`, one it holds at an older revision is `changed`, and one it holds that is a
 * draft now is `removed` (a publish includes only ready items). `pinned` is the revision the
 * release pins of each item, by `type:id`; an item of the same revision that is still ready is
 * not listed. Rows come grouped by what changed, then by title; `more` counts those over `limit`.
 */
export function changedSince(
  items: readonly WorkspaceItem[],
  pinned: ReadonlyMap<string, number>,
  limit = MAX_CHANGES,
): { readonly items: ChangeItem[]; readonly more: number } {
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
  return { items: sorted.slice(0, limit), more: Math.max(0, sorted.length - limit) };
}
