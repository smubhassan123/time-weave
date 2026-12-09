'use client';

import { useState } from 'react';

import type { RichTextFieldEditorProps } from '@/client/components/rich-text-editor/rich-text-field-editor';
import type { TextWorld } from '@/client/components/rich-text-editor/text-summary';
import type { TextRange } from '@/shared/editor';
import { fillTemplate, plural } from '@/shared/helpers';
import type { RoleOption, SimilarEntityCandidate } from '@/shared/model';
import { strings } from '@/shared/strings';

import { AccountEditor } from './account-editor';
import { participationAnchor } from './author-routes';
import type { ParticipantFlag } from './event-import';
import { moveParticipant, newParticipantDraft, roleChoices } from './event-participants';
import type { ParticipantDraft } from './event-participants';
import styles from './form-controls.module.css';
import { SelectField, TextField } from './form-fields';
import type { PerspectivePreview } from './perspective-preview';
import { PerspectivePreviewPanel } from './perspective-preview-panel';
import type { SourceCatalog } from './source-citations';
import { SourceCitations } from './source-citations-field';
import { SubEventForm } from './sub-event-form';

const text = strings.author.event.editor.who;
const fileText = strings.author.event.editor.importFile;

/** What the account editors offer to mention, link, and cite, and where a new person is added. */
export type AccountEditorWorld = Pick<
  RichTextFieldEditorProps<'account'>,
  'people' | 'events' | 'sources' | 'addPerson' | 'fullScreenContext'
> & {
  /** The sources an account's cite control offers, and where a new one is made. */
  readonly catalog: SourceCatalog;
};

/** What a row needs from the event it is in, to preview and to make a sub-event. */
export interface PartsOfEvent {
  readonly title: string;
  /** The saved event; `null` before its first save, when the rules have nothing to say about it. */
  readonly eventId: string | null;
  /** The perspective view of the draft for one entity. */
  readonly previewAs: (entityId: string) => PerspectivePreview;
  /** Draws the preview: the people, events, and sources a text can point at. */
  readonly world: TextWorld;
  /** False while the event has changes that are not saved: a sub-event is made from what is saved. */
  readonly canMakeSubEvent: boolean;
  /** Makes the sub-event; answers with what went wrong, or `null` when it was made. */
  readonly makeSubEvent: (request: {
    readonly participationId: string;
    readonly title: string;
    readonly range: TextRange | null;
  }) => Promise<string | null>;
}

/** The sources an account cites, in words: "1 source", "3 sources", or "no sources". */
const sourceWords = (count: number): string =>
  count === 0 ? text.summary.noSources : plural(count, text.summary.sources);

