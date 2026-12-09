'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';

import { sourceCalendarSchema } from '@/shared/model';
import type { EntityType } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ruleAnchor } from './author-routes';
import styles from './form-controls.module.css';
import { SelectField, TextField, choose, optionsOf } from './form-fields';
import { ruleOfDraft } from './lifespan-rules';
import type { LifespanAgeDraft } from './lifespan-rules';
import { diedAgedText } from './rule-text';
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
 * editing.
 */
export function RuleCardFrame({
  ruleId,
  words,
  cited = null,
  error,
  startsEditing,
  onRemove,
  children,
}: {
  /** The rule the card shows, so a link can point at it. */
  readonly ruleId: string;
  readonly words: RuleText;
  /** The sources the rule cites, in a line; `null` for none. */
  readonly cited?: string | null;
  readonly error: string | undefined;
  readonly startsEditing: boolean;
  readonly onRemove: () => void;
  /** The controls that change the rule, shown while it is being edited. */
  readonly children: ReactNode;
}) {
  const [editing, setEditing] = useState(startsEditing);
  return (
    <li id={ruleAnchor(ruleId)} className={styles.ruleCard}>
      <span className={styles.ruleSentence}>{words.sentence}</span>
      <span className={styles.note}>{words.means}</span>
      {cited === null ? null : <span className={styles.note}>{cited}</span>}
      {editing && children}
      {error !== undefined && (
        <span role="alert" className={styles.error}>
          {error}
        </span>
      )}
      <div className={styles.ruleActions}>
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

/** "Died aged N" on the lifespan as a card (W14). Every other rule of the lifespan is an event rule card. */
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
  readonly draft: LifespanAgeDraft;
  readonly entityType: EntityType;
  readonly lifespanEventId: string;
  /** The sources the rule can cite. */
  readonly catalog: SourceCatalog;
  readonly error: string | undefined;
  readonly startsEditing: boolean;
  readonly onChange: (draft: LifespanAgeDraft) => void;
  readonly onRemove: () => void;
}) {
  const result = ruleOfDraft(draft, lifespanEventId);
  const words = result.ok
    ? diedAgedText({ calendar: draft.calendar, years: Number(draft.years) }, entityType)
    : { sentence: text.incomplete, means: result.message };

  return (
    <RuleCardFrame
      ruleId={draft.id}
      words={words}
      cited={citedLine(draft.citations, catalog.sources)}
      error={error}
      startsEditing={startsEditing}
      onRemove={onRemove}
    >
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
      <SourceCitations
        label={sourcesText.age}
        catalog={catalog}
        value={draft.citations}
        onChange={(citations) => {
          onChange({ ...draft, citations });
        }}
      />
    </RuleCardFrame>
  );
}
