import { fillTemplate, plural } from '@/shared/helpers';
import { weaveQuerySchema } from '@/shared/model';
import { strings } from '@/shared/strings';

import { WINDOW_HEIGHT, viewSpan } from './scale';

const text = strings.share.weave;

/** "A, B and C". */
function namesList(names: readonly string[]): string {
  const last = names[names.length - 1];
  return names.length < 2 || last === undefined
    ? names.join('')
    : `${names.slice(0, -1).join(', ')}${text.and}${last}`;
}

/**
 * What whoever opens a link to the weave sees, one line each (W12): the lives in view, then how
 * much time is in view with the display choices that come along. The zoom is the address's when
 * the reader has moved it, else the one the page opened at. A later line for each thing the
 * address gains (the reading line, the open event) goes in this list.
 */
export function weaveSummary(view: {
  readonly names: readonly string[];
  /** The address's query, as the browser shows it. */
  readonly search: string;
  /** The zoom the weave opened at, for an address that does not name one. */
  readonly openedAt: number;
}): string[] {
  const parsed = weaveQuerySchema.safeParse(Object.fromEntries(new URLSearchParams(view.search)));
  const zoom = (parsed.success ? parsed.data.zoom : undefined) ?? view.openedAt;
  const span = viewSpan(zoom, WINDOW_HEIGHT);
  return [
    namesList(view.names),
    fillTemplate(text.view, { span: plural(span.count, strings.weave.controls.zoom[span.unit]) }),
  ];
}
