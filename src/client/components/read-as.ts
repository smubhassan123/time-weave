import { EVERYONE, hrefs } from '@/shared/model';
import type { ContentsOrder } from '@/shared/model';

/** Where an event is read: in a release, on a life's reading page (when one is in view), in an order. */
export interface EventPlace {
  readonly release: number;
  /** The life whose reading page this is; `null` on the event's own page. */
  readonly lifeId: string | null;
  /** The order the reader chose; absent, the life opens as it does by default. */
  readonly order?: ContentsOrder;
  /**
   * The entity the event's own page opens read as when the address has no `as` (the event's one
   * central figure); absent or `null` for everyone. Only the event's own page has one.
   */
  readonly defaultAs?: string | null;
  /** The life's reading page is reader v2's (M79), so its links stay in v2. */
  readonly v2?: boolean;
}

/**
 * The link that reads `eventId` as the entity `as` (an id, or `everyone`): on the life's reading
 * page when a life is in view, else on the event's own page. The life itself is the default of
 * its own page, and the event's page is read as everyone unless it has a central figure, so the
 * default needs no query; everyone on a page that has a central figure must say `everyone`.
 */
export function readAsHref(place: EventPlace, eventId: string, as: string): string {
  if (place.lifeId === null) {
    const bare = as === EVERYONE && (place.defaultAs ?? null) === null;
    return hrefs.event(place.release, eventId, bare ? undefined : as);
  }
  return (place.v2 === true ? hrefs.lifeReadingV2 : hrefs.lifeReading)(
    place.release,
    place.lifeId,
    eventId,
    place.order,
    as === place.lifeId ? undefined : as,
  );
}
