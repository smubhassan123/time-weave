'use client';

import Link from 'next/link';
import { useState } from 'react';

import { fillTemplate } from '@/shared/helpers';
import { withoutParams } from '@/shared/model';
import type { LinkNotice } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './link-notices.module.css';

const text = strings.links;

/** What weave v2 leaves out of an address, and says so: a period, years beside a period, years that are not years, or everyone's events with nowhere to list them. */
const weaveV2Notices = [
  ['unknownPeriod', text.unknownPeriod],
  ['periodAndYears', text.periodAndYears],
  ['unreadableYears', text.unreadableYears],
  ['everyoneNeedsWindow', text.everyoneNeedsWindow],
] as const;

/**
 * What an old link tells the reader it did (W12): it was made for an earlier edition, or the
 * life or event it named was merged into this one. "Got it" puts the notice away and takes it
 * out of the address too, so a copy of the address does not bring it back.
 */
export function LinkNotices({ notice }: { notice: LinkNotice | null }) {
  const [editionShown, setEditionShown] = useState(true);
  if (notice === null) {
    return null;
  }

  function dismissEdition() {
    setEditionShown(false);
    window.history.replaceState(
      window.history.state,
      '',
      withoutParams(`${window.location.pathname}${window.location.search}`, ['notice']),
    );
  }

  return (
    <div className={styles.notices}>
      {notice.edition && editionShown ? (
        <div role="status" className={styles.notice}>
          <span className={styles.mark} aria-hidden="true">
            i
          </span>
          <span className={styles.text}>{text.edition.text}</span>
          <button type="button" className={styles.dismiss} onClick={dismissEdition}>
            {text.edition.dismiss}
          </button>
        </div>
      ) : null}
      {notice.moved === null ? null : (
        <div role="status" className={styles.notice}>
          <span className={styles.mark} aria-hidden="true">
            →
          </span>
          <span className={styles.text}>
            {fillTemplate(text.moved.before, { from: notice.moved.from })}
            <Link href={notice.moved.to.href} className={styles.to}>
              {notice.moved.to.title}
            </Link>
            {text.moved.after}
          </span>
        </div>
      )}
      {weaveV2Notices.map(([key, words]) =>
        notice[key] === true ? (
          <div key={key} role="status" className={styles.notice}>
            <span className={styles.mark} aria-hidden="true">
              i
            </span>
            <span className={styles.text}>{words}</span>
          </div>
        ) : null,
      )}
    </div>
  );
}
