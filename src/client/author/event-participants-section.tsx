'use client';

import { fillTemplate } from '@/shared/helpers';
import type { SimilarEntityCandidate, RoleOption } from '@/shared/model';
import { strings } from '@/shared/strings';

import { newParticipantDraft } from './event-participants';
import type { ParticipantDraft } from './event-participants';
import styles from './form-controls.module.css';
import { SelectField, TextField } from './form-fields';

const text = strings.author.event.editor.who;

function ParticipantRow({
  draft,
  isSaved,
  entities,
  roles,
  error,
  onChange,
  onRemove,
}: {
  readonly draft: ParticipantDraft;
  /** A saved participation keeps its entity; only a new row chooses one. */
  readonly isSaved: boolean;
  readonly entities: readonly SimilarEntityCandidate[];
  readonly roles: readonly RoleOption[];
  readonly error: string | undefined;
  readonly onChange: (draft: ParticipantDraft) => void;
  readonly onRemove: () => void;
}) {
  const name = entities.find((entity) => entity.id === draft.entityId)?.displayName ?? '';
  const role = roles.find((option) => option.key === draft.roleKey);
  return (
    <li className={styles.ruleCard}>
      <div className={styles.grid}>
        <SelectField
          label={text.entity}
          value={draft.entityId}
          disabled={isSaved}
          options={[
            { value: '', label: text.entityChoose },
            ...entities.map((entity) => ({ value: entity.id, label: entity.displayName })),
          ]}
          onChange={(entityId) => {
            onChange({ ...draft, entityId });
          }}
        />
        <SelectField
          label={text.role}
          value={draft.roleKey}
          // An archived role is offered only to the one who already has it.
          options={roles
            .filter((option) => !option.archived || option.key === draft.roleKey)
            .map((option) => ({ value: option.key, label: option.label }))}
          onChange={(roleKey) => {
            onChange({ ...draft, roleKey });
          }}
        />
        <TextField
          label={text.roleLabel}
          value={draft.roleLabel}
          note={text.roleLabelNote}
          onChange={(roleLabel) => {
            onChange({ ...draft, roleLabel });
          }}
        />
        <TextField
          label={text.headline}
          value={draft.headline}
          note={text.headlineNote}
          onChange={(headline) => {
            onChange({ ...draft, headline });
          }}
        />
      </div>
      <label className={styles.checkbox}>
        <input
          type="checkbox"
          checked={draft.impliedRulesEnabled}
          disabled={role?.timingProperty === 'none'}
          onChange={(event) => {
            onChange({ ...draft, impliedRulesEnabled: event.target.checked });
          }}
        />
        {text.implied}
      </label>
      {role !== undefined && (
        <span className={styles.note}>{text.impliedRules[role.timingProperty]}</span>
      )}
      {error !== undefined && (
        <span role="alert" className={styles.error}>
          {error}
        </span>
      )}
      <div className={styles.ruleActions}>
        <button
          type="button"
          className={styles.pillButton}
          aria-label={fillTemplate(text.removeLabel, { name: name === '' ? text.entity : name })}
          onClick={onRemove}
        >
          {text.remove}
        </button>
      </div>
    </li>
  );
}

/**
 * "3 · Who was there, and each one's part" (W6t section 3): a row for each person, polity, or
 * group with their role, the headline of their part, and the switch for the timing rule the role
 * implies. Their account of the event is written in M27's editor, and is kept as it is here.
 */
export function EventParticipantsSection({
  participants,
  savedIds,
  entities,
  roles,
  errors,
  newParticipationId,
  onChange,
}: {
  readonly participants: readonly ParticipantDraft[];
  /** The ids of the participations already saved, whose entity cannot change. */
  readonly savedIds: ReadonlySet<string>;
  readonly entities: readonly SimilarEntityCandidate[];
  readonly roles: readonly RoleOption[];
  readonly errors: Readonly<Record<string, string>>;
  readonly newParticipationId: () => string;
  readonly onChange: (participants: readonly ParticipantDraft[]) => void;
}) {
  return (
    <section aria-labelledby="who-title" className={styles.card}>
      <h2 id="who-title" className={styles.sectionTitle}>
        {strings.author.event.editor.sections.who}
      </h2>
      {participants.length === 0 ? (
        <p className={styles.note}>{text.empty}</p>
      ) : (
        <ul className={styles.ruleList}>
          {participants.map((draft) => (
            <ParticipantRow
              key={draft.id}
              draft={draft}
              isSaved={savedIds.has(draft.id)}
              entities={entities}
              roles={roles}
              error={errors[draft.id]}
              onChange={(changed) => {
                onChange(participants.map((row) => (row.id === draft.id ? changed : row)));
              }}
              onRemove={() => {
                onChange(participants.filter((row) => row.id !== draft.id));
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
            onChange([...participants, newParticipantDraft(newParticipationId(), participants)]);
          }}
        >
          {text.add}
        </button>
      </div>
      <p className={styles.note}>{text.note}</p>
    </section>
  );
}
