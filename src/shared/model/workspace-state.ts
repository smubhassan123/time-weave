import { assertNever } from '@/shared/helpers';

/**
 * The workspace states of plan 7.6: what the author sees about the state of their work, as one
 * pure state machine that the workspace screen (M29) uses. The server records the same endings
 * in the operation of each publish request.
 */

export const workspaceStates = [
  /** Saved, and not yet checked. */
  'saved',
  /** The engine check passed: the timing is consistent. */
  'consistent',
  /** The rules cannot all hold. The author can still edit; nothing can be published. */
  'contradiction',
  'publishing',
  'released',
  /** A crash or a limit, not a finding about the author's data. */
  'failed',
] as const;

export type WorkspaceState = (typeof workspaceStates)[number];

export const workspaceEvents = [
  'edited',
  'check_passed',
  'check_found_conflict',
  'publish_requested',
  'publish_released',
  /** The full check of a publish found a contradiction (plan 7.6: back to Contradiction). */
  'publish_found_conflict',
  /**
   * The publish was stopped by validation (a draft or archived item, a missing reference,
   * and so on). The timing is consistent, so the workspace returns to `consistent`; the
   * problems are listed in the operation's report. Plan 7.6 does not draw this case.
   */
  'publish_blocked',
  'publish_failed',
  'retry',
] as const;

export type WorkspaceEvent = (typeof workspaceEvents)[number];

/** Every edge of the diagram, and `edited` from each state but `publishing`: the author can always edit. */
const TRANSITIONS: Record<WorkspaceState, Partial<Record<WorkspaceEvent, WorkspaceState>>> = {
  saved: { edited: 'saved', check_passed: 'consistent', check_found_conflict: 'contradiction' },
  consistent: { edited: 'saved', publish_requested: 'publishing' },
  contradiction: { edited: 'saved' },
  publishing: {
    publish_released: 'released',
    publish_found_conflict: 'contradiction',
    publish_blocked: 'consistent',
    publish_failed: 'failed',
  },
  released: { edited: 'saved' },
  failed: { edited: 'saved', retry: 'publishing' },
};

/** The next state, or `null` for a transition the diagram does not allow. */
export function nextWorkspaceState(
  state: WorkspaceState,
  event: WorkspaceEvent,
): WorkspaceState | null {
  return TRANSITIONS[state][event] ?? null;
}

/** How a publish request ended, as much of `PublishOutcome` (src/server/release) as the state needs. */
export type PublishResult =
  | { readonly status: 'published' }
  | { readonly status: 'blocked'; readonly reason: 'validation' | 'contradiction' }
  | { readonly status: 'failed' };

/** The event that ends `publishing` for a publish outcome. */
export function publishEvent(result: PublishResult): WorkspaceEvent {
  switch (result.status) {
    case 'published':
      return 'publish_released';
    case 'blocked':
      return result.reason === 'contradiction' ? 'publish_found_conflict' : 'publish_blocked';
    case 'failed':
      return 'publish_failed';
    default:
      return assertNever(result);
  }
}
