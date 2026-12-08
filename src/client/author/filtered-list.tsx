'use client';

import { Fragment, useState } from 'react';
import type { ReactNode } from 'react';

import { LifeSearchBox } from '@/client/components/life-search-box';
import { searchWords, startsEveryWord } from '@/shared/editor';
import { fillTemplate, plural } from '@/shared/helpers';
import type { PluralForms } from '@/shared/helpers';

import styles from './filtered-list.module.css';

/** The words of a filtered list: the box's label and placeholder, the count, and the empty result. */
export interface FilteredListText {
  readonly filterLabel: string;
  readonly filterPlaceholder: string;
  readonly matches: PluralForms;
  readonly noMatch: string;
}

/** One row of the list: the page renders it, and `names` are what the filter looks through. */
export interface FilteredListRow {
  readonly id: string;
  readonly names: readonly string[];
  /** The row's `<li>`. */
  readonly row: ReactNode;
}

/**
 * A workspace list (entities, events) under a filter box. The page loads and renders the rows;
 * this only hides the ones the query leaves out, with the rule of the lists of lives (every word
 * of the query starts a word of the names). Without a query, every row shows, as the page made it.
 */
export function FilteredList({
  rows,
  text,
  listClassName,
}: {
  readonly rows: readonly FilteredListRow[];
  readonly text: FilteredListText;
  readonly listClassName: string | undefined;
}) {
  const [query, setQuery] = useState('');
  const words = searchWords(query);
  const shown =
    words.length === 0 ? rows : rows.filter(({ names }) => startsEveryWord(words, names));
  return (
    <>
      <div>
        <LifeSearchBox
          label={text.filterLabel}
          placeholder={text.filterPlaceholder}
          value={query}
          onChange={setQuery}
        />
        {/* Always in the page, so screen readers announce the count as it changes. */}
        <p role="status" className={styles.status}>
          {words.length === 0
            ? null
            : shown.length === 0
              ? fillTemplate(text.noMatch, { query: query.trim() })
              : plural(shown.length, text.matches)}
        </p>
      </div>
      {shown.length > 0 && (
        <ul className={listClassName}>
          {shown.map(({ id, row }) => (
            <Fragment key={id}>{row}</Fragment>
          ))}
        </ul>
      )}
    </>
  );
}
