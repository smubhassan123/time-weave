import type { ReactNode } from 'react';

import styles from './arabic-text.module.css';

/** Every Arabic string goes through here: bidi-isolated (plan §10.9) and set in Amiri. */
export function ArabicText({ children }: { children: ReactNode }) {
  return (
    <bdi lang="ar" dir="rtl" className={styles.arabic}>
      {children}
    </bdi>
  );
}
