'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { fillTemplate } from '@/shared/helpers';

import styles from './aside.module.css';
import { useAuthorCheck } from './author-check';
import controls from './form-controls.module.css';

/** The words of an archive control; `summary` takes the item's `{title}`, `error` a `{message}`. */
export interface ArchiveWords {
  readonly open: string;
  readonly saveFirst: string;
  readonly body: string;
  readonly confirm: string;
  readonly summary: string;
  readonly error: string;
}

/**
 * "Archive this …" in the aside of the path, comparison, and source editors: one button that opens the
 * explanation and a second that archives. It is offered once the item is saved with nothing
 * unsaved, so leaving the page cannot write a version after the archive.
 */
export function ArchiveItemControl({
  type,
  id,
  title,
  canArchive,
  words,
  after,
}: {
  readonly type: 'reading_path' | 'featured_comparison' | 'source' | 'passage';
  readonly id: string;
  readonly title: string;
  readonly canArchive: boolean;
  readonly words: ArchiveWords;
  /** Where the author goes once it is archived. */
  readonly after: string;
}) {
  const router = useRouter();
  const { report } = useAuthorCheck();
  const [open, setOpen] = useState(false);
  const [state, save] = useApiAction(authorApi.saveEdit);
  const failed = state.status === 'done' && !state.result.ok ? state.result.error.message : null;

  async function archive() {
    const result = await save({
      summary: fillTemplate(words.summary, { title }),
      operations: [{ op: 'archive', type, id }],
    });
    if (result.ok) {
      report(result.data.check);
      router.push(after);
    }
  }

  return (
    <section className={styles.card}>
      <button
        type="button"
        className={controls.pillButton}
        aria-expanded={open}
        disabled={!canArchive}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {words.open}
      </button>
      {!canArchive && <p className={styles.note}>{words.saveFirst}</p>}
      {open && canArchive && (
        <>
          <p className={styles.note}>{words.body}</p>
          <button
            type="button"
            className={controls.pillButton}
            disabled={state.status === 'pending'}
            onClick={() => void archive()}
          >
            {words.confirm}
          </button>
          {failed !== null && (
            <p className={styles.note} role="alert">
              {fillTemplate(words.error, { message: failed })}
            </p>
          )}
        </>
      )}
    </section>
  );
}
