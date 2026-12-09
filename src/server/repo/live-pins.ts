import 'server-only';

import type { ReleaseRepo } from './releases';
import type { SiteStateRepo } from './site-state';

/** What the live release holds: its number, and the revision it pins of each item, by `type:id`. */
export interface LivePins {
  readonly releaseId: string;
  readonly number: number;
  readonly revisions: ReadonlyMap<string, number>;
}

/** The repository methods the reader uses, so a test can supply a smaller set. */
export interface LivePinRepos {
  readonly siteState: Pick<SiteStateRepo, 'get'>;
  readonly releases: Pick<ReleaseRepo, 'get' | 'listItems'>;
}

/** The key of an item in `LivePins.revisions`. */
export const pinKey = (type: string, id: string): string => `${type}:${id}`;

/**
 * The live release and every revision it pins (a person, an event, a participation, a rule, a
 * passage, a path, a comparison, a source, a place), or `null` before the first publish. It is
 * the one reader of "what readers see now": the workspace overview, the editors, and the
 * discard of changes (M83) all ask it.
 */
export async function readLivePins(repos: LivePinRepos): Promise<LivePins | null> {
  const { current_release_id: releaseId } = await repos.siteState.get();
  if (releaseId === null) {
    return null;
  }
  const number = (await repos.releases.get(releaseId))?.number ?? null;
  if (number === null) {
    return null;
  }
  const revisions = new Map<string, number>();
  for (const item of await repos.releases.listItems(releaseId)) {
    revisions.set(pinKey(item.item_type, item.item_id), item.revision);
  }
  return { releaseId, number, revisions };
}
