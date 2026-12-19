import { hrefs } from './hrefs';
import type { ComparisonState, WeavesV2State } from './hrefs';
import { PREVIEW_RELEASE } from './preview';

/**
 * The links between the current weave and weave v2 (M86), so the reader lands on the same lives
 * and the same event either way. Both keep the lives, the event the view was at (`cursor=event:`),
 * the event open and who it is read as, and the choices that mean the same on both (the
 * shared-moments filter, the bands, the list view and the display choices). What only one of the
 * two has is dropped: the current weave's mode, zoom, window and date cursor, and v2's period.
 */

/** What both addresses say about where the view is, in the same words. */
type Kept = Pick<
  ComparisonState & WeavesV2State,
  'eventId' | 'open' | 'as' | 'sharedOnly' | 'bands' | 'view' | 'dates' | 'ages'
>;

const keptOf = (from: Kept): Kept => ({
  ...(from.eventId === undefined ? {} : { eventId: from.eventId }),
  ...(from.open === undefined ? {} : { open: from.open }),
  ...(from.as === undefined ? {} : { as: from.as }),
  ...(from.sharedOnly === undefined ? {} : { sharedOnly: from.sharedOnly }),
  ...(from.bands === undefined ? {} : { bands: from.bands }),
  ...(from.view === undefined ? {} : { view: from.view }),
  ...(from.dates === undefined ? {} : { dates: from.dates }),
  ...(from.ages === undefined ? {} : { ages: from.ages }),
});

/**
 * The same weave in v2: it follows the latest release, so no release is named. `null` for the
 * author's preview, which v2 cannot read.
 */
export function weaveV2Href(release: number, from: ComparisonState): string | null {
  return release === PREVIEW_RELEASE
    ? null
    : hrefs.weavesV2(null, {
        entities: from.entities,
        ...keptOf(from),
      });
}

/**
 * Where a link to the weave of these lives goes from any other page: weave v2, the default, or
 * the older weave in the author's preview, which v2 cannot read. The older weave stays reachable
 * from v2's own "Open the older weave" link, and its own links stay within it.
 */
export function weaveHref(release: number, state: ComparisonState): string {
  return weaveV2Href(release, state) ?? hrefs.comparison(release, state);
}

/**
 * The same weave in the current weave, in `release`. A v2 address with no lives is a period or
 * years, and the current weave has neither, so it opens with their busiest people (`busiest`, as
 * `getReleaseWeavePeriods` lists them).
 */
export function weaveV1Href(
  release: number,
  from: WeavesV2State,
  busiest: readonly string[],
): string {
  return hrefs.comparison(release, {
    entities: from.entities === undefined || from.entities.length === 0 ? busiest : from.entities,
    mode: 'lanes',
    ...keptOf(from),
  });
}
