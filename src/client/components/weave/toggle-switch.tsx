import type { ReactNode } from 'react';

import styles from './toggle-switch.module.css';

/** An on/off choice as a pill with a switch: "Shared moments only", the Revelation and Hadith bands. */
export function ToggleSwitch({
  pressed,
  onToggle,
  children,
}: {
  readonly pressed: boolean;
  readonly onToggle: () => void;
  readonly children: ReactNode;
}) {
  return (
    <button type="button" className={styles.toggle} aria-pressed={pressed} onClick={onToggle}>
      <span className={styles.track} aria-hidden="true" />
      {children}
    </button>
  );
}
