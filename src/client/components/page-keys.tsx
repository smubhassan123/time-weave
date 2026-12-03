'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { isTypingTarget, pageKeyAction, swipeAction } from '@/client/reader/page-keys';
import type { PageAction } from '@/client/reader/page-keys';

/**
 * The arrow keys, and a swipe on touch screens, turn the page of the life being read. They are
 * shortcuts: the buttons on the page do the same and are always there. It draws nothing.
 */
export function PageKeys({
  previousHref,
  nextHref,
}: {
  previousHref: string | null;
  nextHref: string | null;
}) {
  const router = useRouter();

  useEffect(() => {
    const turn = (action: PageAction | null) => {
      const href = action === 'previous' ? previousHref : action === 'next' ? nextHref : null;
      if (href !== null) {
        router.push(href);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      // A control that used the key itself (the settings' options) has already handled it.
      if (!event.defaultPrevented) {
        turn(pageKeyAction(event, isTypingTarget(event.target)));
      }
    };
    let start: { x: number; y: number } | null = null;
    const onTouchStart = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      start = touch === undefined ? null : { x: touch.clientX, y: touch.clientY };
    };
    const onTouchEnd = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (start !== null && touch !== undefined && !isTypingTarget(event.target)) {
        turn(swipeAction(touch.clientX - start.x, touch.clientY - start.y));
      }
      start = null;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [previousHref, nextHref, router]);
  return null;
}
