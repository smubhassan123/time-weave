import { z } from 'zod';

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
 * Image kinds that are always allowed, whatever the policy (plan 11.7). M46 enforces this at
 * attachments; this list is the one place that names them.
 */
export const ALWAYS_ALLOWED_IMAGE_KINDS = [
  'calligraphy',
  'map',
  'place',
  'manuscript',
  'object',
] as const;

export function allowsFigurativeImages(policy: ImageryPolicy): boolean {
  return policy === 'allowed';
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
