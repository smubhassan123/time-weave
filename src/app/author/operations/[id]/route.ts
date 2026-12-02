import { z } from 'zod';

import { getPublishOperation } from '@/server/author';
import { authorRoute } from '@/server/http';
import { idSchema } from '@/shared/model';

/** A publish's progress, or why it stopped (plan 9.5). */
export const GET = authorRoute({ params: z.strictObject({ id: idSchema }) }, ({ author, params }) =>
  getPublishOperation(author.db, params.id),
);
