'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { SyntheticEvent } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { RichTextFieldEditor } from '@/client/components/rich-text-editor/rich-text-field-editor';
import { reloadPage } from '@/client/helpers/reload-page';
import { passageLabel } from '@/shared/authoring';
import { fillTemplate } from '@/shared/helpers';
import { findSameReference, passageEraKeySchema } from '@/shared/model';
import type { HadithCollection, PassageEditorData, PassageEditorOptions } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ArchiveItemControl } from './archive-item-control';
import asideStyles from './aside.module.css';
import { useAuthorCheck } from './author-check';
import { authorRoutes, eventRoute, passageRoute } from './author-routes';
import { CheckCard } from './check-card';
import styles from './editor-layout.module.css';
import controls from './form-controls.module.css';
import { SelectField, TextAreaField, choose, optionsOf } from './form-fields';
import { planPassageEdit } from './passage-edit';
import type { PassageEditPlan } from './passage-edit';
import local from './passage-editor.module.css';
import {
  formOfPassage,
  hasPassageErrors,
  newPassageForm,
  referenceOfForm,
  samePassageForm,
  withNoteDraft,
} from './passage-form';
import type { PassageForm, PassageFormErrors } from './passage-form';
import { ReadinessBadge, ReadinessControls } from './readiness-controls';
import { ReferencePicker } from './reference-picker';
import { SourceCitations } from './source-citations-field';
import { useReleasePin } from './use-release-pin';
import { useSaveOnLeave } from './use-save-on-leave';
import { useSourceCatalog } from './use-source-catalog';

const text = strings.author.passage.editor;
const ERAS = passageEraKeySchema.options;

function errorMessages(errors: PassageFormErrors): string[] {
  return Object.values(errors).filter((message): message is string => message !== undefined);
}

/**
 * The passage editor (M54): the reference, the Arabic text and the meaning in the author's own
 * words, where it belongs, a note, and its source. A new passage (`data` is `null`) is created;
 * a saved one is edited in place. Saving posts one workspace edit and shows what the check made
 * of it. The events a passage is linked to are changed from the event's own page.
 */
