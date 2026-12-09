import Link from 'next/link';
import { Fragment } from 'react';

import { fillTemplate, isolate, plural } from '@/shared/helpers';
import type { SearchGroupKey, SearchResponse, SearchResult } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from './date-label';
import { IsolatedText } from './isolated-text';
import { LifeGlyph } from './life-glyph';
import { SearchKeys } from './search-keys';
import styles from './search-results.module.css';

const text = strings.search;

const GLYPHS = { events: '•', places: '◇', paths: '≡', passages: '“' } as const;

/** What the result matched, as words: the name with its part where it is one, or whom the text mentions. */
function matchedText(result: SearchResult): string | null {
  if (result.matchedName !== null) {
    return result.matchedPart === null
      ? fillTemplate(text.matchedName, { name: result.matchedName })
      : fillTemplate(text.matchedPart, {
          part: text.nameParts[result.matchedPart],
          name: result.matchedName,
        });
  }
  return result.mentions === null ? null : fillTemplate(text.mentions, { name: result.mentions });
}

/** The line under a result's name: what it matched, its dates, then what kind of thing it is. */
function Meta({ result }: { result: SearchResult }) {
  const matched = matchedText(result);
  const kind =
    result.entityType !== null
      ? strings.person.kinds[result.entityType]
      : result.size === null
        ? null
        : plural(result.size, text.size);
  const parts = [
    matched === null ? null : <IsolatedText>{matched}</IsolatedText>,
    result.dates === null ? null : <DateLabel {...result.dates} />,
    kind === null ? null : <IsolatedText>{kind}</IsolatedText>,
  ].filter((part) => part !== null);
  if (parts.length === 0) {
    return null;
  }
  return (
    <span className={styles.meta}>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {index === 0 ? null : ' · '}
          {part}
        </Fragment>
      ))}
    </span>
  );
}

function Result({ result, group }: { result: SearchResult; group: SearchGroupKey }) {
  const [first, second] = result.steps;
  return (
    <li className={styles.row} data-search-row="">
      {group === 'lives' ? (
        <span className={styles.glyph}>
          {result.entityType === null ? null : (
            <LifeGlyph
              id={result.id}
              entityType={result.entityType}
              honorificKey={result.honorificKey}
              avatarKey={result.avatarKey}
            />
          )}
        </span>
      ) : (
        <span className={styles.square} aria-hidden="true">
          {GLYPHS[group]}
        </span>
      )}
      <div className={styles.text}>
        <span className={styles.title}>
          <IsolatedText>{result.label}</IsolatedText>
        </span>
        <Meta result={result} />
        {result.snippet.length === 0 ? null : (
          <p className={styles.snippet} dir="auto">
            {result.snippet.map((segment, index) =>
              segment.match ? (
                <mark key={index}>{segment.text}</mark>
              ) : (
                <IsolatedText key={index}>{segment.text}</IsolatedText>
              ),
            )}
          </p>
        )}
      </div>
      <div className={styles.steps}>
        {[first, second].map((step, index) =>
          step === undefined ? null : (
            <Link
              key={step.kind}
              href={step.href}
              className={index === 0 ? styles.primary : styles.secondary}
              aria-label={fillTemplate(text.stepLabel, {
                step: text.steps[step.kind],
                title: isolate(result.label),
              })}
              {...(index === 0 ? { 'data-search-first': '' } : {})}
            >
              {text.steps[step.kind]}
            </Link>
          ),
        )}
      </div>
    </li>
  );
}

/**
 * The answers to a search (W11, M13): the best match first whatever its kind, then lives, events,
 * places, reading paths, and passages (those with a name match before those with only text), each
 * with its match shown in the original words and a next step or two. The field is a plain form,
 * so the search works before any script has run.
 */
export function SearchResults({ results }: { results: SearchResponse }) {
  const { best } = results;
  const bestResult = best === null ? undefined : results[best.group].find((r) => r.id === best.id);
  const groups = results.order
    .map((group) => ({
      group,
      results: results[group].filter((result) => result !== bestResult),
    }))
    .filter(({ results: listed }) => listed.length > 0);
  const blank = results.query.trim() === '';
  return (
    <div className={styles.search}>
      <SearchKeys />
      <h1 className="visually-hidden">{text.title}</h1>
      <form role="search" className={styles.form} action="">
        <label className={styles.field}>
          <span className="visually-hidden">{text.label}</span>
          <input
            type="search"
            name="q"
            defaultValue={results.query}
            placeholder={text.placeholder}
            autoComplete="off"
            data-search-field=""
          />
        </label>
        <button type="submit" className={styles.submit}>
          {text.button}
        </button>
      </form>
      <p className={styles.hint}>{text.hint}</p>
      <div aria-live="polite">
        {blank ? (
          <p className={styles.note}>{text.start}</p>
        ) : bestResult === undefined && groups.length === 0 ? (
          <p className={styles.note}>{fillTemplate(text.none, { text: results.query })}</p>
        ) : (
          <>
            {best === null || bestResult === undefined ? null : (
              <section aria-labelledby="search-best" className={styles.group}>
                <h2 id="search-best" className={styles.heading}>
                  {text.best}
                </h2>
                <ul className={styles.list}>
                  <Result result={bestResult} group={best.group} />
                </ul>
              </section>
            )}
            {groups.map(({ group, results: listed }) => (
              <section key={group} aria-labelledby={`search-${group}`} className={styles.group}>
                <h2 id={`search-${group}`} className={styles.heading}>
                  {text.groups[group]}
                </h2>
                <ul className={styles.list}>
                  {listed.map((result) => (
                    <Result key={result.id} result={result} group={group} />
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>
      <p className={styles.keys}>
        {[text.keys.move, text.keys.open, text.keys.second, text.keys.clear].map((key) => (
          <span key={key}>{key}</span>
        ))}
      </p>
    </div>
  );
}
