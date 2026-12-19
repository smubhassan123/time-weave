// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { EventSummary, ParticipationSummary } from '@/shared/model';
import { strings } from '@/shared/strings';

import { layoutWeave } from './layout';
import { listOfWeave } from './list-rows';
import { between, comparison, event, exact, id, note } from './testing/builders';
import { WeaveList } from './weave-list';
import type { WeaveListProps } from './weave-list';

/**
 * The rows of W10: four lives and the events of the board, in days from 1 Muharram 1 AH. The
 * Meccan years end before the Hijra, the Medinan years begin after it.
 */
const [KHADIJAH, PROPHET, ALI, ABU_BAKR] = [1, 2, 3, 4] as const;
const [REVELATION, BELIEVERS, BOYCOTT, HIJRA, BADR, MARRIAGE, UHUD, BILAL] = [
  10, 11, 12, 13, 14, 15, 16, 17,
] as const;

const lives: WeaveListProps['lives'] = [
  { id: id(KHADIJAH), name: 'Khadījah', arabic: undefined, honorific: undefined },
  { id: id(PROPHET), name: 'The Prophet', arabic: undefined, honorific: undefined },
  { id: id(ALI), name: 'ʿAlī', arabic: 'علي', honorific: undefined },
  { id: id(ABU_BAKR), name: 'Abu Bakr', arabic: undefined, honorific: undefined },
];

const period = (n: number, title: string, from: number, to: number): EventSummary =>
  event({
    n,
    title,
    kind: 'duration',
    displayClass: 'period',
    start: between(from, from + 1),
    end: between(to - 1, to),
  });

const world = comparison({
  lives: [
    { n: KHADIJAH, born: between(-9000, -8900), died: between(-2000, -1900) },
    { n: PROPHET, born: between(-8500, -8400), died: between(3000, 3100) },
    { n: ALI, born: between(-8000, -7900), died: between(14000, 14100) },
    { n: ABU_BAKR, born: between(-8600, -8500), died: between(4000, 4100) },
  ],
  events: [
    event({ n: REVELATION, title: 'The first revelation', start: between(-4500, -4000) }),
    event({
      n: BELIEVERS,
      title: 'The first believers',
      kind: 'duration',
      displayClass: 'event',
      start: between(-4500, -4400),
      end: between(-3900, -3800),
    }),
    event({
      n: BOYCOTT,
      title: 'The boycott of Banū Hāshim',
      kind: 'duration',
      displayClass: 'event',
      start: between(-2200, -2100),
      end: between(-1100, -1000),
    }),
    event({ n: HIJRA, title: 'The Hijra', start: exact(70) }),
    event({ n: BADR, title: 'Battle of Badr', start: exact(400) }),
    event({ n: MARRIAGE, title: 'ʿAlī marries Fāṭimah', start: between(410, 700) }),
    event({ n: UHUD, title: 'Battle of Uḥud', start: exact(740) }),
  ],
  periods: [period(20, 'The Meccan years', -8000, -1), period(21, 'The Medinan years', 1, 5000)],
  parts: [
    [PROPHET, REVELATION, 'Received the revelation'],
    [KHADIJAH, REVELATION, 'Wrapped and reassured him'],
    [KHADIJAH, BELIEVERS, 'First to believe'],
    [ABU_BAKR, BELIEVERS, 'First of the free men'],
    [ALI, BELIEVERS, 'First of the young'],
    [PROPHET, BOYCOTT],
    [KHADIJAH, BOYCOTT],
    [ALI, BOYCOTT],
    [PROPHET, HIJRA, 'Led the journey'],
    [ABU_BAKR, HIJRA, 'Companion'],
    [ALI, HIJRA, 'Stayed behind in Mecca'],
    [PROPHET, BADR, 'Commander'],
    [ALI, BADR, 'Combatant'],
    [ABU_BAKR, BADR, 'Companion'],
    [ALI, MARRIAGE, 'Groom'],
    [PROPHET, UHUD, 'Commander'],
    [ALI, UHUD, 'Carried the banner'],
  ],
  notes: { [REVELATION]: note({ approximate: [{ endpoint: null, text: 'around 610' }] }) },
});

