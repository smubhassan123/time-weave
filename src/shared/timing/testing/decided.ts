import type { SolveResult } from '../solve';

/**
 * What a production result decided, written so two solves compare with `toEqual`: the status and
 * windows of each group, but not the conflict set, which two valid solves may choose differently.
 */
export function decided(result: SolveResult): unknown {
  return result.groups.map((group) =>
    group.status === 'consistent' ? [group.groupId, group.windows] : [group.groupId, group.status],
  );
}
