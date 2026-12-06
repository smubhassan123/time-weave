'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { fillTemplate } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import { useAuthorCheck } from './author-check';
import controls from './form-controls.module.css';

const text = strings.author.entity.list.archived;

/**
 * "Delete permanently…" for an archived entity, in the list's "Archived" section: removes it and
 * its lifespan event for good. It says it cannot be undone, and the red button enables only once
 * the author has typed the entity's name. A refusal lists the server's reasons as they are worded.
 */
export function DeleteControl({
  entityId,
  name,
}: {
  readonly entityId: string;
  readonly name: string;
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
      router.refresh();
    }
  }

  return (
    <div>
      <button
        type="button"
        className={controls.pillButton}
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {text.open}
      </button>
      {open && (
        <>
          <p className={controls.note}>{fillTemplate(text.warning, { name })}</p>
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
            disabled={pending || typed.trim() !== name.trim()}
            onClick={() => void deleteIt()}
          >
            {text.delete}
          </button>
          {failed !== null && (
            <div role="alert" className={controls.note}>
              <p>{fillTemplate(text.error, { message: failed.message })}</p>
              <ul>
                {failed.details.map((detail) => (
                  <li key={detail.path}>{detail.message}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
