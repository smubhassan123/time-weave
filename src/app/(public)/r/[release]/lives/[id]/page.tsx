import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';

import { ArchivedLink } from '@/client/components/archived-link';
import { LinkNotices } from '@/client/components/link-notices';
import { titled } from '@/client/components/page-title';
import { PersonGlance } from '@/client/components/person-glance';
import { PersonHero } from '@/client/components/person-hero';
import {
  PersonAlsoKnownAs,
  PersonChapters,
  PersonPaths,
  PersonSharedMost,
  PersonUndated,
} from '@/client/components/person-sections';
import { publicRoutes } from '@/client/components/public-routes';
import { SearchHighlight } from '@/client/components/search-highlight';
import { SourceList } from '@/client/components/source-list';
import { getLifePerson } from '@/server/public/read-person';
import { hrefs, idSchema, releaseParamSchema } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { Query } from '../../link-address';
import { openLink } from '../../open-link';

import styles from './page.module.css';

// A release is read from the database, which the build has none of; every answer is kept per
// release by the loader, so this only decides what to do with it.
export const dynamic = 'force-dynamic';

/** Used for the page title only: the page itself takes ids and slugs through `openLink`. */
const paramsSchema = z.object({ release: releaseParamSchema, id: idSchema });

/** The page is titled with the name of the life, and an address that is not an id has no title. */
export async function generateMetadata({
  params,
}: {
  params: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const parsed = paramsSchema.safeParse(await params);
  const person = parsed.success ? await getLifePerson(parsed.data.release, parsed.data.id) : null;
  return person === null ? {} : titled(person.name);
}

/**
 * A person's page (W7 on the web, M9 on a phone, one responsive page): the name in every form,
 * the summary, life at a glance, chapters, who shared the most, the events without a date, and
 * the sources. Everything comes from the release in the path, and nothing from the reader.
 */
export default async function PersonPage({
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
    refs: [{ type: 'entity', ref }],
    address: (release, [id]) => ({ pathname: hrefs.entity(release, id), query }),
  });
  if (link.kind === 'archived') {
    return <ArchivedLink title={link.title} />;
  }
  const {
    release,
    ids: [id],
    notice,
  } = link;
  const person = await getLifePerson(release, id);
  if (person === null) {
    notFound();
  }
  const text = strings.person;
  return (
    <>
      <LinkNotices notice={notice} />
      <SearchHighlight />
      <div className={styles.person}>
        <nav className={styles.crumbs} aria-label={text.breadcrumbLabel}>
          <Link href={publicRoutes.lives}>{text.breadcrumb}</Link>
          <span aria-hidden="true"> › </span>
          <span aria-current="page">{person.name}</span>
        </nav>
        <div className={styles.main}>
          <div className={styles.hero}>
            <PersonHero
              release={release}
              id={id}
              type={person.type}
              name={person.name}
              arabic={person.arabic}
              honorific={person.honorific}
              honorificKey={person.honorificKey}
              avatarKey={person.avatarKey}
              summary={person.summary}
              aboutHtml={person.aboutHtml}
              parts={person.parts}
              events={person.events}
            />
          </div>
          <div className={styles.chapters}>
            <PersonChapters release={release} lifeId={id} chapters={person.chapters} />
          </div>
          <div className={styles.shared}>
            <PersonSharedMost release={release} lifeId={id} others={person.sharedMost} />
          </div>
        </div>
        <aside className={styles.aside}>
          <div className={styles.glance}>
            <PersonGlance type={person.type} rows={person.glance} lived={person.lived} />
          </div>
          <div className={styles.undated}>
            <PersonUndated
              release={release}
              lifeId={id}
              total={person.undated.total}
              named={person.undated.named}
            />
          </div>
          <div className={styles.more}>
            <PersonAlsoKnownAs names={person.alsoKnownAs} />
            <PersonPaths release={release} paths={person.paths} />
            {person.sources.length === 0 ? null : (
              <section className={styles.sources} aria-labelledby="sources-heading">
                <h2 id="sources-heading" className={styles.sourcesHeading}>
                  {text.sources.heading}
                </h2>
                <SourceList sources={person.sources} />
              </section>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
