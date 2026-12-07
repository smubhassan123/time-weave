import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';

import { ArchivedLink } from '@/client/components/archived-link';
import { LinkNotices } from '@/client/components/link-notices';
import { titled } from '@/client/components/page-title';
import { PassageList } from '@/client/components/passage-card';
import { PassageCrumbs, PassageHeading, PassagePage } from '@/client/components/passage-page';
import { getHadithPage } from '@/server/public/read-passages';
import { collectionParamSchema, hrefs, releaseParamSchema } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { Query } from '../../link-address';
import { openLink } from '../../open-link';

// See the Qur’an page: read at request time, kept per release by the loader.
export const dynamic = 'force-dynamic';

const paramsSchema = z.object({ release: releaseParamSchema, collection: collectionParamSchema });

type Params = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const parsed = paramsSchema.safeParse(await params);
  const found = parsed.success
    ? await getHadithPage(parsed.data.release, parsed.data.collection)
    : null;
  return found === null ? {} : titled(found.collection.nameEn);
}

/**
 * One hadith collection (M55): its hadith that are tied to events, by number, each with the
 * events it was said during and when, under a breadcrumb back to the list of collections.
 */
export default async function HadithCollectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ release: string; collection: string }>;
  searchParams: Promise<Query>;
}) {
  const { release: releaseParam, collection: collectionParam } = await params;
  const query = await searchParams;
  const key = collectionParamSchema.safeParse(collectionParam);
  if (!key.success) {
    notFound();
  }
  const link = await openLink({
    release: releaseParam,
    query,
    refs: [],
    address: (release) => ({ pathname: hrefs.hadithCollection(release, key.data), query }),
  });
  if (link.kind === 'archived') {
    return <ArchivedLink title={link.title} />;
  }
  const found = await getHadithPage(link.release, key.data);
  if (found === null) {
    notFound();
  }
  return (
    <>
      <LinkNotices notice={link.notice} />
      <PassagePage>
        <PassageCrumbs
          label={strings.passages.surah.breadcrumbLabel}
          above={[{ href: hrefs.hadith(link.release), text: strings.passages.kinds.hadith }]}
          current={found.collection.nameEn}
        />
        <PassageHeading
          eyebrow={strings.passages.hadith.eyebrow}
          title={found.collection.nameEn}
          arabic={found.collection.nameAr}
        />
        <PassageList release={link.release} passages={found.passages} />
      </PassagePage>
    </>
  );
}
