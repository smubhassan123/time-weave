'use client';

import { currentSettings } from '@/client/reader/current-settings';
import { fillTemplate } from '@/shared/helpers';
import type { DisplaySettings } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DisplaySettingsButton } from './display-settings-button';

const text = strings.share.v2;

/**
 * What whoever opens a shared link to reader v2 sees (M80), one line each: the event as the
 * person it is read as (when the page says), then the dates the link carries.
 */
export function readerV2ShareLines(view: {
  readonly eventTitle: string;
  readonly readAs: string | null;
  readonly dates: DisplaySettings['dates'];
}): string[] {
  return [
    view.readAs === null
      ? view.eventTitle
      : fillTemplate(text.read, { event: view.eventTitle, name: view.readAs }),
    text.dates[view.dates],
  ];
}

/**
 * Reader v2's two tools in the breadcrumb row (M80): "Aa", the reader's display settings, and
 * Share. The shared link always follows the latest release, so its dialog offers no
 * "Keep this exact edition".
 */
export function ReaderV2Tools({
  eventTitle,
  readAs,
}: {
  readonly eventTitle: string;
  /** The person the event is read as, with their honorific, when it is read as someone. */
  readonly readAs: string | null;
}) {
  return (
    <DisplaySettingsButton
      pinnable={false}
      summary={() => readerV2ShareLines({ eventTitle, readAs, dates: currentSettings().dates })}
    >
      <span aria-hidden="true">{strings.reading.bar.settings}</span>
      <span className="visually-hidden">{strings.settings.title}</span>
    </DisplaySettingsButton>
  );
}
