import { fillTemplate, plural } from '@/shared/helpers';
import { weaveQuerySchema } from '@/shared/model';
import type { DisplaySettings } from '@/shared/model';
import { strings } from '@/shared/strings';

import { cursorWords, firstEra } from './reading-words';
import { WINDOW_HEIGHT, viewSpan } from './scale';

const text = strings.share.weave;

/** "A, B and C". */
export function namesList(names: readonly string[]): string {
  const last = names[names.length - 1];
  return names.length < 2 || last === undefined
    ? names.join('')
    : `${names.slice(0, -1).join(', ')}${text.and}${last}`;
}

/**
 * What whoever opens a link to the weave sees, one line each (W12): the lives in view, then how
 * much time is in view with the display choices that come along, then where the reading line is
 * (an event by its title, a date or a year in the first calendar the reader's dates setting
 * shows). The zoom is the address's when the reader has moved it, else the one the page opened
 * at. A later line for each thing the address gains (the open event) goes in this list.
 */
export function weaveSummary(view: {
  readonly names: readonly string[];
  /** The address's query, as the browser shows it. */
  readonly search: string;
  /** The zoom the weave opened at, for an address that does not name one. */
  readonly openedAt: number;
  /** The reader's dates setting, which says which calendar words the reading line. */
  readonly dates: DisplaySettings['dates'];
  /** The titles of the events the weave draws, by id, for a line that is on an event. */
  readonly eventTitles: Readonly<Record<string, string>>;
}): string[] {
  const parsed = weaveQuerySchema.safeParse(Object.fromEntries(new URLSearchParams(view.search)));
  const zoom = (parsed.success ? parsed.data.zoom : undefined) ?? view.openedAt;
  const span = viewSpan(zoom, WINDOW_HEIGHT);
  const cursor = parsed.success ? parsed.data.cursor : undefined;
  const words = cursor === undefined || cursor.kind === 'event' ? null : cursorWords(cursor);
  const when =
    cursor?.kind === 'event'
      ? (view.eventTitles[cursor.eventId] ?? null)
      : words === null
        ? null
        : words[firstEra(view.dates)];
  const bands = (parsed.success ? parsed.data.bands : undefined) ?? [];
  return [
    namesList(view.names),
    fillTemplate(text.view, { span: plural(span.count, strings.weave.controls.zoom[span.unit]) }),
    ...(bands.length === 0
      ? []
      : [
          fillTemplate(plural(bands.length, text.bands), {
            names: namesList(bands.map((band) => strings.weave.controls[band])),
          }),
        ]),
    ...(when === null ? [] : [fillTemplate(text.line, { when })]),
  ];
}
