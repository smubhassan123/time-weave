import { EVERYONE, hrefs } from '@/shared/model';
import type { ContentsOrder } from '@/shared/model';

/** Where an event is read: in a release, on a life's reading page (when one is in view), in an order. */
export interface EventPlace {
  readonly release: number;
  /** The life whose reading page this is; `null` on the event's own page. */
  readonly lifeId: string | null;
  readonly order: ContentsOrder;
}

/**
 * The link that reads `eventId` as the entity `as` (an id, or `everyone`): on the life's reading
 * page when a life is in view, else on the event's own page. The life itself is the default of
 * its own page and everyone the default of the event's page, so neither needs a query.
 */
export function readAsHref(place: EventPlace, eventId: string, as: string): string {
  if (place.lifeId === null) {
    return hrefs.event(place.release, eventId, as === EVERYONE ? undefined : as);
  }
  return hrefs.lifeReading(
    place.release,
    place.lifeId,
    eventId,
    place.order,
    as === place.lifeId ? undefined : as,
  );
}
