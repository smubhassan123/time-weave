import { LoadingArea } from '@/client/components/loading';
import { PageHead } from '@/client/components/page-head';
import { strings } from '@/shared/strings';

import styles from './page.module.css';

/** The page while it waits for the live release: its heading, which does not depend on it. */
export default function Loading() {
  const text = strings.weaves;
  return (
    <div className={styles.weaves}>
      <PageHead title={text.heading} intro={text.intro} />
      <LoadingArea fill />
    </div>
  );
}