function ParticipantRow({
  draft,
  isFirst,
  isLast,
  isSaved,
  startsOpen,
  revision,
  editorKey,
  saved,
  entities,
  roles,
  world,
  event,
  error,
  flag,
  onChange,
  onMove,
  onRemove,
}: {
  readonly draft: ParticipantDraft;
  readonly isFirst: boolean;
  readonly isLast: boolean;
  /** A saved participation keeps its entity; only a new row chooses one. */
  readonly isSaved: boolean;
  /** True for a row whose account is a working copy from an earlier visit: it shows it. */
  readonly startsOpen: boolean;
  /** The revision of the saved participation, where its working copy starts from. */
  readonly revision: number | null;
  /** Changes when the saved account changes under the editor, so the editor starts again. */
  readonly editorKey: number;
  readonly entities: readonly SimilarEntityCandidate[];
  readonly roles: readonly RoleOption[];
  readonly world: AccountEditorWorld;
  readonly event: PartsOfEvent;
  readonly error: string | undefined;
  /** What a dropped file named that the row could not take: the person or the role still to choose. */
  readonly flag: ParticipantFlag | undefined;
  readonly onChange: (draft: ParticipantDraft) => void;
  readonly onMove: (direction: 'up' | 'down') => void;
  readonly onRemove: () => void;
  /** The account of the participation as saved, which "unsaved" is measured against. */
  readonly saved: ParticipantDraft['narrative'];
}) {
  const [open, setOpen] = useState(startsOpen);
  const [previewing, setPreviewing] = useState(false);
  const [givingDate, setGivingDate] = useState(false);
  // The selection belongs to the editor that reported it: a new editor has none.
  const [selected, setSelected] = useState<{ key: number; range: TextRange | null }>({
    key: editorKey,
    range: null,
  });
  const selection = selected.key === editorKey ? selected.range : null;
  const [problem, setProblem] = useState<string | null>(null);
  const name = entities.find((entity) => entity.id === draft.entityId)?.displayName ?? '';
  const label = name === '' ? text.entity : name;
  const role = roles.find((option) => option.key === draft.roleKey);
  // "Account · 1 source", or "Add account" for a part with neither an account nor sources.
  const summary =
    draft.narrative === null && draft.citations.length === 0
      ? text.summary.noAccount
      : `${draft.narrative === null ? text.summary.noAccount : text.summary.account} · ${sourceWords(draft.citations.length)}`;
  return (
    <li id={participationAnchor(draft.id)} className={styles.ruleCard}>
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
          options={roleChoices(roles, draft.roleKey)}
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
          onChange={(change) => {
            onChange({ ...draft, impliedRulesEnabled: change.target.checked });
          }}
        />
        {text.implied}
      </label>
      {role !== undefined && (
        <span className={styles.note}>{text.impliedRules[role.timingProperty]}</span>
      )}
      {flag !== undefined && flag.person !== null && draft.entityId === '' && (
        <span className={styles.note}>
          {fillTemplate(fileText.unmatchedPerson[flag.person.reason], {
            name: flag.person.name,
            role: flag.person.role,
          })}{' '}
          {world.addPerson !== null && (
            <button
              type="button"
              className={styles.pillButton}
              onClick={() => {
                const { addPerson } = world;
                void addPerson?.(flag.name).then((entityId) => {
                  if (entityId !== null) {
                    onChange({ ...draft, entityId });
                  }
                });
              }}
            >
              {fillTemplate(strings.richTextEditor.picker.newPersonNamed, { name: flag.name })}
            </button>
          )}
        </span>
      )}
      {flag !== undefined && flag.role !== null && draft.roleKey === '' && (
        <span className={styles.note}>
          {fillTemplate(fileText.unmatchedRole, { role: flag.role, name: flag.name })}
        </span>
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
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
            setSelected({ key: editorKey, range: null });
          }}
        >
          {`${summary} ${open ? '▴' : '▾'}`}
        </button>
        <button
          type="button"
          className={styles.pillButton}
          disabled={isFirst}
          aria-label={fillTemplate(text.moveUpLabel, { name: label })}
          onClick={() => {
            onMove('up');
          }}
        >
          {text.moveUp}
        </button>
        <button
          type="button"
          className={styles.pillButton}
          disabled={isLast}
          aria-label={fillTemplate(text.moveDownLabel, { name: label })}
          onClick={() => {
            onMove('down');
          }}
        >
          {text.moveDown}
        </button>
        <button
          type="button"
          className={styles.pillButton}
          aria-label={fillTemplate(text.removeLabel, { name: label })}
          onClick={onRemove}
        >
          {text.remove}
        </button>
      </div>
      {open && (
        <div className={styles.dateFields}>
          <AccountEditor
            key={editorKey}
            label={`${text.account.label}: ${label}`}
            value={draft.narrative}
            saved={saved}
            onChange={(narrative) => {
              onChange({ ...draft, narrative });
            }}
            onProblem={setProblem}
            onSelectionChange={(range) => {
              setSelected({ key: editorKey, range });
            }}
            people={world.people}
            events={world.events}
            sources={world.sources}
            addPerson={world.addPerson}
            workingCopy={
              isSaved && revision !== null
                ? {
                    targetType: 'participation',
                    targetId: draft.id,
                    field: 'narrative',
                    baseRevision: revision,
                  }
                : null
            }
            restored={startsOpen}
            fullScreenContext={world.fullScreenContext}
          />
          <span className={styles.note}>{text.account.note}</span>
          <SourceCitations
            label={text.account.sources}
            catalog={world.catalog}
            value={draft.citations}
            onChange={(citations) => {
              onChange({ ...draft, citations });
            }}
          />
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.pillButton}
              disabled={draft.entityId === ''}
              aria-expanded={previewing}
              onClick={() => {
                setPreviewing(!previewing);
              }}
            >
              {fillTemplate(text.previewAs, { name: label })}
            </button>
            {draft.narrative !== null && (
              <button
                type="button"
                className={styles.pillButton}
                aria-expanded={givingDate}
                onClick={() => {
                  setGivingDate(!givingDate);
                }}
              >
                {text.giveDate}
              </button>
            )}
          </div>
          {previewing && (
            <PerspectivePreviewPanel
              preview={event.previewAs(draft.entityId)}
              eventId={event.eventId}
              world={event.world}
              onClose={() => {
                setPreviewing(false);
              }}
            />
          )}
          {givingDate && draft.narrative !== null && (
            <SubEventForm
              eventTitle={event.title}
              selection={selection}
              canMake={isSaved && problem === null && event.canMakeSubEvent}
              onMake={(request) => event.makeSubEvent({ participationId: draft.id, ...request })}
            />
          )}
        </div>
      )}
    </li>
  );
}

