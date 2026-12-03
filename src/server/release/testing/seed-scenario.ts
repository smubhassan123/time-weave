import 'server-only';

import type { EntityVersion, EventVersion, ParticipationVersion, TimingRule } from '@/shared/model';

import type { MemoryRelease } from './memory-release';

/** What an author saved in a scenario: the shape of a fixture's `input` (`ScenarioInput`). */
export interface SeedScenario {
  readonly entities: readonly {
    readonly id: string;
    readonly lifespanEventId: string;
    readonly version: EntityVersion;
  }[];
  readonly events: readonly { readonly id: string; readonly version: EventVersion }[];
  readonly participations: readonly ParticipationVersion[];
  readonly rules: readonly { readonly id: string; readonly rule: TimingRule }[];
}

/** Seeds what an author saved in a fixture: entities with their lifespans, events, participations, rules. */
export function seedScenario(
  world: MemoryRelease,
  input: SeedScenario,
): { participationIds: string[] } {
  const lifespans = new Set(input.entities.map((entity) => entity.lifespanEventId));
  for (const entity of input.entities) {
    const lifespan = input.events.find((event) => event.id === entity.lifespanEventId);
    world.entity(entity.id, entity.lifespanEventId, {
      version: entity.version,
      ...(lifespan === undefined ? {} : { lifespan: lifespan.version }),
    });
  }
  for (const event of input.events) {
    if (!lifespans.has(event.id)) {
      world.event(event.id, event.version);
    }
  }
  const participationIds = input.participations.map((version, index) => {
    const participationId = `participation-${String(index)}`;
    world.participation(participationId, version);
    return participationId;
  });
  for (const rule of input.rules) {
    world.rule(rule.id, rule.rule);
  }
  return { participationIds };
}
