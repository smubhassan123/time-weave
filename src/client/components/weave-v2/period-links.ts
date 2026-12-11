import { hrefs } from '@/shared/model';
import type { WeavesV2State } from '@/shared/model';

import type { PeriodLink } from './period-parts';

/** The display choices (`dates`, `ages`) of an address, which every link of weave v2 keeps. */
export const displayChoices = (state: WeavesV2State): WeavesV2State => ({
  ...(state.dates === undefined ? {} : { dates: state.dates }),
  ...(state.ages === undefined ? {} : { ages: state.ages }),
});

/**
 * The link to the period before or after the one in view (M87), or `null` at the end of the list.
 * It keeps the lives as the address named them, so one that named none moves on with its own
 * busiest people, and the display choices; and it keeps `everyone=1` (M94), so the list of
 * everyone's events moves on to the next period.
 */
export function neighbourLink(
  release: number | null,
  state: WeavesV2State,
  neighbour: { readonly id: string; readonly name: string } | null,
): PeriodLink | null {
  return neighbour === null
    ? null
    : {
        name: neighbour.name,
        href: hrefs.weavesV2(release, {
          ...displayChoices(state),
          ...(state.entities === undefined ? {} : { entities: state.entities }),
          ...(state.everyone === true ? { everyone: true } : {}),
          period: neighbour.id,
        }),
      };
}
