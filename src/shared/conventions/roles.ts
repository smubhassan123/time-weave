import type { Role } from '@/shared/model';
import { roleSchema } from '@/shared/model';

/** A starter role: the three fields the migration seeds. */
export type StarterRole = Pick<Role, 'key' | 'label' | 'timingProperty'>;

/**
 * The 28 starter roles and the timing property each carries (plan 11.5). They are seeded into
 * the `roles` table by the M5 migration, in this order; a test keeps the two lists equal.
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
] as const satisfies readonly StarterRole[];

/**
 * A role the author adds (plan 11.5: "each new role must declare its property"). The model's
 * role without `isBuiltin`, which the database sets, and with the Arabic label optional.
 */
export const customRoleSchema = roleSchema.omit({ isBuiltin: true }).partial({ labelAr: true });
