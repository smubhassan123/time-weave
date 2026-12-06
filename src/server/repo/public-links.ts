import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { formatReference } from '@/shared/model';
import type { MovedType } from '@/shared/model';

import type { Db } from './db';
import { listAll, maybeRow, decode, rows } from './outcome';
import { passageReferenceOf } from './passages';
import { pinsOf } from './public-pins';
import type { PublishedRelease } from './public-release';

/** The kinds of item a link names: a life (an entity), an event, a reading path, or a passage. */
export type LinkedType = MovedType | 'passage';

/** An item named by its id or, in an old link, by its slug. */
export type ItemRef = { readonly id: string } | { readonly slug: string };

/** Where an item an old link names stands in one release. */
export interface Trail {
  /** The item the link names. */
  readonly id: string;
  readonly archived: boolean;
  /** The first item along its redirects (itself first) that the release has, or `null`. */
  readonly pinned: string | null;
}

interface Identity {
  readonly id: string;
  readonly archived: boolean;
  readonly redirectTo: string | null;
}

/** The longest chain of "merged into" followed: more than a few means a mistake, not a merge. */
const MAX_REDIRECTS = 10;

const at = (table: string, operation: string) => ({ table, operation });

/** A passage is titled by its reference ("33:9-10", "Bukhari 3041") at the revision a release pinned. */
async function passageTitle(db: Db, id: string, revision: number): Promise<string | null> {
  const context = at('passage_versions', 'lastTitle');
  const version = maybeRow(
    await db
      .from('passage_versions')
      .select('kind, surah, first_ayah, last_ayah, collection_key, hadith_number')
      .eq('passage_id', id)
      .eq('revision', revision)
      .maybeSingle(),
    context,
  );
  if (version === null) {
    return null;
  }
  const reference = decode(
    () => {
      const read = passageReferenceOf(version);
      if (typeof read === 'string') {
        throw new TypeError(read);
      }
      return read;
    },
    context,
    `the reference of passage ${id} revision ${String(revision)}`,
  );
  const collection =
    reference.kind === 'hadith'
      ? maybeRow(
          await db
            .from('hadith_collections')
            .select('key, name_en')
            .eq('key', reference.collectionKey)
            .maybeSingle(),
          at('hadith_collections', 'lastTitle'),
        )
      : null;
  return formatReference(
    reference,
    collection === null ? [] : [{ key: collection.key, nameEn: collection.name_en }],
  );
}

/**
 * What the public pages read to keep old links alive (invariant 13, plan 7.7): where a slug or
 * an archived item leads, and what an item was called in the newest edition that had it. From
 * identity rows it reads only `id`, `archived_at` and `redirect_to_*` (ADR 0004, rule 3).
 */
