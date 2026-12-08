'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { fillTemplate } from '@/shared/helpers';
import type { CheckResponse } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './overview.module.css';
import { describePublish } from './publish-outcome';
import { checkLines, publishBlockers, publishButtonText } from './publish-readiness';

const text = strings.author.workspace.publish;
const MARKS = { ok: '✓', blocked: '!', quiet: '–' } as const;
const MARK_STYLES = {
  ok: styles.markOk,
  blocked: styles.markBlocked,
  quiet: styles.markQuiet,
} as const;

/**
 * "Publish release N" (W13): notes for readers, the full check, and the button, which says how
 * many issues come first while any block. The server runs the whole check again on a publish, so
 * what is shown here is a guide and never the gate. The work is saved either way.
 */
export function PublishPanel({
  check,
  ready,
  removed,
  live,
}: {
  readonly check: CheckResponse;
  /** The ready changes the next release would add or update. */
  readonly ready: number;
  /** Whether the next release would also leave an item out that the live one holds. */
  readonly removed: boolean;
  /** The number of the live release; `null` before the first one. */
  readonly live: number | null;
}) {
  const router = useRouter();
  const [notes, setNotes] = useState('');
  const [state, publish] = useApiAction(authorApi.publish);
  const pending = state.status === 'pending';
  const blockers = publishBlockers(check);
  const outcome =
    state.status !== 'done'
      ? null
      : state.result.ok
        ? describePublish(state.result.data)
        : fillTemplate(strings.author.shell.publish.error, { message: state.result.error.message });

  const run = async () => {
    const trimmed = notes.trim();
    const result = await publish(trimmed === '' ? {} : { notes: trimmed });
    if (result.ok && result.data.status === 'published') {
      setNotes('');
    }
    router.refresh();
  };

  return (
    <section id="publish" className={styles.publish} aria-labelledby="publish-heading">
      <h2 id="publish-heading" className={styles.publishTitle}>
        {fillTemplate(text.heading, { number: (live ?? 0) + 1 })}
      </h2>
      <label className={styles.notesLabel}>
        {text.notes}
        <textarea
          className={styles.notes}
          value={notes}
          onChange={(event) => {
            setNotes(event.target.value);
          }}
        />
      </label>
      <ul className={styles.checks} aria-label={strings.author.shell.check.label}>
        {checkLines(check, ready, removed).map((line) => (
          <li key={line.text}>
            <span className={MARK_STYLES[line.tone]} aria-hidden="true">
              {MARKS[line.tone]}
            </span>
            {line.text}
          </li>
        ))}
      </ul>
      <button
        type="button"
        className={styles.publishButton}
        disabled={blockers > 0 || pending}
        onClick={() => {
          void run();
        }}
      >
        {pending ? text.pending : publishButtonText(blockers)}
      </button>
      <p role="status" className={styles.outcome} hidden={outcome === null}>
        {outcome}
      </p>
      <span className={styles.note}>
        {live === null ? text.savedFirst : fillTemplate(text.saved, { number: live })}
      </span>
    </section>
  );
}
