import { HomeHero } from '@/client/components/home-hero';
import { LoadingArea } from '@/client/components/loading';

import styles from './page.module.css';

/** The home page while it waits for the live release: its headline, which does not depend on it. */
export default function Loading() {
  return (
    <div className={styles.home}>
      <HomeHero />
      <LoadingArea fill />
    </div>
  );
}
