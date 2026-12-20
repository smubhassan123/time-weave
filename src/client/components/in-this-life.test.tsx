// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { InThisLife } from './in-this-life';
import type { InThisLifeProps } from './in-this-life';
import type { ChromeRow } from './reading-chrome';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/r/1/v2/lives/a/read',
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const eventId = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const MECCA = 'c1';
const MEDINA = 'c2';

const row = (n: number, chapterId: string | null, years = n > 20 ? null : `${String(n)} CE`) => ({
  id: eventId(n),
  chapterId,
  periodId: null,
  title: `Event ${String(n)}`,
  years: years === null ? null : { ah: null, ce: years },
  href: `/v2/read/${eventId(n)}`,
});
const run = (from: number, count: number, chapterId: string | null): ChromeRow[] =>
  Array.from({ length: count }, (_, n) => row(from + n, chapterId));
/** The same events, grouped by the period of history each is in: the chapter slot is empty. */
const inPeriod = (rows: ChromeRow[], periodId: string | null): ChromeRow[] =>
  rows.map((each) => ({ ...each, chapterId: null, periodId }));

/** Three events in no chapter, eight in the Meccan period, twelve in the Medinan, and one undated. */
const props: InThisLifeProps = {
  lifeName: 'The Prophet',
  weaveHref: '/r/1/weave?entities=life&mode=lanes&cursor=event:x',
  order: 'time',
  kind: 'chapter',
  headings: [
    { id: MECCA, title: 'The Meccan period', years: { ah: null, ce: '570–622 CE' }, caption: null },
    { id: MEDINA, title: 'The Medinan period', years: null, caption: null },
  ],
  items: [...run(1, 3, null), ...run(4, 8, MECCA), ...run(12, 9, MEDINA)],
  unplaced: [row(30, null)],
  currentId: eventId(15),
  position: 15,
  total: 21,
  previousHref: '/previous',
  nextHref: '/next',
};

let container: HTMLElement | null = null;
let root: Root | null = null;

afterEach(() => {
  vi.restoreAllMocks();
  act(() => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
});

function render(card: InThisLifeProps): HTMLElement {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root?.render(<InThisLife {...card} />);
  });
  return container;
}

const headers = (card: HTMLElement) => [...card.querySelectorAll('section section > button')];
const header = (card: HTMLElement, name: string) =>
  headers(card).find((button) => button.textContent.includes(name));
const titlesOf = (section: Element | null | undefined) =>
  [...(section?.querySelectorAll('li a') ?? [])].map((link) => link.textContent);
