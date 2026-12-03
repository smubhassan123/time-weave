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
}

export function eventLabels(events: readonly EventListItem[]): EventLabels {
  const byId = new Map(events.map((event) => [event.id, event]));
  const lifespanOf: EventLabels['lifespanOf'] = (eventId) => byId.get(eventId)?.lifespanOf ?? null;
  const title: EventLabels['title'] = (eventId) => {
    const lifespan = lifespanOf(eventId);
    if (lifespan !== null) {
      return fillTemplate(text.lifespanTitle, { name: lifespan.name });
    }
    return byId.get(eventId)?.title ?? text.unknownEvent;
  };
  return {
    title,
    lifespanOf,
    point(eventId, endpoint) {
      const lifespan = lifespanOf(eventId);
      if (lifespan === null) {
        return fillTemplate(text.points.event, {
          endpoint: text.endpoints[endpoint],
          title: title(eventId),
        });
      }
      const { start, end } = entityTypeConventions[lifespan.entityType].lifespan;
      return fillTemplate(text.points.lifespan, {
        name: (endpoint === 'start' ? start : end).label.toLowerCase(),
        person: lifespan.name,
      });
    },
  };
}
