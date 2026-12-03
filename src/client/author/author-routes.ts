import { assertNever } from '@/shared/helpers';
import type { WorkspaceTarget } from '@/shared/model';

/**
 * The author pages the shell links to. The API routes sit beside them (`/author/edits`,
 * `/author/check`, `/author/releases`, `/author/operations`), so no page can use those paths.
 * Reading paths, sources, and the release history arrive with their own milestones and 404 until
 * then. Change a path only in this file.
 */
export const authorRoutes = {
  overview: '/author',
  entities: '/author/entities',
  events: '/author/events',
  paths: '/author/paths',
  sources: '/author/sources',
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

/** Where an attention row leads: the editor of an entity or event, or the list that has no editor yet. */
export function targetRoute(target: WorkspaceTarget): string {
  switch (target.type) {
    case 'entity':
      return entityRoute(target.id);
    case 'event':
      return eventRoute(target.id);
    case 'reading_path':
      return authorRoutes.paths;
    case 'source':
      return authorRoutes.sources;
    default:
      return assertNever(target.type);
  }
}
