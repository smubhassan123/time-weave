'use client';

import { useState } from 'react';

import { entityTypeConventions } from '@/shared/conventions';
import { fillTemplate } from '@/shared/helpers';
import type { EntityType } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './form-controls.module.css';
import { newRuleDraft } from './lifespan-rules';
import type { LifespanRuleDraft, NewRuleKind } from './lifespan-rules';
import { RuleCard } from './rule-card';
import type { SourceCatalog } from './source-citations';

const text = strings.author.entity.editor;

/**
 * "Birth and death" (W14 section 3), or "Founding and end": the rules on the lifespan, and the
 * flag for an entity that still exists. A missing date stays missing: with no rules the
 * lifespan has no dates.
 */
export function LifespanSection({
  entityType,
  lifespanEventId,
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
  const titleId = `lifespan-${entityType}`;

  function add(kind: NewRuleKind) {
    const draft = newRuleDraft(kind, newRuleId());
    setAdded(new Set([...added, draft.id]));
    onRulesChange([...rules, draft]);
  }

  return (
    <section aria-labelledby={titleId} className={styles.card}>
      <h2 id={titleId} className={styles.sectionTitle}>
        {fillTemplate(text.sections.lifespan, { start, end: end.toLowerCase() })}
      </h2>
      {rules.length === 0 ? (
        <p className={styles.note}>{text.lifespan.empty}</p>
      ) : (
        <ul className={styles.ruleList}>
          {rules.map((draft) => (
            <RuleCard
              key={draft.id}
              draft={draft}
              entityType={entityType}
              lifespanEventId={lifespanEventId}
              catalog={catalog}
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
      {ongoingError !== undefined && (
        <p role="alert" className={styles.error}>
          {ongoingError}
        </p>
      )}
    </section>
  );
}
