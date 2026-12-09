'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import type { SyntheticEvent } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import type { TextWorld } from '@/client/components/rich-text-editor/text-summary';
import { reloadPage } from '@/client/helpers/reload-page';
import { chosenSlug } from '@/shared/authoring';
import { fillTemplate } from '@/shared/helpers';
import { stepPerspective } from '@/shared/model';
import type { PathEditorData, PathEditorOptions } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ArchiveItemControl } from './archive-item-control';
import asideStyles from './aside.module.css';
import { useAuthorCheck } from './author-check';
import { authorRoutes, pathRoute } from './author-routes';
import { CheckCard } from './check-card';
import styles from './editor-layout.module.css';
import controls from './form-controls.module.css';
import { SelectField, TextField } from './form-fields';
import { planPathEdit } from './path-edit';
import {
  formOfPath,
  hasPathErrors,
  newPathForm,
  samePathForm,
  withNoteDrafts,
  withUnsavedNotes,
} from './path-form';
import type { PathForm, PathFormErrors, StepDraft } from './path-form';
import { PathStepPreview } from './path-step-preview';
import { nameOfEntity, sharedStepExample } from './path-steps';
import { PathStepsSection } from './path-steps-section';
import { ReadinessBadge, ReadinessControls } from './readiness-controls';
import { SlugField } from './slug-field';
import { usePathTiming } from './use-path-timing';
import { useReleasePin } from './use-release-pin';
import { useSaveOnLeave } from './use-save-on-leave';

const text = strings.author.path.editor;

/**
 * The reading path editor (W15): the path's title and summary, whose eyes it is read through,
 * its steps in the order the author chooses, and a note on each. A new path (`data` is `null`) is
 * created with its steps in one edit; a saved one is edited in place. Saving posts one workspace
 * edit and shows what the check made of it. The order of the steps is the author's alone: it adds
 * no timing rule, and the dates beside the steps only describe it.
 */
