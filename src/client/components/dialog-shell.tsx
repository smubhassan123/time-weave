'use client';

import { useId } from 'react';
import type { ReactNode, RefObject } from 'react';

import { strings } from '@/shared/strings';

import styles from './dialog-shell.module.css';

export interface DialogShellProps {
  /** The dialog's element: the opener calls `showModal()` on it. */
  readonly dialogRef: RefObject<HTMLDialogElement | null>;
  readonly title: string;
  /** A little wider than the default card, for the share link. */
  readonly wide?: boolean;
  readonly children: ReactNode;
}

/**
 * The one modal dialog of the public pages (W12, M14): a title with "Close" and "Done", a body
 * that scrolls inside, and a card that never grows taller than the window. Display settings and
 * share are both this, so they open, dim the page and close the same way.
 */
export function DialogShell({ dialogRef, title, wide = false, children }: DialogShellProps) {
  const titleId = useId();
  const close = () => {
    dialogRef.current?.close();
  };
  return (
    <dialog
      ref={dialogRef}
      className={[styles.dialog, wide ? styles.wide : ''].join(' ')}
      aria-labelledby={titleId}
    >
      <div className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <div className={styles.actions}>
          <button type="button" className={styles.close} onClick={close}>
            {strings.settings.close}
          </button>
          <button type="button" className={styles.done} onClick={close}>
            {strings.settings.done}
          </button>
        </div>
      </div>
      <div className={styles.body}>{children}</div>
    </dialog>
  );
}
