'use client';

import { useState } from 'react';

import type { TextRange } from '@/shared/editor';
import { fillTemplate } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import styles from './form-controls.module.css';
import { TextField } from './form-fields';

const text = strings.author.event.editor.who.subEvent;

/**
 * "Give this part its own date…" (W6t section 3): the explanation and the form that makes a
 * part its own event, kept inside this one, with the account (or the selected part of it) moved
 * into it. A part has no date of its own; a sub-event does.
 */
export function SubEventForm({
  eventTitle,
  selection,
  canMake,
  onMake,
}: {
  /** The title of the event the part is in. */
  readonly eventTitle: string;
  /** The text selected in the account, or `null` when nothing is. */
  readonly selection: TextRange | null;
  /** False while the event has changes that are not saved yet. */
  readonly canMake: boolean;
  /** Makes it; answers with what went wrong, or `null` when it was made. */
  readonly onMake: (request: {
    readonly title: string;
    readonly range: TextRange | null;
  }) => Promise<string | null>;
}) {
  const [title, setTitle] = useState('');
  const [onlySelected, setOnlySelected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const event = eventTitle.trim() === '' ? text.thisEvent : eventTitle.trim();

  async function submit() {
    setMaking(true);
    const problem = await onMake({
      title,
      range: onlySelected && selection !== null ? selection : null,
    });
    setMaking(false);
    setError(problem);
    if (problem === null) {
      setTitle('');
      setOnlySelected(false);
    }
  }

  return (
    <div className={styles.dateFields}>
      <p className={styles.note}>{fillTemplate(text.explain, { event })}</p>
      <TextField
        label={text.title}
        value={title}
        error={error ?? undefined}
        placeholder={text.titlePlaceholder}
        onChange={setTitle}
        onEnter={() => {
          if (canMake && !making) {
            void submit();
          }
        }}
      />
      <label className={styles.checkbox}>
        <input
          type="checkbox"
          checked={onlySelected && selection !== null}
          disabled={selection === null}
          onChange={(change) => {
            setOnlySelected(change.target.checked);
          }}
        />
        {text.onlySelected}
      </label>
      {selection === null && <span className={styles.note}>{text.onlySelectedNote}</span>}
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.pillButton}
          disabled={!canMake || making}
          onClick={() => void submit()}
        >
          {text.make}
        </button>
        {!canMake && <span className={styles.note}>{text.saveFirst}</span>}
      </div>
    </div>
  );
}
