'use client';

import { useState } from 'react';

import { fillTemplate } from '@/shared/helpers';
import type { EventKind, EventListItem } from '@/shared/model';
import { strings } from '@/shared/strings';

import { eventLabels } from './event-labels';
import { EventRuleCard } from './event-rule-card';
import { NEW_RULE_KINDS, insideRuleDraft, newEventRuleDraft } from './event-rules';
import type { EventRuleDraft, NewEventRuleKind } from './event-rules';
import styles from './form-controls.module.css';
import type { SourceCatalog } from './source-citations';

const text = strings.author.event.editor;

/**
 * "2 · When" (W6t section 2): every timing rule of the event as a card, and "+ Add a timing rule"
 * for a date, an order, a gap, a duration, or an age. Under it, one click for each phase puts the
 * event inside it, which is how reading chapters collect events. A missing date stays missing:
 * with no rules the event has no dates.
 */
export function EventRulesSection({
  eventId,
  kind,
  rules,
  events,
  catalog,
  ruleErrors,
  newRuleId,
  onRulesChange,
}: {
  readonly eventId: string;
  readonly kind: EventKind;
  readonly rules: readonly EventRuleDraft[];
  /** The events a rule can point at: every other event, lifespans included. */
  readonly events: readonly EventListItem[];
  /** The sources a rule can cite. */
  readonly catalog: SourceCatalog;
  readonly ruleErrors: Readonly<Record<string, string>>;
  /** A fresh id for a rule the author adds. */
  readonly newRuleId: () => string;
  readonly onRulesChange: (rules: readonly EventRuleDraft[]) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  // Cards added in this visit open for editing; the ones loaded with the page show their words.
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  const labels = eventLabels(events, eventId);
  const ctx = { eventId, kind };
  // The phases this event is not inside yet (a phase is never offered for itself).
  const insideIds = new Set(
    rules.flatMap((rule) =>
      rule.kind === 'order' && rule.relation === 'inside' ? [rule.otherId] : [],
    ),
  );
  const phases = events.filter(
    (event) => event.displayClass === 'phase' && event.id !== eventId && !insideIds.has(event.id),
  );
  // A moment has no length to give.
  const offered = NEW_RULE_KINDS.filter((rule) => kind === 'duration' || rule !== 'duration');

  function add(rule: NewEventRuleKind) {
    const draft = newEventRuleDraft(rule, newRuleId());
    setAdded(new Set([...added, draft.id]));
    onRulesChange([...rules, draft]);
    setMenuOpen(false);
  }

  function addInside(phaseId: string) {
    onRulesChange([...rules, insideRuleDraft(newRuleId(), phaseId)]);
  }

  return (
    <section aria-labelledby="when-title" className={styles.card}>
      <h2 id="when-title" className={styles.sectionTitle}>
        {text.sections.when}
      </h2>
      {rules.length === 0 ? (
        <p className={styles.note}>{text.when.empty}</p>
      ) : (
        <ul className={styles.ruleList}>
          {rules.map((draft) => (
            <EventRuleCard
              key={draft.id}
              draft={draft}
              ctx={ctx}
              events={events}
              catalog={catalog}
              labels={labels}
              error={ruleErrors[draft.id]}
              startsEditing={added.has(draft.id)}
              onChange={(changed) => {
                onRulesChange(rules.map((rule) => (rule.id === draft.id ? changed : rule)));
              }}
              onRemove={() => {
                onRulesChange(rules.filter((rule) => rule.id !== draft.id));
              }}
            />
          ))}
        </ul>
      )}
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.addButton}
          aria-expanded={menuOpen}
          onClick={() => {
            setMenuOpen(!menuOpen);
          }}
        >
          {text.when.add}
        </button>
        <span className={styles.note}>{text.when.addNote}</span>
      </div>
      {phases.length > 0 && (
        <div className={styles.actions}>
          <span className={styles.note}>{text.when.inside}</span>
          {phases.map((phase) => (
            <button
              key={phase.id}
              type="button"
              className={styles.pillButton}
              aria-label={fillTemplate(text.when.insideButton, { title: phase.title })}
              onClick={() => {
                addInside(phase.id);
              }}
            >
              {phase.title}
            </button>
          ))}
        </div>
      )}
      {menuOpen && (
        <div className={styles.actions}>
          {offered.map((rule) => (
            <button
              key={rule}
              type="button"
              className={styles.pillButton}
              onClick={() => {
                add(rule);
              }}
            >
              {text.when.addKinds[rule]}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
