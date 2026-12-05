import { LinkList } from '@/client/components/link-list';
import { PageHead } from '@/client/components/page-head';
import { titled } from '@/client/components/page-title';
import { getCurrentHome } from '@/server/public/current-home';
import { plural } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import styles from './page.module.css';

// The live release changes when the author publishes, and nothing here may need a database
// when the app is built.
export const dynamic = 'force-dynamic';

export const metadata = titled(strings.weaves.title);

/**
 * The featured weaves of the live release (the shell's "Weaves"): the same list as the home
 * page's "Or open a weave", read from the same cached home data, with none left out.
 */
export default async function WeavesPage() {
  const home = await getCurrentHome();
  const text = strings.weaves;
  return (
    <div className={styles.weaves}>
      <PageHead title={text.heading} intro={text.intro} />
      {home === null || home.weaves.length === 0 ? (
        <p className={styles.empty}>{text.empty}</p>
      ) : (
        <LinkList
          heading={text.listHeading}
          items={home.weaves.map((weave) => ({
            id: weave.id,
            href: weave.href,
            title: weave.title,
            meta: plural(weave.count, strings.home.weaves[weave.kind]),
          }))}
        />
      )}
    </div>
  );
}
