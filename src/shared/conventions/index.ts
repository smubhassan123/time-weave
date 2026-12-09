export { avatarChoicesOf, avatarKindOf, avatarOf } from './avatars';
export type { AvatarKey, AvatarKind } from './avatars';
export { entityConventionIssues, entityConventionWarnings } from './entity-checks';
export type { ConventionFields, EntityConventionIssue } from './entity-checks';
export { defaultDisplayCalendars, displayDefaults } from './display';
export { entityTypeConventions } from './entity-types';
export type { EntityTypeConvention, LifespanName } from './entity-types';
export { starterEras } from './eras';
export type { StarterEra } from './eras';
export { containsHonorific, honorificForms, honorificKeySchema, honorifics } from './honorifics';
export type { Honorific, HonorificForm, HonorificKey } from './honorifics';
export {
  ALWAYS_ALLOWED_IMAGE_KINDS,
  FIGURATIVE_IMAGE_KIND,
  allowsFigurativeImages,
  entityAllowsFigurativeImages,
  imageryPolicies,
  isFigurativeImage,
  imageryPolicyIssue,
  imageryPolicySchema,
} from './imagery';
export type { ImageryPolicy } from './imagery';
export {
  containsArabicScript,
  entityNamesV1Schema,
  mentionNames,
  nameIssues,
  nameTexts,
  personNameParts,
} from './names';
export type { EntityNamesV1, PersonNamePart } from './names';
export { pageLookOf, pageLookSchema, pageLooks } from './page-looks';
export type { PageLook } from './page-looks';
export { CENTRAL_FIGURE_ROLE, centralFigureOf, customRoleSchema, starterRoles } from './roles';
export type { StarterRole } from './roles';
export { CONVENTIONS_VERSION } from './version';
