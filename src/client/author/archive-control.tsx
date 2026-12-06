'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { fillTemplate } from '@/shared/helpers';
import type { SimilarEntityCandidate } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './aside.module.css';
import { useAuthorCheck } from './author-check';
import { authorRoutes } from './author-routes';
import { archiveBlockers, archiveEntityEdit } from './entity-archive';
import controls from './form-controls.module.css';

const text = strings.author.entity.editor.aside.archive;

/**
 * "Archive or merge into…" (W14's aside): archives the entity, or archives it as a duplicate of
 * another so old links lead there. It is offered once the entity is saved with nothing unsaved,
 * so leaving the page cannot write a version after the archive.
 */
export function ArchiveControl({
  entityId,
  name,
  others,
  ownRules,
  canArchive,
}: {
  readonly entityId: string;
  readonly name: string;
  /** The entity's own lifespan rules, removed with it. */
  readonly ownRules: readonly string[];
  readonly others: readonly SimilarEntityCandidate[];
  readonly canArchive: boolean;
}) {
  const router = useRouter();
  const { report } = useAuthorCheck();
  const [open, setOpen] = useState(false);
  const [into, setInto] = useState('');
  const [state, save] = useApiAction(authorApi.saveEdit);
  const target = others.find((other) => other.id === into) ?? null;
  const pending = state.status === 'pending';
  const failed = state.status === 'done' && !state.result.ok ? state.result.error : null;

  async function archive() {
    const result = await save(
      archiveEntityEdit(
        { id: entityId, name },
        target === null ? null : { id: target.id, name: target.displayName },
        ownRules,
      ),
    );
    if (result.ok) {
      report(result.data.check);
      router.push(authorRoutes.entities);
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
        {text.open}
      </button>
      {!canArchive && <p className={styles.note}>{text.saveFirst}</p>}
      {open && canArchive && (
        <>
          <label className={controls.field}>
            {text.into}
            <select
              className={controls.select}
              value={into}
              onChange={(event) => {
                setInto(event.target.value);
              }}
            >
              <option value="">{text.justArchive}</option>
              {others.map((other) => (
                <option key={other.id} value={other.id}>
                  {other.displayName}
                </option>
              ))}
            </select>
          </label>
          <p className={styles.note}>{target === null ? text.noteArchive : text.noteMerge}</p>
          <button
            type="button"
            className={controls.pillButton}
            disabled={pending}
            onClick={() => void archive()}
          >
            {target === null
              ? text.archive
              : fillTemplate(text.merge, { name: target.displayName })}
          </button>
          {failed !== null && (
            <div role="alert">
              <p className={styles.note}>{fillTemplate(text.error, { message: failed.message })}</p>
              {failed.details.length > 0 && (
                <ul className={styles.note}>
                  {archiveBlockers(failed.details).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
