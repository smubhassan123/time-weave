'use client';

import { useEffect } from 'react';

import { markRead, saveProgress } from '@/client/reader/reader-cookie';

/**
 * Remembers, in the reader's own cookie, that this event was opened: it is where "Continue
 * reading" returns to, and it is marked read in the contents. It draws nothing.
 */
export function ReadingProgress({
  release,
  lifeId,
  eventId,
  position,
  title,
}: {
  release: number;
  lifeId: string;
  eventId: string;
  /** 1-based in the reading order the reader is in. */
  position: number;
  title: string;
}) {
  useEffect(() => {
    const setCookie = (cookie: string) => {
      document.cookie = cookie;
    };
    const secure = window.location.protocol === 'https:';
    saveProgress(
      { scope: 'life', id: lifeId, target: eventId, position, release, title },
      document.cookie,
      setCookie,
      secure,
    );
    markRead(eventId, document.cookie, setCookie, secure);
  }, [release, lifeId, eventId, position, title]);
  return null;
}