const undated = {
  events: [event({ n: BILAL, title: 'Abu Bakr frees Bilāl', start: between(null, null) })],
  participations: [
    {
      entityId: id(ABU_BAKR),
      eventId: id(BILAL),
      role: 'participant',
      roleLabel: 'Participant',
      headline: 'Bought and freed him',
    },
  ] satisfies ParticipationSummary[],
};

const props: WeaveListProps = {
  release: 7,
  title: '4 lives',
  share: <button type="button">Share</button>,
  comparison: world,
  lives,
  undated,
  mode: 'lanes',
  sharedOnly: false,
  bands: [],
  currentEventId: id(BADR),
};

function render(extra: Partial<WeaveListProps> = {}): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = renderToStaticMarkup(<WeaveList {...props} {...extra} />);
  return root;
}

const cells = (row: Element) => [...row.querySelectorAll('td')].map((cell) => cell.textContent);
const titles = (root: HTMLElement) =>
  [...root.querySelectorAll('tbody tr:not(:has(th)) a')].map((link) => link.textContent);

describe('the list view', () => {
  it('is a table with a caption, three columns, and a header row for each period', () => {
    const root = render();
    expect(root.querySelector('caption')?.textContent).toBe(
      'Events of Khadījah, The Prophet, ʿAlī and Abu Bakr in time order',
    );
    expect([...root.querySelectorAll('thead th')].map((th) => th.textContent)).toEqual([
      'When',
      'Event',
      'Who, and their part',
    ]);
    expect(
      [...root.querySelectorAll('tbody th[scope="colgroup"]')].map((th) => th.textContent),
    ).toEqual([
      expect.stringContaining('The Meccan years'),
      expect.stringContaining('The Medinan years'),
      'Undated',
    ]);
  });

  it('lists the events the canvas draws, in time order, with the canvas’s own date words', () => {
    const marks = [
      ...new Map(
        layoutWeave(world, new Set(), { mode: 'lanes' }).marks.map((mark) => [mark.eventId, mark]),
      ).values(),
    ].sort((a, b) => a.y0 - b.y0);
    const root = render();
    expect(titles(root)).toEqual([...marks.map((mark) => mark.title), 'Abu Bakr frees Bilāl']);
    expect(titles(root).slice(0, 7)).toEqual([
      'The first revelation',
      'The first believers',
      'The boycott of Banū Hāshim',
      'The Hijra',
      'Battle of Badr',
      'ʿAlī marries Fāṭimah',
      'Battle of Uḥud',
    ]);
    const rows = [...root.querySelectorAll('tbody tr:not(:has(th)):has(a)')];
    marks.forEach((mark, index) => {
      const when = rows[index]?.querySelector('td');
      if (mark.words.ah === null) {
        expect(when?.querySelector('.date-ah')).toBeNull();
        expect(when?.textContent).toContain(mark.words.ce);
        return;
      }
      expect(when?.querySelector('.date-ah')?.textContent).toContain(mark.words.ah);
      expect(when?.querySelector('.date-ce')?.textContent).toBe(mark.words.ce);
    });
  });

  it('puts each event under the period that certainly holds it, and the rest under none', () => {
    const { sections } = listOfWeave(world, undated, false);
    expect(sections.map((section) => [section.period?.title ?? null, section.rows.length])).toEqual(
      [
        ['The Meccan years', 3],
        ['The Medinan years', 4],
        [null, 1],
      ],
    );
  });

  it('says what each life did, in lane order, beside its name', () => {
    const root = render();
    const hijra = [...root.querySelectorAll('tbody tr')].find((row) =>
      row.textContent.includes('The Hijra'),
    );
    expect(hijra === undefined ? [] : cells(hijra)[2]).toBe(
      'The Prophet · Led the journeyʿAlīعلي · Stayed behind in MeccaAbu Bakr · Companion',
    );
  });

  it('shows the author’s wording beside a date, and lists what has no date apart at the end', () => {
    const root = render();
    expect(root.querySelector('tbody td:nth-child(2) div')?.textContent).toBe(
      strings.weave.words.approximate.replace('{text}', 'around 610'),
    );
    const rows = [...root.querySelectorAll('tbody tr')];
    const last = rows[rows.length - 1];
    expect(last === undefined ? [] : cells(last)).toEqual([
      'Undated',
      'Abu Bakr frees Bilāl',
      'Abu Bakr · Participant: Bought and freed him',
    ]);
    expect(root.querySelector('td[colspan="3"]')?.textContent).toBe(strings.weave.list.undatedNote);
  });

  it('leads with how many events there are and how many are undated', () => {
    expect(render().querySelector('p')?.textContent).toBe(
      'The same weave, in time order. 8 events · 1 undated listed at the end.',
    );
    expect(
      render({ undated: { events: [], participations: [] } }).querySelector('p')?.textContent,
    ).toBe('The same weave, in time order. 7 events.');
  });

  it('marks the event the reader was at', () => {
    const root = render();
    const current = root.querySelectorAll('tr[aria-current="true"]');
    expect(current).toHaveLength(1);
    expect(current[0]?.textContent).toContain('Battle of Badr');
    expect(render({ currentEventId: null }).querySelector('[aria-current="true"]')).toBeNull();
  });

  it('keeps only the moments two or more of the lives share when asked, undated ones too', () => {
    const root = render({ sharedOnly: true });
    expect(titles(root)).toEqual([
      'The first revelation',
      'The first believers',
      'The boycott of Banū Hāshim',
      'The Hijra',
      'Battle of Badr',
      'Battle of Uḥud',
    ]);
    expect(root.querySelector('p')?.textContent).toBe('The same weave, in time order. 6 events.');
  });

  it('links to the same lives as a weave and as a list, with the filter and the event', () => {
    const links = [...render().querySelectorAll('a')].map((link) => link.getAttribute('href'));
    const entities = lives.map((life) => life.id).join(',');
    expect(links).toContain(`/r/7/weave?entities=${entities}&mode=lanes&cursor=event:${id(BADR)}`);
    expect(links).toContain(
      `/r/7/weave?entities=${entities}&mode=lanes&cursor=event:${id(BADR)}&shared=1&view=list`,
    );
    expect(links).toContain(`/r/7/events/${id(HIJRA)}`);
  });

  it('keeps the weave’s toolbar: the title, the lives with ×, add a life, Weave | List, Share, View', () => {
    const root = render();
    const bar = root.querySelector('[aria-label="Weave controls"]');
    expect(bar?.querySelector('h1')?.textContent).toBe('4 lives');
    const chips = [...(bar?.querySelectorAll('ul[aria-label="Lives in this view"] > li') ?? [])];
    expect(chips).toHaveLength(lives.length + 1);
    expect(chips[0]?.textContent).toContain('Khadījah');
    expect(
      chips[0]?.querySelector('a[aria-label="Remove Khadījah from this weave"]'),
    ).not.toBeNull();
    expect(chips[lives.length]?.textContent).toBe('+ Add a life');
    expect(bar?.querySelector('[aria-label="View"] [aria-current="page"]')?.textContent).toBe(
      'List',
    );
    expect(bar?.textContent).toContain('Share');
    expect(bar?.querySelector('button[aria-haspopup="true"]')?.textContent).toBe('View');
    // Display settings moved into the View menu, from the page's own row of buttons.
    expect(bar?.querySelector('[aria-label="View options"]')?.textContent).toContain(
      'Display settings',
    );
  });

  it('links to the same list in weave v2, and not from the author’s preview, which v2 cannot read', () => {
    const entities = lives.map((life) => life.id).join(',');
    const links = (root: HTMLElement) =>
      [...root.querySelectorAll('a')]
        .filter((link) => link.textContent === 'Open the new weave')
        .map((link) => link.getAttribute('href'));
    expect(links(render({ sharedOnly: true }))).toEqual(
      Array(2).fill(`/weaves/v2?entities=${entities}&cursor=event:${id(BADR)}&view=list&shared=1`),
    );
    expect(links(render({ release: 0 }))).toEqual([]);
  });

  it('cannot remove the last life from the toolbar', () => {
    const [only] = lives;
    const root = render({ lives: only === undefined ? [] : [only] });
    expect(root.querySelector('a[aria-label^="Remove"]')).toBeNull();
  });
});
