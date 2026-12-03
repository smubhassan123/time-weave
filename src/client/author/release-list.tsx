'use client';

import { fillTemplate } from '@/shared/helpers';
import type { ReleaseSummary } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './overview.module.css';

const text = strings.author.workspace.releases;

/**
 * The published releases in the order given (newest first, as the server lists them): each with
 * its number, the day it went live (UTC, as stored), and its notes. The overview's aside and the
 * release history page both draw it, so the two never differ.
 */
export function ReleaseList({ releases }: { readonly releases: readonly ReleaseSummary[] }) {
  if (releases.length === 0) {
    return <p className={styles.note}>{text.empty}</p>;
  }
  return (
    <ol className={styles.releases}>
      {releases.map((release) => (
        <li key={release.id} className={styles.release}>
          <span className={styles.releaseHead}>
            <b className={styles.releaseName}>
              {fillTemplate(text.release, { number: release.number })}
            </b>
            <time className={styles.releaseDate} dateTime={release.publishedAt}>
              {release.publishedAt.slice(0, 10)}
            </time>
          </span>
          <span className={styles.releaseNotes}>{release.notes ?? text.noNotes}</span>
        </li>
      ))}
    </ol>
  );
}
