import {
  entityTypeConventions,
  honorificKeySchema,
  imageryPolicyIssue,
  imageryPolicySchema,
} from '@/shared/conventions';
import { fillTemplate } from '@/shared/helpers';
import type {
  Citation,
  EntityEditorData,
  EntityType,
  EntityVersion,
  Readiness,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { draftOfRule, ruleOfDraft } from './lifespan-rules';
import type { LifespanRuleDraft } from './lifespan-rules';
import { emptyNameValues, nameValuesOf, namesPayload, validateNameParts } from './name-parts';
import type { NameErrors, NameValues } from './name-parts';

const text = strings.author.entity.editor;

/**
 * The person, polity, or group editor's form (W14), as the author fills it in: strings and
 * flags, no model objects. `entity-edit.ts` turns it into a workspace edit.
 */
export interface EntityForm {
  readonly entityType: EntityType;
  readonly names: NameValues;
  readonly aliases: readonly string[];
  /** A key of the conventions' honorifics, or empty for none. */
  readonly honorificKey: string;
  /** A key of the conventions' imagery policies. */
  readonly imageryPolicy: string;
  readonly isOngoing: boolean;
  readonly summary: string;
  readonly readiness: Readiness;
  readonly rules: readonly LifespanRuleDraft[];
  /** The sources the entity itself cites ("Sources for this person"). */
  readonly citations: readonly Citation[];
  /** The About (M27, M51): written in the rich-text editor, which reports each text it can save. */
  readonly about: EntityVersion['about'];
}

/** A new entity: empty, a draft, and with the conventions' default imagery policy. */
export function newEntityForm(entityType: EntityType): EntityForm {
  return {
    entityType,
    names: emptyNameValues(),
    aliases: [],
    honorificKey: '',
    imageryPolicy: 'default',
    isOngoing: false,
    summary: '',
    readiness: 'draft',
    rules: [],
    citations: [],
    about: null,
  };
}

/** The form of a stored entity. */
export function formOfEditor(data: EntityEditorData): EntityForm {
  const { version } = data;
  return {
    entityType: data.entityType,
    names: nameValuesOf(version.names),
    aliases: version.aliases,
    honorificKey: version.honorificKey ?? '',
    imageryPolicy: version.imageryPolicy,
    isOngoing: version.isOngoing,
    summary: version.summary ?? '',
    readiness: data.readiness,
    rules: data.rules.map((rule) => draftOfRule(rule, data.lifespanEventId)),
    citations: data.citations,
    about: version.about,
  };
}

/** The form with the About as the author last left it, when that is newer than the saved one. */
export function withAboutDraft(form: EntityForm, data: EntityEditorData): EntityForm {
  const draft = data.aboutDraft;
  return draft === null
    ? form
    : { ...form, about: { schemaVersion: draft.schemaVersion, doc: draft.doc } };
}

/** The entity version a form stands for. */
export function entityVersionOfForm(form: EntityForm, entityId: string): EntityVersion {
  const summary = form.summary.trim();
  return {
    entityId,
    displayName: form.names.english.trim(),
    names: namesPayload(form.names, form.entityType),
    aliases: form.aliases.map((alias) => alias.trim()).filter((alias) => alias !== ''),
    summary: summary === '' ? null : summary,
    about: form.about,
    isOngoing: entityTypeConventions[form.entityType].canBeOngoing && form.isOngoing,
    honorificKey: form.honorificKey === '' ? null : form.honorificKey,
    imageryPolicy: form.imageryPolicy,
  };
}

export interface FormErrors {
  readonly names: NameErrors;
  /** By rule id. */
  readonly rules: Readonly<Record<string, string>>;
  readonly imagery?: string;
  readonly ongoing?: string;
}

export function hasErrors(errors: FormErrors): boolean {
  return (
    Object.keys(errors.names).length > 0 ||
    Object.keys(errors.rules).length > 0 ||
    errors.imagery !== undefined ||
    errors.ongoing !== undefined
  );
}

/** The kind of rule that ends a lifespan: it cannot exist for an entity that continues. */
function endsLifespan(rule: LifespanRuleDraft): boolean {
  return rule.kind === 'age' || (rule.kind === 'date' && rule.endpoint === 'end');
}

/** Everything that stops a save, in words the author can act on. */
export function validateForm(form: EntityForm, lifespanEventId: string): FormErrors {
  const rules: Record<string, string> = {};
  for (const draft of form.rules) {
    const result = ruleOfDraft(draft, lifespanEventId);
    if (!result.ok) {
      rules[draft.id] = result.message;
    }
  }
  const honorific = honorificKeySchema.safeParse(form.honorificKey);
  const policy = imageryPolicySchema.safeParse(form.imageryPolicy);
  const imageryIssue = policy.success
    ? imageryPolicyIssue(honorific.success ? honorific.data : null, policy.data)
    : null;
  const lifespan = entityTypeConventions[form.entityType].lifespan;
  return {
    names: validateNameParts(form.names, form.entityType),
    rules,
    ...(imageryIssue === null ? {} : { imagery: text.type.imageryProphet }),
    ...(form.isOngoing && form.rules.some(endsLifespan)
      ? {
          ongoing: fillTemplate(text.lifespan.ongoingWithEnd, {
            end: lifespan.end.label.toLowerCase(),
          }),
        }
      : {}),
  };
}

/** True when two forms say the same thing: the same fields, in the order the editor writes them. */
export function sameForm(a: EntityForm, b: EntityForm): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
