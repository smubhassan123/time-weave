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
 * does not know, the entity type decides.
 */
export function avatarKindOf(entityType: EntityType, honorificKey: string | null): AvatarKind {
  const honorific = honorificKeySchema.safeParse(honorificKey);
  return honorific.success ? honorific.data : entityType;
}

/**
 * The avatars each kind can have (M82), the kind's default first. The keys are what an entity
 * version stores (`avatar_key`), so they are short and never change meaning; a key belongs to one
 * kind only. `LifeGlyph` draws each, the editor's picker lists them and the readiness check
 * reads them, all from this table.
 *
 * - the-prophet `khatam-gilt` and prophet `khatam-silver`: the eight-point star, one choice each.
 * - companion: `star` (four-point star on the life's pigment), then the star on a group's plate:
 *   `star-caliph`, `star-ten` (the rest of the Ten), `star-family`, `star-badr`.
 * - companion-female: `rosette` (on the life's pigment), `rosette-family`, `rosette-mothers`.
 * - person: `line` (a line with a point), `point`, `ring`, `arc` (the Avatars board's B, C, E).
 * - polity `arch` and group `circles`: one choice each.
 */
const AVATAR_CHOICES = {
  'the-prophet': ['khatam-gilt'],
  prophet: ['khatam-silver'],
  companion: ['star', 'star-caliph', 'star-ten', 'star-family', 'star-badr'],
  'companion-female': ['rosette', 'rosette-family', 'rosette-mothers'],
  person: ['line', 'point', 'ring', 'arc'],
  polity: ['arch'],
  group: ['circles'],
} as const satisfies Record<AvatarKind, readonly string[]>;

/** The key of any avatar. */
export type AvatarKey = (typeof AVATAR_CHOICES)[AvatarKind][number];

/** The avatars a kind can have, its default first. A kind with one choice has no choice to make. */
export function avatarChoicesOf(kind: AvatarKind): readonly [AvatarKey, ...AvatarKey[]] {
  return AVATAR_CHOICES[kind];
}

/**
 * The avatar a life is drawn with: the stored key when it is one of its kind's choices, else the
 * kind's default (no key, an unknown key, or a key of another kind).
 */
export function avatarOf(
  entityType: EntityType,
  honorificKey: string | null,
  avatarKey: string | null,
): AvatarKey {
  const choices = avatarChoicesOf(avatarKindOf(entityType, honorificKey));
  return choices.find((choice) => choice === avatarKey) ?? choices[0];
}
