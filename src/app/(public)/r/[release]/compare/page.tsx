import { notFound } from 'next/navigation';

import { ArchivedLink } from '@/client/components/archived-link';
import { CompareChooser } from '@/client/components/compare-chooser';
import { LinkNotices } from '@/client/components/link-notices';
import { toAppError } from '@/server/http';
import { getReleaseLives } from '@/server/public/current-lives';
import { knownLifeIds, listedLives } from '@/server/public/lives';
import { getPinnedCompare } from '@/server/public/pinned-compare';
import { compareQuerySchema, hrefs } from '@/shared/model';

import { entityRefs } from '../link-address';
import type { Query } from '../link-address';
import { openLink } from '../open-link';

import styles from './page.module.css';

// A release is pinned by its number, but the pages read it from the database at request time.
export const dynamic = 'force-dynamic';

/**
 * "Compare with…" (M4, and the dialog of W3): who to weave in beside the lives of `?entities=`,
 * with the lives of `?with=` already picked.
 */
export default async function ComparePage({
  params,
  searchParams,
}: {
  params: Promise<{ release: string }>;
  searchParams: Promise<Query>;
}) {
  const query = await searchParams;
  const link = await openLink({
    release: (await params).release,
    query,
    refs: entityRefs(query),
    address: (release, ids) => ({
      pathname: hrefs.comparePath(release),
      query: { ...query, entities: ids.join(',') },
    }),
  });
  if (link.kind === 'archived') {
    return <ArchivedLink title={link.title} />;
  }
  // A repeated parameter is not a valid value of any of them, so it is a bad query.
  const request = compareQuerySchema.safeParse(query);
  if (!request.success) {
    notFound();
  }
  let compare;
  let lives;
  try {
    [compare, lives] = await Promise.all([
      getPinnedCompare(link.release, {
        entities: request.data.entities,
        eventId: request.data.event,
      }),
      getReleaseLives(link.release),
    ]);
  } catch (error) {
    if (toAppError(error).code === 'not_found') {
      notFound();
    }
    throw error;
  }
  const listed = listedLives(lives);
  return (
    <div className={styles.page}>
      <LinkNotices notice={link.notice} />
      <CompareChooser
        release={compare.release}
        lives={listed}
        picked={knownLifeIds(listed, request.data.with ?? [], request.data.entities)}
        inView={compare.inView}
        event={compare.event}
        fromEvent={compare.fromEvent}
        sharedMost={compare.sharedMost}
        zoom={request.data.zoom ?? null}
      />
    </div>
  );
}
