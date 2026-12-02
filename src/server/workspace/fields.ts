import 'server-only';

import {
  entityNamesV1Schema,
  honorificKeySchema,
  honorifics,
  imageryPolicyIssue,
  imageryPolicySchema,
} from '@/shared/conventions';
import type { EntityNamesV1 } from '@/shared/conventions';
import { RichTextReferenceError, deriveRichText, validateRichTextField } from '@/shared/editor';
import type { DeriveLookup, RichTextField } from '@/shared/editor';
import { normalizeSearchText } from '@/shared/helpers';
import type { AccountField, EntityVersion, StoryField } from '@/shared/model';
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

/** Every text form of an entity's name: its display name, aliases, and the names payload. */
export function nameTexts(
  displayName: string,
  aliases: readonly string[],
  names: Partial<EntityNamesV1> | null,
): string[] {
  const forms = Object.entries(names ?? {}).flatMap(([key, value]) =>
    key !== 'version' && typeof value === 'string' ? [value] : [],
  );
  return [...new Set([displayName, ...aliases, ...forms])];
}

/** `name_search` and `title_search`: the normalized forms, one string. */
export function searchTextOf(forms: readonly string[]): string {
  return normalizeSearchText(forms.join(' '));
}

function lookupEntry(
  displayName: string,
  aliases: readonly string[],
  names: Partial<EntityNamesV1> | null,
) {
  return {
    transliteration: names?.transliteration ?? displayName,
    aliases: nameTexts(displayName, aliases, names),
  };
}

const HONORIFIC_FORMS = Object.fromEntries(
  Object.entries(honorifics).map(([key, honorific]) => [key, { english: honorific.forms.english }]),
);

/**
 * The checks on every entity write (conventions, plan 11): the names payload, the honorific key,
 * the imagery policy, and that a prophet never has figurative images. Returns the parsed names,
 * and remembers the entity's name so a text written later in the same edit can mention it.
 */
export function checkEntity(draft: Draft, version: EntityVersion): EntityNamesV1 | null {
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
  const honorific =
    version.honorificKey === null ? null : honorificKeySchema.safeParse(version.honorificKey);
  const policy = imageryPolicySchema.safeParse(version.imageryPolicy);
  if (honorific !== null && !honorific.success) {
    problem(`honorific key "${String(version.honorificKey)}" is not one of the conventions' keys`);
  }
  if (!policy.success) {
    problem(`imagery policy "${version.imageryPolicy}" is not one of the conventions' policies`);
  }
  if (policy.success && (honorific === null || honorific.success)) {
    const issue = imageryPolicyIssue(honorific?.data ?? null, policy.data);
    if (issue !== null) {
      problem(issue);
    }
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
  const { entities } = draft.deps.repos;
  let current = id;
  for (let hops = 0; hops < 10; hops += 1) {
    const identity = await entities.get(current);
    if (identity === null) {
      reject(draft, 'invalid', 'entity', current, 'a mentioned entity does not exist');
      return false;
    }
    if (identity.archived_at === null) {
      const version = await entities.getCurrent(current);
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
    readonly type: 'entity' | 'event' | 'participation' | 'reading_path';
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
