import { entityNamesV1Schema, nameIssues, personNameParts } from '@/shared/conventions';
import type { PersonNamePart } from '@/shared/conventions';
import type { EntityType } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.entity.editor.names.errors;

/**
 * The name parts the editor fills in (plan 11.2). Which parts exist, and what each may hold,
 * is the conventions' name schema; this file reads the author's input against it and words the
 * refusals for the author.
 */
export type NameField = 'english' | 'arabic' | 'transliteration' | PersonNamePart;

export type NameValues = Record<NameField, string>;

export type NameErrors = Partial<Record<NameField, string>>;

const COMMON_FIELDS: readonly NameField[] = ['transliteration', 'arabic', 'english'];

/** Only a person has the Arabic name parts (ism, nasab, kunya, laqab, nisba). */
export function nameFieldsOf(entityType: EntityType): readonly NameField[] {
  return entityType === 'person' ? [...personNameParts, ...COMMON_FIELDS] : COMMON_FIELDS;
}

export const emptyNameValues = (): NameValues => ({
  ism: '',
  nasab: '',
  kunya: '',
  laqab: '',
  nisba: '',
  transliteration: '',
  arabic: '',
  english: '',
});

/** The values of a stored names payload; a part it does not hold is empty. */
export function nameValuesOf(names: Readonly<Record<string, unknown>>): NameValues {
  const values = emptyNameValues();
  for (const field of Object.keys(values) as NameField[]) {
    const value = names[field];
    if (typeof value === 'string') {
      values[field] = value;
    }
  }
  return values;
}

/** The payload stored in `entity_versions.names`: the filled parts only, trimmed. */
export function namesPayload(
  values: NameValues,
  entityType: EntityType,
): { version: 1; [part: string]: string | number } {
  const names: { version: 1; [part: string]: string | number } = { version: 1 };
  for (const field of nameFieldsOf(entityType)) {
    const value = values[field].trim();
    if (value !== '') {
      names[field] = value;
    }
  }
  return names;
}

function isNameField(entityType: EntityType, key: unknown): key is NameField {
  return nameFieldsOf(entityType).some((field) => field === key);
}

/**
 * What is wrong with each name part, in words the author can act on, or an empty object. Every
 * check is the conventions' schema (not blank, no honorific, Arabic script for the Arabic
 * name); the first problem of each part is the one reported.
 */
export function validateNameParts(values: NameValues, entityType: EntityType): NameErrors {
  const result = entityNamesV1Schema.safeParse(namesPayload(values, entityType));
  if (result.success) {
    return {};
  }
  const errors: NameErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (!isNameField(entityType, field) || errors[field] !== undefined) {
      continue;
    }
    errors[field] =
      issue.code === 'invalid_type'
        ? text.required
        : issue.message === nameIssues.honorific
          ? text.honorific
          : issue.message === nameIssues.notArabic
            ? text.notArabic
            : text.invalid;
  }
  return errors;
}
