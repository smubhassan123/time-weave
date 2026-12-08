import { listPublishedReleases, publishAsAuthor } from '@/server/author';
import { authorRoute } from '@/server/http';
import { publishRequestSchema } from '@/shared/model';

// A publish builds and solves the whole release (limit: `maxRuntimeMs`, 60 s by default), so the
// platform must allow more than that. Next.js reads this as a literal, not a computed value.
export const maxDuration = 120;

/** Publishes the ready items; answers with how the publish ended, and its operation id. */
export const POST = authorRoute({ body: publishRequestSchema }, ({ author, body, timer }) =>
  publishAsAuthor(author.db, body, timer),
);

/** The release history with its notes, newest first. */
export const GET = authorRoute({}, ({ author }) => listPublishedReleases(author.db));
