import { fillTemplate, normalizeSearchText } from '@/shared/helpers';
import type { EntityType, EntityVersion, Operation } from '@/shared/model';
import { strings } from '@/shared/strings';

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
  readonly sourceIds: readonly string[];
  readonly lifespanEventId: string;
}): Operation {
  const { slug, entityType, version, sourceIds, lifespanEventId } = input;
  return {
    op: 'create_entity',
    slug,
    entityType,
    version,
    sourceIds: [...sourceIds],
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
