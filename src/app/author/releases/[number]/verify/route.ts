import { z } from 'zod';

import { verifyAuthorRelease } from '@/server/author';
import { authorRoute } from '@/server/http';
import { publishedReleaseParamSchema } from '@/shared/model';

// It solves the whole release again, so give it as long as a publish.
export const maxDuration = 120;

/** The restore check: can this release be rebuilt exactly from what the database holds? */
export const GET = authorRoute(
  { params: z.strictObject({ number: publishedReleaseParamSchema }) },
  ({ author, params }) => verifyAuthorRelease(author.db, params.number),
);
