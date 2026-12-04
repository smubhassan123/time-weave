import type { EntityType } from '@/shared/model';

import { entityTypeConventions } from './entity-types';
import { honorificKeySchema } from './honorifics';
import { imageryPolicyIssue, imageryPolicySchema } from './imagery';

/** One thing the conventions refuse about an entity version, and the field it is about. */
export interface EntityConventionIssue {
  readonly column: 'honorificKey' | 'imageryPolicy' | 'isOngoing';
  readonly message: string;
}

/** The fields of an entity version that the conventions rule on. */
export interface ConventionFields {
  readonly honorificKey: string | null;
  readonly imageryPolicy: string;
  readonly isOngoing: boolean;
}

/**
 * What the conventions refuse about an entity version of `entityType`, beyond its names: an
 * honorific key or imagery policy that is not one of the conventions', a figurative-images
 * policy on a prophet, and an ongoing life for a type that cannot be ongoing (plan 11). The
 * workspace service and the import both ask here, so the two never drift apart.
 */
export function entityConventionIssues(
  version: ConventionFields,
  entityType: EntityType,
): EntityConventionIssue[] {
  const issues: EntityConventionIssue[] = [];
  const honorific =
    version.honorificKey === null ? null : honorificKeySchema.safeParse(version.honorificKey);
  const policy = imageryPolicySchema.safeParse(version.imageryPolicy);
  if (honorific?.success === false) {
    issues.push({
      column: 'honorificKey',
      message: `honorific key "${String(version.honorificKey)}" is not one of the conventions' keys`,
    });
  }
  if (!policy.success) {
    issues.push({
      column: 'imageryPolicy',
      message: `imagery policy "${version.imageryPolicy}" is not one of the conventions' policies`,
    });
  } else if (honorific === null || honorific.success) {
    const issue = imageryPolicyIssue(honorific?.data ?? null, policy.data);
    if (issue !== null) {
      issues.push({ column: 'imageryPolicy', message: issue });
    }
  }
  if (version.isOngoing && !entityTypeConventions[entityType].canBeOngoing) {
    issues.push({ column: 'isOngoing', message: `a ${entityType} cannot be ongoing` });
  }
  return issues;
}
