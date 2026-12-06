import 'server-only';

import { HONORIFIC_FORMS, lookupEntry } from '@/server/rich-text-lookup';
import { entityConventionIssues, entityNamesV1Schema } from '@/shared/conventions';
import type { EntityNamesV1 } from '@/shared/conventions';
import { RichTextReferenceError, deriveRichText, validateRichTextField } from '@/shared/editor';
import type { DeriveLookup, RichTextField, RichTextRefs } from '@/shared/editor';
import type { AccountField, EntityType, EntityVersion, StoryField } from '@/shared/model';
import type { Json } from '@/shared/types';

import { keyOf, refer, reject } from './draft';
import type { Draft } from './draft';

/**
 * What the versions the service writes need beyond their own fields: the checks the conventions
 * define for an entity (names, honorific, imagery policy), and each rich-text field validated
 * and turned into its derived columns (plan 7.10). Both are the shared implementations in
 * `src/shared/conventions` and `src/shared/editor`; this file only feeds them what they need
 * from the database.
 */

/** The five columns of a rich-text field (ADR 0002). A field with no document has none. */
export interface RichTextColumns {
  readonly doc: NonNullable<Json>;
  readonly schemaVersion: number;
  readonly text: string;
  readonly search: string;
  readonly refs: Json;
}

/**
 * The checks on every entity write (conventions, plan 11): the names payload, the honorific key,
 * the imagery policy, that a prophet never has figurative images, and that only a type that can
 * be ongoing is. Returns the parsed names, and remembers the entity's name so a text written
 * later in the same edit can mention it.
 */
export function checkEntity(
  draft: Draft,
  version: EntityVersion,
  entityType: EntityType | null,
): EntityNamesV1 | null {
  const id = version.entityId;
  const problem = (reason: string) => {
    reject(draft, 'invalid', 'entity', id, reason);
  };
  const names = entityNamesV1Schema.safeParse(version.names);
  if (!names.success) {
    for (const issue of names.error.issues) {
      const where = issue.path.map(String).join('.');
      problem(`names${where === '' ? '' : ` ${where}`}: ${issue.message}`);
    }
  }
  // With no type the entity is not there to be saved, which is already refused.
  for (const issue of entityType === null ? [] : entityConventionIssues(version, entityType)) {
    problem(issue.message);
  }
  const parsed = names.success ? names.data : null;
  draft.names.set(id, lookupEntry(version.displayName, version.aliases, parsed));
  return parsed;
}

/**
 * Finds what a mention of `id` reads as. An entity archived as a duplicate reads as the one it
 * redirects to (as the public site shows it); one archived without a redirect cannot be
 * mentioned. Returns false, with the reason recorded, when the entity cannot be used.
 */
async function resolveEntity(draft: Draft, id: string): Promise<boolean> {
  const { entity } = draft.access;
  let current = id;
  for (let hops = 0; hops < 10; hops += 1) {
    const identity = await entity.identity(current);
    if (identity === null || !('redirect_to_entity_id' in identity)) {
      reject(draft, 'invalid', 'entity', current, 'a mentioned entity does not exist');
      return false;
    }
    if (identity.archived_at === null) {
      const found = await entity.current(current);
      const version = found !== null && 'display_name' in found ? found : null;
      const names = entityNamesV1Schema.safeParse(version?.names);
      draft.names.set(
        id,
        lookupEntry(
          version?.display_name ?? current,
          version?.aliases ?? [],
          names.success ? names.data : null,
        ),
      );
      return true;
    }
    if (identity.redirect_to_entity_id === null) {
      reject(draft, 'invalid', 'entity', current, 'a mentioned entity is archived');
      return false;
    }
    current = identity.redirect_to_entity_id;
  }
  reject(draft, 'invalid', 'entity', id, 'a mentioned entity redirects in a loop');
  return false;
}

/**
 * Validates a rich-text field (every save does, plan 7.9) and derives its text, search text,
 * and references. The entities it mentions, the events it links to, and the sources it cites
 * must exist and not be archived. Returns null for an empty field, and also when a problem was
 * recorded (the edit is then refused, so nothing uses it).
 */
export async function deriveField(
  draft: Draft,
  field: RichTextField,
  value: StoryField | AccountField | null,
  owner: {
    readonly type: 'entity' | 'event' | 'participation' | 'passage' | 'reading_path';
    readonly id: string;
  },
): Promise<RichTextColumns | null> {
  if (value === null) {
    return null;
  }
  const checked = validateRichTextField(field, value);
  if (!checked.ok) {
    const reasons = checked.issues.map(
      (issue) => `${issue.path.map(String).join('.')}: ${issue.message}`,
    );
    reject(
      draft,
      'invalid',
      owner.type,
      owner.id,
      `${field} text is not valid (${reasons.join('; ')})`,
    );
    return null;
  }
  const { doc, schemaVersion } = checked.value;
  for (;;) {
    const lookup: DeriveLookup = {
      entities: Object.fromEntries(draft.names),
      honorifics: HONORIFIC_FORMS,
    };
    try {
      const derived = deriveRichText(doc, lookup);
      for (const entityId of derived.refs.entities) {
        draft.referenced.add(keyOf('entity', entityId));
      }
      for (const eventId of derived.refs.events) {
        await refer(draft, 'event', eventId, `an event the ${field} text links to`);
      }
      for (const sourceId of derived.refs.sources) {
        await refer(draft, 'source', sourceId, `a source the ${field} text cites`);
      }
      return {
        doc: doc as unknown as NonNullable<Json>,
        schemaVersion,
        text: derived.text,
        search: derived.search,
        refs: derived.refs as unknown as Json,
      };
    } catch (error) {
      if (!(error instanceof RichTextReferenceError)) {
        throw error;
      }
      if (error.kind === 'honorific') {
        reject(
          draft,
          'invalid',
          owner.type,
          owner.id,
          `the ${field} text uses an unknown honorific "${error.id}"`,
        );
        return null;
      }
      if (!(await resolveEntity(draft, error.id))) {
        return null;
      }
    }
  }
}

/**
 * The entities, events, and sources a field's text points at, found the way `deriveField` finds
 * them, so an edit can read them ahead in bulk. Nothing for an empty field or one that is not
 * valid: `deriveField` reports that when the edit reaches it.
 */
export function refsOfField(
  field: RichTextField,
  value: StoryField | AccountField | null,
): Pick<RichTextRefs, 'entities' | 'events' | 'sources'> {
  const none = { entities: [], events: [], sources: [] };
  if (value === null) {
    return none;
  }
  const checked = validateRichTextField(field, value);
  if (!checked.ok) {
    return none;
  }
  const entities: Record<string, { transliteration: string; aliases: string[] }> = {};
  for (;;) {
    try {
      return deriveRichText(checked.value.doc, { entities, honorifics: HONORIFIC_FORMS }).refs;
    } catch (error) {
      if (!(error instanceof RichTextReferenceError) || error.kind !== 'entity') {
        return none;
      }
      entities[error.id] = { transliteration: '', aliases: [] };
    }
  }
}
