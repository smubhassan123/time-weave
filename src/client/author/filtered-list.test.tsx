// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FilteredList } from './filtered-list';
import type { FilteredListRow, FilteredListText } from './filtered-list';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const text: FilteredListText = {
  filterLabel: 'Filter the events by title',
  filterPlaceholder: 'Filter by title',
  matches: { one: '{count} event matches', other: '{count} events match' },
  noMatch: 'No events match “{query}”.',
};

const row = (id: string, ...names: string[]): FilteredListRow => ({
  id,
  names,
  row: <li>{names[0]}</li>,
});
const rows = [
  row('1', 'Battle of Badr', 'غزوة بدر'),
  row('2', 'Battle of Uhud', 'غزوة أحد'),
  row('3', 'Treaty of al-Ḥudaybiyya'),
];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root.render(<FilteredList rows={rows} text={text} listClassName="list" />);
  });
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

const type = (value: string) => {
  const input = container.querySelector('input[type="search"]');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const shown = () => [...container.querySelectorAll('li')].map((item) => item.textContent);
const status = () => container.querySelector('[role="status"]')?.textContent;

describe('a filtered workspace list', () => {
  it('has a labelled search box and every row in the server HTML', () => {
    const html = renderToStaticMarkup(
      <FilteredList rows={rows} text={text} listClassName="list" />,
    );
    expect(html).toContain('type="search"');
    expect(html).toContain('Filter the events by title');
    expect(html.match(/<li>/g)).toHaveLength(3);
  });

  it('shows every row and no message while the query is empty', () => {
    expect(shown()).toEqual(['Battle of Badr', 'Battle of Uhud', 'Treaty of al-Ḥudaybiyya']);
    expect(status()).toBe('');
    type('  ');
    expect(shown()).toHaveLength(3);
    expect(status()).toBe('');
  });

  it('keeps the rows whose names have every word of the query, and counts them', () => {
    type('battle');
    expect(shown()).toEqual(['Battle of Badr', 'Battle of Uhud']);
    expect(status()).toBe('2 events match');
    type('battle uhud');
    expect(shown()).toEqual(['Battle of Uhud']);
    expect(status()).toBe('1 event matches');
  });

  it('matches without accents, and by the Arabic name', () => {
    type('hudaybiyya');
    expect(shown()).toEqual(['Treaty of al-Ḥudaybiyya']);
    type('بدر');
    expect(shown()).toEqual(['Battle of Badr']);
  });

  it('says so when nothing matches, and shows the rows again when the query is cleared', () => {
    type('khaybar');
    expect(shown()).toEqual([]);
    expect(container.querySelector('ul')).toBeNull();
    expect(status()).toBe('No events match “khaybar”.');
    type('');
    expect(shown()).toHaveLength(3);
  });
});
