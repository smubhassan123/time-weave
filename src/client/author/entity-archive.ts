import { fillTemplate } from '@/shared/helpers';
import type { WorkspaceEdit } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.entity.editor.aside.archive;

/**
 * The edit that archives an entity, or merges it into another: `redirectTo` archives it as a
 * duplicate of that entity, so old links lead there (plan 7.1; merging is always the author's
 * call, and nothing is merged on its own).
 */
export function archiveEntityEdit(
  entity: { readonly id: string; readonly name: string },
  into: { readonly id: string; readonly name: string } | null,
): WorkspaceEdit {
  return {
    summary:
      into === null
        ? fillTemplate(text.summaries.archived, { name: entity.name })
        : fillTemplate(text.summaries.merged, { name: entity.name, into: into.name }),
    operations: [
      {
        op: 'archive',
        type: 'entity',
        id: entity.id,
        ...(into === null ? {} : { redirectTo: into.id }),
      },
    ],
  };
}
