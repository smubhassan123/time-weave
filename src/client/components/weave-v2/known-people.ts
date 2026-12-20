import type { ComparisonResponse, EntityType, EventResponse } from '@/shared/model';

/** A life of the weave as far as its chips need: its name, and what picks its avatar. */
export interface KnownLife {
  readonly id: string;
  readonly name: string;
  readonly arabic: string | undefined;
  readonly entityType: EntityType;
  readonly honorificKey: string | null;
  readonly avatarKey: string | null;
}

/**
 * The people of an event as the weave already knows them (M107): the lives it draws that took
 * part, in lane order, each with the role and headline the comparison holds. It is the start of
 * what the event's own route answers, so the pane shows it at once and the answer adds to it.
 */
export function knownPeopleOf(
  entityIds: readonly string[],
  eventId: string,
  lives: readonly KnownLife[],
  comparison: Pick<ComparisonResponse, 'participations'>,
): EventResponse['participants'] {
  const byId = new Map(lives.map((life) => [life.id, life]));
  const items = comparison.participations.filter(
    (part) => part.eventId === eventId && entityIds.includes(part.entityId),
  );
  const entities = entityIds.flatMap((id) => {
    const life = byId.get(id);
    return life === undefined
      ? []
      : [
          {
            id,
            type: life.entityType,
            name: life.name,
            arabic: life.arabic ?? null,
            honorificKey: life.honorificKey,
            avatarKey: life.avatarKey,
          },
        ];
  });
  return { items, entities, total: items.length, nextCursor: null };
}
