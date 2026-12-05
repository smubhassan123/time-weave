import Link from 'next/link';

import { strings } from '@/shared/strings';

import { DisplaySettingsButton } from './display-settings-button';
import { publicRoutes } from './public-routes';
import styles from './site-footer.module.css';

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <p className={styles.disclaimer}>{strings.footer.disclaimer}</p>
      <div className={styles.links}>
        <Link href={publicRoutes.sourcesAndMethod}>{strings.footer.sourcesAndMethod}</Link>
        <Link href={publicRoutes.privacy}>{strings.footer.privacy}</Link>
        <DisplaySettingsButton>{strings.footer.displaySettings}</DisplaySettingsButton>
      </div>
    </footer>
  );
}
