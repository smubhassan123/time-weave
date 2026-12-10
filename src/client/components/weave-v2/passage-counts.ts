import type { WeaveBand, WeavePassages } from '@/shared/model';

import { BAND_KIND } from '../weave/bands';

/** What a row says of the passages tied to its event. */
export interface RowPassages {
  /** How many passages were revealed or said during the event ("3 passages"). */
  readonly count: number;
  /** One of them is of a band that is on, so the row carries the passage marker (M56). */
  readonly banded: boolean;
}

/**
 * The passages of each event that has any: the passages placed at it (`eventIds`, each once), and
 * whether one of them is of a band that is on. An event only tied to a passage ("about") places
 * none, so it has no count.
 */
export function passagesByEvent(
  passages: WeavePassages,
  bands: readonly WeaveBand[],
): ReadonlyMap<string, RowPassages> {
  const shown = new Set(bands.map((band) => BAND_KIND[band]));
  const byEvent = new Map<string, RowPassages>();
  for (const passage of passages.passages) {
    for (const eventId of new Set(passage.eventIds)) {
      const held = byEvent.get(eventId);
      byEvent.set(eventId, {
        count: (held?.count ?? 0) + 1,
        banded: held?.banded === true || shown.has(passage.kind),
      });
    }
  }
  return byEvent;
}
