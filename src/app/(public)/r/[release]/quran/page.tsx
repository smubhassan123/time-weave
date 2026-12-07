import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ArchivedLink } from '@/client/components/archived-link';
import { LinkNotices } from '@/client/components/link-notices';
import { PageHead } from '@/client/components/page-head';
import { titled } from '@/client/components/page-title';
import { PassagePage } from '@/client/components/passage-page';
import { SurahList } from '@/client/components/surah-list';
import { getQuranPage } from '@/server/public/read-passages';
import { hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { Query } from '../link-address';
import { openLink } from '../open-link';

// A release is read from the database, which the build has none of; every answer is kept per
// release by the loader, so this only decides what to do with it.
export const dynamic = 'force-dynamic';

export const metadata = titled(strings.passages.quran.title);

/**
 * The surahs of the Qur’an with how many of their verses the release ties to events (M55). A
 * surah with some opens its page; the rest are listed without a link.
 */
export default async function QuranPage({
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
    address: (release) => ({ pathname: hrefs.quran(release), query }),
  });
  if (link.kind === 'archived') {
    return <ArchivedLink title={link.title} />;
  }
  const quran = await getQuranPage(link.release);
  if (quran === null) {
    notFound();
  }
  const text = strings.passages.quran;
  return (
    <>
      <LinkNotices notice={link.notice} />
      <PassagePage>
        <PageHead title={text.title} intro={text.intro} />
        <p>
          <Link href={hrefs.hadith(link.release)}>{text.hadithLink}</Link>
        </p>
        <SurahList release={link.release} surahs={quran.surahs} />
      </PassagePage>
    </>
  );
}
