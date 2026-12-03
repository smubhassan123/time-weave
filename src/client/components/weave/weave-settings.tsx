'use client';

import type { ReactNode } from 'react';

import { currentSettings } from '@/client/reader/current-settings';

import { DisplaySettingsButton } from '../display-settings-button';

import { weaveSummary } from './share-summary';

/** The weave's display settings button: sharing the weave says what the link keeps of the view. */
export function WeaveSettings({
  names,
  openedAt,
  eventTitles,
  children,
}: {
  readonly names: readonly string[];
  readonly openedAt: number;
  readonly eventTitles: Readonly<Record<string, string>>;
  readonly children: ReactNode;
}) {
  return (
    <DisplaySettingsButton
      summary={() =>
        weaveSummary({
          names,
          search: window.location.search,
          openedAt,
          dates: currentSettings().dates,
          eventTitles,
        })
      }
    >
      {children}
    </DisplaySettingsButton>
  );
}
