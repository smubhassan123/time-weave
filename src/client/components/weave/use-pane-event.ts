'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { publicApi } from '@/client/api/public-api';
import { savesData } from '@/client/helpers/saves-data';
import type { EventResponse } from '@/shared/model';

/** How many of the others the pane lists before it points to the full story. */
export const PANE_PEOPLE = 6;

/**
 * The life an event is read as in the pane: the one the address names (`as=`) when it takes part
 * in the event, and else none, which the current weave reads as everyone and weave v2 as the first
 * of the lives in the event. `inEvent` is the ids of the drawn lives in the event.
 */
export function readAsId(readAs: string | null, inEvent: readonly string[]): string | null {
  return readAs !== null && inEvent.includes(readAs) ? readAs : null;
}

/** What an answer is kept under: the event and who it is read as. */
const keyOf = (eventId: string, perspective: string | null) => `${eventId}|${perspective ?? ''}`;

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
 *
 * Once the event has loaded, the `neighbours` (the events the earlier and later buttons go to)
 * are read as well, at low priority and once each, so stepping to one is instant. Nothing is read
 * ahead while the event is loading, or when the browser says the reader is saving data.
 */
export function usePaneEvent(
  release: number,
  eventId: string,
  perspective: string | null,
  neighbours: readonly string[] = [],
): PaneEvent {
  const key = keyOf(eventId, perspective);
  const [answers, setAnswers] = useState<ReadonlyMap<string, EventResponse>>(new Map());
  const [failed, setFailed] = useState<string | null>(null);
  // The reads made or under way, so an event is never asked for twice, and one read ahead that
  // the reader steps to is waited for, not asked for again. A read that fails is forgotten.
  const asked = useRef(new Map<string, Promise<boolean>>());
  const [earlier = null, later = null] = neighbours;

  const load = useCallback(
    (id: string, ahead: boolean): Promise<boolean> => {
      const at = keyOf(id, perspective);
      const found = asked.current.get(at);
      if (found !== undefined) {
        return found;
      }
      const request = (
        ahead
          ? publicApi.event(release, id, perspective ?? undefined, { priority: 'low' })
          : publicApi.event(release, id, perspective ?? undefined)
      ).then((result) => {
        if (result.ok) {
          setAnswers((kept) => new Map(kept).set(at, result.data));
        } else {
          asked.current.delete(at);
        }
        return result.ok;
      });
      asked.current.set(at, request);
      return request;
    },
    [release, perspective],
  );

  useEffect(() => {
    if (answers.has(key) || failed === key) {
      return;
    }
    void load(eventId, false).then((ok) => {
      if (!ok) {
        setFailed(key);
      }
    });
  }, [load, eventId, key, answers, failed]);

  const loaded = answers.has(key);
  useEffect(() => {
    if (!loaded || savesData()) {
      return;
    }
    for (const id of [earlier, later]) {
      if (id !== null) {
        void load(id, true);
      }
    }
  }, [loaded, load, earlier, later]);

  const retry = useCallback(() => {
    setFailed(null);
  }, []);

  const data = answers.get(key);
  if (data !== undefined) {
    return { status: 'ready', data };
  }
  return failed === key ? { status: 'failed', retry } : { status: 'loading' };
}
