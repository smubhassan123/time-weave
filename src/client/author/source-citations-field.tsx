'use client';

import { useId, useState } from 'react';

import { fillTemplate } from '@/shared/helpers';
import { sourceKindSchema } from '@/shared/model';
import type { Citation } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './form-controls.module.css';
import { SelectField, TextField, choose, optionsOf } from './form-fields';
import {
  citedSources,
  emptyNewSourceForm,
  locatorError,
  planNewSource,
  uncitedSources,
  withCitation,
  withLocator,
  withoutCitation,
} from './source-citations';
import type { NewSourceForm, SourceCatalog } from './source-citations';

const text = strings.author.citations;
const KINDS = sourceKindSchema.options;

/**
 * "+ New source" (plan 7.9, W6t): kind, title, and author, without leaving the page. The source
 * is not written until the edit that cites it is saved, so one undo takes both away.
 */
function NewSourceFields({
  onAdd,
  onCancel,
}: {
  readonly onAdd: (form: NewSourceForm) => string | null;
  readonly onCancel: () => void;
}) {
  const [form, setForm] = useState<NewSourceForm>(emptyNewSourceForm);
  const [error, setError] = useState<string | null>(null);
  const words = text.newSource;

  function add() {
    setError(onAdd(form));
  }

  return (
    <div className={styles.newSource} role="group" aria-label={words.heading}>
      <SelectField
        label={words.kind}
        value={form.kind}
        options={optionsOf(KINDS, strings.author.source.kinds)}
        onChange={(raw) => {
          setForm({ ...form, kind: choose(KINDS, raw) ?? form.kind });
        }}
      />
      <TextField
        label={words.title}
        value={form.title}
        error={error ?? undefined}
        onEnter={add}
        onChange={(title) => {
          setForm({ ...form, title });
        }}
      />
      <TextField
        label={words.author}
        value={form.author}
        onEnter={add}
        onChange={(author) => {
          setForm({ ...form, author });
        }}
      />
      <span className={styles.note}>{words.note}</span>
      <div className={styles.actions}>
        <button type="button" className={styles.pillButton} onClick={add}>
          {words.add}
        </button>
        <button type="button" className={styles.pillButton} onClick={onCancel}>
          {words.cancel}
        </button>
      </div>
    </div>
  );
}

/**
 * The one control that cites sources (W6t sections 3 and 7): on the event, a participant's part,
 * the person, and every date rule. It lists what is cited, each with where in the source ("p. 12")
 * and a way to remove it, adds one from the sources of the catalog, and makes a new source
 * without leaving the page. A source is cited once by a record.
 */
export function SourceCitations({
  label,
  catalog,
  value,
  note,
  single = false,
  onChange,
}: {
  /** What is cited for: "Sources for their part", "Cited for the date". */
  readonly label: string;
  readonly catalog: SourceCatalog;
  readonly value: readonly Citation[];
  readonly note?: string | undefined;
  /**
   * The record has one source and no place in it (a passage): choosing another replaces the one
   * cited, and the locator is not asked for.
   */
  readonly single?: boolean;
  readonly onChange: (citations: readonly Citation[]) => void;
}) {
  const id = useId();
  const [choice, setChoice] = useState('');
  const [making, setMaking] = useState(false);
  const offered = uncitedSources(value, catalog.sources);
  const cited = citedSources(value, catalog.sources);

  function add() {
    if (choice === '') {
      return;
    }
    onChange(single ? [{ sourceId: choice }] : withCitation(value, choice));
    setChoice('');
  }

  function addNew(form: NewSourceForm): string | null {
    const plan = planNewSource(form, crypto.randomUUID());
    if (!plan.ok) {
      return plan.message;
    }
    catalog.add(plan.source);
    onChange(single ? [{ sourceId: plan.source.id }] : withCitation(value, plan.source.id));
    setMaking(false);
    return null;
  }

  return (
    <div className={styles.field}>
      <span id={id}>{label}</span>
      {cited.length === 0 ? (
        <span className={styles.note}>{text.none}</span>
      ) : (
        <ul className={styles.citations} aria-labelledby={id}>
          {cited.map((source) => {
            const problem = locatorError(source.locator ?? '');
            return (
              <li key={source.id} className={styles.citation}>
                <span className={styles.chip}>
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
                </span>
                {!single && (
                  <input
                    type="text"
                    className={styles.locator}
                    aria-label={fillTemplate(text.locatorLabel, { title: source.title })}
                    aria-invalid={problem === undefined ? undefined : true}
                    placeholder={text.locatorPlaceholder}
                    value={source.locator ?? ''}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        // Enter finishes the locator; it must not save the whole form.
                        event.preventDefault();
                      }
                    }}
                    onChange={(event) => {
                      onChange(withLocator(value, source.id, event.target.value));
                    }}
                  />
                )}
                {problem !== undefined && (
                  <span role="alert" className={styles.error}>
                    {problem}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {catalog.sources.length === 0 && <span className={styles.note}>{text.noSources}</span>}
      <div className={styles.actions}>
        {offered.length > 0 && (
          <>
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
          </>
        )}
        <button
          type="button"
          className={styles.addButton}
          aria-expanded={making}
          aria-label={`${label}: ${text.newSource.open}`}
          onClick={() => {
            setMaking(!making);
          }}
        >
          {text.newSource.open}
        </button>
      </div>
      {making && (
        <NewSourceFields
          onAdd={addNew}
          onCancel={() => {
            setMaking(false);
          }}
        />
      )}
      {note !== undefined && <span className={styles.note}>{note}</span>}
    </div>
  );
}
