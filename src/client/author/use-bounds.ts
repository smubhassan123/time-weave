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
 * asks again when `eventId`, `entityId`, or `savedAt` changes; pass the latest check as `savedAt`
 * so the words follow every save. `eventId` is `null` for an event that is not saved yet, which
 * has no bounds to ask for.
 */
export function useBounds(
  eventId: string | null,
  entityId: string | null,
  savedAt: unknown = null,
): BoundsState | null {
  const [state, load] = useApiAction(authorApi.bounds);
  useEffect(() => {
    if (eventId !== null) {
      void load(entityId === null ? { eventId } : { eventId, entityId });
    }
  }, [load, eventId, entityId, savedAt]);

  if (eventId === null) {
    return null;
  }
  if (state.status !== 'done') {
    return { status: 'loading' };
  }
  return state.result.ok ? state.result.data : { status: 'error' };
}
