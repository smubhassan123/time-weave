import { chosenSlug } from '@/shared/authoring';
import { fillTemplate } from '@/shared/helpers';
import type { Operation, WorkspaceEdit } from '@/shared/model';
import { strings } from '@/shared/strings';

import {
  hasPathErrors,
  itemsOfPathForm,
  samePathForm,
  validatePathForm,
  versionOfPathForm,
} from './path-form';
import type { PathForm, PathFormErrors } from './path-form';

const text = strings.author.path.editor.summaries;

export type PathEditPlan =
  | { readonly ok: true; readonly edit: WorkspaceEdit }
  /** Nothing changed since the last save. */
  | { readonly ok: true; readonly edit: null }
  | { readonly ok: false; readonly errors: PathFormErrors };

/**
 * Checks the form and builds the one workspace edit that saves it (plan 7.1, 7.3). `baseline` is
 * the form as last saved, or `null` for a new path, which is created with its slug and its
 * steps in one edit. A saved path writes its whole new revision (every step, in the order
 * shown, each with its own id) when anything but its readiness changed, and sets readiness
 * beside it. The order of the steps adds no timing rule: nothing here writes one.
 */
export function planPathEdit(
  form: PathForm,
  baseline: PathForm | null,
  pathId: string,
): PathEditPlan {
  const errors = validatePathForm(form, baseline === null);
  if (hasPathErrors(errors)) {
    return { ok: false, errors };
  }
  if (baseline === null) {
    return {
      ok: true,
      edit: {
        summary: fillTemplate(text.created, { title: form.title.trim() }),
        operations: [
          {
            op: 'save_reading_path',
            pathId,
            slug: chosenSlug(form.slug, form.title, pathId, 'path'),
            version: versionOfPathForm(form),
            items: itemsOfPathForm(form),
          },
        ],
      },
    };
  }
  if (samePathForm(form, baseline)) {
    return { ok: true, edit: null };
  }
  const operations: Operation[] = [];
  if (
    JSON.stringify([versionOfPathForm(form), itemsOfPathForm(form)]) !==
    JSON.stringify([versionOfPathForm(baseline), itemsOfPathForm(baseline)])
  ) {
    operations.push({
      op: 'save_reading_path',
      pathId,
      version: versionOfPathForm(form),
      items: itemsOfPathForm(form),
    });
  }
  if (form.readiness !== baseline.readiness) {
    operations.push({
      op: 'set_readiness',
      type: 'reading_path',
      id: pathId,
      readiness: form.readiness,
    });
  }
  return {
    ok: true,
    edit:
      operations.length === 0
        ? null
        : {
            summary: fillTemplate(text.edited, { title: form.title.trim() }),
            operations,
          },
  };
}
