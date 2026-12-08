import 'server-only';

import type { LinkedType } from '@/server/repo/public-links';
import type { PublishedRelease } from '@/server/repo/public-release';
import { assertNever } from '@/shared/helpers';
import { PREVIEW_RELEASE, hrefs, idSchema, noticeQuerySchema, slugSchema } from '@/shared/model';
import type { LinkNotice, MovedType } from '@/shared/model';

import type { PublicDeps } from './deps';
import { orNull } from './or-null';

/**
 * Old links never lead to a missing page (invariant 13, plan 7.7, 9.1, 9.6). A page asks here
 * where its address leads before it reads anything: an edition that is retired falls back to
 * the latest one, a slug becomes its id, a merged item becomes the one it was merged into, and
 * an item retired without a successor says so. Only an item no release ever had is a 404.
 */

/** One item an address names: a life, an event, a reading path or a passage, by id or (in an old link) by slug. */
export interface LinkRef {
  readonly type: LinkedType;
  readonly ref: string;
  /**
   * The page does without this item when the release has not got it (a saved place in a life
   * may name an event the life no longer has), so only a redirect applies to it.
   */
  readonly lenient?: true;
}

export type ResolvedLink =
  /** The address is right as it is: this release, these ids (the ids of the refs, in order). */
  | { readonly kind: 'open'; readonly release: PublishedRelease; readonly ids: string[] }
  /** The release is not published (any more): the same address in the latest one. */
  | { readonly kind: 'retired'; readonly current: number }
  /** The same address with these ids. `moved` names the first item that was merged away. */
  | {
      readonly kind: 'redirect';
      readonly release: number;
      readonly ids: string[];
      readonly moved: { readonly type: MovedType; readonly id: string } | null;
    }
  /** An item the release does not have, which was retired with nothing to take its place. */
  | { readonly kind: 'archived'; readonly type: LinkedType; readonly title: string }
  | { readonly kind: 'unknown' };

type ItemLink =
  | { readonly kind: 'here'; readonly id: string }
  | { readonly kind: 'redirect'; readonly id: string; readonly movedFrom: string | null }
  | { readonly kind: 'archived'; readonly title: string }
  | { readonly kind: 'unknown' };

const LINKED_TYPES: readonly LinkedType[] = ['entity', 'event', 'reading_path', 'passage'];

const isId = (ref: string) => idSchema.safeParse(ref).success;

async function resolveItem(
  { repos }: PublicDeps,
  release: PublishedRelease,
  { type, ref }: LinkRef,
): Promise<ItemLink> {
  // Neither an id nor a slug names nothing, so it needs no read.
  if (!isId(ref) && !slugSchema.safeParse(ref).success) {
    return { kind: 'unknown' };
  }
  const trail = await repos.links.trail(release, type, isId(ref) ? { id: ref } : { slug: ref });
  if (trail === null) {
    return { kind: 'unknown' };
  }
  if (trail.pinned === trail.id) {
    return ref === trail.id
      ? { kind: 'here', id: trail.id }
      : { kind: 'redirect', id: trail.id, movedFrom: null };
  }
  if (trail.pinned !== null) {
    return { kind: 'redirect', id: trail.pinned, movedFrom: trail.id };
  }
  const title = trail.archived ? await repos.links.lastTitle(type, trail.id) : null;
  return title === null ? { kind: 'unknown' } : { kind: 'archived', title };
}

/**
 * Where an address leads: the release it names (or the latest, when that one is retired) and
 * the ids of the items it names, each found by id or slug, followed through merges.
 */
