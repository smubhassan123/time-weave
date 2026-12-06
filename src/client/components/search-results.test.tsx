// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { SearchResponse, SearchResult } from '@/shared/model';

import { SearchResults } from './search-results';

const A = '00000000-0000-4000-8000-000000000001';
const B = '00000000-0000-4000-8000-000000000002';

const result = (extra: Partial<SearchResult>): SearchResult => ({
  id: A,
  label: 'Abu Bakr',
  entityType: 'person',
  size: null,
  matchedName: null,
  mentions: null,
  snippet: [],
  steps: [{ kind: 'read', href: `/r/1/lives/${A}?hl=siddiq` }],
  ...extra,
});

const none: SearchResponse = {
  release: 1,
  query: '',
  lives: [],
  events: [],
  places: [],
  paths: [],
  passages: [],
};

function render(results: SearchResponse): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = renderToStaticMarkup(<SearchResults results={results} />);
  return root;
}

describe('the search page', () => {
  it('asks for a search before there is one, and says when nothing matches', () => {
    expect(render(none).textContent).toContain('Type a name, an event or a place.');
    expect(render({ ...none, query: 'zzz' }).textContent).toContain('Nothing matches “zzz”.');
  });

  it('is a plain form that opens the page again with the text', () => {
    const form = render({ ...none, query: 'siddiq' }).querySelector('form[role="search"]');
    const field = form?.querySelector('input[type="search"]');
    expect(field?.getAttribute('name')).toBe('q');
    expect(field?.getAttribute('value')).toBe('siddiq');
    expect(form?.querySelector('button[type="submit"]')?.textContent).toBe('Search');
  });

  it('lists the groups that have answers, each with its heading, in order', () => {
    const root = render({
      ...none,
      query: 'siddiq',
      lives: [result({})],
      events: [
        result({
          id: B,
          label: 'The Night Journey',
          entityType: null,
          steps: [
            { kind: 'open', href: `/r/1/events/${B}?hl=siddiq` },
            { kind: 'show-in-weave', href: `/r/1/weave?entities=${A}&mode=lanes` },
          ],
        }),
      ],
    });
    expect([...root.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual([
      'Lives',
      'Events',
    ]);
    const rows = [...root.querySelectorAll('[data-search-row]')];
    expect(rows).toHaveLength(2);
  });

  it('gives a result a first and a second action, named by what they do and for whom', () => {
    const root = render({
      ...none,
      query: 'siddiq',
      events: [
        result({
          label: 'The Night Journey',
          entityType: null,
          steps: [
            { kind: 'open', href: `/r/1/events/${B}?hl=siddiq` },
            { kind: 'show-in-weave', href: `/r/1/weave?entities=${A}&mode=lanes` },
          ],
        }),
      ],
    });
    const links = [...root.querySelectorAll('li a')];
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Open', `/r/1/events/${B}?hl=siddiq`],
      ['Show in weave', `/r/1/weave?entities=${A}&mode=lanes`],
    ]);
    expect(links.map((link) => link.getAttribute('aria-label'))).toEqual([
      'Open: \u2068The Night Journey\u2069',
      'Show in weave: \u2068The Night Journey\u2069',
    ]);
    expect(links[0]?.hasAttribute('data-search-first')).toBe(true);
    expect(links[1]?.hasAttribute('data-search-first')).toBe(false);
  });

  it('says what matched, and marks the matched words of the original text', () => {
    const root = render({
      ...none,
      query: 'ali',
      lives: [
        result({
          matchedName: 'al-Ṣiddīq',
          snippet: [
            { text: 'Then ', match: false },
            { text: 'ʿAlī', match: true },
            { text: ' rode out.', match: false },
          ],
        }),
      ],
      paths: [
        result({
          id: B,
          label: 'The four caliphs',
          entityType: null,
          size: 24,
          mentions: 'Abu Bakr',
        }),
      ],
    });
    const rows = [...root.querySelectorAll('[data-search-row]')];
    expect(rows[0]?.textContent).toContain('Matched “al-Ṣiddīq” · Person');
    expect([...(rows[0]?.querySelectorAll('mark') ?? [])].map((mark) => mark.textContent)).toEqual([
      'ʿAlī',
    ]);
    expect(rows[1]?.textContent).toContain('Mentions Abu Bakr · 24 steps');
  });

  it('lists passages under their own heading, marks the matched words, and opens the passage', () => {
    const root = render({
      ...none,
      query: 'trench',
      passages: [
        result({
          id: B,
          label: '33:9-10',
          entityType: null,
          matchedName: 'Al-Ahzab',
          snippet: [
            { text: 'The ', match: false },
            { text: 'Trench', match: true },
            { text: ' and the siege.', match: false },
          ],
          steps: [{ kind: 'open', href: `/r/1/passages/${B}?hl=trench` }],
        }),
      ],
    });
    expect([...root.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual([
      'Qur’an and hadith',
    ]);
    const row = root.querySelector('[data-search-row]');
    expect(row?.textContent).toContain('33:9-10');
    expect(row?.textContent).toContain('Matched “Al-Ahzab”');
    expect([...(row?.querySelectorAll('mark') ?? [])].map((mark) => mark.textContent)).toEqual([
      'Trench',
    ]);
    expect(row?.querySelector('a')?.getAttribute('href')).toBe(`/r/1/passages/${B}?hl=trench`);
  });

  it('isolates Arabic script in a snippet', () => {
    const root = render({
      ...none,
      query: 'x',
      events: [result({ snippet: [{ text: 'He said أبو بكر twice', match: false }] })],
    });
    expect(root.querySelector('bdi[lang="ar"]')?.textContent).toBe('أبو بكر');
  });
});
