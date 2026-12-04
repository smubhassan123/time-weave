import { readAuthorPathTiming } from '@/server/author';
import { authorRoute } from '@/server/http';

/** What the rules solve each event of the next release to, for the path editor's dates and order notes. */
export const GET = authorRoute({}, ({ author }) => readAuthorPathTiming(author.db));
