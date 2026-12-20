'use client';

import { currentSettings } from '@/client/reader/current-settings';
import { strings } from '@/shared/strings';

import { ShareButton } from './share-button';
import { namesList } from './weave/share-summary';
import styles from './weave-v2-share.module.css';

/**
 * Weave v2's Share button (M85): the link says which lives are in the weave and the dates it
 * carries. It always follows the latest release unless the address pins one, so its dialog offers
 * no "Keep this exact edition", as reader v2's does (M80). On a phone the toolbar shows it as an
 * icon (M101): the share icon is drawn there only, and the word stays as its name.
 */
export function WeaveV2Share({ names }: { readonly names: readonly string[] }) {
  return (
    <ShareButton
      pinnable={false}
      summary={() => [namesList(names), strings.share.v2.dates[currentSettings().dates]]}
    >
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" className={styles.icon}>
        <path d="M9 11.5 V2.5 M5.5 6 L9 2.5 L12.5 6 M3.5 9 V15 H14.5 V9" />
      </svg>
      <span className={styles.label}>{strings.share.button}</span>
    </ShareButton>
  );
}
