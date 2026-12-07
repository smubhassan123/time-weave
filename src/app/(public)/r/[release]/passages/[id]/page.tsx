import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';

import { ArchivedLink } from '@/client/components/archived-link';
import { LinkNotices } from '@/client/components/link-notices';
import { titled } from '@/client/components/page-title';
import {
  PassageArabic,
  PassageTransliteration,
  PassageTranslation,
} from '@/client/components/passage-card';
import {
  PassageCrumbs,
  PassageHeading,
  PassagePage,
  PassageSection,
} from '@/client/components/passage-page';
import { PassageWhen } from '@/client/components/passage-when';
import { RichText } from '@/client/components/rich-text';
import { SearchHighlight } from '@/client/components/search-highlight';
import { SourceList } from '@/client/components/source-list';
import { getPassagePage } from '@/server/public/read-passages';
import { fillTemplate } from '@/shared/helpers';
import { hrefs, idSchema, releaseParamSchema, surahOf } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { Query } from '../../link-address';
import { openLink } from '../../open-link';

// See the Qur’an page: read at request time, kept per release by the loader.
export const dynamic = 'force-dynamic';

/** Used for the page title only: the page itself takes ids and slugs through `openLink`. */
const paramsSchema = z.object({ release: releaseParamSchema, id: idSchema });

type Params = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const parsed = paramsSchema.safeParse(await params);
  const found = parsed.success ? await getPassagePage(parsed.data.release, parsed.data.id) : null;
  return found === null ? {} : titled(found.passage.referenceText);
}

/**
 * One verse or hadith (M55): its Arabic, transliteration and meaning, where it is from, the
 * author's note, and the events it is tied to in time order, each with its date or the words
 * that it has none. It leads back to its surah or collection and on to each event.
 */
export default async function PassagePageRoute({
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
    refs: [{ type: 'passage', ref }],
    address: (release, [id]) => ({ pathname: hrefs.passage(release, id), query }),
  });
  if (link.kind === 'archived') {
    return <ArchivedLink title={link.title} />;
  }
  const {
    release,
    ids: [id],
    notice,
  } = link;
  const found = await getPassagePage(release, id);
  if (found === null) {
    notFound();
  }
  const { passage, collection } = found;
  const text = strings.passages;
  const { reference } = passage;
  const surah = reference.kind === 'quran' ? surahOf(reference.surah) : undefined;
  // The page a reader goes back to: the surah or the collection this passage is from.
  const parent =
    surah === undefined
      ? collection === null
        ? null
        : { href: hrefs.hadithCollection(release, collection.key), name: collection.nameEn }
      : { href: hrefs.surah(release, surah.number), name: surah.readingName };
  const sources = [...(passage.source === null ? [] : [passage.source]), ...passage.noteSources];
  return (
    <>
      <LinkNotices notice={notice} />
      <SearchHighlight />
      <PassagePage>
        <PassageCrumbs
          label={text.surah.breadcrumbLabel}
          above={[
            reference.kind === 'quran'
              ? { href: hrefs.quran(release), text: text.kinds.quran }
              : { href: hrefs.hadith(release), text: text.kinds.hadith },
            ...(parent === null ? [] : [{ href: parent.href, text: parent.name }]),
          ]}
          current={passage.referenceText}
        />
        <PassageHeading
          eyebrow={fillTemplate(text.one.eyebrow, {
            kind: text.kinds[passage.kind],
            reference: passage.referenceText,
          })}
          title={passage.referenceText}
          arabic={null}
        />
        <PassageArabic>{passage.arabic}</PassageArabic>
        {passage.transliteration === null ? null : (
          <PassageSection heading={text.one.transliteration}>
            <PassageTransliteration>{passage.transliteration}</PassageTransliteration>
          </PassageSection>
        )}
        <PassageSection heading={text.one.meaning}>
          <PassageTranslation>{passage.translation}</PassageTranslation>
        </PassageSection>
        <PassageSection heading={text.one.events}>
          <PassageWhen release={release} passage={passage} showNotes />
        </PassageSection>
        {passage.noteHtml === null ? null : (
          <PassageSection heading={text.one.note}>
            <RichText html={passage.noteHtml} />
          </PassageSection>
        )}
        {sources.length === 0 ? null : (
          <PassageSection heading={text.one.sources}>
            <SourceList sources={sources} />
          </PassageSection>
        )}
      </PassagePage>
    </>
  );
}
