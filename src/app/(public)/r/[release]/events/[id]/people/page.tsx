import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';

import { compositionText } from '@/client/components/composition-text';
import { DateLabel } from '@/client/components/date-label';
import { EventCast } from '@/client/components/event-cast';
import { titled } from '@/client/components/page-title';
import { getEventCast } from '@/server/public/read-life';
import { fillTemplate } from '@/shared/helpers';
import { hrefs, idSchema, releaseParamSchema } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './page.module.css';

// A release is read from the database, which the build has none of; every answer is kept per
// release by the loaders, so this only decides what to do with it.
export const dynamic = 'force-dynamic';

const paramsSchema = z.object({ release: releaseParamSchema, id: idSchema });
/** The life the reader came from, which is already in the weave. */
const querySchema = z.object({ life: idSchema.optional().catch(undefined) });

type Params = Promise<Record<string, string | string[] | undefined>>;

const castOf = async (params: Params, searchParams: Params) => {
  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) {
    return null;
  }
  const { life } = querySchema.parse(await searchParams);
  const cast = await getEventCast(parsed.data.release, parsed.data.id, life ?? null);
  return cast === null ? null : { ...parsed.data, cast };
};

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Params;
}): Promise<Metadata> {
  const found = await castOf(params, searchParams);
  return found === null ? {} : titled(found.cast.event.title, strings.people.title);
}

/**
 * Everyone in one event, with the part each played (W2b, M2b): search, filter by part, and pick
 * lives to weave in. `?life=` is the life the reader came from; it stays in the selection, and
 * "Read as" and the close button lead back to its reading page.
 */
export default async function EventPeoplePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Params;
}) {
  const found = await castOf(params, searchParams);
  if (found === null) {
    notFound();
  }
  const { release, id, cast } = found;
  const lifeId = cast.life?.id ?? null;
  const text = strings.people;
  return (
    <div className={styles.people}>
      <header className={styles.head}>
        <div className={styles.titles}>
          <span className={styles.eyebrow}>
            {cast.event.title}
            {cast.dates === null ? null : (
              <>
                {' · '}
                <DateLabel {...cast.dates} />
              </>
            )}
          </span>
          <h1 className={styles.title}>{text.title}</h1>
          <span className={styles.summary}>
            {fillTemplate(text.summary, { composition: compositionText(cast.composition) })}
          </span>
        </div>
        <Link
          href={lifeId === null ? hrefs.event(release, id) : hrefs.lifeReading(release, lifeId, id)}
          className={styles.close}
        >
          {text.close}
        </Link>
      </header>
      <EventCast
        place={{ release, lifeId, order: 'time' }}
        event={cast.event}
        mode="people"
        exclude={null}
        weaveWith={lifeId}
        life={cast.life}
        composition={cast.composition}
        initial={cast.participants}
      />
    </div>
  );
}
