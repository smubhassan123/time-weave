import 'server-only';

import type { TableRow } from '@/server/repo';

import type { Draft, IdentityRow } from './draft';

/**
 * The reads an edit repeats for many records, each answered from what `preloadEdit` read ahead
 * in bulk and, for what it did not, from the database. Each `preload...` here fills the same
 * cache its reader asks first, and a record with no row is remembered as missing, so it is
 * not asked for again.
 */

/** The records with a slug of their own. */
export type Slugged = 'entity' | 'event' | 'passage' | 'reading_path' | 'featured_comparison';

function sluggedRepo({ deps: { repos } }: Draft, type: Slugged) {
  return {
    entity: repos.entities,
    event: repos.events,
    passage: repos.passages,
    reading_path: repos.readingPaths,
    featured_comparison: repos.featuredComparisons,
  }[type];
}

const slugKey = (type: Slugged, slug: string) => `${type}:${slug}`;

/** The record of a kind that has this slug, or `null`. */
export async function slugHolder(
  draft: Draft,
  type: Slugged,
  slug: string,
): Promise<IdentityRow | null> {
  const held = draft.slugs.get(slugKey(type, slug));
  return held === undefined ? sluggedRepo(draft, type).getBySlug(slug) : held;
}

export async function preloadSlugs(
  draft: Draft,
  type: Slugged,
  slugs: readonly string[],
): Promise<void> {
  const wanted = [...new Set(slugs)].filter((slug) => !draft.slugs.has(slugKey(type, slug)));
  if (wanted.length === 0) {
    return;
  }
  const found = await sluggedRepo(draft, type).getManyBySlug(wanted);
  for (const slug of wanted) {
    draft.slugs.set(slugKey(type, slug), null);
  }
  for (const holder of found) {
    draft.slugs.set(slugKey(type, holder.slug), holder);
  }
}

/** The participations of an entity that are not archived. */
export async function activeParticipationsOf(
  draft: Draft,
  entityId: string,
): Promise<readonly TableRow<'participations'>[]> {
  return (
    draft.activeParticipations.get(entityId) ??
    draft.deps.repos.participations.listByEntity(entityId)
  );
}

export async function preloadActiveParticipations(
  draft: Draft,
  entityIds: readonly string[],
): Promise<void> {
  const wanted = [...new Set(entityIds)].filter((id) => !draft.activeParticipations.has(id));
  if (wanted.length === 0) {
    return;
  }
  const found = await draft.deps.repos.participations.listByEntities(wanted);
  for (const id of wanted) {
    draft.activeParticipations.set(id, []);
  }
  for (const participation of found) {
    draft.activeParticipations.get(participation.entity_id)?.push(participation);
  }
}

/** A revision of a record, as the key of what is read ahead for it. */
const revisionKey = (id: string, revision: number) => `${id}:${String(revision)}`;

/** The attachments of one revision of an event. */
export async function eventAssetsAt(
  draft: Draft,
  eventId: string,
  revision: number,
): Promise<readonly TableRow<'event_assets'>[]> {
  return (
    draft.eventAssets.get(revisionKey(eventId, revision)) ??
    draft.deps.repos.events.listAssets(eventId, revision)
  );
}

export async function preloadEventAssets(
  draft: Draft,
  revisions: readonly { readonly eventId: string; readonly revision: number }[],
): Promise<void> {
  const wanted = revisions.filter(
    (at) => !draft.eventAssets.has(revisionKey(at.eventId, at.revision)),
  );
  if (wanted.length === 0) {
    return;
  }
  const found = await draft.deps.repos.events.listAssetsOf(wanted);
  for (const at of wanted) {
    draft.eventAssets.set(revisionKey(at.eventId, at.revision), []);
  }
  for (const asset of found) {
    draft.eventAssets.get(revisionKey(asset.event_id, asset.revision))?.push(asset);
  }
}

/** The links of one revision of a passage. */
export async function passageLinksAt(
  draft: Draft,
  passageId: string,
  revision: number,
): Promise<readonly TableRow<'passage_links'>[]> {
  return (
    draft.passageLinks.get(revisionKey(passageId, revision)) ??
    draft.deps.repos.passages.listLinks(passageId, revision)
  );
}

export async function preloadPassageLinks(
  draft: Draft,
  revisions: readonly { readonly passageId: string; readonly revision: number }[],
): Promise<void> {
  const wanted = revisions.filter(
    (at) => !draft.passageLinks.has(revisionKey(at.passageId, at.revision)),
  );
  if (wanted.length === 0) {
    return;
  }
  const found = await draft.deps.repos.passages.listLinksOf(wanted);
  for (const at of wanted) {
    draft.passageLinks.set(revisionKey(at.passageId, at.revision), []);
  }
  for (const link of found) {
    draft.passageLinks.get(revisionKey(link.passage_id, link.passage_revision))?.push(link);
  }
}

/** A role by key, in any state. The roles are a handful of rows, read once for the whole edit. */
export async function roleOf(draft: Draft, key: string): Promise<TableRow<'roles'> | null> {
  draft.roles ??= draft.deps.repos.roles
    .list({ includeArchived: true })
    .then((found) => new Map(found.map((role) => [role.key, role])));
  return (await draft.roles).get(key) ?? null;
}

/** Whether a hadith collection exists. Like the roles, read once for the whole edit. */
export async function hasCollection(draft: Draft, key: string): Promise<boolean> {
  draft.collections ??= draft.deps.repos.passages
    .listCollections()
    .then((found) => new Set(found.map((collection) => collection.key)));
  return (await draft.collections).has(key);
}
