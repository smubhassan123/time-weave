import { LifeCard } from '@/client/components/life-card';
import { LifeTabs } from '@/client/components/life-tabs';
import { PageHead } from '@/client/components/page-head';
import { titled } from '@/client/components/page-title';
import { getCurrentLives } from '@/server/public/current-lives';
import { hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './page.module.css';

// The live release changes when the author publishes, and nothing here may need a database
// when the app is built.
export const dynamic = 'force-dynamic';

export const metadata = titled(strings.lives.heading);

/**
 * Every life of the live release (the shell's "Lives"): the same cards as the home page's
 * "Start with a life", with none left out. A card opens the life's own page.
 */
export default async function LivesPage() {
  const lives = await getCurrentLives();
  const text = strings.lives;
  return (
    <div className={styles.lives}>
      <PageHead title={text.heading} intro={text.intro} />
      {lives === null || lives.tabs.length === 0 ? (
        <p className={styles.empty}>{text.empty}</p>
      ) : (
        <LifeTabs
          heading={text.listHeading}
          showAllLink={false}
          tabs={lives.tabs.map((tab) => ({
            id: tab.type,
            label: strings.home.start.tabs[tab.type],
            panel: tab.lives.map((life) => (
              <LifeCard key={life.id} {...life} href={hrefs.entity(lives.release, life.id)} />
            )),
          }))}
        />
      )}
    </div>
  );
}
