'use client';

import { currentSettings } from '@/client/reader/current-settings';

import { ShareButton } from '../share-button';

import { weaveSummary } from './share-summary';

/** The weave's Share button: sharing the weave says what the link keeps of the view. */
export function WeaveShare({
  names,
  openedAt,
  eventTitles,
}: {
  readonly names: readonly string[];
  readonly openedAt: number;
  readonly eventTitles: Readonly<Record<string, string>>;
}) {
  return (
    <ShareButton
      summary={() =>
        weaveSummary({
          names,
          search: window.location.search,
          openedAt,
          dates: currentSettings().dates,
          eventTitles,
        })
      }
    />
  );
}
