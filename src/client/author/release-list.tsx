'use client';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { fillTemplate } from '@/shared/helpers';
import type { ReleaseSummary } from '@/shared/model';
import { strings } from '@/shared/strings';

import controls from './form-controls.module.css';
import styles from './overview.module.css';
import { verificationLines } from './release-verification';

const text = strings.author.workspace.releases;

/** "Check it reproduces": the restore check of one release (docs/operations.md), with its findings. */
function VerifyRelease({ number }: { readonly number: number }) {
  const [state, run] = useApiAction(authorApi.verifyRelease);
  const lines =
    state.status !== 'done'
      ? []
      : state.result.ok
        ? verificationLines(state.result.data)
        : [fillTemplate(text.verify.failed, { message: state.result.error.message })];
  return (
    <span className={styles.verify}>
      <button
        type="button"
        className={controls.pillButton}
        disabled={state.status === 'pending'}
        onClick={() => void run(number)}
      >
        {state.status === 'pending' ? text.verify.checking : text.verify.button}
      </button>
      <span role="status" className={styles.verifyLines}>
        {lines.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </span>
    </span>
  );
}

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
          <VerifyRelease number={release.number} />
        </li>
      ))}
    </ol>
  );
}
