import { ReleaseList } from '@/client/author/release-list';
import { requireAuthorPage } from '@/server/auth';
import { listPublishedReleases } from '@/server/author';
import { strings } from '@/shared/strings';

import styles from '../workspace-pages.module.css';

const text = strings.author.workspace.history;

/** Every published release, newest first, with its notes. */
export default async function ReleaseHistoryPage() {
  const { db } = await requireAuthorPage();
  const { releases } = await listPublishedReleases(db);
  return (
    <main className={styles.main}>
      <h1 className={styles.title}>{text.heading}</h1>
      <ReleaseList releases={releases} />
    </main>
  );
}
