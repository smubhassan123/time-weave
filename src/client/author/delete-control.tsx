'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { fillTemplate } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import styles from './aside.module.css';
import { useAuthorCheck } from './author-check';
import { authorRoutes } from './author-routes';
import { confirmsName, deleteBlockers } from './entity-delete';
import controls from './form-controls.module.css';

const text = strings.author.entity.editor.aside.delete;

/**
 * "Delete permanently…", below the archive control: removes the entity and its lifespan event
 * for good. It says it cannot be undone and what goes, and the red button enables only once the
 * author has typed the entity's name. Offered, like archiving, once the entity is saved with
 * nothing unsaved, so leaving the page cannot write a version after the delete.
 */
export function DeleteControl({
  entityId,
  name,
  canDelete,
}: {
  readonly entityId: string;
  readonly name: string;
  readonly canDelete: boolean;
}) {
  const router = useRouter();
  const { report } = useAuthorCheck();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [state, remove] = useApiAction(authorApi.deleteEntity);
  const pending = state.status === 'pending';
  const failed = state.status === 'done' && !state.result.ok ? state.result.error : null;

  async function deleteIt() {
    const result = await remove(entityId);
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
        disabled={!canDelete}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {text.open}
      </button>
      {!canDelete && <p className={styles.note}>{text.saveFirst}</p>}
      {open && canDelete && (
        <>
          <p className={styles.note}>{fillTemplate(text.warning, { name })}</p>
          <label className={controls.field}>
            {fillTemplate(text.confirm, { name })}
            <input
              className={controls.input}
              value={typed}
              autoComplete="off"
              onChange={(event) => {
                setTyped(event.target.value);
              }}
            />
          </label>
          <button
            type="button"
            className={controls.dangerButton}
            disabled={pending || !confirmsName(typed, name)}
            onClick={() => void deleteIt()}
          >
            {text.delete}
          </button>
          {failed !== null && (
            <div role="alert">
              <p className={styles.note}>{fillTemplate(text.error, { message: failed.message })}</p>
              {failed.details.length > 0 && (
                <ul className={styles.note}>
                  {deleteBlockers(failed.details).map((line) => (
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
