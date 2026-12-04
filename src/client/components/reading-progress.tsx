'use client';

import { useEffect } from 'react';

import { rememberPlace } from '@/client/reader/reader-cookie';
import type { ReaderProgress } from '@/shared/model';

/**
 * Remembers, in the reader's own cookie, that this place was opened: it is where "Continue
 * reading" returns to, and it is marked read in the contents. The place is an event of a life,
 * or a step of a reading path by its item id. It draws nothing.
 */
export function ReadingProgress({
  release,
  scope,
  id,
  target,
  position,
  title,
}: {
  release: number;
  scope: ReaderProgress['scope'];
  /** The life or the reading path. */
  id: string;
  /** The event of a life, or the item of a path. */
  target: string;
  /** 1-based, and the same whatever order the reader is in: "x of N" counts the life's events in time order. */
  position: number;
  title: string;
}) {
  useEffect(() => {
    rememberPlace(
      { scope, id, target, position, release, title },
      () => document.cookie,
      (cookie) => {
        document.cookie = cookie;
      },
      window.location.protocol === 'https:',
    );
  }, [release, scope, id, target, position, title]);
  return null;
}
