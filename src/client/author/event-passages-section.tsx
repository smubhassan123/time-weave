'use client';

import Link from 'next/link';
import { useState } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { ArabicText } from '@/client/components/arabic-text';
import { passageLabel } from '@/shared/authoring';
import { fillTemplate } from '@/shared/helpers';
import type {
  CheckResponse,
  HadithCollection,
  PassageOption,
  PassageRelation,
  WorkspaceEdit,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { passageRoute } from './author-routes';
import {
  defaultRelation,
  linkablePassages,
  passagesOfEvent,
  planChangeLink,
  planLinkPassage,
  planNewPassage,
  planUnlink,
  relationsFor,
} from './event-passages';
import type { EventPassage, LinkFields, LinkPlan } from './event-passages';
import controls from './form-controls.module.css';
import { SelectField, TextAreaField, TextField, choose, optionsOf } from './form-fields';
import local from './passage-editor.module.css';
import { newPassageForm } from './passage-form';
import type { PassageForm, PassageFormErrors } from './passage-form';
import { ReferencePicker } from './reference-picker';

const text = strings.author.passage.event;
const relationWords = strings.author.passage.relations;

/** The relation to show for a passage of this kind: the one chosen, or the one a new link starts with. */
function relationShown(
  kind: PassageOption['reference']['kind'],
  chosen: PassageRelation | '',
): PassageRelation {
  return chosen !== '' && relationsFor(kind).includes(chosen) ? chosen : defaultRelation(kind);
}

/** How a passage is tied to the event, and a note on it: the two things a link states. */
function LinkFieldsInput({
  kind,
  fields,
  onChange,
}: {
  readonly kind: PassageOption['reference']['kind'];
  readonly fields: LinkFields;
  readonly onChange: (fields: LinkFields) => void;
}) {
  return (
    <div className={controls.gridWide}>
      <SelectField
        label={text.relation}
        value={fields.relation}
        options={optionsOf(relationsFor(kind), relationWords)}
        onChange={(raw) => {
          onChange({ ...fields, relation: choose(relationsFor(kind), raw) ?? fields.relation });
        }}
      />
      <TextField
        label={text.note}
        value={fields.note}
        onChange={(note) => {
          onChange({ ...fields, note });
        }}
      />
    </div>
  );
}

/** One linked passage: how it is tied here, the note, and a way to unlink it. */
function LinkedPassage({
  entry,
  collections,
  busy,
  onChange,
  onUnlink,
}: {
  readonly entry: EventPassage;
  readonly collections: readonly HadithCollection[];
  readonly busy: boolean;
  readonly onChange: (fields: LinkFields) => void;
  readonly onUnlink: () => void;
}) {
  const { passage, link } = entry;
  const reference = passageLabel(passage.reference, collections);
  const saved: LinkFields = { relation: link.relation, note: link.note ?? '' };
  const [fields, setFields] = useState<LinkFields>(saved);
  const changed = fields.relation !== saved.relation || fields.note.trim() !== saved.note;
  return (
    <li className={local.row}>
      <div className={local.rowTitle}>
        <Link href={passageRoute(passage.id)} aria-label={fillTemplate(text.open, { reference })}>
          {reference}
        </Link>
        <ArabicText>{passage.arabic}</ArabicText>
      </div>
      <span className={controls.note}>{passage.translation}</span>
      <LinkFieldsInput kind={passage.reference.kind} fields={fields} onChange={setFields} />
      <div className={controls.actions}>
        <button
          type="button"
          className={controls.pillButton}
          disabled={busy || !changed}
          aria-label={fillTemplate(text.saveNoteFor, { reference })}
          onClick={() => {
            onChange(fields);
          }}
        >
          {text.saveNote}
        </button>
        <button type="button" className={controls.pillButton} disabled={busy} onClick={onUnlink}>
          {fillTemplate(text.unlink, { reference })}
        </button>
      </div>
    </li>
  );
}

/** "Link a passage": one that is already here, found by its reference or a word of its meaning. */
function LinkExisting({
  eventId,
  passages,
  collections,
  busy,
  onLink,
}: {
  readonly eventId: string;
  readonly passages: readonly PassageOption[];
  readonly collections: readonly HadithCollection[];
  readonly busy: boolean;
  readonly onLink: (passage: PassageOption, fields: LinkFields) => Promise<boolean>;
}) {
  const words = text.link;
  const [query, setQuery] = useState('');
  const [chosenId, setChosenId] = useState('');
  const [fields, setFields] = useState<LinkFields>({ relation: 'revealed_during', note: '' });
  const offered = linkablePassages(eventId, passages, collections, query);
  const chosen = offered.find((passage) => passage.id === chosenId);
  const kind = chosen?.reference.kind ?? 'quran';
  const shown = { ...fields, relation: relationShown(kind, fields.relation) };
  const era = chosen?.eraKey ?? null;

  return (
    <div className={controls.field} role="group" aria-label={words.heading}>
      <h3 className={controls.sectionTitle}>{words.heading}</h3>
      {passages.length === 0 ? (
        <span className={controls.note}>{words.empty}</span>
      ) : (
        <>
          <TextField
            label={words.search}
            value={query}
            placeholder={words.searchPlaceholder}
            onEnter={() => undefined}
            onChange={setQuery}
          />
          <SelectField
            label={words.choose}
            value={chosen === undefined ? '' : chosen.id}
            options={[
              { value: '', label: words.choose },
              ...offered.map((passage) => ({
                value: passage.id,
                label: `${passageLabel(passage.reference, collections)} · ${passage.translation}`,
              })),
            ]}
            note={offered.length === 0 ? words.none : undefined}
            onChange={(id) => {
              setChosenId(id);
              const next = offered.find((passage) => passage.id === id);
              setFields({ ...fields, relation: defaultRelation(next?.reference.kind ?? 'quran') });
            }}
          />
          {chosen !== undefined && (
            <>
              <LinkFieldsInput kind={kind} fields={shown} onChange={setFields} />
              {era !== null && (
                <span role="alert" className={controls.error}>
                  {fillTemplate(words.inEra, { era: strings.author.passage.eras[era] })}
                </span>
              )}
              <div className={controls.actions}>
                <button
                  type="button"
                  className={controls.pillButton}
                  disabled={busy || era !== null}
                  onClick={() => {
                    void onLink(chosen, shown).then((linked) => {
                      if (linked) {
                        setChosenId('');
                        setQuery('');
                        setFields({ relation: 'revealed_during', note: '' });
                      }
                    });
                  }}
                >
                  {words.add}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

/** "New passage" in place: the reference and the texts, made and linked in one edit, as a draft. */
function MakePassage({
  collections,
  busy,
  onCollectionAdded,
  onMake,
}: {
  readonly collections: readonly HadithCollection[];
  readonly busy: boolean;
  readonly onCollectionAdded: (collection: HadithCollection) => void;
  readonly onMake: (
    form: PassageForm,
    fields: LinkFields,
  ) => Promise<{ errors: PassageFormErrors | null; saved: boolean }>;
}) {
  const words = text.make;
  const texts = strings.author.passage.editor.texts;
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<PassageForm>(newPassageForm);
  const [fields, setFields] = useState<LinkFields>({ relation: 'revealed_during', note: '' });
  const [errors, setErrors] = useState<PassageFormErrors | null>(null);
  const shown = { ...fields, relation: relationShown(form.kind, fields.relation) };

  async function make() {
    const result = await onMake(form, shown);
    setErrors(result.errors);
    if (result.saved) {
      setForm(newPassageForm());
      setFields({ relation: 'revealed_during', note: '' });
      setOpen(false);
    }
  }

  return (
    <div className={controls.field}>
      <div className={controls.actions}>
        <button
          type="button"
          className={controls.addButton}
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
          }}
        >
          {words.open}
        </button>
      </div>
      {open && (
        <div className={controls.newSource} role="group" aria-label={words.open}>
          <ReferencePicker
            form={form}
            errors={errors}
            collections={collections}
            kindLocked={false}
            onChange={(change) => {
              setForm({ ...form, ...change });
            }}
            onCollectionAdded={onCollectionAdded}
          />
          <TextAreaField
            label={texts.arabic}
            value={form.arabic}
            error={errors?.arabic}
            arabic
            onChange={(arabic) => {
              setForm({ ...form, arabic });
            }}
          />
          <TextAreaField
            label={texts.translation}
            value={form.translation}
            error={errors?.translation}
            note={texts.translationNote}
            onChange={(translation) => {
              setForm({ ...form, translation });
            }}
          />
          <LinkFieldsInput kind={form.kind} fields={shown} onChange={setFields} />
          <span className={controls.note}>{words.note}</span>
          <div className={controls.actions}>
            <button
              type="button"
              className={controls.pillButton}
              disabled={busy}
              onClick={() => void make()}
            >
              {words.add}
            </button>
            <button
              type="button"
              className={controls.pillButton}
              onClick={() => {
                setOpen(false);
              }}
            >
              {words.cancel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * The event editor's "Passages" section (M54): the verses and hadith linked to the event, each
 * with how it is tied and a note; a passage already here is linked, a new one is made in place.
 * A passage's links belong to the passage, so each change here is its own edit (like making a
 * sub-event), written at once, and the event must be saved first.
 */
export function EventPassagesSection({
  eventId,
  eventTitle,
  eventSaved,
  passages,
  collections,
  onPassage,
  onCollectionAdded,
  onChecked,
}: {
  readonly eventId: string;
  readonly eventTitle: string;
  /** False for an event that is not saved yet: nothing can be linked to it. */
  readonly eventSaved: boolean;
  readonly passages: readonly PassageOption[];
  readonly collections: readonly HadithCollection[];
  /** A passage as it is now: changed, or made. */
  readonly onPassage: (passage: PassageOption) => void;
  readonly onCollectionAdded: (collection: HadithCollection) => void;
  /** What the check made of the workspace after a change. */
  readonly onChecked: (check: CheckResponse) => void;
}) {
  const [state, save] = useApiAction(authorApi.saveEdit);
  const [error, setError] = useState<string | null>(null);
  const busy = state.status === 'pending';
  const linked = passagesOfEvent(eventId, passages);

  /** Writes the edit; answers whether it was written, and says why not when it was not. */
  async function write(edit: WorkspaceEdit, passage: PassageOption): Promise<boolean> {
    setError(null);
    const result = await save(edit);
    if (!result.ok) {
      setError(fillTemplate(text.error, { message: result.error.message }));
      return false;
    }
    onChecked(result.data.check);
    onPassage(passage);
    return true;
  }

  async function run(plan: LinkPlan): Promise<boolean> {
    if (!plan.ok) {
      setError(plan.message);
      return false;
    }
    return write(plan.edit, plan.passage);
  }

  return (
    <section aria-labelledby="passages-title" className={controls.card}>
      <h2 id="passages-title" className={controls.sectionTitle}>
        {strings.author.event.editor.sections.passages}
      </h2>
      <p className={controls.note}>{text.intro}</p>
      {!eventSaved ? (
        <p className={controls.note}>{text.saveFirst}</p>
      ) : (
        <>
          {linked.length === 0 ? (
            <p className={controls.note}>{text.none}</p>
          ) : (
            <ul className={local.rows}>
              {linked.map((entry) => (
                <LinkedPassage
                  key={`${entry.passage.id}:${entry.link.relation}:${entry.link.note ?? ''}`}
                  entry={entry}
                  collections={collections}
                  busy={busy}
                  onChange={(fields) => {
                    void run(planChangeLink(entry, eventTitle, fields, collections));
                  }}
                  onUnlink={() => {
                    void run(planUnlink(entry, eventTitle, collections));
                  }}
                />
              ))}
            </ul>
          )}
          <LinkExisting
            eventId={eventId}
            passages={passages}
            collections={collections}
            busy={busy}
            onLink={(passage, fields) =>
              run(planLinkPassage(passage, eventId, eventTitle, fields, collections))
            }
          />
          <MakePassage
            collections={collections}
            busy={busy}
            onCollectionAdded={onCollectionAdded}
            onMake={async (form, fields) => {
              const plan = planNewPassage(
                form,
                fields,
                { passageId: crypto.randomUUID(), eventId },
                eventTitle,
                collections,
              );
              if (!plan.ok) {
                setError(plan.message);
                return { errors: plan.errors, saved: false };
              }
              return { errors: null, saved: await write(plan.edit, plan.passage) };
            }}
          />
          {error !== null && (
            <p role="alert" className={controls.error}>
              {error}
            </p>
          )}
        </>
      )}
    </section>
  );
}
