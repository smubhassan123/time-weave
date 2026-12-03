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
  signIn: '/author/sign-in',
} as const;

export const newEntityRoute = (entityType: string): string =>
  `${authorRoutes.entities}/new?type=${entityType}`;

export const entityRoute = (id: string): string => `${authorRoutes.entities}/${id}`;

export const newEventRoute = `${authorRoutes.events}/new`;

export const eventRoute = (id: string): string => `${authorRoutes.events}/${id}`;
