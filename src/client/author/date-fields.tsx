'use client';

import { DATE_MODES, DATE_PRECISIONS, ERAS } from '@/shared/authoring';
import type { DatePrecision, DateForm, DateParts } from '@/shared/authoring';
import { sourceCalendarSchema } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './form-controls.module.css';
import { TextField, SelectField, choose, optionsOf } from './form-fields';

const text = strings.author.entity.date;

const CALENDARS = sourceCalendarSchema.options;
const WINDOW_MODES = ['on', 'between'] as const;
const DAY_PRECISIONS = ['year', 'month', 'day'] as const;

function PartsFields({
  label,
  calendar,
  precisions,
  value,
  onChange,
}: {
  readonly label: string | null;
  readonly calendar: DateForm['calendar'];
  /** The precisions on offer: an exact time only for one date of a rule. */
  readonly precisions: readonly DatePrecision[];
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
          options={optionsOf(precisions, text.precisions)}
          onChange={(raw) => {
            onChange({ ...value, precision: choose(precisions, raw) ?? value.precision });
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
        {(value.precision === 'day' || value.precision === 'instant') && (
          <TextField
            label={text.day}
            value={value.day}
            onChange={(day) => {
              onChange({ ...value, day });
            }}
          />
        )}
        {value.precision === 'instant' && (
          <TextField
            label={text.time}
            value={value.time}
            onChange={(time) => {
              onChange({ ...value, time });
            }}
          />
        )}
      </div>
    </fieldset>
  );
}

/**
 * The date entry of a rule: a calendar, then one date (known to the year, month, or day, or for
 * a rule to the second) or a window between two. The editor only collects what the author knows;
 * `dateRuleFields` works out the window. A date rule also offers the author's own wording of the
 * date, and the words alone for a date that cannot be placed yet.
 */
export function DateFields({
  value,
  onChange,
  forRule = false,
}: {
  readonly value: DateForm;
  readonly onChange: (value: DateForm) => void;
  /** A date rule: offer an exact time, the words alone, and the author's own wording. */
  readonly forRule?: boolean;
}) {
  const wordingOnly = value.mode === 'pending' || value.mode === 'around';
  const precisions = forRule && value.mode === 'on' ? DATE_PRECISIONS : DAY_PRECISIONS;
  return (
    <div className={styles.dateFields}>
      <div className={styles.grid}>
        {!wordingOnly && (
          <SelectField
            label={text.calendar}
            value={value.calendar}
            options={optionsOf(CALENDARS, text.calendars)}
            onChange={(raw) => {
              onChange({ ...value, calendar: choose(CALENDARS, raw) ?? value.calendar });
            }}
          />
        )}
        <SelectField
          label={text.mode}
          value={value.mode}
          options={optionsOf(forRule ? DATE_MODES : WINDOW_MODES, text.modes)}
          onChange={(raw) => {
            onChange({ ...value, mode: choose(DATE_MODES, raw) ?? value.mode });
          }}
        />
      </div>
      {wordingOnly ? (
        <TextField
          label={text.wording}
          note={text.wordingNote}
          value={value.wording}
          onChange={(wording) => {
            onChange({ ...value, wording });
          }}
        />
      ) : (
        <>
          <PartsFields
            label={value.mode === 'between' ? text.from : null}
            calendar={value.calendar}
            precisions={precisions}
            value={value.from}
            onChange={(from) => {
              onChange({ ...value, from });
            }}
          />
          {value.mode === 'between' && (
            <PartsFields
              label={text.to}
              calendar={value.calendar}
              precisions={DAY_PRECISIONS}
              value={value.to}
              onChange={(to) => {
                onChange({ ...value, to });
              }}
            />
          )}
        </>
      )}
      {forRule && (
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
