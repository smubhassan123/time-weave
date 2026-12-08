'use client';

import { useEffect } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import type { BoundsResponse } from '@/shared/model';

/** What the bounds read has said so far: still asking, an answer, or no answer. */
export type BoundsState =
  { readonly status: 'loading' } | BoundsResponse | { readonly status: 'error' };

/**
 * What the rules solve one event to (and one entity's age at it), from `GET /author/bounds`. It
 * asks when `eventId` or `entityId` changes (when the editor opens). A save that was made with
 * `bounds` answers with them from the plan of its check, so the editor passes the latest as
 * `saved` and they replace the read, with no second plan. `eventId` is `null` for an event that
 * is not saved yet, which has no bounds to ask for.
 */
export function useBounds(
  eventId: string | null,
  entityId: string | null,
  saved: BoundsResponse | null = null,
): BoundsState | null {
  const [state, load] = useApiAction(authorApi.bounds);
  useEffect(() => {
    if (eventId !== null) {
      void load(entityId === null ? { eventId } : { eventId, entityId });
    }
  }, [load, eventId, entityId]);

  if (eventId === null) {
    return null;
  }
  if (saved !== null) {
    return saved;
  }
  if (state.status !== 'done') {
    return { status: 'loading' };
  }
  return state.result.ok ? state.result.data : { status: 'error' };
}
