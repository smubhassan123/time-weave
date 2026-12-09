import { assertNever } from '@/shared/helpers';
import type { WorkspaceTarget } from '@/shared/model';

/**
 * The author pages the shell links to. The API routes sit beside them (`/author/edits`,
 * `/author/check`, `/author/bounds`, `/author/event-order`, `/author/path-timing`,
 * `/author/discard-preview`, `/author/releases`, `/author/operations`), so no page can use those paths. Change a path only in this file.
 */
export const authorRoutes = {
  overview: '/author',
  entities: '/author/entities',
  events: '/author/events',
  paths: '/author/paths',
  /** Featured comparisons: edited beside the reading paths, and listed with them. */
  featured: '/author/featured',
  sources: '/author/sources',
  passages: '/author/passages',
  releases: '/author/release-history',
  /** The publish panel of the overview. */
  publish: '/author#publish',
  signIn: '/author/sign-in',
} as const;

export const newEntityRoute = (entityType: string): string =>
  `${authorRoutes.entities}/new?type=${entityType}`;

export const entityRoute = (id: string): string => `${authorRoutes.entities}/${id}`;

export const newEventRoute = `${authorRoutes.events}/new`;

/** A new event that starts with this entity as a participant (`?with=<entity id>`). */
export const newEventWithRoute = (entityId: string): string =>
  `${newEventRoute}?with=${encodeURIComponent(entityId)}`;

export const eventRoute = (id: string): string => `${authorRoutes.events}/${id}`;

export const newPathRoute = `${authorRoutes.paths}/new`;

export const pathRoute = (id: string): string => `${authorRoutes.paths}/${id}`;

export const newFeaturedRoute = `${authorRoutes.featured}/new`;

export const featuredRoute = (id: string): string => `${authorRoutes.featured}/${id}`;

export const newPassageRoute = `${authorRoutes.passages}/new`;

export const passageRoute = (id: string): string => `${authorRoutes.passages}/${id}`;

export const newSourceRoute = `${authorRoutes.sources}/new`;

export const sourceRoute = (id: string): string => `${authorRoutes.sources}/${id}`;

/** Where an attention row leads: the editor of the item. */
export function targetRoute(target: WorkspaceTarget): string {
  switch (target.type) {
    case 'entity':
      return entityRoute(target.id);
    case 'event':
      return eventRoute(target.id);
    case 'reading_path':
      return pathRoute(target.id);
    case 'featured_comparison':
      return featuredRoute(target.id);
    case 'source':
      return sourceRoute(target.id);
    case 'passage':
      return passageRoute(target.id);
    default:
      return assertNever(target.type);
  }
}

/** The id of a rule's card on the page of the event or entity that shows it. */
export const ruleAnchor = (ruleId: string): string => `rule-${ruleId}`;

/** The id of a participant's row on the page of the event it took part in. */
export const participationAnchor = (participationId: string): string =>
  `participation-${participationId}`;
