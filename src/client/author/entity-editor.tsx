'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { AvatarPicker } from '@/client/components/avatar-picker';
import { reloadPage } from '@/client/helpers/reload-page';
import {
  entityTypeConventions,
  honorifics,
  imageryPolicies,
  personNameParts,
} from '@/shared/conventions';
import { fillTemplate } from '@/shared/helpers';
import { entityTypeSchema } from '@/shared/model';
import type {
  AssetSummary,
  BoundsResponse,
  EntityEditorData,
  EntityType,
  EventListItem,
  PersonEvent,
  SimilarEntityCandidate,
  SourceOption,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { useAuthorCheck } from './author-check';
import { authorRoutes, entityRoute } from './author-routes';
import styles from './editor-layout.module.css';
import { EntityAside } from './entity-aside';
import { planEntityEdit } from './entity-edit';
import {
  formOfEditor,
  hasErrors,
  newEntityForm,
  sameForm,
  withAboutDraft,
  withFittingAvatar,
} from './entity-form';
import type { EntityForm, FormErrors } from './entity-form';
import controls from './form-controls.module.css';
import { SelectField, TextField, choose, optionsOf } from './form-fields';
import { LifespanSection } from './lifespan-section';
import { useNewPeople } from './new-person';
import { PersonEventsSection } from './person-events-section';
import { previewOfLife } from './preview-href';
import { PreviewLink } from './preview-link';
import { ReadinessBadge, ReadinessControls } from './readiness-controls';
import { SourceCitations } from './source-citations-field';
import { StorySection } from './story-section';
import { useReleasePin } from './use-release-pin';
import { useSaveOnLeave } from './use-save-on-leave';
import { useSourceCatalog } from './use-source-catalog';

const text = strings.author.entity.editor;

const ENTITY_TYPES = entityTypeSchema.options;
const honorificOptions = [
  { value: '', label: text.type.honorificNone },
  ...Object.entries(honorifics).map(([value, { label }]) => ({ value, label })),
];

const imageryOptions = Object.entries(imageryPolicies).map(([value, { label }]) => ({
  value,
  label,
}));

const sameAbout = (a: EntityForm['about'], b: EntityForm['about']): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/** A saved entity as the About's mention picker lists it. */
function candidateOf(data: EntityEditorData): SimilarEntityCandidate {
  return {
    id: data.id,
    entityType: data.entityType,
    readiness: data.readiness,
    displayName: data.version.displayName,
    aliases: data.version.aliases,
    names: data.version.names,
    summary: data.version.summary,
    honorificKey: data.version.honorificKey,
    imageryPolicy: data.version.imageryPolicy,
  };
}

function errorMessages(errors: FormErrors): string[] {
  return [
    ...Object.values(errors.names),
    ...Object.values(errors.rules),
    ...(errors.imagery === undefined ? [] : [errors.imagery]),
    ...(errors.ongoing === undefined ? [] : [errors.ongoing]),
  ];
}

/** The chips of "Also found by", with the button that adds another. */
function Aliases({
  aliases,
  onChange,
}: {
  readonly aliases: readonly string[];
  readonly onChange: (aliases: readonly string[]) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const adding = draft !== null;

  // The field opens focused, so the author can type the alias at once.
  useEffect(() => {
    if (adding) {
      input.current?.focus();
    }
  }, [adding]);
  const names = text.names;

  function commit() {
    const alias = (draft ?? '').trim();
    if (alias !== '' && !aliases.includes(alias)) {
      onChange([...aliases, alias]);
    }
    setDraft(null);
  }

  return (
    <div className={controls.chips}>
      <span className={controls.legend}>{names.aliases}</span>
      {aliases.map((alias) => (
        <span key={alias} className={controls.chip}>
          {alias}
          <button
            type="button"
            className={controls.chipRemove}
            aria-label={fillTemplate(names.aliasRemove, { alias })}
            onClick={() => {
              onChange(aliases.filter((other) => other !== alias));
            }}
          >
            ×
          </button>
        </span>
      ))}
      {draft === null ? (
        <button
          type="button"
          className={controls.addButton}
          onClick={() => {
            setDraft('');
          }}
        >
          {names.addAlias}
        </button>
      ) : (
        <>
          <input
            type="text"
            value={draft}
            ref={input}
            aria-label={names.aliasLabel}
            className={controls.input}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                // Enter adds the alias; it must not save the whole form.
                event.preventDefault();
                commit();
              }
            }}
          />
          <button type="button" className={controls.pillButton} onClick={commit}>
            {names.aliasAdd}
          </button>
          <button
            type="button"
            className={controls.pillButton}
            onClick={() => {
              setDraft(null);
            }}
          >
            {names.aliasCancel}
          </button>
        </>
      )}
    </div>
  );
}

