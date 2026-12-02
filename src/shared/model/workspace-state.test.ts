import { describe, expect, it } from 'vitest';

import {
  nextWorkspaceState,
  publishEvent,
  workspaceEvents,
  workspaceStates,
} from './workspace-state';
import type { WorkspaceEvent, WorkspaceState } from './workspace-state';

/** Every transition of the diagram in plan 7.6, plus the two decisions of M22. */
const ALLOWED: readonly [WorkspaceState, WorkspaceEvent, WorkspaceState][] = [
  // The diagram.
  ['saved', 'check_passed', 'consistent'],
  ['saved', 'check_found_conflict', 'contradiction'],
  ['contradiction', 'edited', 'saved'],
  ['consistent', 'edited', 'saved'],
  ['consistent', 'publish_requested', 'publishing'],
  ['publishing', 'publish_released', 'released'],
  ['publishing', 'publish_found_conflict', 'contradiction'],
  ['publishing', 'publish_failed', 'failed'],
  ['failed', 'retry', 'publishing'],
  ['released', 'edited', 'saved'],
  // Decision 1: the author can always edit, except while a publish runs.
  ['saved', 'edited', 'saved'],
  ['failed', 'edited', 'saved'],
  // Decision 2: a publish stopped by validation leaves the timing consistent.
  ['publishing', 'publish_blocked', 'consistent'],
];

describe('workspace state machine (plan 7.6)', () => {
  it.each(ALLOWED)('%s on %s goes to %s', (state, event, next) => {
    expect(nextWorkspaceState(state, event)).toBe(next);
  });

  it('allows exactly these transitions and refuses every other pair', () => {
    const allowed = new Map(ALLOWED.map(([state, event, next]) => [`${state}/${event}`, next]));
    for (const state of workspaceStates) {
      for (const event of workspaceEvents) {
        expect(nextWorkspaceState(state, event), `${state} on ${event}`).toBe(
          allowed.get(`${state}/${event}`) ?? null,
        );
      }
    }
  });

  it.each<[WorkspaceState, WorkspaceEvent]>([
    ['saved', 'publish_requested'], // only a checked workspace can be published
    ['contradiction', 'publish_requested'],
    ['contradiction', 'check_passed'], // the author edits first
    ['released', 'publish_requested'],
    ['failed', 'publish_requested'], // a failed publish is retried
    ['publishing', 'edited'], // no edits while a publish runs
    ['publishing', 'retry'],
    ['consistent', 'retry'],
  ])('refuses %s on %s', (state, event) => {
    expect(nextWorkspaceState(state, event)).toBeNull();
  });

  it('lets the author edit from every state but publishing', () => {
    for (const state of workspaceStates) {
      expect(nextWorkspaceState(state, 'edited')).toBe(state === 'publishing' ? null : 'saved');
    }
  });

  it('only a publishing workspace ends in a publish event', () => {
    const endings = workspaceEvents.filter(
      (event) => event.startsWith('publish_') && event !== 'publish_requested',
    );
    for (const state of workspaceStates) {
      for (const event of endings) {
        expect(nextWorkspaceState(state, event) !== null).toBe(state === 'publishing');
      }
    }
  });
});

describe('publishEvent', () => {
  it.each<[Parameters<typeof publishEvent>[0], WorkspaceEvent]>([
    [{ status: 'published' }, 'publish_released'],
    [{ status: 'blocked', reason: 'contradiction' }, 'publish_found_conflict'],
    [{ status: 'blocked', reason: 'validation' }, 'publish_blocked'],
    [{ status: 'failed' }, 'publish_failed'],
  ])('maps %j to %s, and a publishing workspace accepts it', (result, event) => {
    expect(publishEvent(result)).toBe(event);
    expect(nextWorkspaceState('publishing', event)).not.toBeNull();
  });
});