/**
 * "3 · Who was there, and each one's part" (W6t section 3): a row for each person, polity, or
 * group with their role, the headline of their part, and the switch for the timing rule the role
 * implies. A row opens to the account of their part (the narrative tool set) and the sources for
 * it, "Preview as" them, and "Give this part its own date…", which makes the part a sub-event.
 * The order of the rows is the order readers see, and each row can move up or down.
 */
export function EventParticipantsSection({
  participants,
  saved,
  revisions,
  restoredIds,
  editorKey,
  entities,
  roles,
  world,
  event,
  errors,
  flags,
  newParticipationId,
  onChange,
}: {
  readonly participants: readonly ParticipantDraft[];
  /** The participations as last saved, by id: their entity cannot change, and nor can what "unsaved" means. */
  readonly saved: ReadonlyMap<string, ParticipantDraft>;
  /** The revision each saved participation is at. */
  readonly revisions: Readonly<Record<string, number>>;
  /** The participations whose account is a working copy from an earlier visit. */
  readonly restoredIds: ReadonlySet<string>;
  readonly editorKey: number;
  readonly entities: readonly SimilarEntityCandidate[];
  readonly roles: readonly RoleOption[];
  readonly world: AccountEditorWorld;
  readonly event: PartsOfEvent;
  readonly errors: Readonly<Record<string, string>>;
  /** The rows a dropped file left something to fix in, by participation id. */
  readonly flags: Readonly<Record<string, ParticipantFlag>>;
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
          {participants.map((draft, index) => (
            <ParticipantRow
              key={draft.id}
              draft={draft}
              isFirst={index === 0}
              isLast={index === participants.length - 1}
              isSaved={saved.has(draft.id)}
              startsOpen={restoredIds.has(draft.id)}
              revision={revisions[draft.id] ?? null}
              editorKey={editorKey}
              saved={saved.get(draft.id)?.narrative ?? null}
              entities={entities}
              roles={roles}
              world={world}
              event={event}
              error={errors[draft.id]}
              flag={flags[draft.id]}
              onChange={(changed) => {
                onChange(participants.map((row) => (row.id === draft.id ? changed : row)));
              }}
              onMove={(direction) => {
                onChange(moveParticipant(participants, draft.id, direction));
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
      <p className={styles.note}>{text.orderNote}</p>
    </section>
  );
}
