'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { fillTemplate, plural } from '@/shared/helpers';
import { IMPORT_LIMITS } from '@/shared/model';
import type { ImportResponse } from '@/shared/model';
import { strings } from '@/shared/strings';

import { targetRoute } from './author-routes';
import { MAX_LISTED_ERRORS, describeRowError, importFormatOf, summaryParts } from './import-report';
import styles from './overview.module.css';

const text = strings.author.workspace.import;

/** What the import just did: one line, then the rows to fix or the names left as plain text. */
export function ImportReport({ response }: { readonly response: ImportResponse }) {
  const { fileName, status, errors, warnings, flagged } = response;
  const listed = errors.slice(0, MAX_LISTED_ERRORS);
  const more = errors.length - listed.length;
  const flaggedLabel = fillTemplate(plural(flagged.length, text.flagged), {
    count: flagged.length,
  });
  return (
    <div className={styles.importReport}>
      <span role="status">
        {status === 'rejected' ? (
          fillTemplate(plural(errors.length, text.rejected), { count: errors.length })
        ) : (
          <>
            {text.last} <b>{fileName}</b> ·{' '}
            {status === 'unchanged' ? text.nothingChanged : summaryParts(response).join(' · ')}
            {flagged.length > 0 && (
              <>
                {' · '}
                <a href="#import-flagged">{flaggedLabel}</a>
              </>
            )}
          </>
        )}
      </span>
      {status === 'rejected' && (
        <>
          <span className={styles.note}>{text.errorsHeading}</span>
          <ul className={styles.importList}>
            {listed.map((error, index) => (
              <li key={index}>{describeRowError(error)}</li>
            ))}
          </ul>
          {more > 0 && (
            <span className={styles.note}>
              {fillTemplate(plural(more, text.moreErrors), { count: more })}
            </span>
          )}
        </>
      )}
      {warnings.length > 0 && status !== 'rejected' && (
        <>
          <span className={styles.note}>{text.warningsHeading}</span>
          <ul className={styles.importList}>
            {warnings.map((warning, index) => (
              <li key={index}>{describeRowError(warning)}</li>
            ))}
          </ul>
        </>
      )}
      {flagged.length > 0 && (
        <div id="import-flagged">
          <span className={styles.note}>{text.flaggedHeading}</span>
          <ul className={styles.importList}>
            {flagged.map((flag, index) => (
              <li key={index}>
                {fillTemplate(text.flag[flag.reason], {
                  name: flag.name,
                  column: flag.column,
                  title: flag.title,
                })}{' '}
                {flag.target !== null && <Link href={targetRoute(flag.target)}>{text.open}</Link>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * "Import from a spreadsheet or JSON" (W13): reads the chosen file in the browser, sends its text
 * to the server, and shows the report. Everything arrives as drafts, and nothing is written when
 * any row is wrong. The overview is refreshed after a save, so its counts and attention list
 * follow.
 */
export function ImportPanel() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<string | null>(null);
  const [state, importFile] = useApiAction(authorApi.importFile);
  const pending = state.status === 'pending';

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file === undefined) {
      return;
    }
    const format = importFormatOf(file.name);
    if (format === null) {
      setNote(text.wrongType);
      return;
    }
    // A character is at most four bytes, so a bigger file cannot fit and is not read at all.
    if (file.size > IMPORT_LIMITS.maxTextLength * 4) {
      setNote(text.tooLarge);
      return;
    }
    const contents = await file.text().catch(() => null);
    if (contents === null) {
      setNote(text.unreadable);
      return;
    }
    if (contents.length > IMPORT_LIMITS.maxTextLength) {
      setNote(text.tooLarge);
      return;
    }
    setNote(null);
    const result = await importFile({ fileName: file.name, format, text: contents });
    if (result.ok && result.data.status === 'imported') {
      router.refresh();
    }
  };

  return (
    <section className={styles.importPanel} aria-labelledby="import-heading">
      <div className={styles.importText}>
        <h2 id="import-heading" className={styles.importTitle}>
          {text.heading}
        </h2>
        <span className={styles.note}>{text.body}</span>
        {note !== null && <span role="status">{note}</span>}
        {note === null && state.status === 'done' && state.result.ok && (
          <ImportReport response={state.result.data} />
        )}
        {note === null && state.status === 'done' && !state.result.ok && (
          <span role="status">
            {fillTemplate(text.failed, { message: state.result.error.message })}
          </span>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept=".json,.csv,application/json,text/csv"
        hidden
        data-testid="import-file"
        onChange={(event) => {
          void choose(event);
        }}
      />
      <button
        type="button"
        className={styles.importButton}
        disabled={pending}
        onClick={() => {
          input.current?.click();
        }}
      >
        {pending ? text.importing : text.choose}
      </button>
    </section>
  );
}
