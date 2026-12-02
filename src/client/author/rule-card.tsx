'use client';

import { useState } from 'react';

import { sourceCalendarSchema } from '@/shared/model';
import type { EntityType } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateFields } from './date-fields';
import styles from './form-controls.module.css';
import { SelectField, TextField, choose, optionsOf } from './form-fields';
import { ruleOfDraft } from './lifespan-rules';
import type { LifespanRuleDraft } from './lifespan-rules';
import { ruleText } from './rule-text';

const text = strings.author.entity.rules;

const CALENDARS = sourceCalendarSchema.options;

/**
 * One rule of the lifespan as a card (W14): the rule in a sentence, what it means for the dates,
 * and the buttons to change or remove it. A new card opens for editing.
 */
export function RuleCard({
  draft,
  entityType,
  lifespanEventId,
  error,
  startsEditing,
  onChange,
  onRemove,
}: {
  readonly draft: LifespanRuleDraft;
  readonly entityType: EntityType;
  readonly lifespanEventId: string;
  readonly error: string | undefined;
  readonly startsEditing: boolean;
  readonly onChange: (draft: LifespanRuleDraft) => void;
  readonly onRemove: () => void;
}) {
  const [editing, setEditing] = useState(startsEditing);
  const result = ruleOfDraft(draft, lifespanEventId);
  const words = result.ok
    ? ruleText(result.rule, entityType, lifespanEventId)
    : { sentence: text.incomplete, means: result.message };

  return (
    <li className={styles.ruleCard}>
      <span className={styles.ruleSentence}>{words.sentence}</span>
      <span className={styles.note}>{words.means}</span>
      {editing && draft.kind === 'date' && (
        <DateFields
          value={draft.date}
          onChange={(date) => {
            onChange({ ...draft, date });
          }}
        />
      )}
      {editing && draft.kind === 'age' && (
        <div className={styles.grid}>
          <SelectField
            label={text.ageCalendar}
            value={draft.calendar}
            options={optionsOf(CALENDARS, text.ageCalendars)}
            onChange={(raw) => {
              onChange({ ...draft, calendar: choose(CALENDARS, raw) ?? draft.calendar });
            }}
          />
          <TextField
            label={text.ageYears}
            value={draft.years}
            onChange={(years) => {
              onChange({ ...draft, years });
            }}
          />
        </div>
      )}
      {error !== undefined && (
        <span role="alert" className={styles.error}>
          {error}
        </span>
      )}
      <div className={styles.ruleActions}>
        {draft.kind !== 'kept' && (
          <button
            type="button"
            className={styles.pillButton}
            aria-expanded={editing}
            onClick={() => {
              setEditing(!editing);
            }}
          >
            {editing ? text.done : text.edit}
          </button>
        )}
        <button
          type="button"
          className={styles.pillButton}
          aria-label={`${text.remove}: ${words.sentence}`}
          onClick={onRemove}
        >
          {text.remove}
        </button>
      </div>
    </li>
  );
}