export function createPublicLinksRepo(db: Db) {
  const identityOf = async (type: LinkedType, ref: ItemRef): Promise<Identity | null> => {
    const column = 'id' in ref ? 'id' : 'slug';
    const value = 'id' in ref ? ref.id : ref.slug;
    if (type === 'entity') {
      const found = maybeRow(
        await db
          .from('entities')
          .select('id, archived_at, redirect_to_entity_id')
          .eq(column, value)
          .maybeSingle(),
        at('entities', 'identityOf'),
      );
      return found === null
        ? null
        : {
            id: found.id,
            archived: found.archived_at !== null,
            redirectTo: found.redirect_to_entity_id,
          };
    }
    if (type === 'event') {
      const found = maybeRow(
        await db
          .from('events')
          .select('id, archived_at, redirect_to_event_id')
          .eq(column, value)
          .maybeSingle(),
        at('events', 'identityOf'),
      );
      return found === null
        ? null
        : {
            id: found.id,
            archived: found.archived_at !== null,
            redirectTo: found.redirect_to_event_id,
          };
    }
    if (type === 'passage') {
      // A passage is retired alone: nothing takes its place.
      const found = maybeRow(
        await db.from('passages').select('id, archived_at').eq(column, value).maybeSingle(),
        at('passages', 'identityOf'),
      );
      return found === null
        ? null
        : { id: found.id, archived: found.archived_at !== null, redirectTo: null };
    }
    // A reading path is retired alone: nothing takes its place.
    const found = maybeRow(
      await db.from('reading_paths').select('id, archived_at').eq(column, value).maybeSingle(),
      at('reading_paths', 'identityOf'),
    );
    return found === null
      ? null
      : { id: found.id, archived: found.archived_at !== null, redirectTo: null };
  };

  return {
    /** The ids among `ids` that the release pins: the common case, one read for all of them. */
    async pinnedAmong(
      release: PublishedRelease,
      type: LinkedType,
      ids: readonly string[],
    ): Promise<ReadonlySet<string>> {
      return new Set((await pinsOf(db, release, type, ids)).keys());
    },

    /**
     * Follows an item, and the items it was merged into one after another (a loop stops it), to
     * the first one the release pins. `null` when nothing has this id or slug.
     */
    async trail(release: PublishedRelease, type: LinkedType, ref: ItemRef): Promise<Trail | null> {
      const first = await identityOf(type, ref);
      if (first === null) {
        return null;
      }
      const chain = [first];
      const seen = new Set([first.id]);
      let next = first.redirectTo;
      while (next !== null && chain.length < MAX_REDIRECTS && !seen.has(next)) {
        const following = await identityOf(type, { id: next });
        if (following === null) {
          break;
        }
        chain.push(following);
        seen.add(following.id);
        next = following.redirectTo;
      }
      const pins = await pinsOf(
        db,
        release,
        type,
        chain.map(({ id }) => id),
      );
      return {
        id: first.id,
        archived: first.archived,
        pinned: chain.find(({ id }) => pins.has(id))?.id ?? null,
      };
    },

    /** The title (a life's display name) the newest published release that has the item gave it. */
    async lastTitle(type: LinkedType, id: string): Promise<string | null> {
      const items = await listAll(
        () =>
          db
            .from('release_items')
            .select('release_id, revision')
            .eq('item_type', type)
            .eq('item_id', id)
            .order('release_id'),
        at('release_items', 'lastTitle'),
      );
      const published = await inChunks(items, async (chunk) =>
        rows(
          await db
            .from('releases')
            .select('id, number')
            .in(
              'id',
              chunk.map(({ release_id: releaseId }) => releaseId),
            )
            .not('published_at', 'is', null)
            .limit(chunk.length),
          at('releases', 'lastTitle'),
        ),
      );
      const [newest] = published.sort((a, b) => (b.number ?? 0) - (a.number ?? 0));
      const revision = items.find(
        ({ release_id: releaseId }) => releaseId === newest?.id,
      )?.revision;
      if (revision === undefined) {
        return null;
      }
      if (type === 'entity') {
        return (
          maybeRow(
            await db
              .from('entity_versions')
              .select('display_name')
              .eq('entity_id', id)
              .eq('revision', revision)
              .maybeSingle(),
            at('entity_versions', 'lastTitle'),
          )?.display_name ?? null
        );
      }
      if (type === 'event') {
        return (
          maybeRow(
            await db
              .from('event_versions')
              .select('title')
              .eq('event_id', id)
              .eq('revision', revision)
              .maybeSingle(),
            at('event_versions', 'lastTitle'),
          )?.title ?? null
        );
      }
      if (type === 'passage') {
        return passageTitle(db, id, revision);
      }
      return (
        maybeRow(
          await db
            .from('reading_path_versions')
            .select('title')
            .eq('path_id', id)
            .eq('revision', revision)
            .maybeSingle(),
          at('reading_path_versions', 'lastTitle'),
        )?.title ?? null
      );
    },
  };
}

export type PublicLinksRepo = ReturnType<typeof createPublicLinksRepo>;
