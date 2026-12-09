'use client';

import { useEffect, useState } from 'react';

import type { ApiResult } from '@/client/api/api-fetch';
import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { fillTemplate } from '@/shared/helpers';
import type { ChangeItem, DiscardPreview } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ConfirmSheet } from './confirm-sheet';
import styles from './confirm-sheet.module.css';
import { discardEdit } from './publish-readiness';

const text = strings.author.discard;

function List({ heading, items }: { readonly heading: string; readonly items: readonly string[] }) {
  return items.length === 0 ? null : (
    <div>
      <p>{heading}</p>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * "Discard changes…" (M83), for an editor and for the workspace's changed and removed rows: reads
 * what the discard would do (the same plan the save then follows), asks, and saves the edit.
 * `unsaved` says the page has edits that were never saved, which the discard drops too. `onDone`
 * runs once the item is back as the release has it; the sheet is closed by `onClose`.
 */
export function DiscardChangesSheet({
  item,
  unsaved = false,
  onClose,
  onDone,
}: {
  readonly item: Pick<ChangeItem, 'type' | 'id' | 'title'>;
  readonly unsaved?: boolean;
  readonly onClose: () => void;
  readonly onDone: () => void;
}) {
  const [preview, setPreview] = useState<ApiResult<DiscardPreview> | null>(null);
  const [saveState, save] = useApiAction(authorApi.saveEditUnchecked);
  const { type, id } = item;

  useEffect(() => {
    let current = true;
    void authorApi.discardPreview({ type, id }).then((result) => {
      if (current) {
        setPreview(result);
      }
    });
    return () => {
      current = false;
    };
  }, [type, id]);

  const saving = saveState.status === 'pending';
  const failed =
    saveState.status === 'done' && !saveState.result.ok ? saveState.result.error : null;
  const ready = preview?.ok === true ? preview.data : null;

  async function discard() {
    const result = await save(discardEdit(item));
    if (result.ok) {
      onDone();
    }
  }

  return (
    <ConfirmSheet
      title={text.title}
      keep={text.keep}
      confirm={ready === null ? null : saving ? text.saving : text.confirm}
      busy={saving}
      onClose={onClose}
      onConfirm={() => void discard()}
    >
      {preview === null && <p role="status">{text.loading}</p>}
      {preview?.ok === false && <p role="alert">{preview.error.message}</p>}
      {ready !== null && (
        <>
          <p>{fillTemplate(text.intro, { title: item.title, release: ready.release })}</p>
          <List heading={text.fieldsHeading} items={ready.fields} />
          <List heading={text.restoredHeading} items={ready.restored} />
          <List heading={text.removedHeading} items={ready.removed} />
          {ready.backOnSite && <p>{text.backOnSite}</p>}
          {unsaved && <p>{text.unsaved}</p>}
        </>
      )}
      {failed !== null && (
        <p role="alert" className={styles.error}>
          {fillTemplate(text.error, { message: failed.message })}
        </p>
      )}
    </ConfirmSheet>
  );
}
