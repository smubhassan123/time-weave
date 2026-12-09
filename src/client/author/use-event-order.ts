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
 * asks when the editor opens. A save that was made with `order` answers
 * with it from the plan of its check, so the editor passes the latest as `saved` and it replaces
 * the read, with no second plan. `eventId` is `null` for an event that is not saved yet, which
 * has no order to ask for.
 */
export function useEventOrder(
  eventId: string | null,
  saved: EventOrderResponse | null = null,
): EventOrderState | null {
  const [state, load] = useApiAction(authorApi.eventOrder);
  const answered = saved !== null;
  useEffect(() => {
    if (eventId !== null && !answered) {
      void load({ eventId });
    }
  }, [load, eventId, answered]);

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
