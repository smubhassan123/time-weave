'use client';

import { useId, useState } from 'react';

import { fillTemplate } from '@/shared/helpers';
import type { SourceOption } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './form-controls.module.css';
import { citedSources, uncitedSources, withCitation, withoutCitation } from './source-citations';

const text = strings.author.citations;

/**
 * The one control that cites sources for a record (W6t sections 3 and 7): the event, a date or
 * other rule of it, and a participant's part. It lists what is cited with a way to remove each,
 * and adds one from the sources in the workspace. A source is cited once; a new source is made
 * in the sources editor, not here.
 */
export function SourceCitations({
  label,
  sources,
  value,
  note,
  onChange,
}: {
  /** What is cited for: "Sources for their part", "Cited for the date". */
  readonly label: string;
  readonly sources: readonly SourceOption[];
  readonly value: readonly string[];
  readonly note?: string | undefined;
  readonly onChange: (ids: readonly string[]) => void;
}) {
  const id = useId();
  const [choice, setChoice] = useState('');
  const offered = uncitedSources(value, sources);
  const cited = citedSources(value, sources);

  function add() {
    if (choice === '') {
      return;
    }
    onChange(withCitation(value, choice));
    setChoice('');
  }

  return (
    <div className={styles.field}>
      <span id={id}>{label}</span>
      {cited.length === 0 ? (
        <span className={styles.note}>{text.none}</span>
      ) : (
        <ul className={styles.chips} aria-labelledby={id}>
          {cited.map((source) => (
            <li key={source.id} className={styles.chip}>
              {source.title}
              <button
                type="button"
                className={styles.chipRemove}
                aria-label={fillTemplate(text.remove, { title: source.title })}
                onClick={() => {
                  onChange(withoutCitation(value, source.id));
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {sources.length === 0 ? (
        <span className={styles.note}>{text.noSources}</span>
      ) : (
        offered.length > 0 && (
          <div className={styles.actions}>
            <select
              className={styles.select}
              aria-label={`${label}: ${text.choiceLabel}`}
              value={choice}
              onChange={(event) => {
                setChoice(event.target.value);
              }}
            >
              <option value="">{text.choose}</option>
              {offered.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={styles.addButton}
              disabled={choice === ''}
              onClick={add}
            >
              {text.add}
            </button>
          </div>
        )
      )}
      {note !== undefined && <span className={styles.note}>{note}</span>}
    </div>
  );
}
