'use client';

import { useId } from 'react';
import type { ReactNode } from 'react';

import styles from './form-controls.module.css';

interface FieldFrameProps {
  readonly label: string;
  readonly error?: string | undefined;
  readonly note?: string | undefined;
}

/** A labelled control with its note and its error. The control is the one child. */
function Field({
  label,
  error,
  note,
  children,
}: FieldFrameProps & {
  children: (ids: { id: string; describedBy: string | undefined }) => ReactNode;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  const errorId = `${id}-error`;
  const describedBy = [note === undefined ? null : noteId, error === undefined ? null : errorId]
    .filter((part) => part !== null)
    .join(' ');
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {children({ id, describedBy: describedBy === '' ? undefined : describedBy })}
      {note !== undefined && (
        <span id={noteId} className={styles.note}>
          {note}
        </span>
      )}
      {error !== undefined && (
        <span id={errorId} role="alert" className={styles.error}>
          {error}
        </span>
      )}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  error,
  note,
  placeholder,
  onEnter,
  readOnly = false,
  arabic = false,
}: FieldFrameProps & {
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** What Enter does here instead of submitting the form the field is in. */
  readonly onEnter?: () => void;
  readonly placeholder?: string;
  /** Shown, and reachable by keyboard, but not changed here. */
  readonly readOnly?: boolean;
  /** An Arabic-script field: right to left, in the Arabic typeface. */
  readonly arabic?: boolean;
}) {
  return (
    <Field label={label} error={error} note={note}>
      {({ id, describedBy }) => (
        <input
          id={id}
          type="text"
          value={value}
          placeholder={placeholder}
          readOnly={readOnly}
          onKeyDown={
            onEnter === undefined
              ? undefined
              : (event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    onEnter();
                  }
                }
          }
          dir={arabic ? 'rtl' : undefined}
          lang={arabic ? 'ar' : undefined}
          className={arabic ? styles.inputArabic : styles.input}
          aria-invalid={error === undefined ? undefined : true}
          aria-describedby={describedBy}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      )}
    </Field>
  );
}

/** A several-line text field; `arabic` sets it right to left, in the Arabic typeface. */
export function TextAreaField({
  label,
  value,
  onChange,
  error,
  note,
  arabic = false,
  rows = 3,
}: FieldFrameProps & {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly arabic?: boolean;
  readonly rows?: number;
}) {
  return (
    <Field label={label} error={error} note={note}>
      {({ id, describedBy }) => (
        <textarea
          id={id}
          rows={rows}
          value={value}
          dir={arabic ? 'rtl' : undefined}
          lang={arabic ? 'ar' : undefined}
          className={arabic ? styles.textareaArabic : styles.textarea}
          aria-invalid={error === undefined ? undefined : true}
          aria-describedby={describedBy}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      )}
    </Field>
  );
}

export function SelectField({
  label,
  value,
  options,
  onChange,
  disabled = false,
  error,
  note,
}: FieldFrameProps & {
  readonly value: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly onChange: (value: string) => void;
  readonly disabled?: boolean;
}) {
  return (
    <Field label={label} error={error} note={note}>
      {({ id, describedBy }) => (
        <select
          id={id}
          value={value}
          disabled={disabled}
          className={styles.select}
          aria-invalid={error === undefined ? undefined : true}
          aria-describedby={describedBy}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

/** Two or three exclusive choices as pill buttons (W6t "Kind"): a labelled group of toggle buttons. */
export function SegmentedField({
  label,
  value,
  options,
  onChange,
  error,
  note,
}: FieldFrameProps & {
  readonly value: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <span id={id}>{label}</span>
      <div role="group" aria-labelledby={id} className={styles.segmented}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            className={styles.segment}
            onClick={() => {
              onChange(option.value);
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
      {note !== undefined && <span className={styles.note}>{note}</span>}
      {error !== undefined && (
        <span role="alert" className={styles.error}>
          {error}
        </span>
      )}
    </div>
  );
}

/** The options of a select over a fixed set of values, labelled from the strings. */
export function optionsOf<T extends string>(
  values: readonly T[],
  labels: Readonly<Record<T, string>>,
): { readonly value: T; readonly label: string }[] {
  return values.map((value) => ({ value, label: labels[value] }));
}

/** The member of `values` that a select reported as a string. */
export function choose<T extends string>(values: readonly T[], raw: string): T | undefined {
  return values.find((value) => value === raw);
}