/**
 * The person, polity, or group editor (W14). A new entity (`data` is `null`) is created with its
 * lifespan event and rules in one edit; a saved one is edited in place. Saving posts one
 * workspace edit and shows what the check made of it.
 */
export function EntityEditor({
  entityType,
  data,
  others,
  events,
  sources,
  personEvents = [],
}: {
  readonly entityType: EntityType;
  readonly data: EntityEditorData | null;
  readonly others: readonly SimilarEntityCandidate[];
  /** What the About can link to and cite. */
  readonly events: readonly EventListItem[];
  readonly sources: readonly SourceOption[];
  /** The events a saved entity takes part in, for "Their events". */
  readonly personEvents?: readonly PersonEvent[];
}) {
  const router = useRouter();
  const { check, report } = useAuthorCheck();
  const [saveState, save] = useApiAction(authorApi.saveEdit);
  const [ids] = useState(() => ({
    entityId: data?.id ?? crypto.randomUUID(),
    lifespanEventId: data?.lifespanEventId ?? crypto.randomUUID(),
  }));
  const [form, setForm] = useState<EntityForm>(() =>
    data === null ? newEntityForm(entityType) : withAboutDraft(formOfEditor(data), data),
  );
  // The form as last saved: what the next save is measured against.
  const [baseline, setBaseline] = useState<EntityForm | null>(() =>
    data === null ? null : formOfEditor(data),
  );
  const [errors, setErrors] = useState<FormErrors | null>(null);
  const [pin, pinSaved] = useReleasePin(data?.pin ?? null);
  // The avatar the last change of honorific or type took away, for the picker's note.
  const [droppedAvatar, setDroppedAvatar] = useState<string | null>(null);
  // The lifespan's bounds the latest save answered with.
  const [bounds, setBounds] = useState<BoundsResponse | null>(null);
  // The revision the saved version is at: the About's working copy starts from it.
  const [revision, setRevision] = useState<number | null>(data?.revision ?? null);
  const [aboutProblem, setAboutProblem] = useState<string | null>(null);
  // The files the About shows: those it holds, and those just uploaded or drawn.
  const [files, setFiles] = useState<ReadonlyMap<string, AssetSummary>>(
    () => new Map((data?.assetFiles ?? []).map((file) => [file.id, file])),
  );
  const { created, error: addPersonError, addPerson } = useNewPeople();
  const { catalog, withNew, saved: sourcesSaved } = useSourceCatalog(sources);
  // Everyone the About can mention: the others, the entity itself, and the people just added.
  const people = useMemo(
    () => [...(data === null ? [] : [candidateOf(data)]), ...others, ...created],
    [data, others, created],
  );

  const kind = entityTypeConventions[form.entityType].label;
  const lowerKind = kind.toLowerCase();
  const displayName = form.names.english.trim();
  const saving = saveState.status === 'pending';
  const status = saving
    ? text.saving
    : baseline === null
      ? text.notSaved
      : sameForm(form, baseline)
        ? text.saved
        : text.unsaved;
  const saveError =
    saveState.status === 'done' && !saveState.result.ok ? saveState.result.error : null;

  // An avatar the honorific or type just made unfit is dropped, and the picker says so.
  function update(change: Partial<EntityForm>) {
    const changed = { ...form, ...change };
    const fitting = withFittingAvatar(changed);
    setForm(fitting);
    if (change.avatarKey !== undefined) {
      setDroppedAvatar(null);
    } else if (fitting.avatarKey !== changed.avatarKey) {
      setDroppedAvatar(changed.avatarKey);
    }
  }

  // "Discard unsaved edits": the form is as last saved again; the About follows it.
  function resetForm() {
    if (baseline !== null) {
      setForm(baseline);
      setErrors(null);
      setDroppedAvatar(null);
    }
  }

  // Leaving with an About that was never saved writes it as a version; the rest of the form
  // stays as it was last saved.
  const skipLeaveSave = useSaveOnLeave(() => {
    if (baseline === null || aboutProblem !== null || sameAbout(form.about, baseline.about)) {
      return null;
    }
    const plan = planEntityEdit({ ...baseline, about: form.about }, baseline, ids);
    return plan.ok && plan.edit !== null ? withNew(plan.edit) : null;
  });

  async function submit(event: SyntheticEvent) {
    event.preventDefault();
    if (aboutProblem !== null) {
      return;
    }
    const plan = planEntityEdit(form, baseline, ids);
    if (!plan.ok) {
      setErrors(plan.errors);
      return;
    }
    setErrors(null);
    if (plan.edit === null) {
      return;
    }
    const saved = form;
    const edit = withNew(plan.edit);
    // A saved entity's aside shows its lifespan's dates, which the save answers with.
    const result = await save(
      edit,
      baseline === null ? {} : { bounds: { eventId: ids.lifespanEventId } },
    );
    if (!result.ok) {
      return;
    }
    sourcesSaved(edit);
    pinSaved(edit);
    report(result.data.check);
    setBounds(result.data.bounds ?? null);
    setRevision(
      result.data.edit.changedRecords.find(
        (record) => record.type === 'entity' && record.id === ids.entityId,
      )?.revision ?? revision,
    );
    setBaseline(saved);
    if (baseline === null) {
      router.replace(entityRoute(ids.entityId));
    }
  }

  return (
    <div className={styles.layout}>
      <form className={styles.main} noValidate onSubmit={(event) => void submit(event)}>
        <header className={styles.heading}>
          <div className={styles.titleBlock}>
            <nav aria-label={text.breadcrumbRoot} className={styles.breadcrumb}>
              <Link href={authorRoutes.entities}>{text.breadcrumbRoot}</Link> › {kind}
            </nav>
            <div className={styles.titleRow}>
              <h1 className={styles.title}>
                {displayName === ''
                  ? fillTemplate(text.newTitle, { kind: lowerKind })
                  : displayName}
              </h1>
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
                : { type: 'entity', id: ids.entityId, title: baseline.names.english.trim() }
            }
            newNote={fillTemplate(text.readiness.newNote, { kind: lowerKind })}
            pin={pin}
            readiness={form.readiness}
            onReadiness={(readiness) => {
              update({ readiness });
            }}
            unsaved={baseline !== null && !sameForm(form, baseline)}
            onResetForm={resetForm}
            onDiscarded={() => {
              skipLeaveSave();
              reloadPage();
            }}
          >
            {baseline !== null && (
              <PreviewLink href={previewOfLife(ids.entityId)} className={controls.pillLink} />
            )}
          </ReadinessControls>
        </div>

        <section aria-labelledby="names-title" className={controls.card}>
          <h2 id="names-title" className={controls.sectionTitle}>
            {text.sections.names}
          </h2>
          {form.entityType === 'person' && (
            <div className={controls.grid}>
              {personNameParts.map((part) => (
                <TextField
                  key={part}
                  label={text.names.parts[part]}
                  value={form.names[part]}
                  error={errors?.names[part]}
                  onChange={(value) => {
                    update({ names: { ...form.names, [part]: value } });
                  }}
                />
              ))}
            </div>
          )}
          <div className={controls.gridWide}>
            <TextField
              label={text.names.arabic}
              value={form.names.arabic}
              error={errors?.names.arabic}
              arabic
              onChange={(arabic) => {
                update({ names: { ...form.names, arabic } });
              }}
            />
            <TextField
              label={text.names.transliteration}
              value={form.names.transliteration}
              error={errors?.names.transliteration}
              onChange={(transliteration) => {
                update({ names: { ...form.names, transliteration } });
              }}
            />
            <TextField
              label={text.names.english}
              value={form.names.english}
              error={errors?.names.english}
              onChange={(english) => {
                update({ names: { ...form.names, english } });
              }}
            />
          </div>
          <Aliases
            aliases={form.aliases}
            onChange={(aliases) => {
              update({ aliases });
            }}
          />
        </section>

        <section aria-labelledby="type-title" className={controls.card}>
          <h2 id="type-title" className={controls.sectionTitle}>
            {text.sections.type}
          </h2>
          <div className={controls.gridWide}>
            <SelectField
              label={text.type.kind}
              value={form.entityType}
              options={optionsOf(ENTITY_TYPES, strings.author.entity.kinds)}
              disabled={data !== null}
              note={data === null ? undefined : text.type.kindFixed}
              onChange={(raw) => {
                update({ entityType: choose(ENTITY_TYPES, raw) ?? form.entityType });
              }}
            />
            <SelectField
              label={text.type.honorific}
              value={form.honorificKey}
              options={honorificOptions}
              note={text.type.honorificNote}
              onChange={(honorificKey) => {
                update({ honorificKey });
              }}
            />
            <SelectField
              label={fillTemplate(text.type.imagery, { kind: lowerKind })}
              value={form.imageryPolicy}
              options={imageryOptions}
              error={errors?.imagery}
              note={text.type.imageryNote}
              onChange={(imageryPolicy) => {
                update({ imageryPolicy });
              }}
            />
          </div>
          <AvatarPicker
            id={ids.entityId}
            entityType={form.entityType}
            honorificKey={form.honorificKey === '' ? null : form.honorificKey}
            value={form.avatarKey}
            dropped={droppedAvatar}
            onChange={(avatarKey) => {
              update({ avatarKey });
            }}
          />
        </section>

        <LifespanSection
          entityType={form.entityType}
          lifespanEventId={ids.lifespanEventId}
          name={displayName === '' ? kind : displayName}
          events={events}
          catalog={catalog}
          rules={form.rules}
          isOngoing={form.isOngoing}
          ruleErrors={errors?.rules ?? {}}
          ongoingError={errors?.ongoing}
          newRuleId={() => crypto.randomUUID()}
          onRulesChange={(rules) => {
            update({ rules });
          }}
          onOngoingChange={(isOngoing) => {
            update({ isOngoing });
          }}
        />

        <section aria-labelledby="summary-title" className={controls.card}>
          <h2 id="summary-title" className={controls.sectionTitle}>
            {text.sections.summary}
          </h2>
          <textarea
            className={controls.textarea}
            aria-label={text.summary}
            value={form.summary}
            onChange={(event) => {
              update({ summary: event.target.value });
            }}
          />
        </section>

        <StorySection
          id="about-title"
          field="about"
          title={text.sections.about}
          value={form.about}
          saved={baseline?.about ?? null}
          onChange={(about) => {
            setForm((current) => ({ ...current, about }));
          }}
          onProblem={setAboutProblem}
          people={people}
          events={events}
          sources={catalog.sources}
          addPerson={addPerson}
          error={addPersonError}
          workingCopy={
            baseline === null || revision === null
              ? null
              : {
                  targetType: 'entity',
                  targetId: ids.entityId,
                  field: 'about',
                  baseRevision: revision,
                }
          }
          restored={data !== null && data.aboutDraft !== null}
          media={{
            files,
            // An image in an entity's own About goes with that entity.
            involved: [
              {
                displayName,
                honorificKey: form.honorificKey === '' ? null : form.honorificKey,
                imageryPolicy: form.imageryPolicy,
              },
            ],
            onFile: (file) => {
              setFiles((current) => new Map(current).set(file.id, file));
            },
          }}
          fullScreenContext={{
            back: strings.richTextEditor.fullScreen.back,
            subtitle: fillTemplate(strings.richTextEditor.fullScreen.subtitle, {
              event:
                displayName === '' ? fillTemplate(text.newTitle, { kind: lowerKind }) : displayName,
              state: status,
            }),
          }}
        />

        <section aria-labelledby="sources-title" className={controls.card}>
          <h2 id="sources-title" className={controls.sectionTitle}>
            {text.sections.sources}
          </h2>
          <SourceCitations
            label={fillTemplate(text.sources.entity, { kind: lowerKind })}
            note={text.sources.entityNote}
            catalog={catalog}
            value={form.citations}
            onChange={(citations) => {
              update({ citations });
            }}
          />
        </section>

        {data !== null && (
          <PersonEventsSection
            entityId={data.id}
            kind={lowerKind}
            events={personEvents}
            check={check}
          />
        )}

        {errors !== null && hasErrors(errors) && (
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

      <EntityAside
        form={form}
        entityId={ids.entityId}
        lifespanEventId={data === null ? null : ids.lifespanEventId}
        others={others}
        check={check}
        bounds={bounds}
        canArchive={baseline !== null && sameForm(form, baseline) && !saving}
      />
    </div>
  );
}
