'use client';

import { useCallback, useEffect, useState } from 'react';

import { publicApi } from '@/client/api/public-api';
import type { EventResponse } from '@/shared/model';

/** What the pane has of an event read as someone: the answer, or why it has none yet. */
export type PaneEvent =
  | { readonly status: 'loading' }
  | { readonly status: 'failed'; readonly retry: () => void }
  | { readonly status: 'ready'; readonly data: EventResponse };

/**
 * An event as the pane shows it, read as the entity `perspective` (`null` for everyone). Each
 * answer is kept for as long as the pane is open, so stepping back to an event or to a reading
 * already seen is instant. Only the event route is asked; no narrative but the perspective's
 * ever loads (plan 9.7).
 */
export function usePaneEvent(
  release: number,
  eventId: string,
  perspective: string | null,
): PaneEvent {
  const key = `${eventId}|${perspective ?? ''}`;
  const [answers, setAnswers] = useState<ReadonlyMap<string, EventResponse>>(new Map());
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (answers.has(key)) {
      return;
    }
    let current = true;
    void publicApi.event(release, eventId, perspective ?? undefined).then((result) => {
      if (!current) {
        return;
      }
      if (result.ok) {
        setAnswers((kept) => new Map(kept).set(key, result.data));
      } else {
        setFailed(key);
      }
    });
    return () => {
      current = false;
    };
  }, [release, eventId, perspective, key, answers, attempt]);

  const retry = useCallback(() => {
    setFailed(null);
    setAttempt((count) => count + 1);
  }, []);

  const data = answers.get(key);
  if (data !== undefined) {
    return { status: 'ready', data };
  }
  return failed === key ? { status: 'failed', retry } : { status: 'loading' };
}
