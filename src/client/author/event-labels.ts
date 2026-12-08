import { entityTypeConventions } from '@/shared/conventions';
import { fillTemplate } from '@/shared/helpers';
import type { Endpoint, EntityType, EventListItem } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.event.rules;

/** How the editor names the events a rule points at, and their endpoints. */
export interface EventLabels {
  /** "The Battle of Badr", or "Life of ʿAlī" for the lifespan event of an entity. */
  title(eventId: string): string;
  /** "the start of The Battle of Badr", or "the birth of ʿAlī" for a lifespan's start. */
  point(eventId: string, endpoint: Endpoint): string;
  /** The entity a lifespan event belongs to, or `null` for any other event. */
  lifespanOf(eventId: string): { readonly entityType: EntityType; readonly name: string } | null;
  /** "start" or "end" of an event, or "birth" or "death" of a lifespan. */
  endpointName(eventId: string, endpoint: Endpoint): string;
}

/**
 * `selfId` is the event being edited, which is not among `events`: a rule can name it too (its
 * own start against its own end), and it reads "this event".
 */
export function eventLabels(events: readonly EventListItem[], selfId?: string): EventLabels {
  const byId = new Map(events.map((event) => [event.id, event]));
  const lifespanOf: EventLabels['lifespanOf'] = (eventId) => byId.get(eventId)?.lifespanOf ?? null;
  const title: EventLabels['title'] = (eventId) => {
    if (eventId === selfId) {
      return text.thisEvent;
    }
    const lifespan = lifespanOf(eventId);
    if (lifespan !== null) {
      return fillTemplate(text.lifespanTitle, { name: lifespan.name });
    }
    return byId.get(eventId)?.title ?? text.unknownEvent;
  };
  const endpointName: EventLabels['endpointName'] = (eventId, endpoint) => {
    const lifespan = lifespanOf(eventId);
    if (lifespan === null) {
      return text.endpoints[endpoint];
    }
    const { start, end } = entityTypeConventions[lifespan.entityType].lifespan;
    return (endpoint === 'start' ? start : end).label.toLowerCase();
  };
  return {
    title,
    lifespanOf,
    endpointName,
    point(eventId, endpoint) {
      const lifespan = lifespanOf(eventId);
      if (lifespan === null) {
        return fillTemplate(eventId === selfId ? text.points.self : text.points.event, {
          endpoint: text.endpoints[endpoint],
          title: title(eventId),
        });
      }
      return fillTemplate(text.points.lifespan, {
        name: endpointName(eventId, endpoint),
        person: lifespan.name,
      });
    },
  };
}