export function PassageEditor({
  data,
  options,
}: {
  readonly data: PassageEditorData | null;
  readonly options: PassageEditorOptions;
}) {
  const router = useRouter();
  const { check, report } = useAuthorCheck();
  const [saveState, save] = useApiAction(authorApi.saveEdit);
  const [passageId] = useState(() => data?.id ?? crypto.randomUUID());
  const [baseline, setBaseline] = useState<PassageForm | null>(() =>
    data === null ? null : formOfPassage(data),
  );
  const [form, setForm] = useState<PassageForm>(() =>
    data === null ? newPassageForm() : withNoteDraft(formOfPassage(data), data),
  );
  const [errors, setErrors] = useState<PassageFormErrors | null>(null);
  const [pin, pinSaved] = useReleasePin(data?.pin ?? null);
  const [revision, setRevision] = useState<number | null>(data?.revision ?? null);
  const [noteProblem, setNoteProblem] = useState<string | null>(null);
  const [collections, setCollections] = useState<readonly HadithCollection[]>(
    options.catalog.collections,
  );
  const { catalog, withNew, saved: sourcesSaved } = useSourceCatalog(options.sources);
  const links = data?.links ?? [];

  const saving = saveState.status === 'pending';
  const unchanged = baseline !== null && samePassageForm(form, baseline);
  const status = saving
    ? text.saving
    : baseline === null
      ? text.notSaved
      : unchanged
        ? text.saved
        : text.unsaved;
  const saveError =
    saveState.status === 'done' && !saveState.result.ok ? saveState.result.error : null;
  const reference = referenceOfForm(form);
  const title = reference === null ? text.newTitle : passageLabel(reference, collections);
  const savedReference = baseline === null ? null : referenceOfForm(baseline);
  const savedTitle = savedReference === null ? title : passageLabel(savedReference, collections);
  const same =
    reference === null ? [] : findSameReference(reference, options.catalog.passages, passageId);
  const events = new Map(options.events.map((event) => [event.id, event.title]));
  const fullScreenContext = {
    back: strings.richTextEditor.fullScreen.back,
    subtitle: fillTemplate(strings.richTextEditor.fullScreen.subtitle, {
      event: title,
      state: status,
    }),
  };

  // "Discard unsaved edits": the form is as last saved again; the note follows it.
  function resetForm() {
    if (baseline !== null) {
      setForm(baseline);
      setErrors(null);
    }
  }

  function update(change: Partial<PassageForm>) {
    setForm({ ...form, ...change });
  }

  function plan(next: PassageForm, from: PassageForm | null): PassageEditPlan {
    return planPassageEdit(next, from, passageId, links.length, collections);
  }

  // Leaving with a note that was never saved writes it as a version; the rest of the form stays
  // as it was last saved.
  const skipLeaveSave = useSaveOnLeave(() => {
    if (baseline === null || noteProblem !== null) {
      return null;
    }
    const result = plan({ ...baseline, note: form.note }, baseline);
    return result.ok ? result.edit : null;
  });

  async function submit(submitEvent: SyntheticEvent) {
    submitEvent.preventDefault();
    if (noteProblem !== null) {
      return;
    }
    const result = plan(form, baseline);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors(null);
    if (result.edit === null) {
      return;
    }
    const edit = withNew(result.edit);
    const submitted = form;
    const answer = await save(edit);
    if (!answer.ok) {
      return;
    }
    report(answer.data.check);
    pinSaved(edit);
    sourcesSaved(edit);
    setRevision(
      answer.data.edit.changedRecords.find(
        (record) => record.type === 'passage' && record.id === passageId,
      )?.revision ?? revision,
    );
    setBaseline(submitted);
    if (baseline === null) {
      router.replace(passageRoute(passageId));
    }
  }

  return (
    <div className={styles.layout}>
      <form className={styles.main} noValidate onSubmit={(event) => void submit(event)}>
        <header className={styles.heading}>
          <div className={styles.titleBlock}>
            <nav aria-label={text.breadcrumbRoot} className={styles.breadcrumb}>
              <Link href={authorRoutes.passages}>{text.breadcrumbRoot}</Link> › {title}
            </nav>
            <div className={styles.titleRow}>
              <h1 className={styles.title}>{title}</h1>
              <ReadinessBadge pin={pin} readiness={form.readiness} />
            </div>
          </div>
          <span role="status" className={styles.status}>
            {status}
          </span>
        </header>

        <div className={styles.readiness}>
          <ReadinessControls
            item={
              data === null || baseline === null
                ? null
                : { type: 'passage', id: passageId, title: savedTitle }
            }
            newNote={text.readiness.newNote}
            pin={pin}
            readiness={form.readiness}
            onReadiness={(readiness) => {
              update({ readiness });
            }}
            unsaved={baseline !== null && !unchanged}
            onResetForm={resetForm}
            onDiscarded={() => {
              skipLeaveSave();
              reloadPage();
            }}
          />
        </div>

        <section aria-labelledby="reference-title" className={controls.card}>
          <h2 id="reference-title" className={controls.sectionTitle}>
            {text.sections.reference}
          </h2>
          <ReferencePicker
            form={form}
            errors={errors}
            collections={collections}
            kindLocked={data !== null}
            onChange={update}
            onCollectionAdded={(collection) => {
              setCollections((current) => [...current, collection]);
            }}
          />
          {same.length > 0 && (
            <div role="status" className={local.warning}>
              <strong>{text.duplicate.heading}</strong>
              <span>{text.duplicate.warning}</span>
              <ul className={local.list}>
                {same.map((passage) => (
                  <li key={passage.id}>
                    <Link href={passageRoute(passage.id)}>
                      {fillTemplate(text.duplicate.open, {
                        reference: passageLabel(passage.reference, collections),
                      })}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section aria-labelledby="texts-title" className={controls.card}>
          <h2 id="texts-title" className={controls.sectionTitle}>
            {text.sections.texts}
          </h2>
          <TextAreaField
            label={text.texts.arabic}
            value={form.arabic}
            error={errors?.arabic}
            arabic
            onChange={(arabic) => {
              update({ arabic });
            }}
          />
          {form.kind === 'quran' && (
            <TextAreaField
              label={text.texts.transliteration}
              value={form.transliteration}
              note={text.texts.transliterationNote}
              onChange={(transliteration) => {
                update({ transliteration });
              }}
            />
          )}
          <TextAreaField
            label={text.texts.translation}
            value={form.translation}
            error={errors?.translation}
            note={text.texts.translationNote}
            onChange={(translation) => {
              update({ translation });
            }}
          />
        </section>

        <section aria-labelledby="placement-title" className={controls.card}>
          <h2 id="placement-title" className={controls.sectionTitle}>
            {text.sections.placement}
          </h2>
          <SelectField
            label={text.placement.era}
            value={form.eraKey}
            disabled={links.length > 0}
            error={errors?.placement}
            options={[
              { value: '', label: text.placement.eraNone },
              ...optionsOf(ERAS, strings.author.passage.eras),
            ]}
            note={links.length > 0 ? text.placement.linked : text.placement.eraNote}
            onChange={(eraKey) => {
              update({ eraKey: choose(ERAS, eraKey) ?? '' });
            }}
          />
          <div className={controls.field}>
            <span>{text.placement.events}</span>
            {links.length === 0 ? (
              <span className={controls.note}>{text.placement.noEvents}</span>
            ) : (
              <ul className={local.list}>
                {links.map((link) => (
                  <li key={`${link.eventId}:${link.relation}`}>
                    <Link href={eventRoute(link.eventId)}>
                      {events.get(link.eventId) ?? link.eventId}
                    </Link>{' '}
                    ({strings.author.passage.relations[link.relation]})
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section aria-labelledby="note-title" className={controls.card}>
          <h2 id="note-title" className={controls.sectionTitle}>
            {text.sections.note}
          </h2>
          <RichTextFieldEditor
            field="passage"
            label={text.note.label}
            value={form.note}
            saved={baseline?.note ?? null}
            // The editor writes the current schema version, which is what a stored note holds.
            onChange={(note) => {
              update({ note: note as PassageForm['note'] });
            }}
            onProblem={setNoteProblem}
            people={options.entities}
            events={options.events}
            sources={options.sources}
            addPerson={null}
            workingCopy={
              baseline === null
                ? null
                : {
                    targetType: 'passage',
                    targetId: passageId,
                    field: 'note',
                    baseRevision: revision,
                  }
            }
            restored={data !== null && data.noteDraft !== null}
            fullScreenContext={fullScreenContext}
          />
        </section>

        <section aria-labelledby="source-title" className={controls.card}>
          <h2 id="source-title" className={controls.sectionTitle}>
            {text.sections.source}
          </h2>
          <SourceCitations
            label={text.source.label}
            note={text.source.note}
            catalog={catalog}
            single
            value={form.sourceId === '' ? [] : [{ sourceId: form.sourceId }]}
            onChange={(citations) => {
              update({ sourceId: citations[0]?.sourceId ?? '' });
            }}
          />
        </section>

        {errors !== null && hasPassageErrors(errors) && (
          <div role="alert" className={styles.problems}>
            <p>{text.fixFirst}</p>
            <ul>
              {errorMessages(errors).map((message, index) => (
                <li key={index}>{message}</li>
              ))}
            </ul>
          </div>
        )}
        {saveError !== null && (
          <div role="alert" className={styles.problems}>
            <p>{fillTemplate(text.error, { message: saveError.message })}</p>
            {saveError.details.length > 0 && (
              <ul>
                {saveError.details.map((detail, index) => (
                  <li key={index}>{detail.message}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className={styles.saveBar}>
          <button type="submit" className={styles.save} disabled={saving}>
            {saving ? text.saving : text.save}
          </button>
        </div>
      </form>

      <aside className={asideStyles.aside}>
        <CheckCard check={check} />
        {data !== null && (
          <ArchiveItemControl
            type="passage"
            id={passageId}
            title={title}
            canArchive={unchanged && noteProblem === null && !saving}
            words={text.aside.archive}
            after={authorRoutes.passages}
          />
        )}
      </aside>
    </div>
  );
}
