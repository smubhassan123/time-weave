import { LifeList } from '@/client/components/life-list';
import { PageHead } from '@/client/components/page-head';
import { titled } from '@/client/components/page-title';
import { getCurrentLives } from '@/server/public/current-lives';
import { strings } from '@/shared/strings';

import styles from './page.module.css';

// The live release changes when the author publishes, and nothing here may need a database
// when the app is built.
export const dynamic = 'force-dynamic';

export const metadata = titled(strings.lives.heading);

/**
 * Every life of the live release (the shell's "Lives"): a compact row for each, under the kinds of
 * life, with a box to filter them. A row opens the life's own page.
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
        <LifeList release={lives.release} tabs={lives.tabs} />
      )}
    </div>
  );
}