export function PathEditor({
  data,
  options,
}: {
  readonly data: PathEditorData | null;
  readonly options: PathEditorOptions;
}) {
  const router = useRouter();
  const { check, report } = useAuthorCheck();
  const [saveState, save] = useApiAction(authorApi.saveEdit);
  const [pathId] = useState(() => data?.id ?? crypto.randomUUID());
  const [form, setForm] = useState<PathForm>(() =>
    data === null ? newPathForm() : withNoteDrafts(formOfPath(data), data),
  );
  // The form as last saved: what the next save is measured against.
  const [baseline, setBaseline] = useState<PathForm | null>(() =>
    data === null ? null : formOfPath(data),
  );
  // The revision the saved path is at: each step's note starts its working copy from it.
  const [revision, setRevision] = useState<number | null>(data?.revision ?? null);
  // The steps whose note the author last left unsaved; they open showing it.
  const restoredIds = useMemo(
    () =>
      new Set(
        (data?.steps ?? []).filter((step) => step.noteDraft !== null).map((s) => s.item.itemId),
      ),
    [data],
  );
  const [openId, setOpenId] = useState<string | null>(null);
  const [noteProblem, setNoteProblem] = useState<string | null>(null);
  const [errors, setErrors] = useState<PathFormErrors | null>(null);
  const [pin, pinSaved] = useReleasePin(data?.pin ?? null);
  const { timing, status: timingStatus } = usePathTiming(check);

  const saving = saveState.status === 'pending';
  const unchanged = baseline !== null && samePathForm(form, baseline);
  const status = saving
    ? text.saving
    : baseline === null
      ? text.notSaved
      : unchanged
        ? text.saved
        : text.unsaved;
  const saveError =
    saveState.status === 'done' && !saveState.result.ok ? saveState.result.error : null;
  const title = form.title.trim() === '' ? text.newTitle : form.title.trim();

  const world = options;
  const textWorld: TextWorld = useMemo(
    () => ({ people: options.entities, events: options.events, sources: options.sources }),
    [options.entities, options.events, options.sources],
  );
  const pathName = nameOfEntity(world, form.perspectiveEntityId);
  const example =
    form.perspectiveEntityId === null
      ? null
      : sharedStepExample(world, form.steps, form.perspectiveEntityId);
  const openStep = form.steps.find((step) => step.itemId === openId) ?? null;
  const fullScreenContext = {
    back: strings.richTextEditor.fullScreen.back,
    subtitle: fillTemplate(strings.richTextEditor.fullScreen.subtitle, {
      event: title,
      state: status,
    }),
  };

  // "Discard unsaved edits": the form is as last saved again; the step notes follow it.
  function resetForm() {
    if (baseline !== null) {
      setForm(baseline);
      setErrors(null);
    }
  }

  function update(change: Partial<PathForm>) {
    setForm({ ...form, ...change });
  }

  // Leaving with a note that was never saved writes it as a version; the rest of the form
  // stays as it was last saved.
  const skipLeaveSave = useSaveOnLeave(() => {
    if (baseline === null || noteProblem !== null) {
      return null;
    }
    const plan = planPathEdit(withUnsavedNotes(baseline, form), baseline, pathId);
    return plan.ok ? plan.edit : null;
  });

  async function submit(submitEvent: SyntheticEvent) {
    submitEvent.preventDefault();
    if (noteProblem !== null) {
      return;
    }
    const plan = planPathEdit(form, baseline, pathId);
    if (!plan.ok) {
      setErrors(plan.errors);
      return;
    }
    setErrors(null);
    if (plan.edit === null) {
      return;
    }
    const saved = form;
    const result = await save(plan.edit);
    if (!result.ok) {
      return;
    }
    report(result.data.check);
    pinSaved(plan.edit);
    setRevision(
      result.data.edit.changedRecords.find(
        (record) => record.type === 'reading_path' && record.id === pathId,
      )?.revision ?? revision,
    );
    setBaseline(saved);
    if (baseline === null) {
      router.replace(pathRoute(pathId));
    }
  }

  function noteFor(step: StepDraft) {
    const savedStep = baseline?.steps.find((other) => other.itemId === step.itemId);
    return {
      people: options.entities,
      events: options.events,
      sources: options.sources,
      saved: savedStep?.note ?? null,
      revision: savedStep === undefined ? null : revision,
      restored: restoredIds.has(step.itemId),
      problem: noteProblem,
      onProblem: setNoteProblem,
      fullScreenContext,
    };
  }

  return (
    <div className={styles.layout}>
      <form className={styles.main} noValidate onSubmit={(event) => void submit(event)}>
        <header className={styles.heading}>
          <div className={styles.titleBlock}>
            <nav aria-label={text.breadcrumbRoot} className={styles.breadcrumb}>
              <Link href={authorRoutes.paths}>{text.breadcrumbRoot}</Link> › {title}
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
                : { type: 'reading_path', id: pathId, title: baseline.title.trim() }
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

        <section aria-labelledby="about-title" className={controls.card}>
          <h2 id="about-title" className={controls.sectionTitle}>
            {text.about.title}
          </h2>
          <TextField
            label={text.about.name}
            value={form.title}
            error={errors?.title}
            onChange={(next) => {
              update({ title: next });
            }}
          />
          <TextField
            label={text.about.summary}
            value={form.summary}
            onChange={(summary) => {
              update({ summary });
            }}
          />
          <SlugField
            typed={form.slug}
            suggested={chosenSlug('', form.title, pathId, 'path')}
            saved={data === null ? null : data.slug}
            error={errors?.slug}
            onChange={(slug) => {
              update({ slug });
            }}
          />
        </section>

        <section aria-labelledby="perspective-title" className={controls.card}>
          <h2 id="perspective-title" className={controls.sectionTitle}>
            {text.perspective.heading}
          </h2>
          <SelectField
            label={text.perspective.label}
            value={form.perspectiveEntityId ?? ''}
            options={[
              { value: '', label: text.perspective.none },
              ...options.entities.map((entity) => ({
                value: entity.id,
                label: entity.displayName,
              })),
            ]}
            note={text.perspective.note}
            onChange={(entityId) => {
              update({ perspectiveEntityId: entityId === '' ? null : entityId });
            }}
          />
          <p className={controls.note}>
            {pathName === null
              ? text.perspective.noneNote
              : example === null
                ? ''
                : fillTemplate(text.perspective.example, { event: example, name: pathName })}
          </p>
        </section>

        <PathStepsSection
          steps={form.steps}
          world={world}
          pathPerspectiveId={form.perspectiveEntityId}
          timing={{ timing, status: timingStatus }}
          openId={openId}
          newItemId={() => crypto.randomUUID()}
          noteFor={noteFor}
          onOpen={(itemId) => {
            setOpenId(itemId);
            setNoteProblem(null);
          }}
          onChange={(steps) => {
            update({ steps });
          }}
        />

        {errors !== null && hasPathErrors(errors) && (
          <div role="alert" className={styles.problems}>
            <p>{text.fixFirst}</p>
            <ul>
              {errors.title !== undefined && <li>{errors.title}</li>}
              {errors.slug !== undefined && <li>{errors.slug}</li>}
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
        <PathStepPreview
          step={openStep}
          number={openStep === null ? 0 : form.steps.indexOf(openStep) + 1}
          readAs={
            openStep === null
              ? null
              : stepPerspective({ perspectiveEntityId: form.perspectiveEntityId }, openStep)
          }
          world={world}
          textWorld={textWorld}
        />
        <section className={asideStyles.card}>
          <h3 className={asideStyles.title}>{text.aside.order.heading}</h3>
          <p className={asideStyles.body}>{text.aside.order.body}</p>
        </section>
        {data !== null && (
          <ArchiveItemControl
            type="reading_path"
            id={pathId}
            title={form.title.trim()}
            canArchive={unchanged && noteProblem === null && !saving}
            words={text.aside.archive}
            after={authorRoutes.paths}
          />
        )}
      </aside>
    </div>
  );
}
