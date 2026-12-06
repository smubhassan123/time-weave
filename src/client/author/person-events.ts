import type { PersonEvent } from '@/shared/model';

import { inTimelineOrder } from './path-timing';
import type { TimingOfEvents } from './path-timing';

/** What a part can be missing, in the order a row says it. */
export const MISSING_KEYS = ['headline', 'narrative', 'source'] as const;

/**
 * The events in time order: by the earliest the rules let them begin (`inTimelineOrder`). An
 * event with no earliest start (a draft, one the rules leave open, or any event while the dates
 * are not available) goes last, in the order it came, never in a guessed place (plan 1.5).
 */
export function inTimeOrder(events: readonly PersonEvent[], timing: TimingOfEvents): PersonEvent[] {
  const dated = events.filter((event) => (timing.get(event.eventId)?.start.lower ?? null) !== null);
  const byId = new Map(dated.map((event) => [event.eventId, event]));
  const order = inTimelineOrder(
    dated.map((event) => event.eventId),
    timing,
  );
  return [
    ...order.flatMap((eventId) => byId.get(eventId) ?? []),
    ...events.filter((event) => !byId.has(event.eventId)),
  ];
}
