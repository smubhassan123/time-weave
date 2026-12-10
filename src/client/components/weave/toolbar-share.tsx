import type { ReactNode } from 'react';

import styles from './toolbar-share.module.css';

/** Where a weave's toolbar puts its Share button, drawn the same on the weave and on weave v2. */
export function ToolbarShare({ children }: { readonly children: ReactNode }) {
  return <div className={styles.share}>{children}</div>;
}
