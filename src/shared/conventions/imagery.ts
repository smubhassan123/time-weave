import { z } from 'zod';

import type { ImageClassification } from '@/shared/model';

import type { HonorificKey } from './honorifics';
import { honorifics } from './honorifics';

/**
 * The imagery policy keys stored in `entity_versions.imagery_policy` (plan 11.7), as the two
 * choices of the person editor (W14). Prophets can never be `allowed`: see `imageryPolicyIssue`.
 */
export const imageryPolicies = {
  /** Figurative images are off. This is the database default. */
  default: { label: 'Not allowed (default)' },
  /** The author deliberately enabled figurative images for this entity. */
  allowed: { label: 'Allowed' },
} as const;

export type ImageryPolicy = keyof typeof imageryPolicies;

export const imageryPolicySchema = z.enum(
  Object.keys(imageryPolicies) as [ImageryPolicy, ...ImageryPolicy[]],
);

/**
 * Image kinds that are always allowed, whatever the policy (plan 11.7). The publish check
 * enforces the policy; this list is the one place that names them.
 */
export const ALWAYS_ALLOWED_IMAGE_KINDS = [
  'calligraphy',
  'map',
  'place',
  'manuscript',
  'object',
] as const;

/** The one classification of a figurative image: everything else is always allowed. */
export const FIGURATIVE_IMAGE_KIND = 'photograph_of_person' satisfies ImageClassification;

export function allowsFigurativeImages(policy: ImageryPolicy): boolean {
  return policy === 'allowed';
}

/** True for an image of a person, which only an entity that allows figurative images may have. */
export function isFigurativeImage(classification: string | null | undefined): boolean {
  return classification === FIGURATIVE_IMAGE_KIND;
}

/**
 * Whether an entity, as stored, allows figurative images: its policy says so and it is not a
 * prophet, whatever the policy says (plan 11.7). A stored policy or honorific the conventions
 * do not name does not allow them.
 */
export function entityAllowsFigurativeImages(entity: {
  readonly honorificKey: string | null;
  readonly imageryPolicy: string;
}): boolean {
  const { honorificKey } = entity;
  if (honorificKey !== null && Object.hasOwn(honorifics, honorificKey)) {
    if (honorifics[honorificKey as HonorificKey].isProphet) {
      return false;
    }
  }
  const policy = imageryPolicySchema.safeParse(entity.imageryPolicy);
  return policy.success && allowsFigurativeImages(policy.data);
}

/** The reason an entity's honorific and imagery policy cannot go together, or null if they can. */
export function imageryPolicyIssue(
  honorificKey: HonorificKey | null,
  policy: ImageryPolicy,
): string | null {
  if (honorificKey !== null && honorifics[honorificKey].isProphet && policy === 'allowed') {
    return 'Figurative images of a prophet can never be allowed';
  }
  return null;
}
