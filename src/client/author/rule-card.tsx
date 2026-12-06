'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';

import { sourceCalendarSchema } from '@/shared/model';
import type { EntityType } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateFields } from './date-fields';
import styles from './form-controls.module.css';
import { SelectField, TextField, choose, optionsOf } from './form-fields';
import { ruleOfDraft } from './lifespan-rules';
import type { LifespanRuleDraft } from './lifespan-rules';
import { ruleText } from './rule-text';
import type { RuleText } from './rule-text';
import { citedLine } from './source-citations';
import type { SourceCatalog } from './source-citations';
import { SourceCitations } from './source-citations-field';

const text = strings.author.entity.rules;
const sourcesText = strings.author.entity.editor.sources;

const CALENDARS = sourceCalendarSchema.options;

/**
 * A rule as a card (W14, W6t): the rule in a sentence, what it means for the dates, its controls
 * while it is being changed, and the buttons to change or remove it. A new card opens for
 * editing; a rule the editor only keeps has no controls and cannot be changed, only removed.
 */
export function RuleCardFrame({
  words,
  cited = null,
  error,
  startsEditing,
  editable,
  onRemove,
  children,
}: {
  readonly words: RuleText;
  /** The sources the rule cites, in a line; `null` for none. */
  readonly cited?: string | null;
  readonly error: string | undefined;
  readonly startsEditing: boolean;
  readonly editable: boolean;
  readonly onRemove: () => void;
  /** The controls that change the rule, shown while it is being edited. */
  readonly children: ReactNode;
}) {
  const [editing, setEditing] = useState(startsEditing);
  return (
    <li className={styles.ruleCard}>
      <span className={styles.ruleSentence}>{words.sentence}</span>
      <span className={styles.note}>{words.means}</span>
      {cited === null ? null : <span className={styles.note}>{cited}</span>}
      {editing && editable && children}
      {error !== undefined && (
        <span role="alert" className={styles.error}>
          {error}
        </span>
      )}
      <div className={styles.ruleActions}>
        {editable && (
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

/** One rule of the lifespan as a card (W14). */
export function RuleCard({
  draft,
  entityType,
  lifespanEventId,
  catalog,
  error,
  startsEditing,
  onChange,
  onRemove,
}: {
  readonly draft: LifespanRuleDraft;
  readonly entityType: EntityType;
  readonly lifespanEventId: string;
  /** The sources the rule can cite. */
  readonly catalog: SourceCatalog;
  readonly error: string | undefined;
  readonly startsEditing: boolean;
  readonly onChange: (draft: LifespanRuleDraft) => void;
  readonly onRemove: () => void;
}) {
  const result = ruleOfDraft(draft, lifespanEventId);
  const words = result.ok
    ? ruleText(result.rule, entityType, lifespanEventId)
    : { sentence: text.incomplete, means: result.message };

  return (
    <RuleCardFrame
      words={words}
      cited={citedLine(draft.citations, catalog.sources)}
      error={error}
      startsEditing={startsEditing}
      editable={draft.kind !== 'kept'}
      onRemove={onRemove}
    >
      {draft.kind === 'date' && (
        <DateFields
          withNote
          value={draft.date}
          onChange={(date) => {
            onChange({ ...draft, date });
          }}
        />
      )}
      {draft.kind === 'age' && (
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
      {draft.kind !== 'kept' && (
        <SourceCitations
          label={draft.kind === 'date' ? sourcesText.date : sourcesText.age}
          catalog={catalog}
          value={draft.citations}
          onChange={(citations) => {
            onChange({ ...draft, citations });
          }}
        />
      )}
    </RuleCardFrame>
  );
}