export async function resolveLink(
  deps: PublicDeps,
  request: { readonly release: number; readonly refs: readonly LinkRef[] },
): Promise<ResolvedLink> {
  const release = await orNull(() => deps.repos.release(request.release));
  if (release === null) {
    const current = await orNull(() => deps.repos.currentRelease());
    return current === null ? { kind: 'unknown' } : { kind: 'retired', current: current.number };
  }
  // Most addresses name items the release has by their ids: one read tells, and only the rest
  // (a slug, a merged item, a retired one) is followed.
  const idsOf = (type: LinkedType) =>
    request.refs.filter((ref) => ref.type === type && isId(ref.ref)).map(({ ref }) => ref);
  const present = new Map(
    await Promise.all(
      LINKED_TYPES.map(
        async (type) =>
          [type, await deps.repos.links.pinnedAmong(release, type, idsOf(type))] as const,
      ),
    ),
  );
  const items = await Promise.all(
    request.refs.map((ref): Promise<ItemLink> =>
      present.get(ref.type)?.has(ref.ref) === true
        ? Promise.resolve({ kind: 'here', id: ref.ref })
        : resolveItem(deps, release, ref),
    ),
  );
  const ids: string[] = [];
  let moved: { type: MovedType; id: string } | null = null;
  let changed = false;
  for (const [index, item] of items.entries()) {
    const ref = request.refs[index];
    if (ref === undefined) {
      continue;
    }
    switch (item.kind) {
      case 'here':
        ids.push(item.id);
        break;
      case 'redirect':
        ids.push(item.id);
        changed = true;
        // A passage is never merged into another, so it never moves.
        if (item.movedFrom !== null && ref.type !== 'passage') {
          moved ??= { type: ref.type, id: item.movedFrom };
        }
        break;
      case 'archived':
        if (ref.lenient !== true || !isId(ref.ref)) {
          return { kind: 'archived', type: ref.type, title: item.title };
        }
        ids.push(ref.ref);
        break;
      case 'unknown':
        if (ref.lenient !== true || !isId(ref.ref)) {
          return { kind: 'unknown' };
        }
        ids.push(ref.ref);
        break;
    }
  }
  return changed
    ? { kind: 'redirect', release: release.number, ids, moved }
    : { kind: 'open', release, ids };
}

/** The title of one item in a release, for the notice that names it. */
async function titleIn(
  { repos }: PublicDeps,
  release: PublishedRelease,
  type: MovedType,
  id: string,
): Promise<string | null> {
  switch (type) {
    case 'entity':
      return (await repos.content.entities(release, [id]))[0]?.version.display_name ?? null;
    case 'event':
      return (await repos.content.eventSummaries(release, [id]))[0]?.title ?? null;
    case 'reading_path':
      return (await repos.content.releasedPath(release, id))?.title ?? null;
    default:
      return assertNever(type);
  }
}

const hrefOf = (type: MovedType, release: number, id: string): string => {
  switch (type) {
    case 'entity':
      return hrefs.entity(release, id);
    case 'event':
      return hrefs.event(release, id);
    case 'reading_path':
      return hrefs.path(release, id);
    default:
      return assertNever(type);
  }
};

/**
 * What to tell a reader a redirect brought here, from the notice parameters in the address
 * (`noticeQuerySchema`): the edition was retired, or an item was merged into this one. The
 * merge is read again from the data, so a made-up parameter shows nothing.
 */
export async function noticeOf(
  deps: PublicDeps,
  release: PublishedRelease,
  query: Readonly<Record<string, unknown>>,
): Promise<LinkNotice | null> {
  const { notice, moved } = noticeQuerySchema.parse(query);
  let merged: LinkNotice['moved'] = null;
  if (moved !== undefined) {
    const trail = await deps.repos.links.trail(release, moved.type, { id: moved.id });
    const to = trail?.pinned ?? null;
    if (to !== null && to !== moved.id) {
      const [from, title] = await Promise.all([
        deps.repos.links.lastTitle(moved.type, moved.id),
        titleIn(deps, release, moved.type, to),
      ]);
      if (from !== null && title !== null) {
        merged = {
          from,
          to: {
            title,
            href: hrefOf(moved.type, release.number, to),
          },
        };
      }
    }
  }
  // The preview has one edition, the workspace, which no newer edition replaces.
  const edition = notice === 'edition' && release.number !== PREVIEW_RELEASE;
  return edition || merged !== null ? { edition, moved: merged } : null;
}
