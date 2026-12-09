// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { SearchResponse, SearchResult } from '@/shared/model';

import { SearchResults } from './search-results';

const A = '00000000-0000-4000-8000-000000000001';
const B = '00000000-0000-4000-8000-000000000002';
const C = '00000000-0000-4000-8000-000000000003';

const result = (extra: Partial<SearchResult>): SearchResult => ({
  id: A,
  label: 'Abu Bakr',
  level: 'name-word',
  entityType: 'person',
  honorificKey: null,
  avatarKey: null,
  size: null,
  dates: null,
  matchedName: null,
  matchedPart: null,
  mentions: null,
  snippet: [],
  steps: [{ kind: 'read', href: `/r/1/lives/${A}?hl=siddiq` }],
  ...extra,
});

const none: SearchResponse = {
  release: 1,
  query: '',
  best: null,
  order: [],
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
      order: ['lives', 'events'],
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

  it('draws a life with the avatar of its kind, and other results with the sign of their group', () => {
    const root = render({
      ...none,
      query: 'x',
      order: ['lives', 'events'],
      lives: [
        result({ id: A, honorificKey: 'the-prophet', avatarKey: null }),
        result({ id: B, entityType: 'polity', honorificKey: null, avatarKey: null }),
      ],
      events: [result({ id: C, label: 'Badr', entityType: null })],
    });
    const rows = [...root.querySelectorAll('[data-search-row]')];
    expect(rows.map((row) => row.querySelector('svg path')?.getAttribute('d'))).toEqual([
      'M15.3935 15.3935 H36.6065 V36.6065 H15.3935 Z',
      'M17 38 V27 C17 20 22 16 26 11 C30 16 35 20 35 27 V38',
      undefined,
    ]);
    expect(rows[2]?.textContent).toContain('•');
  });

  it('gives a result a first and a second action, named by what they do and for whom', () => {
    const root = render({
      ...none,
      query: 'siddiq',
      order: ['events'],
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
      order: ['lives', 'paths'],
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

  it('says which part of a name matched, and falls back to the name alone', () => {
    const root = render({
      ...none,
      query: 'siddiq',
      order: ['lives'],
      lives: [
        result({ matchedName: 'al-Ṣiddīq', matchedPart: 'laqab' }),
        result({ id: B, label: 'ʿĀʾishah', matchedName: 'bint al-Ṣiddīq', matchedPart: 'nasab' }),
        result({ id: A, label: 'Hind', matchedName: 'al-Ṣiddīq' }),
      ],
    });
    expect([...root.querySelectorAll('[data-search-row]')].map((row) => row.textContent)).toEqual([
      expect.stringContaining('Matched the title “al-Ṣiddīq” · Person'),
      expect.stringContaining('Matched the lineage “bint al-Ṣiddīq” · Person'),
      expect.stringContaining('Matched “al-Ṣiddīq” · Person'),
    ]);
  });

  it('shows the years of a life and the dates of an event between the match and the kind', () => {
    const root = render({
      ...none,
      query: 'badr',
      order: ['lives', 'events'],
      lives: [
        result({
          matchedName: 'Abū Bakr',
          dates: { ah: '51 BH – 13 AH', ce: '573 CE – 634 CE' },
        }),
      ],
      events: [
        result({
          id: B,
          label: 'Battle of Badr',
          entityType: null,
          dates: { ah: null, ce: '624 CE' },
        }),
      ],
    });
    const [life, event] = [...root.querySelectorAll('[data-search-row]')];
    expect(life?.querySelector('.date-ce')?.textContent).toBe('573 CE – 634 CE');
    expect(life?.querySelector('.date-ah')?.textContent).toBe('51 BH – 13 AH');
    expect(life?.querySelector('[class*="meta"]')?.textContent).toBe(
      'Matched “Abū Bakr” · 51 BH – 13 AH573 CE – 634 CE · Person',
    );
    expect(event?.querySelector('.date')?.textContent).toBe('624 CE');
    expect(event?.querySelector('.date-ah')).toBeNull();
  });

  it('shows the best match first, once, and the groups in the order given', () => {
    const badr = result({
      id: B,
      label: 'Battle of Badr',
      level: 'name-word',
      entityType: null,
      steps: [{ kind: 'open', href: `/r/1/events/${B}?hl=badr` }],
    });
    const other = result({
      id: '00000000-0000-4000-8000-000000000003',
      label: 'The Night of Badr',
      entityType: null,
      steps: [{ kind: 'open', href: '/r/1/events/other?hl=badr' }],
    });
    const root = render({
      ...none,
      query: 'badr',
      best: { group: 'events', id: B },
      order: ['events', 'lives'],
      lives: [result({ level: 'text' })],
      events: [badr, other],
    });
    expect(
      [...root.querySelectorAll('section')].map(
        (section) => section.querySelector('h2')?.textContent,
      ),
    ).toEqual(['Best match', 'Events', 'Lives']);
    const titles = [...root.querySelectorAll('[data-search-row]')].map(
      (row) => row.querySelector('li > div span')?.textContent,
    );
    expect(titles).toEqual(['Battle of Badr', 'The Night of Badr', 'Abu Bakr']);
    expect(root.textContent.split('Battle of Badr')).toHaveLength(2);
  });

  it('leaves out a group whose only result is the best match, and keeps the rest without a best match', () => {
    const only = result({ id: B, label: 'Battle of Badr', entityType: null });
    const root = render({
      ...none,
      query: 'badr',
      best: { group: 'events', id: B },
      order: ['events', 'lives'],
      lives: [result({ level: 'text' })],
      events: [only],
    });
    expect([...root.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual([
      'Best match',
      'Lives',
    ]);
    const text = render({
      ...none,
      query: 'badr',
      order: ['lives'],
      lives: [result({ level: 'text' })],
    });
    expect([...text.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual([
      'Lives',
    ]);
  });

  it('lists passages under their own heading, marks the matched words, and opens the passage', () => {
    const root = render({
      ...none,
      query: 'trench',
      order: ['passages'],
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
      order: ['events'],
      events: [result({ snippet: [{ text: 'He said أبو بكر twice', match: false }] })],
    });
    expect(root.querySelector('bdi[lang="ar"]')?.textContent).toBe('أبو بكر');
  });
});
