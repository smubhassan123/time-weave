import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';

import { ArchivedLink } from '@/client/components/archived-link';
import { LinkNotices } from '@/client/components/link-notices';
import { titled } from '@/client/components/page-title';
import { PassageList } from '@/client/components/passage-card';
import { PassageCrumbs, PassageHeading, PassagePage } from '@/client/components/passage-page';
import { getSurahPage } from '@/server/public/read-passages';
import { fillTemplate, plural } from '@/shared/helpers';
import { hrefs, releaseParamSchema, surahParamSchema } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { Query } from '../../link-address';
import { openLink } from '../../open-link';

// See the page of the surahs: read at request time, kept per release by the loader.
export const dynamic = 'force-dynamic';

const paramsSchema = z.object({ release: releaseParamSchema, surah: surahParamSchema });

type Params = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const parsed = paramsSchema.safeParse(await params);
  const found = parsed.success ? await getSurahPage(parsed.data.release, parsed.data.surah) : null;
  return found === null ? {} : titled(found.surah.nameEn);
}

/**
 * One surah (M55): the verses of it that are tied to events, in ayah order, each with the
 * events it was revealed during and when, or the phase it is placed in.
 */
export default async function SurahPage({
  params,
  searchParams,
}: {
  params: Promise<{ release: string; surah: string }>;
  searchParams: Promise<Query>;
}) {
  const { release: releaseParam, surah: surahParam } = await params;
  const query = await searchParams;
  const surahNumber = surahParamSchema.safeParse(surahParam);
  if (!surahNumber.success) {
    notFound();
  }
  const link = await openLink({
    release: releaseParam,
    query,
    refs: [],
    address: (release) => ({ pathname: hrefs.surah(release, surahNumber.data), query }),
  });
  if (link.kind === 'archived') {
    return <ArchivedLink title={link.title} />;
  }
  const found = await getSurahPage(link.release, surahNumber.data);
  if (found === null) {
    notFound();
  }
  const { surah, passages } = found;
  const text = strings.passages;
  return (
    <>
      <LinkNotices notice={link.notice} />
      <PassagePage>
        <PassageCrumbs
          label={text.surah.breadcrumbLabel}
          above={[{ href: hrefs.quran(link.release), text: text.kinds.quran }]}
          current={surah.nameEn}
        />
        <PassageHeading
          eyebrow={fillTemplate(text.surah.eyebrow, {
            number: surah.number,
            place: text.quran.places[surah.revelation],
            ayahs: plural(surah.ayahCount, text.quran.ayahs),
          })}
          title={surah.nameEn}
          arabic={surah.nameAr}
        />
        {passages.length === 0 ? (
          <p>{text.surah.empty}</p>
        ) : (
          <PassageList release={link.release} passages={passages} />
        )}
      </PassagePage>
    </>
  );
}
