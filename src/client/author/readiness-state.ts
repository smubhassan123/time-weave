import type { Readiness, ReleasePin, WorkspaceEdit } from '@/shared/model';

/**
 * Where an item stands against the live release, which is what the author wants to know of
 * "Draft" and "Ready" (M83): whether readers see it now, and what happens to it at the next
 * publish. Readiness is unchanged: Ready still means "put the current revision in the next
 * publish".
 */
export type ReleaseState =
  'draftNew' | 'readyNew' | 'published' | 'publishedChanges' | 'publishedDraft';

/** `pin` is the live release's hold on the item (`null` when it holds none), `readiness` the item's now. */
export function releaseStateOf(pin: ReleasePin | null, readiness: Readiness): ReleaseState {
  if (pin === null) {
    return readiness === 'ready' ? 'readyNew' : 'draftNew';
  }
  if (readiness === 'draft') {
    return 'publishedDraft';
  }
  return pin.changed ? 'publishedChanges' : 'published';
}

/** Whether a saved edit changed more than readiness, so a published item now differs from the release. */
export function changesContent(edit: WorkspaceEdit): boolean {
  return edit.operations.some((operation) => operation.op !== 'set_readiness');
}
