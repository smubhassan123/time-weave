'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { fillTemplate, plural } from '@/shared/helpers';
import type { ImportDraft, ImportResponse } from '@/shared/model';
import { strings } from '@/shared/strings';

import { eventRoute } from './author-routes';
import type { EventImport } from './event-import';
import controls from './form-controls.module.css';
import { readImportText } from './import-file';
import { describeRowError, importFormatOf } from './import-report';
import media from './media-section.module.css';

const text = strings.author.event.editor.importFile;
const reportText = strings.author.workspace.import;

/** A file that was read, kept so that "Add events as drafts" sends what was previewed. */
interface Dropped {
  readonly fileName: string;
  readonly text: string;
}

/** What the file said that the author should read: the lines it was read in a new way, and the names left as text. */
function Notes({ response }: { readonly response: ImportResponse }) {
  return (
    <>
      {response.warnings.length > 0 && (
        <>
          <span className={controls.note}>{text.warningsHeading}</span>
          <ul>
            {response.warnings.map((warning, index) => (
              <li key={index}>{describeRowError(warning, 'markdown')}</li>
            ))}
          </ul>
        </>
      )}
      {response.flagged.length > 0 && (
        <>
          <span className={controls.note}>{text.flaggedHeading}</span>
          <ul>
            {response.flagged.map((flag, index) => (
              <li key={index}>
                {fillTemplate(reportText.flag[flag.reason], {
                  name: flag.name,
                  column: flag.column,
                  title: flag.title,
                })}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** What a file of one new event left to the author: the place, and the passages that are saved with the event. */
function FilledNotes({ imported }: { readonly imported: EventImport }) {
  return (
    <>
      {imported.place !== null && (
        <span className={controls.note}>
          {fillTemplate(text.unmatchedPlace[imported.place.reason], { name: imported.place.name })}
        </span>
      )}
      {imported.passages.length > 0 && (
        <>
          <span className={controls.note}>{text.passagesHeading}</span>
          <ul>
            {imported.passages.map((passage, index) => (
              <li key={index}>{passage}</li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/**
 * "Drop a .md file to fill this event" (M58) on the new event page: a drop zone and a "Choose
 * file" button read a markdown file in the browser and send its text to be previewed, which
 * writes nothing. A file with one new event fills the form (`onDraft`), to be edited and saved
 * like a typed event. Several events are listed with what each would do, and "Add N events as
 * drafts" saves them as one edit and lists links to open each.
 */
export function EventImportDrop({
  onDraft,
}: {
  /** Fills the form from the one event of the file; answers what it filled, or `null` if it could not. */
  readonly onDraft: (draft: ImportDraft) => EventImport | null;
}) {
  const chooser = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [dropped, setDropped] = useState<Dropped | null>(null);
  const [filled, setFilled] = useState<EventImport | null>(null);
  const [previewState, preview] = useApiAction(authorApi.importFile);
  const [addState, add] = useApiAction(authorApi.importFile);
  const busy = previewState.status === 'pending' || addState.status === 'pending';

  async function take(file: File | undefined) {
    if (file === undefined) {
      return;
    }
    setFilled(null);
    setDropped(null);
    if (importFormatOf(file.name) !== 'markdown') {
      setNote(text.wrongType);
      return;
    }
    setNote(fillTemplate(text.reading, { file: file.name }));
    const read = await readImportText(file);
    if (!read.ok) {
      setNote(read.message);
      return;
    }
    setNote(null);
    const sent = { fileName: file.name, text: read.text };
    setDropped(sent);
    const result = await preview({ ...sent, format: 'markdown', preview: true });
    if (result.ok && result.data.draft !== null) {
      setFilled(onDraft(result.data.draft));
    }
  }

  const chosen = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    void take(file);
  };
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    void take(event.dataTransfer.files[0]);
  };

  const previewed =
    previewState.status === 'done' && previewState.result.ok ? previewState.result.data : null;
  const added = addState.status === 'done' && addState.result.ok ? addState.result.data : null;
  const failure =
    [previewState, addState]
      .map((state) =>
        state.status === 'done' && !state.result.ok ? state.result.error.message : null,
      )
      .find((message) => message !== null) ?? null;
  // What the file says now: the real import's answer once it was made, else the preview's.
  const shown = added ?? previewed;
  const several = shown !== null && shown.draft === null;

  return (
    <section aria-labelledby="import-file-title" className={controls.card}>
      <h2 id="import-file-title" className={controls.sectionTitle}>
        {text.heading}
      </h2>
      <button
        type="button"
        className={over ? media.dropOver : media.drop}
        disabled={busy}
        onClick={() => chooser.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => {
          setOver(false);
        }}
        onDrop={drop}
      >
        <span className={media.dropTitle}>{text.drop}</span>
        <span className={media.dropNote}>{text.note}</span>
      </button>
      <div className={controls.actions}>
        <button
          type="button"
          className={controls.pillButton}
          disabled={busy}
          onClick={() => chooser.current?.click()}
        >
          {text.choose}
        </button>
      </div>
      <input
        ref={chooser}
        type="file"
        hidden
        accept=".md,text/markdown"
        aria-label={text.choose}
        onChange={chosen}
      />
      <div role="status" className={controls.note}>
        {note}
      </div>
      {failure !== null && (
        <span role="alert" className={controls.error}>
          {fillTemplate(text.failed, { message: failure })}
        </span>
      )}
      {shown?.status === 'rejected' && (
        <div role="alert">
          <span>{text.fixLines}</span>
          <ul>
            {shown.errors.map((error, index) => (
              <li key={index}>{describeRowError(error, 'markdown')}</li>
            ))}
          </ul>
        </div>
      )}
      {filled !== null && shown !== null && (
        <div role="status">
          <span>{fillTemplate(text.filled, { file: shown.fileName })}</span>
          <FilledNotes imported={filled} />
          <Notes response={shown} />
        </div>
      )}
      {several && shown.status !== 'rejected' && dropped !== null && (
        <div>
          <span>
            {fillTemplate(plural(shown.events.length, text.eventsHeading), {
              count: shown.events.length,
            })}
          </span>
          <ul>
            {shown.events.map((event) => (
              <li key={event.eventId}>
                {event.title} · {fillTemplate(text.line, { row: event.row })} ·{' '}
                {text.outcome[event.outcome]}{' '}
                {(added !== null || event.outcome !== 'added') && (
                  <Link href={eventRoute(event.eventId)}>{text.open}</Link>
                )}
              </li>
            ))}
          </ul>
          <Notes response={shown} />
          {added === null && shown.status === 'unchanged' && (
            <span className={controls.note}>{text.nothingToAdd}</span>
          )}
          {added === null && shown.status === 'previewed' && (
            <button
              type="button"
              className={controls.pillButton}
              disabled={busy}
              onClick={() => {
                void add({ ...dropped, format: 'markdown' });
              }}
            >
              {addState.status === 'pending'
                ? text.adding
                : fillTemplate(plural(shown.events.length, text.addEvents), {
                    count: shown.events.length,
                  })}
            </button>
          )}
          {added?.status === 'imported' && (
            <span role="status">
              {fillTemplate(plural(added.events.length, text.added), {
                count: added.events.length,
              })}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
