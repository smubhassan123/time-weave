'use client';

import { useState } from 'react';

import { entityTypeConventions } from '@/shared/conventions';
import { fillTemplate } from '@/shared/helpers';
import type { EntityType, EventListItem } from '@/shared/model';
import { strings } from '@/shared/strings';

import { eventLabels } from './event-labels';
import { EventRuleCard } from './event-rule-card';
import styles from './form-controls.module.css';
import { LINK_RULE_KINDS, newLinkRuleDraft, newRuleDraft } from './lifespan-rules';
import type { LifespanRuleDraft, LinkRuleKind, NewRuleKind } from './lifespan-rules';
import { RuleCard } from './rule-card';
import type { SourceCatalog } from './source-citations';

const text = strings.author.entity.editor;

/**
 * "Birth and death" (W14 section 3), or "Founding and end": the rules on the lifespan, and the
 * flag for an entity that still exists. A missing date stays missing: with no rules the
 * lifespan has no dates. Rules that tie the lifespan to another event (order, gaps, ages at an
 * event, years after) are edited here too, as the event editor edits them.
 */
export function LifespanSection({
  entityType,
  lifespanEventId,
  name,
  events,
  catalog,
  rules,
  isOngoing,
  ruleErrors,
  ongoingError,
  newRuleId,
  onRulesChange,
  onOngoingChange,
}: {
  readonly entityType: EntityType;
  readonly lifespanEventId: string;
  /** What the entity is called, which words its lifespan in the rules ("the birth of ʿAlī"). */
  readonly name: string;
  /** The events a rule can point at. */
  readonly events: readonly EventListItem[];
  /** The sources a rule can cite. */
  readonly catalog: SourceCatalog;
  readonly rules: readonly LifespanRuleDraft[];
  readonly isOngoing: boolean;
  readonly ruleErrors: Readonly<Record<string, string>>;
  readonly ongoingError: string | undefined;
  /** A fresh id for a rule the author adds. */
  readonly newRuleId: () => string;
  readonly onRulesChange: (rules: readonly LifespanRuleDraft[]) => void;
  readonly onOngoingChange: (isOngoing: boolean) => void;
}) {
  const { lifespan, canBeOngoing } = entityTypeConventions[entityType];
  const start = lifespan.start.label;
  const end = lifespan.end.label;
  // Cards added in this visit open for editing; the ones loaded with the page show their words.
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  const [linkMenuOpen, setLinkMenuOpen] = useState(false);
  const titleId = `lifespan-${entityType}`;
  // The lifespan event is among the events the rules name, though it may not be saved yet.
  const lifespanEvents = [
    {
      id: lifespanEventId,
      title: '',
      titleAr: null,
      kind: 'duration',
      displayClass: 'lifespan',
      readiness: 'draft',
      lifespanOf: { entityType, name },
      participantIds: [],
    } satisfies EventListItem,
    ...events.filter((event) => event.id !== lifespanEventId),
  ];
  const labels = eventLabels(lifespanEvents);
  const ctx = { eventId: lifespanEventId, kind: 'duration' } as const;

  function addDraft(draft: LifespanRuleDraft) {
    setAdded(new Set([...added, draft.id]));
    onRulesChange([...rules, draft]);
  }

  function add(kind: NewRuleKind) {
    addDraft(newRuleDraft(kind, newRuleId()));
  }

  function addLink(kind: LinkRuleKind) {
    addDraft(newLinkRuleDraft(kind, newRuleId()));
    setLinkMenuOpen(false);
  }

  const changeRule = (changed: LifespanRuleDraft) => {
    onRulesChange(rules.map((rule) => (rule.id === changed.id ? changed : rule)));
  };
  const removeRule = (id: string) => {
    onRulesChange(rules.filter((rule) => rule.id !== id));
  };

  return (
    <section aria-labelledby={titleId} className={styles.card}>
      <h2 id={titleId} className={styles.sectionTitle}>
        {fillTemplate(text.sections.lifespan, { start, end: end.toLowerCase() })}
      </h2>
      {rules.length === 0 ? (
        <p className={styles.note}>{text.lifespan.empty}</p>
      ) : (
        <ul className={styles.ruleList}>
          {rules.map((draft) =>
            draft.kind === 'age' ? (
              <RuleCard
                key={draft.id}
                draft={draft}
                entityType={entityType}
                lifespanEventId={lifespanEventId}
                catalog={catalog}
                error={ruleErrors[draft.id]}
                startsEditing={added.has(draft.id)}
                onChange={changeRule}
                onRemove={() => {
                  removeRule(draft.id);
                }}
              />
            ) : (
              <EventRuleCard
                key={draft.id}
                draft={draft}
                ctx={ctx}
                events={lifespanEvents}
                catalog={catalog}
                labels={labels}
                error={ruleErrors[draft.id]}
                startsEditing={added.has(draft.id)}
                onChange={changeRule}
                onRemove={() => {
                  removeRule(draft.id);
                }}
              />
            ),
          )}
        </ul>
      )}
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.addButton}
          onClick={() => {
            add('start');
          }}
        >
          {fillTemplate(text.lifespan.addDate, { name: start })}
        </button>
        {!isOngoing && (
          <>
            <button
              type="button"
              className={styles.addButton}
              onClick={() => {
                add('end');
              }}
            >
              {fillTemplate(text.lifespan.addDate, { name: end })}
            </button>
            <button
              type="button"
              className={styles.addButton}
              onClick={() => {
                add('age');
              }}
            >
              {fillTemplate(text.lifespan.addAge, { end: end.toLowerCase() })}
            </button>
          </>
        )}
        <button
          type="button"
          className={styles.addButton}
          aria-expanded={linkMenuOpen}
          onClick={() => {
            setLinkMenuOpen(!linkMenuOpen);
          }}
        >
          {text.lifespan.addLink}
        </button>
        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={canBeOngoing && isOngoing}
            disabled={!canBeOngoing}
            onChange={(event) => {
              onOngoingChange(event.target.checked);
            }}
          />
          {text.lifespan.ongoing}
        </label>
      </div>
      {linkMenuOpen && (
        <div className={styles.actions}>
          {LINK_RULE_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              className={styles.pillButton}
              onClick={() => {
                addLink(kind);
              }}
            >
              {text.lifespan.addLinkKinds[kind]}
            </button>
          ))}
        </div>
      )}
      {ongoingError !== undefined && (
        <p role="alert" className={styles.error}>
          {ongoingError}
        </p>
      )}
    </section>
  );
}
