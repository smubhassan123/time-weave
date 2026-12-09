'use client';

import { entityTypeConventions } from '@/shared/conventions';
import { assertNever } from '@/shared/helpers';
import { sourceCalendarSchema } from '@/shared/model';
import type { Endpoint, EventListItem, SourceCalendar } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateFields } from './date-fields';
import type { EventLabels } from './event-labels';
import { eventRuleText } from './event-rule-text';
import {
  DIRECTIONS,
  ELAPSED_UNITS,
  ORDER_RELATIONS,
  YEAR_FORMS,
  comparesEndpoints,
  gapEndpointsOf,
  ruleOfDraft,
} from './event-rules';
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
const ENDPOINTS = ['start', 'end'] as const;

/** The events the author most often places others inside: phases and periods. */
const isPeriod = (event: EventListItem): boolean =>
  event.displayClass === 'phase' || event.displayClass === 'period';

/**
 * The event pickers' options: a choice to make first, then each event by its title. `self` offers
 * this event too (its own start against its own end), and `periodsFirst` puts the phases and
 * periods ahead of the rest.
 */
function eventOptions(
  events: readonly EventListItem[],
  labels: EventLabels,
  ctx: EventRuleContext,
  { self, periodsFirst = false }: { readonly self: boolean; readonly periodsFirst?: boolean },
) {
  const listed = periodsFirst
    ? [...events.filter(isPeriod), ...events.filter((event) => !isPeriod(event))]
    : events;
  // The entity editor lists its own lifespan event among the others.
  const offerSelf = self && !events.some((event) => event.id === ctx.eventId);
  return [
    { value: '', label: text.fields.chooseEvent },
    ...(offerSelf ? [{ value: ctx.eventId, label: text.fields.thisEvent }] : []),
    ...listed.map((event) => ({ value: event.id, label: labels.title(event.id) })),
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

interface Pickers {
  readonly ctx: EventRuleContext;
  readonly events: readonly EventListItem[];
  readonly labels: EventLabels;
}

function EventSelect({
  label,
  value,
  self,
  periodsFirst,
  pickers: { ctx, events, labels },
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  /** This event can be chosen too. */
  readonly self: boolean;
  readonly periodsFirst?: boolean;
  readonly pickers: Pickers;
  readonly onChange: (eventId: string) => void;
}) {
  return (
    <SelectField
      label={label}
      value={value}
      options={eventOptions(events, labels, ctx, {
        self: self || value === ctx.eventId,
        ...(periodsFirst === undefined ? {} : { periodsFirst }),
      })}
      onChange={onChange}
    />
  );
}

/** This event's point and the other event's: the two endpoints a rule runs between. */
function EndpointSelects({
  mine,
  theirs,
  otherId,
  pickers: { ctx, labels },
  onChange,
}: {
  readonly mine: Endpoint;
  readonly theirs: Endpoint;
  readonly otherId: string;
  readonly pickers: Pickers;
  readonly onChange: (endpoints: { mine: Endpoint; theirs: Endpoint }) => void;
}) {
  return (
    <>
      <SelectField
        label={text.fields.mine}
        value={mine}
        options={endpointOptions(ctx.eventId, labels)}
        onChange={(raw) => {
          onChange({ mine: choose<Endpoint>(ENDPOINTS, raw) ?? mine, theirs });
        }}
      />
      <SelectField
        label={text.fields.theirs}
        value={theirs}
        options={endpointOptions(otherId, labels)}
        onChange={(raw) => {
          onChange({ mine, theirs: choose<Endpoint>(ENDPOINTS, raw) ?? theirs });
        }}
      />
    </>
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
  pickers,
  onChange,
}: {
  readonly draft: EventRuleDraft;
  readonly pickers: Pickers;
  readonly onChange: (draft: EventRuleDraft) => void;
}) {
  const { ctx } = pickers;
  switch (draft.kind) {
    case 'date':
      return (
        <>
          {ctx.kind === 'duration' && (
            <SelectField
              label={text.date.target}
              value={draft.endpoint}
              options={
                pickers.labels.lifespanOf(ctx.eventId) === null
                  ? optionsOf(ENDPOINTS, text.date.targets)
                  : endpointOptions(ctx.eventId, pickers.labels)
              }
              onChange={(raw) => {
                onChange({ ...draft, endpoint: choose(ENDPOINTS, raw) ?? draft.endpoint });
              }}
            />
          )}
          <DateFields
            forRule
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
          <EventSelect
            label={text.fields.otherEvent}
            value={draft.otherId}
            self={comparesEndpoints(draft.relation)}
            periodsFirst={draft.relation === 'inside'}
            pickers={pickers}
            onChange={(otherId) => {
              onChange({ ...draft, otherId });
            }}
          />
          {comparesEndpoints(draft.relation) && (
            <EndpointSelects
              mine={draft.mine}
              theirs={draft.theirs}
              otherId={draft.otherId}
              pickers={pickers}
              onChange={(endpoints) => {
                onChange({ ...draft, ...endpoints });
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
              options={optionsOf(DIRECTIONS, text.fields.directions)}
              onChange={(raw) => {
                const direction = choose(DIRECTIONS, raw) ?? draft.direction;
                onChange({ ...draft, direction, ...gapEndpointsOf(direction) });
              }}
            />
            <EventSelect
              label={text.fields.otherEvent}
              value={draft.otherId}
              self
              pickers={pickers}
              onChange={(otherId) => {
                onChange({ ...draft, otherId });
              }}
            />
            <EndpointSelects
              mine={draft.mine}
              theirs={draft.theirs}
              otherId={draft.otherId}
              pickers={pickers}
              onChange={(endpoints) => {
                onChange({ ...draft, ...endpoints });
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
    case 'years':
      return (
        <div className={styles.grid}>
          <SelectField
            label={text.fields.direction}
            value={draft.direction}
            options={optionsOf(DIRECTIONS, text.fields.directions)}
            onChange={(raw) => {
              onChange({ ...draft, direction: choose(DIRECTIONS, raw) ?? draft.direction });
            }}
          />
          <EventSelect
            label={text.fields.otherEvent}
            value={draft.otherId}
            self
            pickers={pickers}
            onChange={(otherId) => {
              onChange({ ...draft, otherId });
            }}
          />
          <EndpointSelects
            mine={draft.mine}
            theirs={draft.theirs}
            otherId={draft.otherId}
            pickers={pickers}
            onChange={(endpoints) => {
              onChange({ ...draft, ...endpoints });
            }}
          />
          <SelectField
            label={text.fields.form}
            value={draft.form}
            options={[
              { value: '', label: text.fields.chooseForm },
              ...optionsOf(YEAR_FORMS, text.fields.forms),
            ]}
            note={text.fields.formNote}
            onChange={(raw) => {
              onChange({ ...draft, form: choose(YEAR_FORMS, raw) ?? '' });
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
      ruleId={draft.id}
      words={words}
      cited={citedLine(draft.citations, catalog.sources)}
      error={error}
      startsEditing={startsEditing}
      onRemove={onRemove}
    >
      <Controls draft={draft} pickers={{ ctx, events, labels }} onChange={onChange} />
      <SourceCitations
        label={draft.kind === 'date' ? sourcesText.date : sourcesText.rule}
        catalog={catalog}
        value={draft.citations}
        onChange={(citations) => {
          onChange({ ...draft, citations });
        }}
      />
    </RuleCardFrame>
  );
}