const click = (button: Element | undefined) => {
  act(() => {
    button?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};

describe('the "In this life" card', () => {
  it('has a weave button for the life, with the event in view', () => {
    const card = render(props);
    expect(card.querySelector('h2')?.textContent).toBe('In this life');
    const weave = card.querySelector('a[title="Open in the weave"]');
    expect(weave?.getAttribute('aria-label')).toBe('Weave The Prophet, with this event in view');
    expect(weave?.getAttribute('href')).toBe(props.weaveHref);
    expect(weave?.querySelector('svg path')).not.toBeNull();
  });

  it('leaves out its heading, and keeps the weave button, when something else names it', () => {
    const card = render({ ...props, hideHeading: true });
    expect(card.querySelector('h2')).toBeNull();
    expect(card.querySelector('a[title="Open in the weave"]')).not.toBeNull();
  });

  it('shows ‹ N of M › with links to the neighbouring events', () => {
    const card = render(props);
    expect(card.textContent).toContain('15 of 21');
    expect(card.querySelector('a[aria-label="Previous event"]')?.getAttribute('href')).toBe(
      '/previous',
    );
    expect(card.querySelector('a[aria-label="Next event"]')?.getAttribute('href')).toBe('/next');
  });

  it('disables ‹ at the first event and › at the last', () => {
    const first = render({ ...props, previousHref: null, currentId: eventId(1), position: 1 });
    expect(first.querySelector('a[aria-label="Previous event"]')).toBeNull();
    expect(first.querySelector('[aria-disabled="true"]')?.textContent).toContain('Previous event');
    expect(first.querySelector('a[aria-label="Next event"]')).not.toBeNull();
    act(() => {
      root?.render(<InThisLife {...props} nextHref={null} position={21} />);
    });
    expect(first.querySelector('a[aria-label="Next event"]')).toBeNull();
    expect(first.querySelector('[aria-disabled="true"]')?.textContent).toContain('Next event');
    expect(first.querySelector('a[aria-label="Previous event"]')).not.toBeNull();
  });

  it('has one period for each chapter, the events in no chapter, and the undated, with years and counts', () => {
    const card = render(props);
    expect(headers(card).map((button) => button.textContent)).toEqual([
      '▸Not placed in a chapter · 3 events',
      '▸The Meccan period · 570–622 CE · 8 events',
      '▾The Medinan period · 9 events',
      '▸Undated · order only · 1 event',
    ]);
  });

  it('opens only the period holding the event being read, and marks it', () => {
    const card = render(props);
    expect(headers(card).map((button) => button.getAttribute('aria-expanded'))).toEqual([
      'false',
      'false',
      'true',
      'false',
    ]);
    const sections = [...card.querySelectorAll('section section')];
    expect(sections.map((section) => section.getAttribute('data-current'))).toEqual([
      'false',
      'false',
      'true',
      'false',
    ]);
    expect(card.querySelectorAll('ul')).toHaveLength(1);
    expect(card.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
  });

  it('opens and closes a period in place, by its header button', () => {
    const card = render(props);
    click(header(card, 'The Meccan period'));
    expect(header(card, 'The Meccan period')?.getAttribute('aria-expanded')).toBe('true');
    expect(titlesOf(header(card, 'The Meccan period')?.parentElement)).toEqual([
      'Event 4',
      'Event 5',
      'Event 6',
      'Event 7',
      'Event 8',
    ]);
    click(header(card, 'The Medinan period'));
    expect(card.querySelector('[aria-current="step"]')).toBeNull();
    click(header(card, 'The Medinan period'));
    expect(card.querySelector('[aria-current="step"]')?.textContent).toBe('Event 15');
  });

  it('lists up to the event being read when it is past the fifth, then "+ N more" opens the rest', () => {
    const card = render(props);
    const medinan = header(card, 'The Medinan period')?.parentElement;
    // Medinan events are 12 to 20; event 15 is the fourth, so the first five show.
    expect(titlesOf(medinan)).toEqual(['Event 12', 'Event 13', 'Event 14', 'Event 15', 'Event 16']);
    const more = [...(medinan?.querySelectorAll('button') ?? [])].find((button) =>
      button.textContent.startsWith('+'),
    );
    expect(more?.textContent).toBe('+ 4 more');
    click(more);
    expect(titlesOf(medinan)).toHaveLength(9);
    expect(medinan?.textContent).not.toContain('more');
  });

  it('lists a single hidden event rather than fold it', () => {
    const card = render({ ...props, currentId: eventId(19), position: 19 });
    const medinan = header(card, 'The Medinan period')?.parentElement;
    // Event 19 is the eighth of nine: only event 20 would be hidden, so all nine show.
    expect(titlesOf(medinan)).toHaveLength(9);
    expect(medinan?.textContent).not.toContain('more');
  });

  it('lists every event up to the one being read when it is later than the fifth', () => {
    const card = render({ ...props, currentId: eventId(17), position: 17 });
    const medinan = header(card, 'The Medinan period')?.parentElement;
    expect(titlesOf(medinan).at(-1)).toBe('Event 17');
    expect(titlesOf(medinan)).toHaveLength(6);
    expect(medinan?.textContent).toContain('+ 3 more');
  });

  it('draws a row as a year, a dot and a link to the event, with the current one stepped', () => {
    const card = render(props);
    const rows = [...card.querySelectorAll('li')].filter((li) => li.querySelector('a'));
    const current = rows.find((li) => li.querySelector('[aria-current="step"]'));
    expect(current?.children[0]?.textContent).toBe('15 CE');
    expect(current?.children[1]?.getAttribute('aria-hidden')).toBe('true');
    expect(current?.querySelector('a')?.getAttribute('href')).toBe(`/v2/read/${eventId(15)}`);
    expect(rows).toHaveLength(5);
  });

  it('leaves the year cell empty for an event with no years', () => {
    const card = render({ ...props, currentId: eventId(30), position: 21 });
    const undated = header(card, 'Undated')?.parentElement;
    expect(undated?.querySelector('li')?.children[0]?.textContent).toBe('');
    expect(undated?.getAttribute('data-current')).toBe('true');
  });

  it('keeps the author’s sequence in a telling, a period wherever the chapter changes', () => {
    const card = render({
      ...props,
      order: 'telling',
      items: [row(1, MECCA), row(2, MEDINA), row(3, MECCA), row(4, null)],
      unplaced: [],
      currentId: eventId(3),
    });
    expect(headers(card).map((button) => button.textContent.split(' · ')[0])).toEqual([
      '▸The Meccan period',
      '▸The Medinan period',
      '▾The Meccan period',
      '▸Not placed in a chapter',
    ]);
    // The first run of the Meccan period is closed; the one holding the event is open.
    expect(card.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
  });

  it('groups a life with no chapters by period, the events in none last under "Not placed in a period"', () => {
    const card = render({
      ...props,
      kind: 'period',
      items: [
        ...inPeriod(run(1, 2, null), null),
        ...inPeriod(run(4, 3, null), MECCA),
        ...inPeriod(run(8, 2, null), MEDINA),
      ],
      unplaced: [],
      currentId: eventId(9),
      position: 9,
    });
    expect(headers(card).map((button) => button.textContent.split(' · ')[0])).toEqual([
      '▸The Meccan period',
      '▾The Medinan period',
      '▸Not placed in a period',
    ]);
  });

  it('writes the period or periods of a chapter in small text under its title, and nothing for none', () => {
    const card = render({
      ...props,
      headings: [
        {
          id: MECCA,
          title: 'The road',
          years: null,
          caption: 'The Meccan period → The Medinan period',
        },
        { id: MEDINA, title: 'At home', years: null, caption: null },
      ],
    });
    const captions = [...card.querySelectorAll('p')].map((caption) => caption.textContent);
    expect(captions).toEqual(['The Meccan period → The Medinan period']);
  });

  it('lists a life with no chapters with no header to open', () => {
    const card = render({ ...props, headings: [], items: run(1, 3, null), unplaced: [] });
    expect(headers(card)).toHaveLength(0);
    expect(titlesOf(card)).toEqual(['Event 1', 'Event 2', 'Event 3']);
  });

  it('scrolls its list, not the page, so the event being read is in view', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    // The list starts 100px down the page and the event row 600px, and neither has a height here.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect(
      this: Element,
    ) {
      return { top: this.getAttribute('aria-current') === 'step' ? 600 : 100 } as DOMRect;
    });
    const scrollTop = vi.spyOn(Element.prototype, 'scrollTop', 'set');
    render(props);
    expect(scrollTop).toHaveBeenCalledExactlyOnceWith(500);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
