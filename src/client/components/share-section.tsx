'use client';

import { useId, useRef, useState } from 'react';

import { shareLink } from '@/shared/model';
import type { DisplaySettings } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './share-section.module.css';

const text = strings.share;

export interface ShareSectionProps {
  /** The page's address as the browser shows it: its path and query. */
  readonly address: string;
  readonly origin: string;
  /** The reader's own display choices, which the link carries. */
  readonly settings: Pick<DisplaySettings, 'dates' | 'ages'>;
  /** What whoever opens the link sees, one line each; the page says what it keeps. */
  readonly lines: readonly string[];
  /** False where the link always follows the latest release (reader v2): no choice to keep the edition. */
  readonly pinnable?: boolean;
}

/**
 * The body of the share dialog (W12 on the web, M14 on a phone): the link to the page as it is
 * now, what whoever opens it sees, and (unless `pinnable` is false) the choice to keep this exact
 * edition. The dialog (`ShareButton`) gives it its title.
 */
export function ShareSection({
  address,
  origin,
  settings,
  lines,
  pinnable = true,
}: ShareSectionProps) {
  const field = useRef<HTMLInputElement>(null);
  const [pinned, setPinned] = useState(false);
  const [copied, setCopied] = useState(false);
  const fieldId = useId();
  const pinId = useId();
  const link = `${origin}${shareLink({ address, pinned, settings })}`;

  function copy() {
    navigator.clipboard.writeText(link).then(
      () => {
        setCopied(true);
      },
      () => {
        // Without clipboard access the link is selected, so it can be copied by hand.
        field.current?.select();
      },
    );
  }

  function share() {
    if (typeof navigator.share !== 'function') {
      copy();
      return;
    }
    // A share sheet the reader dismisses is not an error: nothing was shared, nothing is lost.
    navigator.share({ url: link }).catch(() => undefined);
  }

  return (
    <div className={styles.share}>
      <div className={styles.field}>
        <label className={styles.link} htmlFor={fieldId}>
          <span className={styles.hidden}>{text.link}</span>
          <input id={fieldId} ref={field} readOnly value={link} />
        </label>
        <button type="button" className={styles.copy} onClick={copy}>
          {text.copy}
        </button>
        <button type="button" className={styles.shareButton} onClick={share}>
          {text.share}
        </button>
      </div>
      <p className={styles.status} role="status">
        {copied ? text.copied : ''}
      </p>
      {lines.length === 0 ? null : (
        <div className={styles.sees}>
          <span className={styles.seesLabel}>{text.sees}</span>
          <ul>
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {pinnable ? (
        <div className={styles.pin}>
          <input
            id={pinId}
            type="checkbox"
            aria-describedby={`${pinId}-note`}
            checked={pinned}
            onChange={(event) => {
              setPinned(event.currentTarget.checked);
              setCopied(false);
            }}
          />
          <div className={styles.pinText}>
            <label htmlFor={pinId} className={styles.pinLabel}>
              {text.pin}
            </label>
            <span id={`${pinId}-note`} className={styles.pinNote}>
              {text.pinNote}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
