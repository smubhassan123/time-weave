import { fillTemplate } from '@/shared/helpers';
import type { Operation, WorkspaceEdit } from '@/shared/model';
import { strings } from '@/shared/strings';

import {
  hasFeaturedErrors,
  sameFeaturedForm,
  slugOfFeaturedForm,
  validateFeaturedForm,
  versionOfFeaturedForm,
} from './featured-form';
import type { FeaturedForm, FeaturedFormErrors } from './featured-form';

const text = strings.author.featured.editor.summaries;

export type FeaturedEditPlan =
  | { readonly ok: true; readonly edit: WorkspaceEdit }
  /** Nothing changed since the last save. */
  | { readonly ok: true; readonly edit: null }
  | { readonly ok: false; readonly errors: FeaturedFormErrors };

/**
 * Checks the form and builds the one workspace edit that saves it. `baseline` is the form as
 * last saved, or `null` for a new comparison, which is created with its slug.
 */
export function planFeaturedEdit(
  form: FeaturedForm,
  baseline: FeaturedForm | null,
  comparisonId: string,
): FeaturedEditPlan {
  const errors = validateFeaturedForm(form, baseline === null);
  if (hasFeaturedErrors(errors)) {
    return { ok: false, errors };
  }
  const version = versionOfFeaturedForm(form);
  const title = form.title.trim();
  if (baseline === null) {
    return {
      ok: true,
      edit: {
        summary: fillTemplate(text.created, { title }),
        operations: [
          {
            op: 'save_featured_comparison',
            comparisonId,
            slug: slugOfFeaturedForm(form, comparisonId),
            version,
          },
        ],
      },
    };
  }
  if (sameFeaturedForm(form, baseline)) {
    return { ok: true, edit: null };
  }
  const operations: Operation[] = [];
  if (JSON.stringify(version) !== JSON.stringify(versionOfFeaturedForm(baseline))) {
    operations.push({ op: 'save_featured_comparison', comparisonId, version });
  }
  if (form.readiness !== baseline.readiness) {
    operations.push({
      op: 'set_readiness',
      type: 'featured_comparison',
      id: comparisonId,
      readiness: form.readiness,
    });
  }
  return {
    ok: true,
    edit:
      operations.length === 0
        ? null
        : { summary: fillTemplate(text.edited, { title }), operations },
  };
}
