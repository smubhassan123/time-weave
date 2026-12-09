import 'server-only';

import { readLivePins } from '@/server/repo';
import type { Repositories } from '@/server/repo';
import { readReleasePin, workspaceDepsOf } from '@/server/workspace';
import type { ReleasePin } from '@/shared/model';

/**
 * The live release's hold on the item an editor opens (M83): its number, and whether the item or
 * a part it owns differs from what the release holds. `null` for a new item (`id` is `null`) and
 * for one the release does not hold, which the editor shows as never published.
 */
export async function readEditorPin(
  repos: Repositories,
  type: Parameters<typeof readReleasePin>[2],
  id: string | null,
): Promise<ReleasePin | null> {
  if (id === null) {
    return null;
  }
  return readReleasePin(workspaceDepsOf(repos), await readLivePins(repos), type, id);
}
