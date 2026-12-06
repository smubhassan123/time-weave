import { fillTemplate } from '@/shared/helpers';
import type { WorkspaceEdit } from '@/shared/model';
import { strings } from '@/shared/strings';

import {
  hasSourceErrors,
  sameSourceForm,
  validateSourceForm,
  versionOfSourceForm,
} from './source-form';
import type { SourceForm, SourceFormErrors } from './source-form';

const text = strings.author.source.editor.summaries;

export type SourceEditPlan =
  | { readonly ok: true; readonly edit: WorkspaceEdit }
  /** Nothing changed since the last save. */
  | { readonly ok: true; readonly edit: null }
  | { readonly ok: false; readonly errors: SourceFormErrors };

/**
 * Checks the form and builds the one workspace edit that saves it. `baseline` is the form as
 * last saved, or `null` for a new source.
 */
export function planSourceEdit(
  form: SourceForm,
  baseline: SourceForm | null,
  sourceId: string,
): SourceEditPlan {
  const errors = validateSourceForm(form);
  if (hasSourceErrors(errors)) {
    return { ok: false, errors };
  }
  if (baseline !== null && sameSourceForm(form, baseline)) {
    return { ok: true, edit: null };
  }
  const title = form.title.trim();
  return {
    ok: true,
    edit: {
      summary: fillTemplate(baseline === null ? text.created : text.edited, { title }),
      operations: [{ op: 'save_source', sourceId, version: versionOfSourceForm(form) }],
    },
  };
}
