import { ContinueReading } from '@/client/components/continue-reading';
import { HowItWorks } from '@/client/components/how-it-works';
import { LifeCard } from '@/client/components/life-card';
import { LifeTabs } from '@/client/components/life-tabs';
import { LinkList } from '@/client/components/link-list';
import { getCurrentHome } from '@/server/public/current-home';
import { fillTemplate } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './page.module.css';

// The live release changes when the author publishes, and nothing here may need a database
// when the app is built.
export const dynamic = 'force-dynamic';

const countLabel = (count: number, words: { one: string; other: string }) =>
  fillTemplate(count === 1 ? words.one : words.other, { count });

/**
 * The home page (W1, M1). Everything on it comes from the live release and is the same for every
 * reader; "Continue reading" fills in later, in the browser, from the reader's own cookie.
 */
export default async function HomePage() {
  const home = await getCurrentHome();
  const { home: text } = strings;
  return (
    <div className={styles.home}>
      <section className={styles.hero}>
        <span className={styles.eyebrow}>{text.eyebrow}</span>
        <h1 className={styles.heading}>
          {text.headingLead} <span className={styles.emphasis}>{text.headingEmphasis}</span>
        </h1>
        <p className={styles.intro}>{text.intro}</p>
      </section>

      {home === null ? null : (
        <div className={styles.continue}>
          <ContinueReading index={home.index} release={home.release} />
        </div>
      )}

      {home === null || home.tabs.length === 0 ? null : (
        <div className={styles.start}>
          <LifeTabs
            tabs={home.tabs.map((tab) => ({
              id: tab.type,
              label: text.start.tabs[tab.type],
              panel: tab.lives.map((life, index) => (
                <LifeCard
                  key={life.id}
                  {...life}
                  href={hrefs.lifeReading(home.release, life.id)}
                  feature={index === 0}
                />
              )),
            }))}
          />
        </div>
      )}

      <div className={styles.how}>
        <HowItWorks />
      </div>

      {home === null || (home.weaves.length === 0 && home.paths.length === 0) ? null : (
        <div className={styles.lists}>
          {home.weaves.length === 0 ? null : (
            <LinkList
              heading={text.weaves.heading}
              items={home.weaves.map((weave) => ({
                id: weave.id,
                href: weave.href,
                title: weave.title,
                meta: countLabel(weave.count, text.weaves[weave.kind]),
              }))}
            />
          )}
          {home.paths.length === 0 ? null : (
            <LinkList
              heading={text.paths.heading}
              items={home.paths.map((path) => ({
                id: path.id,
                href: path.href,
                title: path.title,
                meta: countLabel(path.events, text.paths.events),
              }))}
            />
          )}
        </div>
      )}
    </div>
  );
}
