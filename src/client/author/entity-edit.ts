import { entityTypeConventions } from '@/shared/conventions';
import { fillTemplate, normalizeSearchText } from '@/shared/helpers';
import type { EntityVersion, Operation, WorkspaceEdit } from '@/shared/model';
import { strings } from '@/shared/strings';

import { entityVersionOfForm, hasErrors, sameForm, validateForm } from './entity-form';
import type { EntityForm, FormErrors } from './entity-form';
import { ruleOfDraft } from './lifespan-rules';
import type { LifespanRuleDraft } from './lifespan-rules';

const text = strings.author.entity.editor.summaries;

/** The ids a new entity and its lifespan event are allocated before the first save. */
export interface NewEntityIds {
  readonly entityId: string;
  readonly lifespanEventId: string;
}

/** What the editor knows about the entity it is editing, beyond the form. */
export interface SavedEntity extends NewEntityIds {
  /** The stored rich text, which this editor leaves as it is. */
  readonly body: EntityVersion['body'];
  /** The sources the entity cites; a new version keeps them. */
  readonly sourceIds: readonly string[];
}

export type EditPlan =
  | { readonly ok: true; readonly edit: WorkspaceEdit }
  /** Nothing changed since the last save. */
  | { readonly ok: true; readonly edit: null }
  | { readonly ok: false; readonly errors: FormErrors };

/**
 * A readable URL part from a name and the record's id: unique without asking the server. A name
 * with no Latin letters or digits is called `fallback`.
 */
export function slugOf(name: string, id: string, fallback = 'entity'): string {
  const words = normalizeSearchText(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${words === '' ? fallback : words}-${id.slice(0, 8)}`;
}

function summaryOf(form: EntityForm, verb: string): string {
  return fillTemplate(verb, {
    kind: entityTypeConventions[form.entityType].label.toLowerCase(),
    name: form.names.english.trim(),
  });
}

function ruleOperation(draft: LifespanRuleDraft, lifespanEventId: string): Operation {
  const result = ruleOfDraft(draft, lifespanEventId);
  if (!result.ok) {
    // `validateForm` has already refused a draft that is not a rule.
    throw new Error(`Rule ${draft.id} is not valid: ${result.message}`);
  }
  return { op: 'save_rule', ruleId: draft.id, rule: result.rule, sourceIds: [...draft.sourceIds] };
}

/**
 * The edit that creates the entity with its lifespan event and every rule on it. A new entity
 * is a draft; the author marks it ready once it is saved (the service starts every new item as
 * a draft).
 */
function createEdit(form: EntityForm, ids: NewEntityIds): WorkspaceEdit {
  const { entityType, names } = form;
  const slug = slugOf(names.english, ids.entityId);
  const lifespanTitle = fillTemplate(strings.author.entity.editor.lifespanTitle, {
    name: names.english.trim(),
  });
  return {
    summary: summaryOf(form, text.created),
    operations: [
      {
        op: 'create_entity',
        slug,
        entityType,
        version: entityVersionOfForm(form, ids.entityId, null),
        sourceIds: [],
        lifespan: {
          slug: `${slug}-lifespan`,
          version: {
            eventId: ids.lifespanEventId,
            title: lifespanTitle,
            titleAr: null,
            summary: null,
            body: null,
            kind: 'duration',
            displayClass: 'lifespan',
            placeId: null,
            look: 'default',
          },
        },
      },
      ...form.rules.map((draft) => ruleOperation(draft, ids.lifespanEventId)),
    ],
  };
}

/**
 * The edit that brings a saved entity to the form: its new version when the fields changed, a
 * new revision of each rule that changed (the same rule id), the rules that are new, the rules
 * that were removed, and its readiness. Each rule keeps the sources it cited.
 */
function saveEdit(form: EntityForm, baseline: EntityForm, saved: SavedEntity): EditPlan {
  const operations: Operation[] = [];
  const version = entityVersionOfForm(form, saved.entityId, saved.body);
  if (
    JSON.stringify(version) !==
    JSON.stringify(entityVersionOfForm(baseline, saved.entityId, saved.body))
  ) {
    operations.push({ op: 'save_entity', version, sourceIds: [...saved.sourceIds] });
  }
  const before = new Map(baseline.rules.map((draft) => [draft.id, draft]));
  for (const draft of form.rules) {
    const was = before.get(draft.id);
    if (was === undefined || JSON.stringify(was) !== JSON.stringify(draft)) {
      operations.push(ruleOperation(draft, saved.lifespanEventId));
    }
  }
  const kept = new Set(form.rules.map((draft) => draft.id));
  for (const draft of baseline.rules) {
    if (!kept.has(draft.id)) {
      operations.push({ op: 'remove_rule', ruleId: draft.id });
    }
  }
  if (form.readiness !== baseline.readiness) {
    operations.push({
      op: 'set_readiness',
      type: 'entity',
      id: saved.entityId,
      readiness: form.readiness,
    });
  }
  if (operations.length === 0) {
    return { ok: true, edit: null };
  }
  return { ok: true, edit: { summary: summaryOf(form, text.edited), operations } };
}

/**
 * Checks the form and builds the one workspace edit that saves it (plan 7.1, 7.3). `baseline`
 * is the form as last saved, or `null` for a new entity, whose `entity` holds the ids it is
 * allocated and no body or sources.
 */
export function planEntityEdit(
  form: EntityForm,
  baseline: EntityForm | null,
  entity: SavedEntity,
): EditPlan {
  const errors = validateForm(form, entity.lifespanEventId);
  if (hasErrors(errors)) {
    return { ok: false, errors };
  }
  if (baseline === null) {
    return { ok: true, edit: createEdit(form, entity) };
  }
  return sameForm(form, baseline) ? { ok: true, edit: null } : saveEdit(form, baseline, entity);
}
