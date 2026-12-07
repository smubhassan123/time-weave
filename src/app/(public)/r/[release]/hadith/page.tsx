import { notFound } from 'next/navigation';

import { ArchivedLink } from '@/client/components/archived-link';
import { HadithCollectionList } from '@/client/components/hadith-collection-list';
import { LinkNotices } from '@/client/components/link-notices';
import { PageHead } from '@/client/components/page-head';
import { titled } from '@/client/components/page-title';
import { PassagePage } from '@/client/components/passage-page';
import { getHadithIndexPage } from '@/server/public/read-passages';
import { hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { Query } from '../link-address';
import { openLink } from '../open-link';

// See the Qur’an page: read at request time, kept per release by the loader.
export const dynamic = 'force-dynamic';

const text = strings.passages.hadith;

export const metadata = titled(text.title);

/**
 * The hadith collections with how many of their hadith the release ties to events (FU-202). A
 * collection with no hadith in the release is not listed, since its page would be a 404.
 */
export default async function HadithIndexPage({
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
    refs: [],
    address: (release) => ({ pathname: hrefs.hadith(release), query }),
  });
  if (link.kind === 'archived') {
    return <ArchivedLink title={link.title} />;
  }
  const index = await getHadithIndexPage(link.release);
  if (index === null) {
    notFound();
  }
  return (
    <>
      <LinkNotices notice={link.notice} />
      <PassagePage>
        <PageHead title={text.title} intro={text.intro} />
        {index.collections.length === 0 ? (
          <p>{text.none}</p>
        ) : (
          <HadithCollectionList release={link.release} collections={index.collections} />
        )}
      </PassagePage>
    </>
  );
}
