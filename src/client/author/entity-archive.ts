import { fillTemplate } from '@/shared/helpers';
import type { ApiErrorDetail, WorkspaceEdit } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.entity.editor.aside.archive;

/**
 * The edit that archives an entity, or merges it into another: `redirectTo` archives it as a
 * duplicate of that entity, so old links lead there (plan 7.1; merging is always the author's
 * call, and nothing is merged on its own). The entity's own lifespan rules (`ownRules`: its
 * birth, death, or age, see `ownRuleIds`) are removed in the same edit, because an active rule on
 * the lifespan stops it being archived and they mean nothing without the entity. Undoing the
 * edit brings them back.
 */
export function archiveEntityEdit(
  entity: { readonly id: string; readonly name: string },
  into: { readonly id: string; readonly name: string } | null,
  ownRules: readonly string[] = [],
): WorkspaceEdit {
  return {
    summary:
      into === null
        ? fillTemplate(text.summaries.archived, { name: entity.name })
        : fillTemplate(text.summaries.merged, { name: entity.name, into: into.name }),
    operations: [
      ...ownRules.map((ruleId) => ({ op: 'remove_rule' as const, ruleId })),
      {
        op: 'archive',
        type: 'entity',
        id: entity.id,
        ...(into === null ? {} : { redirectTo: into.id }),
      },
    ],
  };
}

/**
 * Why an archive or a delete was refused, in words the author can act on: what still depends on
 * the entity, one line per kind of record (`templates`, with a `{count}`), from the details the
 * server sent (`type:id` paths). A detail of any other kind is shown as the server worded it.
 */
export function blockerLines(
  details: readonly ApiErrorDetail[],
  templates: Readonly<Record<string, string>>,
): readonly string[] {
  const byType = new Map<string, Set<string>>();
  const other: string[] = [];
  for (const detail of details) {
    const [type, id] = detail.path.split(':');
    if (type !== undefined && id !== undefined && Object.hasOwn(templates, type)) {
      byType.set(type, (byType.get(type) ?? new Set()).add(id));
    } else {
      other.push(detail.message);
    }
  }
  const lines = [...byType].map(([type, ids]) =>
    fillTemplate(templates[type] ?? '', { count: ids.size }),
  );
  return [...lines, ...other];
}

/** Why an archive was refused (`blockerLines`). */
export function archiveBlockers(details: readonly ApiErrorDetail[]): readonly string[] {
  return blockerLines(details, text.blockers);
}
