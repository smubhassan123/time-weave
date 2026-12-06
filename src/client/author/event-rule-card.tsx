'use client';

import { entityTypeConventions } from '@/shared/conventions';
import { assertNever } from '@/shared/helpers';
import { sourceCalendarSchema, yearCountFormSchema } from '@/shared/model';
import type { Endpoint, EventListItem, SourceCalendar } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateFields } from './date-fields';
import type { EventLabels } from './event-labels';
import { eventRuleText } from './event-rule-text';
import { ELAPSED_UNITS, ORDER_RELATIONS, ruleOfDraft } from './event-rules';
import type { ElapsedForm, EventRuleContext, EventRuleDraft } from './event-rules';
import styles from './form-controls.module.css';
import { SelectField, TextField, choose, optionsOf } from './form-fields';
import { RuleCardFrame } from './rule-card';
import { citedLine } from './source-citations';
import type { SourceCatalog } from './source-citations';
import { SourceCitations } from './source-citations-field';

const text = strings.author.event.rules;
const sourcesText = strings.author.event.editor.sources;

const CALENDARS = sourceCalendarSchema.options;
const YEAR_COUNT_FORMS = yearCountFormSchema.options;
const ENDPOINTS = ['start', 'end'] as const;

/** The event pickers' options: a choice to make first, then each event by its title. */
function eventOptions(events: readonly EventListItem[], labels: EventLabels) {
  return [
    { value: '', label: text.fields.chooseEvent },
    ...events.map((event) => ({ value: event.id, label: labels.title(event.id) })),
  ];
}

/** "Start" and "End" of an event, or "Birth" and "Death" of a lifespan. */
function endpointOptions(eventId: string, labels: EventLabels) {
  const lifespan = labels.lifespanOf(eventId);
  if (lifespan === null) {
    return optionsOf(ENDPOINTS, text.fields.endpoints);
  }
  const { start, end } = entityTypeConventions[lifespan.entityType].lifespan;
  return [
    { value: 'start', label: start.label },
    { value: 'end', label: end.label },
  ];
}

function EventSelect({
  label,
  value,
  events,
  labels,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly events: readonly EventListItem[];
  readonly labels: EventLabels;
  readonly onChange: (eventId: string) => void;
}) {
  return (
    <SelectField
      label={label}
      value={value}
      options={eventOptions(events, labels)}
      onChange={onChange}
    />
  );
}

function CalendarSelect({
  value,
  onChange,
}: {
  readonly value: SourceCalendar | '';
  readonly onChange: (calendar: SourceCalendar | '') => void;
}) {
  return (
    <SelectField
      label={text.fields.calendar}
      value={value}
      options={[
        { value: '', label: text.fields.chooseCalendar },
        ...optionsOf(CALENDARS, text.fields.calendars),
      ]}
      onChange={(raw) => {
        onChange(choose(CALENDARS, raw) ?? '');
      }}
    />
  );
}

/** The least and the most of a gap or a duration, in seconds, minutes, hours, or days. */
function ElapsedFields({
  value,
  onChange,
}: {
  readonly value: ElapsedForm;
  readonly onChange: (value: ElapsedForm) => void;
}) {
  return (
    <div className={styles.grid}>
      <TextField
        label={text.fields.min}
        value={value.min}
        onChange={(min) => {
          onChange({ ...value, min });
        }}
      />
      <TextField
        label={text.fields.max}
        value={value.max}
        onChange={(max) => {
          onChange({ ...value, max });
        }}
      />
      <SelectField
        label={text.fields.unit}
        value={value.unit}
        options={optionsOf(ELAPSED_UNITS, text.fields.units)}
        note={text.fields.elapsedNote}
        onChange={(raw) => {
          onChange({ ...value, unit: choose(ELAPSED_UNITS, raw) ?? value.unit });
        }}
      />
    </div>
  );
}

