import { notFound } from 'next/navigation';

import { CompareChooser } from '@/client/components/compare-chooser';
import { toAppError } from '@/server/http';
import { getPinnedCompare } from '@/server/public/pinned-compare';
import { compareQuerySchema, releaseParamSchema } from '@/shared/model';

import styles from './page.module.css';

// A release is pinned by its number, but the pages read it from the database at request time.
export const dynamic = 'force-dynamic';

type Query = Record<string, string | string[] | undefined>;

/** "Compare with…" (M4, and the dialog of W3): who to weave in beside the lives of `?entities=`. */
export default async function ComparePage({
  params,
  searchParams,
}: {
  params: Promise<{ release: string }>;
  searchParams: Promise<Query>;
}) {
  const release = releaseParamSchema.safeParse((await params).release);
  // A repeated parameter is not a valid value of any of them, so it is a bad query.
  const request = compareQuerySchema.safeParse(await searchParams);
  if (!release.success || !request.success) {
    notFound();
  }
  let compare;
  try {
    compare = await getPinnedCompare(release.data, {
      entities: request.data.entities,
      eventId: request.data.event,
    });
  } catch (error) {
    if (toAppError(error).code === 'not_found') {
      notFound();
    }
    throw error;
  }
  return (
    <div className={styles.page}>
      <CompareChooser
        release={compare.release}
        inView={compare.inView}
        event={compare.event}
        fromEvent={compare.fromEvent}
        sharedMost={compare.sharedMost}
        zoom={request.data.zoom ?? null}
      />
    </div>
  );
}
