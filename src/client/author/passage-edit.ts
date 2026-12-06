import { passageLabel, slugOf } from '@/shared/authoring';
import { fillTemplate } from '@/shared/helpers';
import { formatReference } from '@/shared/model';
import type { CollectionNames, Operation, WorkspaceEdit } from '@/shared/model';
import { strings } from '@/shared/strings';

import {
  hasPassageErrors,
  samePassageForm,
  validatePassageForm,
  versionOfPassageForm,
} from './passage-form';
import type { PassageForm, PassageFormErrors } from './passage-form';

const text = strings.author.passage.editor.summaries;

export type PassageEditPlan =
  | { readonly ok: true; readonly edit: WorkspaceEdit }
  /** Nothing changed since the last save. */
  | { readonly ok: true; readonly edit: null }
  | { readonly ok: false; readonly errors: PassageFormErrors };

/** The operation that creates a passage (the caller has checked the form), with its links. */
export function createPassageOperation(
  form: PassageForm,
  passageId: string,
  collections: CollectionNames,
  links: Extract<Operation, { op: 'create_passage' }>['links'] = [],
): Operation {
  const version = versionOfPassageForm(form);
  return {
    op: 'create_passage',
    passageId,
    slug: slugOf(
      `${version.reference.kind} ${formatReference(version.reference, collections)}`,
      passageId,
      'passage',
    ),
    version,
    links,
  };
}

/**
 * Checks the form and builds the one workspace edit that saves it (plan 7.1). `baseline` is the
 * form as last saved, or `null` for a new passage. `linkCount` is the number of events the
 * passage is linked to; a saved passage keeps its links (the edit states none, so they are copied
 * forward), and a new one starts with none: it is linked from an event.
 */
export function planPassageEdit(
  form: PassageForm,
  baseline: PassageForm | null,
  passageId: string,
  linkCount: number,
  collections: CollectionNames,
): PassageEditPlan {
  const errors = validatePassageForm(form, linkCount);
  if (hasPassageErrors(errors)) {
    return { ok: false, errors };
  }
  if (baseline !== null && samePassageForm(form, baseline)) {
    return { ok: true, edit: null };
  }
  const version = versionOfPassageForm(form);
  const title = passageLabel(version.reference, collections);
  if (baseline === null) {
    return {
      ok: true,
      edit: {
        summary: fillTemplate(text.created, { title }),
        operations: [createPassageOperation(form, passageId, collections)],
      },
    };
  }
  const operations: Operation[] = [];
  // The readiness is its own operation, as in every editor.
  if (!samePassageForm({ ...form, readiness: baseline.readiness }, baseline)) {
    operations.push({ op: 'save_passage', passageId, version });
  }
  if (form.readiness !== baseline.readiness) {
    operations.push({
      op: 'set_readiness',
      type: 'passage',
      id: passageId,
      readiness: form.readiness,
    });
  }
  return { ok: true, edit: { summary: fillTemplate(text.edited, { title }), operations } };
}
