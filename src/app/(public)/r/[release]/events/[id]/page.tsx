import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';

import { titled } from '@/client/components/page-title';
import { ReadingArticle } from '@/client/components/reading-article';
import { getEventReading } from '@/server/public/read-life';
import { EVERYONE, idSchema, readAsSchema, releaseParamSchema } from '@/shared/model';

import styles from './page.module.css';

// A release is read from the database, which the build has none of; every answer is kept per
// release by the loaders, so this only decides what to do with it.
export const dynamic = 'force-dynamic';

const paramsSchema = z.object({ release: releaseParamSchema, id: idSchema });
/** Whose part leads: an entity, or everyone (the default of an event on its own). */
const querySchema = z.object({ as: readAsSchema.optional().catch(undefined) });

type Params = Promise<Record<string, string | string[] | undefined>>;

const readOf = async (params: Params, searchParams: Params) => {
  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) {
    return null;
  }
  const { as } = querySchema.parse(await searchParams);
  const reading = await getEventReading(
    parsed.data.release,
    parsed.data.id,
    as === undefined || as === EVERYONE ? null : as,
    null,
  );
  return reading === null ? null : { release: parsed.data.release, reading };
};

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Params;
}): Promise<Metadata> {
  const found = await readOf(params, searchParams);
  return found === null ? {} : titled(found.reading.event.title);
}

/**
 * One event on its own (W8, M10), read as everyone or, with `?as=`, as one of its participants:
 * the page a sub-event, a chapter link, or "Read as" opens when no life is being read.
 */
export default async function EventPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Params;
}) {
  const found = await readOf(params, searchParams);
  if (found === null) {
    notFound();
  }
  return (
    <div className={styles.event}>
      <ReadingArticle
        reading={found.reading}
        place={{ release: found.release, lifeId: null, order: 'time' }}
        eyebrow={null}
        turns={null}
      />
    </div>
  );
}
