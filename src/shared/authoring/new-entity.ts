import { fillTemplate, normalizeSearchText } from '@/shared/helpers';
import { slugSchema } from '@/shared/model';
import type { Citation, EntityType, EntityVersion, Operation } from '@/shared/model';
import { strings } from '@/shared/strings';

/** The words of a name as a URL part ("The Hijra" is `the-hijra`), or `fallback` when it has no Latin letters or digits. */
export function slugWords(name: string, fallback: string): string {
  const words = normalizeSearchText(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return words === '' ? fallback : words;
}

/**
 * A readable URL part from a name and the record's id: unique without asking the server. A name
 * with no Latin letters or digits is called `fallback`.
 */
export function slugOf(name: string, id: string, fallback = 'entity'): string {
  return `${slugWords(name, fallback)}-${id.slice(0, 8)}`;
}

/** The address the author typed for a new record, else the one made from its name. */
export const chosenSlug = (typed: string, name: string, id: string, fallback: string): string =>
  typed.trim() === '' ? slugOf(name, id, fallback) : typed.trim();

/** What is wrong with the address typed for a new record: nothing when it is empty (one is made) or a slug. */
export const slugError = (typed: string): string | undefined =>
  typed.trim() === '' || slugSchema.safeParse(typed.trim()).success
    ? undefined
    : strings.author.slugField.error;

/** The slug of an entity's lifespan event: the entity's slug and `-lifespan`. */
export const lifespanSlugOf = (entitySlug: string): string => `${entitySlug}-lifespan`;

/**
 * The operation that creates an entity with its lifespan event (plan 2.2). The person editor
 * and the import both make a new entity this way, so the lifespan is the same everywhere. A new
 * entity is a draft: the service starts every new item as one.
 */
export function createEntityOperation(input: {
  readonly slug: string;
  readonly entityType: EntityType;
  readonly version: EntityVersion;
  readonly citations: readonly Citation[];
  readonly lifespanEventId: string;
}): Operation {
  const { slug, entityType, version, citations, lifespanEventId } = input;
  return {
    op: 'create_entity',
    slug,
    entityType,
    version,
    citations: [...citations],
    lifespan: {
      slug: lifespanSlugOf(slug),
      version: {
        eventId: lifespanEventId,
        title: fillTemplate(strings.author.entity.editor.lifespanTitle, {
          name: version.displayName,
        }),
        titleAr: null,
        summary: null,
        body: null,
        kind: 'duration',
        displayClass: 'lifespan',
        placeId: null,
        look: 'default',
      },
    },
  };
}
