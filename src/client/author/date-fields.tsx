'use client';

import { DATE_MODES, DATE_PRECISIONS, ERAS } from '@/shared/authoring';
import type { DateForm, DateParts } from '@/shared/authoring';
import { sourceCalendarSchema } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './form-controls.module.css';
import { TextField, SelectField, choose, optionsOf } from './form-fields';

const text = strings.author.entity.date;

const CALENDARS = sourceCalendarSchema.options;

function PartsFields({
  label,
  calendar,
  value,
  onChange,
}: {
  readonly label: string | null;
  readonly calendar: DateForm['calendar'];
  readonly value: DateParts;
  readonly onChange: (value: DateParts) => void;
}) {
  const showEra = calendar !== 'hijri';
  return (
    <fieldset className={styles.fieldset}>
      {label !== null && <legend className={styles.legend}>{label}</legend>}
      <div className={styles.grid}>
        <SelectField
          label={text.precision}
          value={value.precision}
          options={optionsOf(DATE_PRECISIONS, text.precisions)}
          onChange={(raw) => {
            onChange({ ...value, precision: choose(DATE_PRECISIONS, raw) ?? value.precision });
          }}
        />
        {showEra && (
          <SelectField
            label={text.era}
            value={value.era}
            options={optionsOf(ERAS, text.eras)}
            onChange={(raw) => {
              onChange({ ...value, era: choose(ERAS, raw) ?? value.era });
            }}
          />
        )}
        <TextField
          label={text.year}
          value={value.year}
          onChange={(year) => {
            onChange({ ...value, year });
          }}
        />
        {value.precision !== 'year' && (
          <TextField
            label={text.month}
            value={value.month}
            onChange={(month) => {
              onChange({ ...value, month });
            }}
          />
        )}
        {value.precision === 'day' && (
          <TextField
            label={text.day}
            value={value.day}
            onChange={(day) => {
              onChange({ ...value, day });
            }}
          />
        )}
      </div>
    </fieldset>
  );
}

/**
 * The date entry of a rule: a calendar, then one date (known to the year, month, or day) or a
 * window between two. The editor only collects what the author knows; `dateRuleFields` works
 * out the window.
 */
export function DateFields({
  value,
  onChange,
  withNote = false,
}: {
  readonly value: DateForm;
  readonly onChange: (value: DateForm) => void;
  /** Offer the author's own wording of the date, which readers see beside it (a date rule). */
  readonly withNote?: boolean;
}) {
  return (
    <div className={styles.dateFields}>
      <div className={styles.grid}>
        <SelectField
          label={text.calendar}
          value={value.calendar}
          options={optionsOf(CALENDARS, text.calendars)}
          onChange={(raw) => {
            onChange({ ...value, calendar: choose(CALENDARS, raw) ?? value.calendar });
          }}
        />
        <SelectField
          label={text.mode}
          value={value.mode}
          options={optionsOf(DATE_MODES, text.modes)}
          onChange={(raw) => {
            onChange({ ...value, mode: choose(DATE_MODES, raw) ?? value.mode });
          }}
        />
      </div>
      <PartsFields
        label={value.mode === 'between' ? text.from : null}
        calendar={value.calendar}
        value={value.from}
        onChange={(from) => {
          onChange({ ...value, from });
        }}
      />
      {value.mode === 'between' && (
        <PartsFields
          label={text.to}
          calendar={value.calendar}
          value={value.to}
          onChange={(to) => {
            onChange({ ...value, to });
          }}
        />
      )}
      {withNote && (
        <TextField
          label={text.note}
          note={text.noteHint}
          value={value.note}
          onChange={(note) => {
            onChange({ ...value, note });
          }}
        />
      )}
    </div>
  );
}