function Controls({
  draft,
  ctx,
  events,
  labels,
  onChange,
}: {
  readonly draft: Exclude<EventRuleDraft, { kind: 'kept' }>;
  readonly ctx: EventRuleContext;
  readonly events: readonly EventListItem[];
  readonly labels: EventLabels;
  readonly onChange: (draft: EventRuleDraft) => void;
}) {
  switch (draft.kind) {
    case 'date':
      return (
        <>
          {ctx.kind === 'duration' && (
            <SelectField
              label={text.date.target}
              value={draft.endpoint}
              options={optionsOf(ENDPOINTS, text.date.targets)}
              onChange={(raw) => {
                onChange({ ...draft, endpoint: choose(ENDPOINTS, raw) ?? draft.endpoint });
              }}
            />
          )}
          <DateFields
            withNote
            value={draft.date}
            onChange={(date) => {
              onChange({ ...draft, date });
            }}
          />
        </>
      );
    case 'order':
      return (
        <div className={styles.grid}>
          <SelectField
            label={text.fields.relation}
            value={draft.relation}
            options={ORDER_RELATIONS.map((value) => ({
              value,
              label: text.relations[value].label,
            }))}
            note={
              draft.relation === 'after' || draft.relation === 'before'
                ? text.relationHelp[draft.relation]
                : undefined
            }
            onChange={(raw) => {
              onChange({ ...draft, relation: choose(ORDER_RELATIONS, raw) ?? draft.relation });
            }}
          />
          {draft.relation === 'at_or_before' && (
            <SelectField
              label={text.fields.mine}
              value={draft.mine}
              options={optionsOf(ENDPOINTS, text.fields.endpoints)}
              onChange={(raw) => {
                onChange({ ...draft, mine: choose(ENDPOINTS, raw) ?? draft.mine });
              }}
            />
          )}
          <EventSelect
            label={text.fields.otherEvent}
            value={draft.otherId}
            events={events}
            labels={labels}
            onChange={(otherId) => {
              onChange({ ...draft, otherId });
            }}
          />
          {draft.relation === 'at_or_before' && (
            <SelectField
              label={text.fields.theirs}
              value={draft.theirs}
              options={endpointOptions(draft.otherId, labels)}
              onChange={(raw) => {
                onChange({ ...draft, theirs: choose<Endpoint>(ENDPOINTS, raw) ?? draft.theirs });
              }}
            />
          )}
        </div>
      );
    case 'gap':
      return (
        <>
          <div className={styles.grid}>
            <SelectField
              label={text.fields.direction}
              value={draft.direction}
              options={optionsOf(['after', 'before'] as const, text.fields.directions)}
              onChange={(raw) => {
                onChange({ ...draft, direction: raw === 'before' ? 'before' : 'after' });
              }}
            />
            <EventSelect
              label={text.fields.otherEvent}
              value={draft.otherId}
              events={events}
              labels={labels}
              onChange={(otherId) => {
                onChange({ ...draft, otherId });
              }}
            />
          </div>
          <ElapsedFields
            value={draft.elapsed}
            onChange={(elapsed) => {
              onChange({ ...draft, elapsed });
            }}
          />
        </>
      );
    case 'duration':
      return (
        <ElapsedFields
          value={draft.elapsed}
          onChange={(elapsed) => {
            onChange({ ...draft, elapsed });
          }}
        />
      );
    case 'age':
      return (
        <div className={styles.grid}>
          <SelectField
            label={text.fields.person}
            value={draft.lifespanEventId}
            options={[
              { value: '', label: text.fields.choosePerson },
              ...events
                .filter((event) => event.lifespanOf !== null)
                .map((event) => ({ value: event.id, label: event.lifespanOf?.name ?? '' })),
            ]}
            onChange={(lifespanEventId) => {
              onChange({ ...draft, lifespanEventId });
            }}
          />
          <CalendarSelect
            value={draft.calendar}
            onChange={(calendar) => {
              onChange({ ...draft, calendar });
            }}
          />
          <TextField
            label={text.fields.years}
            value={draft.years}
            onChange={(years) => {
              onChange({ ...draft, years });
            }}
          />
        </div>
      );
    case 'years':
      return (
        <div className={styles.grid}>
          <EventSelect
            label={text.fields.otherEvent}
            value={draft.otherId}
            events={events}
            labels={labels}
            onChange={(otherId) => {
              onChange({ ...draft, otherId });
            }}
          />
          <SelectField
            label={text.fields.theirs}
            value={draft.theirs}
            options={endpointOptions(draft.otherId, labels)}
            onChange={(raw) => {
              onChange({ ...draft, theirs: choose<Endpoint>(ENDPOINTS, raw) ?? draft.theirs });
            }}
          />
          <SelectField
            label={text.fields.mine}
            value={draft.mine}
            options={optionsOf(ENDPOINTS, text.fields.endpoints)}
            onChange={(raw) => {
              onChange({ ...draft, mine: choose<Endpoint>(ENDPOINTS, raw) ?? draft.mine });
            }}
          />
          <SelectField
            label={text.fields.form}
            value={draft.form}
            options={[
              { value: '', label: text.fields.chooseForm },
              ...optionsOf(YEAR_COUNT_FORMS, text.fields.forms),
            ]}
            note={text.fields.formNote}
            onChange={(raw) => {
              onChange({ ...draft, form: choose(YEAR_COUNT_FORMS, raw) ?? '' });
            }}
          />
          <CalendarSelect
            value={draft.calendar}
            onChange={(calendar) => {
              onChange({ ...draft, calendar });
            }}
          />
          <TextField
            label={text.fields.years}
            value={draft.years}
            onChange={(years) => {
              onChange({ ...draft, years });
            }}
          />
        </div>
      );
    default:
      return assertNever(draft);
  }
}

/**
 * One timing rule of the event as a card (W6t): the rule in a sentence, the "Means: …" line, and
 * the controls that change it. A rule that is not finished says what is missing instead.
 */
export function EventRuleCard({
  draft,
  ctx,
  events,
  catalog,
  labels,
  error,
  startsEditing,
  onChange,
  onRemove,
}: {
  readonly draft: EventRuleDraft;
  readonly ctx: EventRuleContext;
  /** The events a rule can point at. */
  readonly events: readonly EventListItem[];
  /** The sources the rule can cite. */
  readonly catalog: SourceCatalog;
  readonly labels: EventLabels;
  readonly error: string | undefined;
  readonly startsEditing: boolean;
  readonly onChange: (draft: EventRuleDraft) => void;
  readonly onRemove: () => void;
}) {
  const result = ruleOfDraft(draft, ctx);
  const words = result.ok
    ? eventRuleText(result.rule, ctx, labels)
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
      {draft.kind !== 'kept' && (
        <>
          <Controls draft={draft} ctx={ctx} events={events} labels={labels} onChange={onChange} />
          <SourceCitations
            label={draft.kind === 'date' ? sourcesText.date : sourcesText.rule}
            catalog={catalog}
            value={draft.citations}
            onChange={(citations) => {
              onChange({ ...draft, citations });
            }}
          />
        </>
      )}
    </RuleCardFrame>
  );
}
