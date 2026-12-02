import type { RoleTimingProperty } from '@/shared/model';

import type { CompileInput } from '../types';

export const ROLES = new Map<string, RoleTimingProperty>([
  ['exists', 'exists_during'],
  ['ends', 'ends_in_event'],
  ['begins', 'begins_in_event'],
  ['after', 'after_end'],
  ['none', 'none'],
]);

/** Two durations `e1` and `e2` and a momentary `m1`, plus whatever the test adds. */
export function input(extra: Partial<CompileInput> = {}): CompileInput {
  return {
    events: [
      { id: 'e1', kind: 'duration' },
      { id: 'e2', kind: 'duration' },
      { id: 'm1', kind: 'momentary' },
    ],
    entities: [],
    roles: ROLES,
    participations: [],
    rules: [],
    ...extra,
  };
}
