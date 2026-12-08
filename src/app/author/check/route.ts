import { checkAuthorWorkspace } from '@/server/author';
import { authorRoute } from '@/server/http';

/** The current consistency status, contradictions, and pending interpretations (plan 9.5). */
export const GET = authorRoute({}, ({ author, timer }) => checkAuthorWorkspace(author.db, timer));
