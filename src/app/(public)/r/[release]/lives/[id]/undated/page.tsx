import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ArchivedLink } from '@/client/components/archived-link';
import { EntityName } from '@/client/components/entity-name';
import { Honorific } from '@/client/components/honorific';
import { LinkNotices } from '@/client/components/link-notices';
import { PageBar } from '@/client/components/page-bar';
import { UndatedOrder } from '@/client/components/undated-order';
import { getLifeUndated } from '@/server/public/read-person';
import { hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { Query } from '../../../link-address';
import { openLink } from '../../../open-link';

import styles from './page.module.css';

// See the person page: read at request time, kept per release by the loader.
export const dynamic = 'force-dynamic';

/**
 * The events of a life that have no date, as the order they are known by (W9 on the web, M11 on
 * a phone). It is a page of its own, drawn like a sheet over the person's page, and Close goes
 * back to the person. It never shows a date for an undated event.
 */
export default async function UndatedPage({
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
    address: (release, [id]) => ({ pathname: hrefs.undated(release, id), query }),
  });
  if (link.kind === 'archived') {
    return <ArchivedLink title={link.title} />;
  }
  const {
    release,
    ids: [id],
    notice,
  } = link;
  const undated = await getLifeUndated(release, id);
  if (undated === null) {
    notFound();
  }
  const text = strings.undated;
  const { life } = undated;
  const back = hrefs.entity(release, id);
  return (
    <>
      <LinkNotices notice={notice} />
      <PageBar href={back} backLabel={text.backLabel} title={text.eyebrow} />
      <section className={styles.sheet} aria-labelledby="undated-heading">
        <header className={styles.head}>
          <div className={styles.titles}>
            <span className={styles.eyebrow}>
              <EntityName
                transliteration={life.name}
                {...(life.arabic === undefined ? {} : { arabic: life.arabic })}
              />
              {life.honorific === undefined ? null : (
                <>
                  {' '}
                  <Honorific forms={life.honorific} />
                </>
              )}{' '}
              · {text.eyebrow}
            </span>
            <h1 id="undated-heading" className={styles.heading}>
              {text.heading}
            </h1>
            <p className={styles.intro}>{text.intro}</p>
          </div>
          <Link href={back} className={styles.close} aria-label={text.closeLabel}>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2 2 L10 10 M10 2 L2 10" className={styles.cross} />
            </svg>
            <span className={styles.closeText}>{text.close}</span>
          </Link>
        </header>
        <div className={styles.body}>
          {undated.total === 0 ? (
            <p className={styles.empty}>{text.empty}</p>
          ) : (
            <UndatedOrder
              release={release}
              lifeId={id}
              branches={undated.branches}
              alone={undated.alone}
            />
          )}
          <p className={styles.note}>{text.weaveNote}</p>
        </div>
      </section>
    </>
  );
}
