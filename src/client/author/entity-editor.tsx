'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import {
  entityTypeConventions,
  honorifics,
  imageryPolicies,
  personNameParts,
} from '@/shared/conventions';
import { fillTemplate } from '@/shared/helpers';
import { entityTypeSchema } from '@/shared/model';
import type { EntityEditorData, EntityType, SimilarEntityCandidate } from '@/shared/model';
import { strings } from '@/shared/strings';

import { useAuthorCheck } from './author-check';
import { authorRoutes, entityRoute } from './author-routes';
import styles from './editor-layout.module.css';
import { EntityAside } from './entity-aside';
import { planEntityEdit } from './entity-edit';
import { formOfEditor, hasErrors, newEntityForm, sameForm } from './entity-form';
import type { EntityForm, FormErrors } from './entity-form';
import controls from './form-controls.module.css';
import { SelectField, TextField, choose, optionsOf } from './form-fields';
import { LifespanSection } from './lifespan-section';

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
}: {
  readonly entityType: EntityType;
  readonly data: EntityEditorData | null;
  readonly others: readonly SimilarEntityCandidate[];
}) {
  const router = useRouter();
  const { check, report } = useAuthorCheck();
  const [saveState, save] = useApiAction(authorApi.saveEdit);
  const [ids] = useState(() => ({
    entityId: data?.id ?? crypto.randomUUID(),
    lifespanEventId: data?.lifespanEventId ?? crypto.randomUUID(),
  }));
  const [form, setForm] = useState<EntityForm>(() =>
    data === null ? newEntityForm(entityType) : formOfEditor(data),
  );
  // The form as last saved: what the next save is measured against.
  const [baseline, setBaseline] = useState<EntityForm | null>(() =>
    data === null ? null : formOfEditor(data),
  );
  const [errors, setErrors] = useState<FormErrors | null>(null);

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

  function update(change: Partial<EntityForm>) {
    setForm({ ...form, ...change });
  }

  async function submit(event: SyntheticEvent) {
    event.preventDefault();
    const plan = planEntityEdit(form, baseline, {
      ...ids,
      body: data?.version.body ?? null,
      sourceIds: data?.sourceIds ?? [],
    });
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
              <span className={form.readiness === 'ready' ? styles.ready : styles.draft}>
                {text.readiness[form.readiness]}
              </span>
            </div>
          </div>
          <span role="status" className={styles.status}>
            {status}
          </span>
        </header>

        <div className={styles.readiness}>
          {data === null ? (
            <p className={controls.note}>
              {fillTemplate(text.readiness.newNote, { kind: lowerKind })}
            </p>
          ) : (
            <button
              type="button"
              className={controls.pillButton}
              onClick={() => {
                update({ readiness: form.readiness === 'ready' ? 'draft' : 'ready' });
              }}
            >
              {form.readiness === 'ready' ? text.readiness.markDraft : text.readiness.markReady}
            </button>
          )}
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
        </section>

        <LifespanSection
          entityType={form.entityType}
          lifespanEventId={ids.lifespanEventId}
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

      <EntityAside form={form} entityId={ids.entityId} others={others} check={check} />
    </div>
  );
}
