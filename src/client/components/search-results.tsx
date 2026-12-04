import Link from 'next/link';
import type { ReactNode } from 'react';

import { arabicRuns } from '@/shared/editor';
import { fillTemplate, plural } from '@/shared/helpers';
import type { SearchResponse, SearchResult } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ArabicText } from './arabic-text';
import { LifeGlyph } from './life-glyph';
import { SearchKeys } from './search-keys';
import styles from './search-results.module.css';

const text = strings.search;

/** A text with its Arabic phrases isolated, as every Arabic string on the page is (plan 10.9). */
function Isolated({ children }: { children: string }) {
  const parts: ReactNode[] = [];
  let at = 0;
  for (const run of arabicRuns(children)) {
    parts.push(children.slice(at, run.start));
    parts.push(<ArabicText key={run.start}>{children.slice(run.start, run.end)}</ArabicText>);
    at = run.end;
  }
  parts.push(children.slice(at));
  return <>{parts}</>;
}

const GLYPHS = { events: '•', places: '◇', paths: '≡' } as const;

/** The line under a result's name: what it matched, then what kind of thing it is. */
function metaOf(result: SearchResult): string {
  return [
    result.matchedName === null
      ? null
      : fillTemplate(text.matchedName, { name: result.matchedName }),
    result.mentions === null ? null : fillTemplate(text.mentions, { name: result.mentions }),
    result.entityType === null ? null : strings.person.kinds[result.entityType],
    result.size === null ? null : plural(result.size, text.size),
  ]
    .filter((part) => part !== null)
    .join(' · ');
}

function Result({ result, group }: { result: SearchResult; group: keyof typeof GLYPHS | 'lives' }) {
  const meta = metaOf(result);
  const [first, second] = result.steps;
  return (
    <li className={styles.row} data-search-row="">
      {group === 'lives' ? (
        <span className={styles.glyph}>
          <LifeGlyph id={result.id} name={result.label} arabic={undefined} />
        </span>
      ) : (
        <span className={styles.square} aria-hidden="true">
          {GLYPHS[group]}
        </span>
      )}
      <div className={styles.text}>
        <span className={styles.title}>
          <Isolated>{result.label}</Isolated>
        </span>
        {meta === '' ? null : <span className={styles.meta}>{meta}</span>}
        {result.snippet.length === 0 ? null : (
          <p className={styles.snippet} dir="auto">
            {result.snippet.map((segment, index) =>
              segment.match ? (
                <mark key={index}>{segment.text}</mark>
              ) : (
                <Isolated key={index}>{segment.text}</Isolated>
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
                title: result.label,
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
 * The answers to a search (W11, M13): lives, events, places, and reading paths, each with its
 * match shown in the original words and a next step or two. The field is a plain form, so the
 * search works before any script has run.
 */
export function SearchResults({ results }: { results: SearchResponse }) {
  const groups = (['lives', 'events', 'places', 'paths'] as const).filter(
    (group) => results[group].length > 0,
  );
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
        ) : groups.length === 0 ? (
          <p className={styles.note}>{fillTemplate(text.none, { text: results.query })}</p>
        ) : (
          groups.map((group) => (
            <section key={group} aria-labelledby={`search-${group}`} className={styles.group}>
              <h2 id={`search-${group}`} className={styles.heading}>
                {text.groups[group]}
              </h2>
              <ul className={styles.list}>
                {results[group].map((result) => (
                  <Result key={result.id} result={result} group={group} />
                ))}
              </ul>
            </section>
          ))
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
