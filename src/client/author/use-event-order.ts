'use client';

import { useEffect } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import type { EventOrderResponse } from '@/shared/model';

/** What the order read has said so far: still asking, an answer, or no answer. */
export type EventOrderState =
  { readonly status: 'loading' } | EventOrderResponse | { readonly status: 'error' };

/**
 * How the rules order one event against the events near it, from `GET /author/event-order`. It
 * asks when the editor opens and again whenever `saves` changes (the editor counts its saved
 * edits), so the section follows what the author just changed. `eventId` is `null` for an event
 * that is not saved yet, which has no order to ask for.
 */
export function useEventOrder(eventId: string | null, saves: number): EventOrderState | null {
  const [state, load] = useApiAction(authorApi.eventOrder);
  useEffect(() => {
    if (eventId !== null) {
      void load({ eventId });
    }
  }, [load, eventId, saves]);

  if (eventId === null) {
    return null;
  }
  if (state.status !== 'done') {
    return { status: 'loading' };
  }
  return state.result.ok ? state.result.data : { status: 'error' };
}
