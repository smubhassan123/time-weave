import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';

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
import { SourceList } from '@/client/components/source-list';
import { getLifePerson } from '@/server/public/read-person';
import { idSchema, releaseParamSchema } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './page.module.css';

// A release is read from the database, which the build has none of; every answer is kept per
// release by the loader, so this only decides what to do with it.
export const dynamic = 'force-dynamic';

const paramsSchema = z.object({ release: releaseParamSchema, id: idSchema });

/**
 * A person's page (W7 on the web, M9 on a phone, one responsive page): the name in every form,
 * the summary, life at a glance, chapters, who shared the most, the events without a date, and
 * the sources. Everything comes from the release in the path, and nothing from the reader.
 */
export default async function PersonPage({
  params,
}: {
  params: Promise<Record<string, string | string[] | undefined>>;
}) {
  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) {
    notFound();
  }
  const { release, id } = parsed.data;
  const person = await getLifePerson(release, id);
  if (person === null) {
    notFound();
  }
  const text = strings.person;
  return (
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
            summary={person.summary}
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
  );
}
