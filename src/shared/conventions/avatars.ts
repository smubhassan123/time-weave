import type { EntityType } from '@/shared/model';

import { honorificKeySchema } from './honorifics';
import type { HonorificKey } from './honorifics';

/**
 * The kinds of avatar a life can have (M76): one for each honorific key, then one for each
 * entity type. An honorific names a kind of person more closely than the type does.
 */
export type AvatarKind = HonorificKey | EntityType;

/**
 * Which avatar a life gets. A known honorific decides first (an entity with a prophet's or a
 * companion's honorific is drawn by it whatever its type); without one, or with a key this module
 * does not know, the entity type decides. Display only: no release data depends on it.
 */
export function avatarKindOf(entityType: EntityType, honorificKey: string | null): AvatarKind {
  const honorific = honorificKeySchema.safeParse(honorificKey);
  return honorific.success ? honorific.data : entityType;
}
