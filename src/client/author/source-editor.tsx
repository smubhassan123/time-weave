'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { SyntheticEvent } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { fillTemplate } from '@/shared/helpers';
import { sourceKindSchema } from '@/shared/model';
import type { AssetSummary, SourceEditorData } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ArchiveItemControl } from './archive-item-control';
import asideStyles from './aside.module.css';
import { useAuthorCheck } from './author-check';
import { authorRoutes, sourceRoute } from './author-routes';
import { CheckCard } from './check-card';
import styles from './editor-layout.module.css';
import controls from './form-controls.module.css';
import { SelectField, TextField, choose, optionsOf } from './form-fields';
import { planSourceEdit } from './source-edit';
import { formOfSource, hasSourceErrors, newSourceForm, sameSourceForm } from './source-form';
import type { SourceForm, SourceFormErrors } from './source-form';

const text = strings.author.source.editor;

const KINDS = sourceKindSchema.options;

function errorMessages(errors: SourceFormErrors): string[] {
  return [errors.title, errors.url].filter((message): message is string => message !== undefined);
}

/** "name.pdf (1.2 MB)" or the id's start when the upload had no name. */
function fileLabel(file: AssetSummary): string {
  return file.filename ?? file.id.slice(0, 8);
}

/**
 * The Sources editor: kind, title, author, locator, link, note, and the uploaded PDF the source
 * points at. A new source (`data` is `null`) is created; a saved one is edited in place. Saving
 * posts one workspace edit and shows what the check made of it. A source is archived like any
 * record.
 */
export function SourceEditor({
  data,
  files,
}: {
  readonly data: SourceEditorData | null;
  /** The uploaded PDFs a source can point at. */
  readonly files: readonly AssetSummary[];
}) {
  const router = useRouter();
  const { check, report } = useAuthorCheck();
  const [saveState, save] = useApiAction(authorApi.saveEdit);
  const [sourceId] = useState(() => data?.id ?? crypto.randomUUID());
  const [form, setForm] = useState<SourceForm>(() =>
    data === null ? newSourceForm() : formOfSource(data),
  );
  // The form as last saved: what the next save is measured against.
  const [baseline, setBaseline] = useState<SourceForm | null>(() =>
    data === null ? null : formOfSource(data),
  );
  const [errors, setErrors] = useState<SourceFormErrors | null>(null);

  const saving = saveState.status === 'pending';
  const unchanged = baseline !== null && sameSourceForm(form, baseline);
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
  // A PDF the source points at stays chosen even when it is not among the files listed.
  const known = files.some((file) => file.id === form.assetId);

  function update(change: Partial<SourceForm>) {
    setForm({ ...form, ...change });
  }

  async function submit(submitEvent: SyntheticEvent) {
    submitEvent.preventDefault();
    const plan = planSourceEdit(form, baseline, sourceId);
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
    setBaseline(saved);
    if (baseline === null) {
      router.replace(sourceRoute(sourceId));
    }
  }

  return (
    <div className={styles.layout}>
      <form className={styles.main} noValidate onSubmit={(event) => void submit(event)}>
        <header className={styles.heading}>
          <div className={styles.titleBlock}>
            <nav aria-label={text.breadcrumbRoot} className={styles.breadcrumb}>
              <Link href={authorRoutes.sources}>{text.breadcrumbRoot}</Link> › {title}
            </nav>
            <div className={styles.titleRow}>
              <h1 className={styles.title}>{title}</h1>
            </div>
          </div>
          <span role="status" className={styles.status}>
            {status}
          </span>
        </header>

        <section aria-labelledby="about-title" className={controls.card}>
          <h2 id="about-title" className={controls.sectionTitle}>
            {text.about.heading}
          </h2>
          <div className={controls.gridWide}>
            <SelectField
              label={text.about.kind}
              value={form.kind}
              options={optionsOf(KINDS, strings.author.source.kinds)}
              onChange={(raw) => {
                update({ kind: choose(KINDS, raw) ?? form.kind });
              }}
            />
            <TextField
              label={text.about.title}
              value={form.title}
              error={errors?.title}
              onChange={(next) => {
                update({ title: next });
              }}
            />
            <TextField
              label={text.about.author}
              value={form.author}
              onChange={(author) => {
                update({ author });
              }}
            />
            <TextField
              label={text.about.locator}
              value={form.locator}
              note={text.about.locatorNote}
              onChange={(locator) => {
                update({ locator });
              }}
            />
          </div>
          <TextField
            label={text.about.url}
            value={form.url}
            error={errors?.url}
            note={text.about.urlNote}
            onChange={(url) => {
              update({ url });
            }}
          />
          <label className={controls.field}>
            {text.about.note}
            <textarea
              className={controls.textarea}
              value={form.note}
              onChange={(event) => {
                update({ note: event.target.value });
              }}
            />
            <span className={controls.note}>{text.about.noteNote}</span>
          </label>
        </section>

        <section aria-labelledby="file-title" className={controls.card}>
          <h2 id="file-title" className={controls.sectionTitle}>
            {text.file.heading}
          </h2>
          <SelectField
            label={text.file.label}
            value={form.assetId}
            options={[
              { value: '', label: text.file.none },
              ...files.map((file) => ({ value: file.id, label: fileLabel(file) })),
              ...(form.assetId === '' || known
                ? []
                : [{ value: form.assetId, label: text.file.unlisted }]),
            ]}
            note={files.length === 0 ? text.file.empty : text.file.note}
            onChange={(assetId) => {
              update({ assetId });
            }}
          />
        </section>

        {errors !== null && hasSourceErrors(errors) && (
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
            type="source"
            id={sourceId}
            title={form.title.trim()}
            canArchive={unchanged && !saving}
            words={text.aside.archive}
            after={authorRoutes.sources}
          />
        )}
      </aside>
    </div>
  );
}
