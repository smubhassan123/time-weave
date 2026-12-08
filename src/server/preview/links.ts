import 'server-only';

import type { Manifest } from '@/server/release/manifest';
import type { LinkedType, PublicLinksRepo, Trail } from '@/server/repo/public-links';
import { assertNever } from '@/shared/helpers';

/**
 * The old-link reads of the author's preview (M70), answered from the manifest of a plan. The
 * preview has no history: an item is either in the plan (it is here, at its own id or slug) or
 * it is not (nothing leads anywhere, so the address is a 404). It never says an item was
 * archived or merged, and it has no earlier edition to take a title from.
 */
export function createPreviewLinks(manifest: Manifest): PublicLinksRepo {
  const identities = (
    type: LinkedType,
  ): readonly { readonly id: string; readonly slug: string }[] => {
    switch (type) {
      case 'entity':
        return manifest.entities.map(({ row }) => row);
      case 'event':
        return manifest.events.map(({ row }) => row);
      case 'reading_path':
        return manifest.readingPaths.map(({ row }) => row);
      case 'passage':
        return manifest.passages.map(({ row }) => row);
      default:
        return assertNever(type);
    }
  };

  return {
    pinnedAmong: (_release, type, ids) => {
      const held = new Set(identities(type).map(({ id }) => id));
      return Promise.resolve(new Set(ids.filter((id) => held.has(id))));
    },

    trail: (_release, type, ref): Promise<Trail | null> => {
      const found = identities(type).find((identity) =>
        'id' in ref ? identity.id === ref.id : identity.slug === ref.slug,
      );
      return Promise.resolve(
        found === undefined ? null : { id: found.id, archived: false, pinned: found.id },
      );
    },

    lastTitle: () => Promise.resolve(null),
  };
}
