import type { Endpoint, EntityType } from '@/shared/model';

/** The name of one end of a lifespan: a stable key and the English label (plan 11.1). */
export interface LifespanName {
  key: string;
  label: string;
}

export interface EntityTypeConvention {
  label: string;
  /** Whether the entity may still exist today, so its lifespan has no end (plan 2.1). */
  canBeOngoing: boolean;
  lifespan: Record<Endpoint, LifespanName>;
}

/** What each entity type is called and what its lifespan start and end are called (plan 11.1). */
export const entityTypeConventions = {
  person: {
    label: 'Person',
    canBeOngoing: false,
    lifespan: {
      start: { key: 'birth', label: 'Birth' },
      end: { key: 'death', label: 'Death' },
    },
  },
  polity: {
    label: 'Polity',
    canBeOngoing: true,
    lifespan: {
      start: { key: 'founding', label: 'Founding' },
      end: { key: 'end', label: 'End' },
    },
  },
  group: {
    label: 'Group',
    canBeOngoing: true,
    lifespan: {
      start: { key: 'emergence', label: 'Emergence' },
      end: { key: 'end', label: 'End' },
    },
  },
} as const satisfies Record<EntityType, EntityTypeConvention>;
