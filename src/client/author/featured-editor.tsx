'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { SyntheticEvent } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { DateLabel } from '@/client/components/date-label';
import { moveItem } from '@/client/helpers/move-item';
import { reloadPage } from '@/client/helpers/reload-page';
import { chosenSlug } from '@/shared/authoring';
import { labelDates } from '@/shared/calendar';
import { fillTemplate } from '@/shared/helpers';
import { comparisonModeSchema } from '@/shared/model';
import type { ComparisonEditorData, EntityListItem } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ArchiveItemControl } from './archive-item-control';
import asideStyles from './aside.module.css';
import { useAuthorCheck } from './author-check';
import { authorRoutes, featuredRoute } from './author-routes';
import { CheckCard } from './check-card';
import { DateFields } from './date-fields';
import styles from './editor-layout.module.css';
import { planFeaturedEdit } from './featured-edit';
import {
  DISPLAY_CALENDARS,
  formOfComparison,
  hasFeaturedErrors,
  newFeaturedForm,
  newWindowForm,
  sameFeaturedForm,
} from './featured-form';
import type { FeaturedForm, FeaturedFormErrors } from './featured-form';
import controls from './form-controls.module.css';
import { SegmentedField, SelectField, TextField, choose, optionsOf } from './form-fields';
import pathStyles from './path-editor.module.css';
import { ReadinessBadge, ReadinessControls } from './readiness-controls';
import { SlugField } from './slug-field';
import { useReleasePin } from './use-release-pin';

const text = strings.author.featured.editor;

const MODES = comparisonModeSchema.options;

function errorMessages(errors: FeaturedFormErrors): string[] {
  return [errors.title, errors.slug, errors.lives, errors.calendars, errors.window].filter(
    (message): message is string => message !== undefined,
  );
}

/**
 * The featured comparison editor: the title and summary, the lives in lane order, how they are
 * drawn, the window the weave opens on, and the calendars it asks for. A new comparison (`data`
 * is `null`) is created with its address; a saved one is edited in place. Saving posts one
 * workspace edit and shows what the check made of it.
 */
