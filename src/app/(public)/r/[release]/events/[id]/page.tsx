import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';

import { ArchivedLink } from '@/client/components/archived-link';
import { LinkNotices } from '@/client/components/link-notices';
import { titled } from '@/client/components/page-title';
import { ReadingArticle } from '@/client/components/reading-article';
import { getEventDefaultPerspective, getEventReading } from '@/server/public/read-life';
import { EVERYONE, hrefs, idSchema, readAsSchema, releaseParamSchema } from '@/shared/model';

import type { Query } from '../../link-address';
import { openLink } from '../../open-link';

import styles from './page.module.css';

// A release is read from the database, which the build has none of; every answer is kept per
// release by the loaders, so this only decides what to do with it.
export const dynamic = 'force-dynamic';

const paramsSchema = z.object({ release: releaseParamSchema, id: idSchema });
/**
 * Whose part leads: an entity, or everyone. With no `as`, an event opens read as its one central
 * figure when it has one, and as everyone otherwise.
 */
const querySchema = z.object({ as: readAsSchema.optional().catch(undefined) });

type Params = Promise<Record<string, string | string[] | undefined>>;

const readOf = async (release: number, id: string, query: Query) => {
  const { as } = querySchema.parse(query);
  const defaultAs = await getEventDefaultPerspective(release, id);
  const reading = await getEventReading(
    release,
    id,
    as === undefined ? defaultAs : as === EVERYONE ? null : as,
    null,
  );
  return reading === null ? null : { release, reading, defaultAs };
};

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Params;
}): Promise<Metadata> {
  const parsed = paramsSchema.safeParse(await params);
  const found = parsed.success
    ? await readOf(parsed.data.release, parsed.data.id, await searchParams)
    : null;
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
  params: Promise<{ release: string; id: string }>;
  searchParams: Promise<Query>;
}) {
  const { release: releaseParam, id: ref } = await params;
  const query = await searchParams;
  const link = await openLink({
    release: releaseParam,
    query,
    refs: [{ type: 'event', ref }],
    address: (release, [id]) => ({ pathname: hrefs.event(release, id), query }),
  });
  if (link.kind === 'archived') {
    return <ArchivedLink title={link.title} />;
  }
  const {
    release,
    ids: [id],
    notice,
  } = link;
  const found = await readOf(release, id, query);
  if (found === null) {
    notFound();
  }
  return (
    <>
      <LinkNotices notice={notice} />
      <div className={styles.event}>
        <ReadingArticle
          reading={found.reading}
          place={{
            release: found.release,
            lifeId: null,
            order: 'time',
            defaultAs: found.defaultAs,
          }}
          eyebrow={null}
          turns={null}
        />
      </div>
    </>
  );
}
