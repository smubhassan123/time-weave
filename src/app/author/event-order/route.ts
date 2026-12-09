import { readAuthorEventOrder } from '@/server/author';
import { authorRoute } from '@/server/http';
import { eventOrderQuerySchema } from '@/shared/model';

/** How the rules order one event against the events near it, and the rules that decide each answer. */
export const GET = authorRoute({ query: eventOrderQuerySchema }, ({ author, query }) =>
  readAuthorEventOrder(author.db, query),
);
