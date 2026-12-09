'use client';

import type { ReactNode } from 'react';

import { Sheet } from '@/client/components/sheet';

import styles from './confirm-sheet.module.css';
import controls from './form-controls.module.css';

/**
 * The one confirm of the author area (M83): a sheet that says what is about to happen and offers
 * "keep" (the safe way out) and the confirming button. It is mounted only while it is open, so
 * closing it forgets whatever it had read. `onConfirm` is not offered while `confirm` is `null`
 * (nothing to confirm yet, or a refusal the author can only read).
 */
export function ConfirmSheet({
  title,
  keep,
  confirm,
  busy = false,
  onClose,
  onConfirm,
  children,
}: {
  readonly title: string;
  readonly keep: string;
  readonly confirm: string | null;
  /** The confirmed work is under way: the confirming button waits. */
  readonly busy?: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly children: ReactNode;
}) {
  return (
    <Sheet
      open
      title={title}
      onClose={onClose}
      footer={
        <div className={styles.actions}>
          <button type="button" className={controls.pillButton} onClick={onClose}>
            {keep}
          </button>
          {confirm !== null && (
            <button
              type="button"
              className={controls.dangerButton}
              disabled={busy}
              onClick={onConfirm}
            >
              {confirm}
            </button>
          )}
        </div>
      }
    >
      <div className={styles.body}>{children}</div>
    </Sheet>
  );
}
