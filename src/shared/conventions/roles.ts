import type { Role } from '@/shared/model';
import { roleSchema } from '@/shared/model';

/** A starter role: the three fields the migration seeds. */
export type StarterRole = Pick<Role, 'key' | 'label' | 'timingProperty'>;

/**
 * The 29 starter roles and the timing property each carries (plan 11.5). They are seeded into
 * the `roles` table by the M5 migration (and `central-figure` by M51's), in this order; a test
 * keeps the two lists equal.
 */
export const starterRoles = [
  { key: 'leader', label: 'Leader', timingProperty: 'exists_during' },
  { key: 'commander', label: 'Commander', timingProperty: 'exists_during' },
  { key: 'combatant', label: 'Combatant', timingProperty: 'exists_during' },
  { key: 'participant', label: 'Participant', timingProperty: 'exists_during' },
  { key: 'companion', label: 'Companion', timingProperty: 'exists_during' },
  { key: 'witness', label: 'Witness', timingProperty: 'exists_during' },
  { key: 'emigrant', label: 'Emigrant', timingProperty: 'exists_during' },
  { key: 'host', label: 'Host', timingProperty: 'exists_during' },
  { key: 'stayed-behind', label: 'Stayed behind', timingProperty: 'exists_during' },
  { key: 'negotiator', label: 'Negotiator', timingProperty: 'exists_during' },
  { key: 'signatory', label: 'Signatory', timingProperty: 'exists_during' },
  { key: 'caliph', label: 'Caliph', timingProperty: 'exists_during' },
  { key: 'governor', label: 'Governor', timingProperty: 'exists_during' },
  { key: 'commander-of-a-front', label: 'Commander of a front', timingProperty: 'exists_during' },
  { key: 'polity', label: 'Polity', timingProperty: 'exists_during' },
  { key: 'victor', label: 'Victor', timingProperty: 'exists_during' },
  { key: 'defeated', label: 'Defeated', timingProperty: 'exists_during' },
  { key: 'subject', label: 'Subject', timingProperty: 'exists_during' },
  { key: 'resident', label: 'Resident', timingProperty: 'exists_during' },
  { key: 'martyred', label: 'Martyred', timingProperty: 'ends_in_event' },
  { key: 'killed', label: 'Killed', timingProperty: 'ends_in_event' },
  { key: 'died', label: 'Died', timingProperty: 'ends_in_event' },
  { key: 'fell', label: 'Fell', timingProperty: 'ends_in_event' },
  { key: 'born', label: 'Born', timingProperty: 'begins_in_event' },
  { key: 'founded', label: 'Founded', timingProperty: 'begins_in_event' },
  { key: 'buried', label: 'Buried', timingProperty: 'after_end' },
  { key: 'commemorated', label: 'Commemorated', timingProperty: 'after_end' },
  { key: 'mentioned', label: 'Mentioned', timingProperty: 'none' },
  { key: 'central-figure', label: 'Central figure', timingProperty: 'exists_during' },
] as const satisfies readonly StarterRole[];

/** The role of the person an event is mainly or only about (M51). */
export const CENTRAL_FIGURE_ROLE = 'central-figure';

/**
 * The person an event opens read as when the reader chose no one (plan 2.9): the one who is its
 * central figure. An event with no central figure, or with two, has no default and opens read
 * as everyone. The same person may hold other roles as well; each part is checked on its own.
 */
export function centralFigureOf(
  parts: readonly { readonly entityId: string; readonly roleKey: string }[],
): string | null {
  const central = new Set(
    parts.filter((part) => part.roleKey === CENTRAL_FIGURE_ROLE).map((part) => part.entityId),
  );
  const [only] = central;
  return central.size === 1 && only !== undefined ? only : null;
}

/**
 * A role the author adds (plan 11.5: "each new role must declare its property"). The model's
 * role without `isBuiltin`, which the database sets, and with the Arabic label optional.
 */
export const customRoleSchema = roleSchema.omit({ isBuiltin: true }).partial({ labelAr: true });