export function FeaturedEditor({
  data,
  entities,
}: {
  readonly data: ComparisonEditorData | null;
  readonly entities: readonly EntityListItem[];
}) {
  const router = useRouter();
  const { check, report } = useAuthorCheck();
  const [saveState, save] = useApiAction(authorApi.saveEdit);
  const [comparisonId] = useState(() => data?.id ?? crypto.randomUUID());
  const [form, setForm] = useState<FeaturedForm>(() =>
    data === null ? newFeaturedForm() : formOfComparison(data),
  );
  // The form as last saved: what the next save is measured against.
  const [baseline, setBaseline] = useState<FeaturedForm | null>(() =>
    data === null ? null : formOfComparison(data),
  );
  const [errors, setErrors] = useState<FeaturedFormErrors | null>(null);
  const [choice, setChoice] = useState('');
  const [pin, pinSaved] = useReleasePin(data?.pin ?? null);

  const saving = saveState.status === 'pending';
  const unchanged = baseline !== null && sameFeaturedForm(form, baseline);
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
  const nameOf = (id: string): string =>
    entities.find((entity) => entity.id === id)?.displayName ?? text.lives.unknown;
  const addable = entities.filter((entity) => !form.entityIds.includes(entity.id));
  const kept = form.window.kind === 'kept' ? labelDates(form.window.bounds) : null;

  // "Discard unsaved edits": the form is as last saved again.
  function resetForm() {
    if (baseline !== null) {
      setForm(baseline);
      setErrors(null);
    }
  }

  function update(change: Partial<FeaturedForm>) {
    setForm({ ...form, ...change });
  }

  async function submit(submitEvent: SyntheticEvent) {
    submitEvent.preventDefault();
    const plan = planFeaturedEdit(form, baseline, comparisonId);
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
    setBaseline(saved);
    if (baseline === null) {
      router.replace(featuredRoute(comparisonId));
    }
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
                : { type: 'featured_comparison', id: comparisonId, title: baseline.title.trim() }
            }
            newNote={text.readiness.newNote}
            pin={pin}
            readiness={form.readiness}
            onReadiness={(readiness) => {
              update({ readiness });
            }}
            unsaved={baseline !== null && !unchanged}
            onResetForm={resetForm}
            onDiscarded={reloadPage}
          />
        </div>

        <section aria-labelledby="about-title" className={controls.card}>
          <h2 id="about-title" className={controls.sectionTitle}>
            {text.about.heading}
          </h2>
          <TextField
            label={text.about.title}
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
            suggested={chosenSlug('', form.title, comparisonId, 'comparison')}
            saved={data === null ? null : data.slug}
            error={errors?.slug}
            onChange={(slug) => {
              update({ slug });
            }}
          />
        </section>

        <section aria-labelledby="lives-title" className={controls.card}>
          <h2 id="lives-title" className={controls.sectionTitle}>
            {text.lives.heading}
          </h2>
          {form.entityIds.length === 0 ? (
            <p className={controls.note}>{text.lives.empty}</p>
          ) : (
            <ol className={pathStyles.reorderList}>
              {form.entityIds.map((id, index) => {
                const name = nameOf(id);
                return (
                  <li key={id} className={pathStyles.life}>
                    <span className={pathStyles.lifeName}>{name}</span>
                    <button
                      type="button"
                      className={controls.pillButton}
                      aria-label={fillTemplate(text.lives.moveUpLabel, { name })}
                      disabled={index === 0}
                      onClick={() => {
                        update({ entityIds: moveItem(form.entityIds, index, index - 1) });
                      }}
                    >
                      {text.lives.moveUp}
                    </button>
                    <button
                      type="button"
                      className={controls.pillButton}
                      aria-label={fillTemplate(text.lives.moveDownLabel, { name })}
                      disabled={index === form.entityIds.length - 1}
                      onClick={() => {
                        update({ entityIds: moveItem(form.entityIds, index, index + 1) });
                      }}
                    >
                      {text.lives.moveDown}
                    </button>
                    <button
                      type="button"
                      className={controls.pillButton}
                      aria-label={fillTemplate(text.lives.removeLabel, { name })}
                      onClick={() => {
                        update({ entityIds: form.entityIds.filter((other) => other !== id) });
                      }}
                    >
                      {text.lives.remove}
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
          {errors?.lives !== undefined && (
            <span role="alert" className={controls.error}>
              {errors.lives}
            </span>
          )}
          <div className={pathStyles.addRow}>
            <SelectField
              label={text.lives.add}
              value={choice}
              options={[
                { value: '', label: text.lives.choose },
                ...addable.map((entity) => ({ value: entity.id, label: entity.displayName })),
              ]}
              onChange={setChoice}
            />
            <button
              type="button"
              className={controls.pillButton}
              disabled={choice === ''}
              onClick={() => {
                update({ entityIds: [...form.entityIds, choice] });
                setChoice('');
              }}
            >
              {text.lives.addButton}
            </button>
          </div>
          <SegmentedField
            label={text.mode.label}
            value={form.mode}
            options={optionsOf(MODES, text.mode)}
            onChange={(raw) => {
              update({ mode: choose(MODES, raw) ?? form.mode });
            }}
          />
        </section>

        <section aria-labelledby="window-title" className={controls.card}>
          <h2 id="window-title" className={controls.sectionTitle}>
            {text.window.heading}
          </h2>
          {form.window.kind === 'none' && <p className={controls.note}>{text.window.none}</p>}
          {form.window.kind === 'kept' && (
            <p className={controls.note}>
              {kept === null ? (
                text.window.keptUnbounded
              ) : (
                <>
                  {text.window.kept} <DateLabel ah={kept.ah} ce={kept.ce} />.
                </>
              )}
            </p>
          )}
          {form.window.kind === 'entered' && (
            <>
              <DateFields
                value={form.window.form}
                onChange={(next) => {
                  update({ window: { kind: 'entered', form: next } });
                }}
              />
              <span className={controls.note}>{text.window.note}</span>
            </>
          )}
          {errors?.window !== undefined && (
            <span role="alert" className={controls.error}>
              {errors.window}
            </span>
          )}
          <div className={controls.actions}>
            <button
              type="button"
              className={controls.pillButton}
              onClick={() => {
                update({ window: { kind: 'entered', form: newWindowForm() } });
              }}
            >
              {form.window.kind === 'none' ? text.window.choose : text.window.change}
            </button>
            {form.window.kind !== 'none' && (
              <button
                type="button"
                className={controls.pillButton}
                onClick={() => {
                  update({ window: { kind: 'none' } });
                }}
              >
                {text.window.clear}
              </button>
            )}
          </div>
        </section>

        <section aria-labelledby="calendars-title" className={controls.card}>
          <h2 id="calendars-title" className={controls.sectionTitle}>
            {text.calendars.label}
          </h2>
          <div className={pathStyles.checks}>
            {DISPLAY_CALENDARS.map((calendar) => (
              <label key={calendar} className={controls.checkbox}>
                <input
                  type="checkbox"
                  checked={form.calendars.includes(calendar)}
                  onChange={(change) => {
                    update({
                      calendars: change.target.checked
                        ? [...form.calendars, calendar]
                        : form.calendars.filter((other) => other !== calendar),
                    });
                  }}
                />
                {text.calendars[calendar]}
              </label>
            ))}
          </div>
          <span className={controls.note}>{text.calendars.note}</span>
          {errors?.calendars !== undefined && (
            <span role="alert" className={controls.error}>
              {errors.calendars}
            </span>
          )}
        </section>

        {errors !== null && hasFeaturedErrors(errors) && (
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
            type="featured_comparison"
            id={comparisonId}
            title={form.title.trim()}
            canArchive={unchanged && !saving}
            words={text.aside.archive}
            after={authorRoutes.paths}
          />
        )}
      </aside>
    </div>
  );
}
