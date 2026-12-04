'use client';

import { useEffect, useMemo } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';

import { timingOfEvents } from './path-timing';
import type { TimingOfEvents } from './path-timing';

/** What the timing read says: the windows, or why there are none yet. */
export interface PathTimingState {
  /** Empty until `status` is `ready`. */
  readonly timing: TimingOfEvents;
  /** `loading` until the first answer; `error` when it could not be read; else what the check said. */
  readonly status: 'loading' | 'ready' | 'validation' | 'contradiction' | 'error';
}

/**
 * The windows the rules solve the events of the next release to, from `GET /author/path-timing`,
 * read once and again whenever `savedAt` changes (pass the latest check, so a save that changes
 * the events is followed). Reordering never asks again: the order is a function of these windows.
 */
export function usePathTiming(savedAt: unknown): PathTimingState {
  const [state, load] = useApiAction(authorApi.pathTiming);
  useEffect(() => {
    void load();
  }, [load, savedAt]);

  const answer = state.status === 'done' ? state.result : null;
  return useMemo((): PathTimingState => {
    if (answer === null) {
      return { timing: new Map(), status: 'loading' };
    }
    if (!answer.ok) {
      return { timing: new Map(), status: 'error' };
    }
    return {
      timing: timingOfEvents(answer.data),
      status: answer.data.status === 'unavailable' ? answer.data.reason : 'ready',
    };
  }, [answer]);
}
