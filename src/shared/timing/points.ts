import type { Endpoint } from '@/shared/model';

/** The fixed calendar origin, axis 0. Only date windows touch it, and grouping ignores it. */
export const ORIGIN = 'origin';

/** The id of an event's start or end point. It exists even when the event has no such point. */
export function pointId(eventId: string, endpoint: Endpoint): string {
  return `${eventId}:${endpoint}`;
}
