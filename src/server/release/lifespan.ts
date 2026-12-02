import 'server-only';

import type { EntityEntry, EventEntry, References } from './catalog';
import type { ValidationProblem } from './types';

/**
 * Every entity has a lifespan event that follows it (plan 7.5 step 3, FU-25). An entity that is
 * in the release needs its lifespan event in it too, and an entity and its lifespan event must
 * both be ready or both be drafts, for every entity that is not archived (the workspace edit
 * service keeps the two together, so a difference means something went around it).
 */
export function lifespanProblems(
  entities: ReadonlyMap<string, EntityEntry>,
  events: ReadonlyMap<string, EventEntry>,
  references: References,
): ValidationProblem[] {
  const problems: ValidationProblem[] = [];
  for (const { row } of entities.values()) {
    if (row.archived_at !== null) {
      continue;
    }
    const item = { type: 'entity', id: row.id } as const;
    const refers = { type: 'event', id: row.lifespan_event_id } as const;
    const lifespan = events.get(row.lifespan_event_id);
    if (lifespan !== undefined && lifespan.row.readiness !== row.readiness) {
      problems.push({
        code: 'lifespan_readiness',
        item,
        refers,
        message: `${references.subject('entity', row.id)} is ${row.readiness} but its lifespan ${references.label('event', refers.id)} is ${lifespan.row.readiness}: they must be both ready or both draft`,
      });
    } else if (row.readiness === 'ready') {
      const status = references.status('event', refers.id);
      if (status !== 'in_release') {
        problems.push({
          code: status,
          item,
          refers,
          message: `${references.subject('entity', row.id)} is ready but its lifespan ${references.label('event', refers.id)} is not in the release`,
        });
      }
    }
  }
  return problems;
}
