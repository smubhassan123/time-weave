'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import type { MediaInsert } from '@/client/components/rich-text-editor/media';
import { reloadPage } from '@/client/helpers/reload-page';
import type { TextRange } from '@/shared/editor';
import { fillTemplate } from '@/shared/helpers';
import { eventKindSchema } from '@/shared/model';
import type {
  AssetSummary,
  EventEditorData,
  EventEditorOptions,
  EventOrderResponse,
  HadithCollection,
  ImportDraft,
  PassageOption,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import asideStyles from './aside.module.css';
import { useAuthorCheck } from './author-check';
import { authorRoutes, eventRoute } from './author-routes';
import { CheckCard } from './check-card';
import styles from './editor-layout.module.css';
import { participationRevisions, planEventEdit, withReplacedIds } from './event-edit';
import {
  SHOWN_AS,
  formOfEvent,
  hasErrors,
  lookOptions,
  newEventFormWith,
  sameEventForm,
  withDrafts,
} from './event-form';
import type { EventForm, EventFormErrors } from './event-form';
import { eventImportOf, withImport } from './event-import';
import type { EventImport } from './event-import';
import { EventImportDrop } from './event-import-drop';
import { attachFile, describeFile, inStoryIds } from './event-media';
import { EventMediaSection } from './event-media-section';
import { EventOrderSection } from './event-order-section';
import { EventParticipantsSection } from './event-participants-section';
import { EventPassagesSection } from './event-passages-section';
import { EventRulesSection } from './event-rules-section';
import controls from './form-controls.module.css';
import { SegmentedField, SelectField, TextField, choose, optionsOf } from './form-fields';
import { useNewPeople } from './new-person';
import { previewAs } from './perspective-preview';
import { previewOfEvent } from './preview-href';
import { PreviewLink } from './preview-link';
import { ReadinessBadge, ReadinessControls } from './readiness-controls';
import { findSimilarEvents } from './similar-events';
import { SimilarEventsCard } from './similar-events-card';
import { SourceCitations } from './source-citations-field';
import { StorySection } from './story-section';
import { planSubEvent, withKeptAccount } from './sub-event';
import { usePathTiming } from './use-path-timing';
import { useReleasePin } from './use-release-pin';
import { useSaveOnLeave } from './use-save-on-leave';
import { useSourceCatalog } from './use-source-catalog';

const text = strings.author.event.editor;
const subEventText = text.who.subEvent;

const KINDS = eventKindSchema.options;
const NO_FLAGS: EventImport['flags'] = {};

const sameBody = (a: EventForm['body'], b: EventForm['body']): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

function errorMessages(errors: EventFormErrors): string[] {
  return [
    ...(errors.title === undefined ? [] : [errors.title]),
    ...(errors.titleAr === undefined ? [] : [errors.titleAr]),
    ...(errors.look === undefined ? [] : [errors.look]),
    ...Object.values(errors.rules),
    ...Object.values(errors.participants),
  ];
}

/**
 * The event editor (W6t, sections 1 to 3): what happened, when, and who was there. A new event
 * (`data` is `null`) is created with its participants and rules in one edit; a saved one is
 * edited in place. Saving posts one workspace edit and shows what the check made of it.
 */
export function EventEditor({
  data,
  options,
  withEntityId = null,
}: {
  readonly data: EventEditorData | null;
  readonly options: EventEditorOptions;
  /** For a new event: the entity it starts with as a participant (from the weave). */
  readonly withEntityId?: string | null;
}) {
  const router = useRouter();
  const { check, report } = useAuthorCheck();
  const { timing } = usePathTiming(check);
  const [saveState, save] = useApiAction(authorApi.saveEdit);
  const [subEventState, saveSubEvent] = useApiAction(authorApi.saveEdit);
  const [eventId, setEventId] = useState(() => data?.id ?? crypto.randomUUID());
  // How the event's order was worked out, as the latest save answered it.
  const [order, setOrder] = useState<EventOrderResponse | null>(null);
  // A markdown file dropped on a new event (M58): what its first save writes beyond the form.
  const [imported, setImported] = useState<EventImport | null>(null);
  const [form, setForm] = useState<EventForm>(() =>
    data === null
      ? newEventFormWith(withEntityId, options.entities, crypto.randomUUID())
      : withDrafts(formOfEvent(data), data),
  );
  // The form as last saved: what the next save is measured against.
  const [baseline, setBaseline] = useState<EventForm | null>(() =>
    data === null ? null : formOfEvent(data),
  );
  // The revision the saved version is at: the story's working copy starts from it.
  const [revision, setRevision] = useState<number | null>(data?.revision ?? null);
  // The revision each saved participation is at: its account's working copy starts from it.
  const [revisions, setRevisions] = useState<Readonly<Record<string, number>>>(() =>
    Object.fromEntries(
      (data?.participations ?? []).map((part) => [part.participationId, part.revision]),
    ),
  );
  // The parts whose account the author last left unsaved; they open showing it.
  const restoredIds = useMemo(
    () =>
      new Set(
        (data?.participations ?? [])
          .filter((part) => part.narrativeDraft !== null)
          .map((part) => part.participationId),
      ),
    [data],
  );
  // Starts the account editors again when a sub-event takes text out from under them.
  const [editorKey, setEditorKey] = useState(0);
  const [madeSubEvent, setMadeSubEvent] = useState<{ id: string; title: string } | null>(null);
  const [bodyProblem, setBodyProblem] = useState<string | null>(null);
  const { created, error: addPersonError, addPerson } = useNewPeople();
  const { catalog, withNew, saved: sourcesSaved } = useSourceCatalog(options.sources);
  // The passages the event links and the quotations offer; a change made here is kept here.
  const [passages, setPassages] = useState<readonly PassageOption[]>(options.catalog.passages);
  const [collections, setCollections] = useState<readonly HadithCollection[]>(
    options.catalog.collections,
  );
  const offered = useMemo(() => ({ passages, collections }), [passages, collections]);
  const people = useMemo(() => [...options.entities, ...created], [options.entities, created]);
  // What the editor knows of every file it shows: those the event has, and those just made.
  const [files, setFiles] = useState<ReadonlyMap<string, AssetSummary>>(
    () => new Map((data?.assetFiles ?? []).map((file) => [file.id, file])),
  );
  // How the story takes media in, which the media list uses to insert at the cursor.
  const storyInsert = useRef<MediaInsert | null>(null);
  const [errors, setErrors] = useState<EventFormErrors | null>(null);
  const [pin, pinSaved] = useReleasePin(data?.pin ?? null);
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());

  const saving = saveState.status === 'pending' || subEventState.status === 'pending';
  const status = saving
    ? text.saving
    : baseline === null
      ? text.notSaved
      : sameEventForm(form, baseline)
        ? text.saved
        : text.unsaved;
  const saveError =
    saveState.status === 'done' && !saveState.result.ok ? saveState.result.error : null;
  // Only a new event is checked against the ones that exist; a saved one is already one of them.
  const similar =
    data === null
      ? findSimilarEvents(
          {
            title: form.title,
            titleAr: form.titleAr,
            participantIds: form.participants.map((row) => row.entityId).filter((id) => id !== ''),
          },
          options.events,
        ).filter((event) => !dismissed.has(event.id))
      : [];

  // "Discard unsaved edits": the form is as last saved again; the story and accounts follow it.
  function resetForm() {
    if (baseline !== null) {
      setForm(baseline);
      setErrors(null);
    }
  }

  function update(change: Partial<EventForm>) {
    setForm({ ...form, ...change });
  }

  const savedEvent = {
    eventId,
    kept: { summary: imported?.summary ?? data?.version.summary ?? null },
    files,
  } as const;

  // A file that was uploaded or drawn is attached to the event, in the story or not.
  const takeFile = (file: AssetSummary, like?: string) => {
    setFiles((current) => new Map(current).set(file.id, file));
    setForm((current) => ({ ...current, assets: attachFile(current.assets, file, like) }));
  };
  const registerInsert = useCallback((insert: MediaInsert | null) => {
    storyInsert.current = insert;
  }, []);
  const participantsOfEvent = useMemo(() => {
    const ids = new Set(form.participants.map((row) => row.entityId));
    return people.filter((entity) => ids.has(entity.id));
  }, [form.participants, people]);

  const fullScreenContext = {
    back: strings.richTextEditor.fullScreen.back,
    subtitle: fillTemplate(strings.richTextEditor.fullScreen.subtitle, {
      event: form.title.trim() === '' ? text.newTitle : form.title.trim(),
      state: status,
    }),
  };

  // Leaving with a story that was never saved writes it as a version; the rest of the form
  // stays as it was last saved.
  const skipLeaveSave = useSaveOnLeave(() => {
    if (baseline === null || bodyProblem !== null || sameBody(form.body, baseline.body)) {
      return null;
    }
    const plan = planEventEdit(
      { ...baseline, body: form.body, assets: form.assets },
      baseline,
      savedEvent,
      () => crypto.randomUUID(),
    );
    return plan.ok && plan.edit !== null ? withNew(plan.edit) : null;
  });

  /** Fills the new event's form from the one event of a dropped file; nothing is saved by it. */
  function fillFrom(draft: ImportDraft): EventImport | null {
    const fill = eventImportOf(draft, options.sources, options.catalog.collections, () =>
      crypto.randomUUID(),
    );
    if (fill !== null) {
      setEventId(fill.eventId);
      setForm(fill.form);
      setImported(fill);
      setErrors(null);
      fill.newSources.forEach(catalog.add);
    }
    return fill;
  }

  async function submit(submitEvent: SyntheticEvent) {
    submitEvent.preventDefault();
    if (bodyProblem !== null) {
      return;
    }
    const plan = planEventEdit(form, baseline, savedEvent, () => crypto.randomUUID());
    if (!plan.ok) {
      setErrors(plan.errors);
      return;
    }
    setErrors(null);
    if (plan.edit === null) {
      return;
    }
    const saved = form;
    const edit =
      baseline === null && imported !== null
        ? withImport(withNew(plan.edit), imported)
        : withNew(plan.edit);
    const result = await save(edit, { order: { eventId } });
    if (!result.ok) {
      return;
    }
    sourcesSaved(edit);
    pinSaved(edit);
    report(result.data.check);
    setOrder(result.data.order ?? null);
    setRevision(
      result.data.edit.changedRecords.find(
        (record) => record.type === 'event' && record.id === eventId,
      )?.revision ?? revision,
    );
    setRevisions((current) => ({
      ...current,
      ...participationRevisions(result.data.edit.changedRecords),
    }));
    // A participation whose role changed is a new one: the form carries its new id from now on.
    setBaseline(withReplacedIds(saved, plan.replaced));
    setForm((current) => withReplacedIds(current, plan.replaced));
    if (baseline === null) {
      router.replace(eventRoute(eventId));
    }
  }

  /** Makes a part its own event inside this one, from what is saved (W6t section 3). */
  async function makeSubEvent(request: {
    readonly participationId: string;
    readonly title: string;
    readonly range: TextRange | null;
  }): Promise<string | null> {
    const ids = {
      eventId: crypto.randomUUID(),
      participationId: crypto.randomUUID(),
      ruleId: crypto.randomUUID(),
    };
    const plan = planSubEvent(form, eventId, request, ids);
    if (!plan.ok) {
      return plan.message;
    }
    const result = await saveSubEvent(plan.edit, { order: { eventId } });
    if (!result.ok) {
      return fillTemplate(text.error, { message: result.error.message });
    }
    pinSaved(plan.edit);
    report(result.data.check);
    setOrder(result.data.order ?? null);
    setRevisions((current) => ({
      ...current,
      ...participationRevisions(result.data.edit.changedRecords),
    }));
    // The form was as saved when this began, and still is but for the account that was moved.
    const kept = (current: EventForm) =>
      withKeptAccount(current, request.participationId, plan.kept);
    setForm(kept);
    setBaseline((current) => (current === null ? current : kept(current)));
    setEditorKey((key) => key + 1);
    setMadeSubEvent({ id: ids.eventId, title: request.title.trim() });
    return null;
  }

  return (
    <div className={styles.layout}>
      <form className={styles.main} noValidate onSubmit={(event) => void submit(event)}>
        <header className={styles.heading}>
          <div className={styles.titleBlock}>
            <nav aria-label={text.breadcrumbRoot} className={styles.breadcrumb}>
              <Link href={authorRoutes.events}>{text.breadcrumbRoot}</Link> ›{' '}
              {form.title.trim() === '' ? text.newTitle : form.title.trim()}
            </nav>
            <div className={styles.titleRow}>
              <h1 className={styles.title}>
                {form.title.trim() === '' ? text.newTitle : form.title.trim()}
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
                : { type: 'event', id: eventId, title: baseline.title.trim() }
            }
            newNote={text.readiness.newNote}
            pin={pin}
            readiness={form.readiness}
            onReadiness={(readiness) => {
              update({ readiness });
            }}
            unsaved={baseline !== null && !sameEventForm(form, baseline)}
            onResetForm={resetForm}
            onDiscarded={() => {
              skipLeaveSave();
              reloadPage();
            }}
          >
            {baseline !== null && (
              <PreviewLink
                href={previewOfEvent(
                  eventId,
                  baseline.participants.map((row) => row.entityId),
                )}
                className={controls.pillLink}
              />
            )}
          </ReadinessControls>
        </div>

        {data === null && baseline === null && <EventImportDrop onDraft={fillFrom} />}

        <section aria-labelledby="what-title" className={controls.card}>
          <h2 id="what-title" className={controls.sectionTitle}>
            {text.sections.what}
          </h2>
          <div className={controls.gridWide}>
            <TextField
              label={text.what.title}
              value={form.title}
              error={errors?.title}
              onChange={(title) => {
                update({ title });
              }}
            />
            <TextField
              label={text.what.titleAr}
              value={form.titleAr}
              error={errors?.titleAr}
              arabic
              onChange={(titleAr) => {
                update({ titleAr });
              }}
            />
          </div>
          <SimilarEventsCard
            similar={similar}
            onDismiss={(id) => {
              setDismissed(new Set([...dismissed, id]));
            }}
          />
          <div className={controls.gridWide}>
            <SegmentedField
              label={text.what.kind}
              value={form.kind}
              options={optionsOf(KINDS, text.what.kinds)}
              onChange={(raw) => {
                update({ kind: choose(KINDS, raw) ?? form.kind });
              }}
            />
            <SelectField
              label={text.what.showAs}
              value={form.kind === 'momentary' ? 'event' : form.displayClass}
              options={optionsOf(SHOWN_AS, text.what.displayClasses)}
              disabled={form.kind === 'momentary'}
              note={form.kind === 'momentary' ? text.what.showAsMoment : text.what.showAsHelp}
              onChange={(raw) => {
                update({ displayClass: choose(SHOWN_AS, raw) ?? form.displayClass });
              }}
            />
            <SelectField
              label={text.what.place}
              value={form.placeId}
              options={[
                { value: '', label: text.what.placeNone },
                ...options.places.map((place) => ({ value: place.id, label: place.name })),
              ]}
              note={text.what.placeNote}
              onChange={(placeId) => {
                update({ placeId });
              }}
            />
          </div>
        </section>

        <EventRulesSection
          eventId={eventId}
          kind={form.kind}
          rules={form.rules}
          events={options.events}
          catalog={catalog}
          timing={timing}
          ruleErrors={errors?.rules ?? {}}
          newRuleId={() => crypto.randomUUID()}
          onRulesChange={(rules) => {
            update({ rules });
          }}
        />

        <EventOrderSection
          eventId={eventId}
          saved={baseline !== null}
          savedOrder={order}
          events={options.events}
        />

        <EventParticipantsSection
          participants={form.participants}
          saved={new Map(baseline?.participants.map((row) => [row.id, row]))}
          revisions={revisions}
          restoredIds={restoredIds}
          editorKey={editorKey}
          entities={people}
          roles={options.roles}
          world={{
            people,
            events: options.events,
            sources: catalog.sources,
            catalog,
            addPerson,
            fullScreenContext,
          }}
          event={{
            title: form.title,
            eventId: data?.id ?? null,
            previewAs: (entityId) =>
              previewAs(form, entityId, {
                people,
                roles: options.roles,
                summary: data?.version.summary ?? null,
              }),
            world: { people, events: options.events, sources: catalog.sources },
            canMakeSubEvent:
              baseline !== null && sameEventForm(form, baseline) && bodyProblem === null && !saving,
            makeSubEvent,
          }}
          errors={errors?.participants ?? {}}
          flags={imported?.flags ?? NO_FLAGS}
          newParticipationId={() => crypto.randomUUID()}
          onChange={(participants) => {
            update({ participants });
          }}
        />
        {madeSubEvent !== null && (
          <p role="status" className={controls.note}>
            {fillTemplate(subEventText.made, { title: madeSubEvent.title })}{' '}
            <Link href={eventRoute(madeSubEvent.id)}>{subEventText.open}</Link>
          </p>
        )}

        <StorySection
          id="story-title"
          field="story"
          title={text.sections.story}
          value={form.body}
          saved={baseline?.body ?? null}
          onChange={(body) => {
            setForm((current) => ({ ...current, body }));
          }}
          onProblem={setBodyProblem}
          people={people}
          events={options.events}
          sources={catalog.sources}
          passages={offered}
          addPerson={addPerson}
          error={addPersonError}
          workingCopy={
            baseline === null || revision === null
              ? null
              : { targetType: 'event', targetId: eventId, field: 'body', baseRevision: revision }
          }
          restored={data !== null && data.bodyDraft !== null}
          fullScreenContext={fullScreenContext}
          media={{
            files,
            involved: participantsOfEvent,
            onFile: takeFile,
            onDescribe: (assetId, description) => {
              setForm((current) => ({
                ...current,
                assets: describeFile(current.assets, assetId, description),
              }));
            },
            registerInsert,
          }}
        />

        <EventMediaSection
          assets={form.assets}
          files={files}
          inStory={inStoryIds(form.body)}
          involved={participantsOfEvent}
          insert={() => storyInsert.current}
          onAssetsChange={(assets) => {
            update({ assets });
          }}
          onFile={takeFile}
        />

        <section aria-labelledby="look-title" className={controls.card}>
          <h2 id="look-title" className={controls.sectionTitle}>
            {text.sections.look}
          </h2>
          <SegmentedField
            label={text.look.label}
            value={form.look}
            options={lookOptions(form.look)}
            note={text.look.note}
            error={errors?.look}
            onChange={(look) => {
              update({ look });
            }}
          />
        </section>

        <section aria-labelledby="sources-title" className={controls.card}>
          <h2 id="sources-title" className={controls.sectionTitle}>
            {text.sections.sources}
          </h2>
          <SourceCitations
            label={text.sources.event}
            note={text.sources.eventNote}
            catalog={catalog}
            value={form.citations}
            onChange={(citations) => {
              update({ citations });
            }}
          />
        </section>

        <EventPassagesSection
          eventId={eventId}
          eventTitle={form.title.trim()}
          eventSaved={baseline !== null}
          passages={passages}
          collections={collections}
          onPassage={(passage) => {
            setPassages((current) =>
              current.some((other) => other.id === passage.id)
                ? current.map((other) => (other.id === passage.id ? passage : other))
                : [...current, passage],
            );
          }}
          onCollectionAdded={(collection) => {
            setCollections((current) => [...current, collection]);
          }}
          onChecked={report}
        />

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

      <aside className={asideStyles.aside}>
        <CheckCard check={check} />
      </aside>
    </div>
  );
}
