import { MAX_SELECTED_ENTITIES, PREVIEW_RELEASE, hrefs } from '@/shared/model';

/** What the preview opens for a life: its reading page, as a reader would read it. */
export const previewOfLife = (entityId: string): string =>
  hrefs.lifeReading(PREVIEW_RELEASE, entityId);

/**
 * What the preview opens for an event: the weave of the lives that take part in it, with the
 * event open in the pane (a weave draws at most `MAX_SELECTED_ENTITIES` lives), or the event's
 * own page when nobody does.
 */
export function previewOfEvent(eventId: string, participantIds: readonly string[]): string {
  const lives = [...new Set(participantIds)].filter((id) => id !== '');
  return lives.length === 0
    ? hrefs.event(PREVIEW_RELEASE, eventId)
    : hrefs.comparison(PREVIEW_RELEASE, {
        entities: lives.slice(0, MAX_SELECTED_ENTITIES),
        mode: 'lanes',
        open: eventId,
      });
}
