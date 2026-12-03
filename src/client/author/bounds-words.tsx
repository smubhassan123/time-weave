'use client';

import { DateLabel } from '@/client/components/date-label';
import { assertNever } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import type { BoundsState } from './use-bounds';

const text = strings.author.bounds;

/**
 * An event's dates as the reading page words them (both calendars, the reader's setting picks),
 * or why there are none yet: a missing date stays missing, and nothing is guessed in its place.
 * Says nothing while the answer is on its way or could not be read.
 */
export function BoundsDates({ bounds }: { readonly bounds: BoundsState | null }) {
  if (bounds === null) {
    return null;
  }
  switch (bounds.status) {
    case 'loading':
    case 'error':
      return null;
    case 'available':
      return bounds.dates === null ? (
        <>{text.none}</>
      ) : (
        <DateLabel ah={bounds.dates.ah} ce={bounds.dates.ce} />
      );
    case 'draft':
      return <>{text.draft}</>;
    case 'unavailable':
      return <>{text[bounds.reason]}</>;
    default:
      return assertNever(bounds);
  }
}

/** The age at an event in both year types, as the reading page words it; nothing when there is none. */
export function BoundsAge({ bounds }: { readonly bounds: BoundsState | null }) {
  if (bounds?.status !== 'available' || bounds.age === null) {
    return null;
  }
  return (
    <>
      <span className="age-lunar">{bounds.age.lunar}</span>
      <span className="age-solar">{bounds.age.solar}</span>
    </>
  );
}
