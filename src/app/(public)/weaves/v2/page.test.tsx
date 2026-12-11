// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { between, comparison, event, exact, id } from '@/client/components/weave/testing/builders';
import { AppError } from '@/server/http';
import type { Lives } from '@/server/public/lives';
import type { SuggestedWeaves } from '@/server/public/suggested-weaves';
import type { Weave } from '@/server/public/weave';
import type { WeavePeriod, WeavePeriods } from '@/server/public/weave-periods';

import { openAsWritten } from '../../r/[release]/testing/open-link';

import WeavesV2Page, { metadata } from './page';

const mocks = vi.hoisted(() => ({
  open: vi.fn(),
  current: vi.fn(),
  lives: vi.fn(),
  periods: vi.fn(),
  suggestedPeople: vi.fn(),
  weave: vi.fn(),
}));
vi.mock('../../r/[release]/open-link', () => ({ openLink: mocks.open }));
vi.mock('@/server/public/release', () => ({ getCurrentReleaseNumber: mocks.current }));
vi.mock('@/server/public/current-lives', () => ({ getReleaseLives: mocks.lives }));
vi.mock('@/server/public/current-weave-periods', () => ({
  getReleaseWeavePeriods: mocks.periods,
}));
vi.mock('@/server/public/current-suggested-weaves', () => ({
  getReleaseSuggestedPeopleWeaves: mocks.suggestedPeople,
}));
vi.mock('@/server/public/pinned-weave', () => ({ getPinnedWeave: mocks.weave }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/weaves/v2',
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

const [MUHAMMAD, ABU_BAKR, UMAR] = [1, 2, 3].map(id) as [string, string, string];
const [HIJRA, BADR, MECCAN, MEDINAN, CALIPHATE] = [10, 11, 20, 21, 22].map(id) as [
  string,
  string,
  string,
  string,
  string,
];

const listed = (lifeId: string, name: string, arabic?: string) => ({
  id: lifeId,
  name,
  arabic,
  aliases: [],
  honorific: undefined,
  entityType: 'person' as const,
  honorificKey: null,
  avatarKey: null,
  events: 4,
  lifespan: null,
});
const lives: Lives = {
  release: 5,
  tabs: [
    {
      type: 'person',
      lives: [listed(MUHAMMAD, 'Muhammad'), listed(ABU_BAKR, 'Abū Bakr'), listed(UMAR, 'ʿUmar')],
    },
  ],
};

const extent = (from: number, to: number) => ({
  lower: String(from),
  lowerInclusive: true,
  upper: String(to),
  upperInclusive: false,
});
const period = (
  periodId: string,
  name: string,
  events: number,
  busiest: WeavePeriod['busiest'],
): WeavePeriod => ({
  id: periodId,
  name,
  extent: extent(100, 200),
  years: { ce: '570–610 CE', ah: null },
  events,
  busiest,
});
const periods: WeavePeriods = {
  release: 5,
  periods: [
    period(MECCAN, 'Meccan period', 7, [
      { id: MUHAMMAD, name: 'Muhammad', events: 6 },
      { id: ABU_BAKR, name: 'Abū Bakr', events: 4 },
    ]),
    period(MEDINAN, 'Medinan period', 3, []),
  ],
};
const suggested: SuggestedWeaves = {
  release: 5,
  weaves: [
    {
      lives: [
        { id: MUHAMMAD, name: 'Muhammad' },
        { id: ABU_BAKR, name: 'Abū Bakr' },
      ],
      shared: 23,
    },
  ],
};

/** The weave of the lives asked for: they share the Hijra, and the first also has Badr. */
const weaveOf = (entities: readonly string[]): Weave => {
  const names: Record<string, string> = {
    [MUHAMMAD]: 'Muhammad',
    [ABU_BAKR]: 'Abū Bakr',
    [UMAR]: 'ʿUmar',
  };
  const ordered = entities.map((entity) => Number(entity.slice(-1)));
  return {
    release: 5,
    comparison: comparison({
      lives: ordered.map((n) => ({ n, born: between(-20, -10), died: between(390, 410) })),
      events: [
        event({ n: Number(HIJRA.slice(-2)), title: 'The Hijra', start: exact(70) }),
        event({ n: Number(BADR.slice(-2)), title: 'Battle of Badr', start: exact(400) }),
        // A window that runs past the end of the Meccan period (days 1 to 139).
        event({ n: 12, title: 'The Night Journey', start: between(135, 170) }),
      ],
      periods: [
        event({
          n: Number(MECCAN.slice(-2)),
          title: 'Meccan period',
          kind: 'duration',
          displayClass: 'period',
          start: between(0, 1),
          end: between(139, 140),
        }),
      ],
      parts: ordered.flatMap((n) => [
        [n, Number(HIJRA.slice(-2)), 'Companion'] as [number, number, string],
        [n, 12, 'Companion'] as [number, number, string],
      ]),
      notes: {},
    }),
    lives: entities.map((entity) => ({
      id: entity,
      name: names[entity] ?? entity,
      arabic: undefined,
      honorific: undefined,
      entityType: 'person' as const,
      honorificKey: null,
      avatarKey: null,
      isOngoing: false,
      lifespan: null,
      undated: 0,
    })),
    undated: { events: [], participations: [] },
    passages: { taggedEventIds: [], passages: [], events: [], dateNotes: {} },
  };
};

const render = async (searchParams: Record<string, string | string[] | undefined> = {}) =>
  renderToStaticMarkup(await WeavesV2Page({ searchParams: Promise.resolve(searchParams) }));

/** The page as a document, to ask what is where. */
async function open(searchParams: Record<string, string | string[] | undefined> = {}) {
  const root = document.createElement('div');
  root.innerHTML = await render(searchParams);
  return root;
}

/** What a test looked for and needs, or a failure that says it is not there. */
function found<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) {
    throw new Error('Not in the page.');
  }
  return value;
}

const hrefOfLink = (root: ParentNode, text: string) =>
  [...root.querySelectorAll('a')].find((link) => link.textContent === text)?.getAttribute('href') ??
  undefined;

const hrefsOf = (root: ParentNode) =>
  [...root.querySelectorAll('a')].map((link) => link.getAttribute('href'));

beforeEach(() => {
  for (const mock of Object.values(mocks)) {
    mock.mockReset();
  }
  mocks.open.mockImplementation(openAsWritten);
  mocks.current.mockResolvedValue({ release: 5 });
  mocks.lives.mockResolvedValue(lives);
  mocks.periods.mockResolvedValue(periods);
  mocks.suggestedPeople.mockResolvedValue(suggested);
  mocks.weave.mockImplementation((_release: number, request: { entities: readonly string[] }) =>
    Promise.resolve(weaveOf(request.entities)),
  );
});

describe('the metadata of weave v2', () => {
  it('is noindex while v2 duplicates v1, and titled with the heading', () => {
    expect(metadata.robots).toEqual({ index: false, follow: true });
    expect(metadata.title).toBe('⁨Weave lives together⁩');
  });
});

describe('weave v2’s landing', () => {
  it('has one h1, the intro, and the labels of the design', async () => {
    const root = await open();
    expect(root.querySelectorAll('h1')).toHaveLength(1);
    expect(root.querySelector('h1')?.textContent).toBe('Weave lives together');
    const text = root.textContent;
    expect(text).toContain(
      'Pick a period or two or more people, and their events are woven on one timeline.',
    );
    for (const label of ['People or a period', 'Suggested weaves']) {
      expect([...root.querySelectorAll('h2')].map((h2) => h2.textContent)).toContain(label);
    }
    // The side column is one section: no "A period" of its own (Mubashir, 2026-12-11).
    expect(text).not.toContain('A period');
    // Nothing is picked yet, so there is no list of picks, no "No canvas yet" and no quick chips.
    expect(text).not.toContain('Picked for this weave');
    expect(text).not.toContain('No canvas yet');
  });

  it('has the search box and a disabled Show weave in one row, before the suggestions', async () => {
    const root = await open();
    const search = root.querySelector('input[type="search"]');
    expect(search?.getAttribute('placeholder')).toBe('Search 3 lives or a period');
    const row = search?.closest('label')?.parentElement;
    const show = row?.querySelector('button');
    expect(show?.textContent).toBe('Show weave');
    expect(show?.hasAttribute('disabled')).toBe(true);
    expect(row?.querySelector('a')).toBeNull();
    const html = root.innerHTML;
    expect(html.indexOf('type="search"')).toBeLessThan(html.indexOf('>Suggested weaves</h2>'));
  });

  it('suggests periods first, each linking to ?period= with its years and its events', async () => {
    const root = await open();
    const rows = [...root.querySelectorAll('ul a')].filter((link) =>
      link.getAttribute('href')?.startsWith('/weaves/v2?'),
    );
    expect(rows.map((row) => row.getAttribute('href'))).toEqual([
      `/weaves/v2?period=${MECCAN}`,
      `/weaves/v2?period=${MEDINAN}`,
      `/weaves/v2?entities=${MUHAMMAD},${ABU_BAKR}`,
    ]);
    expect(rows[0]?.textContent).toBe('Meccan period570–610 CE · 7 events›');
    expect(rows[1]?.textContent).toContain('3 events');
  });

  it('suggests at most three periods, those with the most events, and three pairs', async () => {
    mocks.periods.mockResolvedValue({
      release: 5,
      periods: [1, 9, 4, 6, 2].map((events, n) =>
        period(id(50 + n), `Period ${String(n)}`, events, []),
      ),
    });
    mocks.suggestedPeople.mockResolvedValue({
      release: 5,
      weaves: Array.from({ length: 6 }, (_, n) => ({ ...suggested.weaves[0], shared: 20 - n })),
    });
    const root = await open();
    const text = root.textContent;
    // The three busiest, in the order the release gives them; the others are found through the search.
    expect(text.indexOf('Period 1')).toBeLessThan(text.indexOf('Period 2'));
    expect(text.indexOf('Period 2')).toBeLessThan(text.indexOf('Period 3'));
    for (const n of [0, 4]) {
      expect(hrefsOf(root)).not.toContain(`/weaves/v2?period=${id(50 + n)}`);
    }
    expect(text.match(/shared events/g)).toHaveLength(3);
  });

  it('links each suggestion to ?entities= with the two names and the shared events', async () => {
    const root = await open();
    const row = [...root.querySelectorAll('a')].find((link) =>
      link.textContent.includes('23 shared events'),
    );
    expect(row?.getAttribute('href')).toBe(`/weaves/v2?entities=${MUHAMMAD},${ABU_BAKR}`);
    expect(row?.textContent).toBe('Muhammad with Abū Bakr23 shared events›');
  });

  it('asks for the suggestions of people only, and never the v1 list', async () => {
    await render();
    expect(mocks.suggestedPeople).toHaveBeenCalledWith(5);
    expect(mocks.periods).toHaveBeenCalledWith(5);
    expect(mocks.lives).toHaveBeenCalledWith(5);
  });

  it('leaves out a suggestion whose life the release does not list, and the side lists that are empty', async () => {
    mocks.suggestedPeople.mockResolvedValue({
      release: 5,
      weaves: [{ lives: [{ id: id(99), name: 'Gone' }, suggested.weaves[0]?.lives[1]], shared: 3 }],
    });
    mocks.periods.mockResolvedValue({ release: 5, periods: [] });
    const root = await open();
    expect(root.textContent).not.toContain('Gone');
    expect(root.textContent).not.toContain('Suggested weaves');
    expect(root.querySelector('input[type="search"]')).not.toBeNull();
  });

  it('opens a query that is not valid as the landing, and ignores zoom, mode, from and to', async () => {
    for (const query of [
      { entities: 'not an id' },
      { entities: [MUHAMMAD, ABU_BAKR] },
      { period: 'meccan' },
      { release: 'preview' },
      { zoom: '40', mode: 'merged', from: '1', to: '2' },
    ]) {
      const root = await open(query);
      expect(root.querySelector('h1')?.textContent).toBe('Weave lives together');
      expect(root.querySelector('table')).toBeNull();
    }
    expect(mocks.weave).not.toHaveBeenCalled();
  });

  it('pins every address to the release that was asked for, and none otherwise', async () => {
    const plain = await open();
    expect(hrefsOf(plain).filter((href) => href?.includes('release'))).toEqual([]);
    const pinned = await open({ release: '5' });
    expect(mocks.open).toHaveBeenLastCalledWith(expect.objectContaining({ release: '5' }));
    expect(hrefsOf(pinned)).toContain(`/weaves/v2?period=${MECCAN}&release=5`);
    expect(hrefsOf(pinned)).toContain(`/weaves/v2?entities=${MUHAMMAD},${ABU_BAKR}&release=5`);
  });

  it('says so when nothing is published, and when the release has no lives', async () => {
    mocks.current.mockRejectedValue(new AppError('not_found', 'Nothing is published.'));
    expect((await open()).textContent).toBe('No lives are published yet.');
    expect(mocks.open).not.toHaveBeenCalled();
    mocks.current.mockResolvedValue({ release: 5 });
    mocks.lives.mockResolvedValue({ release: 5, tabs: [] });
    const root = await open();
    expect(root.textContent).toContain('No lives are published yet.');
    expect(root.querySelector('input[type="search"]')).toBeNull();
  });
});

describe('the release a link opens', () => {
  it('reads the current release when none is pinned, and asks openLink for it', async () => {
    await render();
    expect(mocks.current).toHaveBeenCalledTimes(1);
    expect(mocks.open).toHaveBeenCalledWith(expect.objectContaining({ release: '5', refs: [] }));
  });

  it('does not ask for the current release when one is pinned', async () => {
    await render({ release: '3' });
    expect(mocks.current).not.toHaveBeenCalled();
    expect(mocks.open).toHaveBeenCalledWith(expect.objectContaining({ release: '3' }));
  });

  it('names the lives and the period as the items the address holds, in that order', async () => {
    await render({ entities: `${MUHAMMAD},${ABU_BAKR}`, period: MECCAN });
    expect(mocks.open).toHaveBeenCalledWith(
      expect.objectContaining({
        refs: [
          { type: 'entity', ref: MUHAMMAD },
          { type: 'entity', ref: ABU_BAKR },
          { type: 'event', ref: MECCAN, lenient: true },
        ],
      }),
    );
  });

  it('keeps the rest of the address in a redirect, with the ids it resolved, and pins only a release that was pinned', async () => {
    const query = { entities: `${MUHAMMAD},${ABU_BAKR}`, period: MECCAN, open: HIJRA, zoom: '9' };
    await render(query);
    const [{ address }] = mocks.open.mock.calls[0] as [
      { address: (release: number, ids: string[]) => { pathname: string; query: unknown } },
    ];
    const moved = [UMAR, ABU_BAKR, MEDINAN];
    expect(address(7, moved)).toEqual({
      pathname: '/weaves/v2',
      query: { ...query, entities: `${UMAR},${ABU_BAKR}`, period: MEDINAN },
    });
    await render({ ...query, release: '4' });
    const [{ address: pinned }] = mocks.open.mock.calls[1] as [
      { address: (release: number, ids: string[]) => { pathname: string; query: unknown } },
    ];
    expect(pinned(7, moved)).toEqual({
      pathname: '/weaves/v2',
      query: { ...query, entities: `${UMAR},${ABU_BAKR}`, period: MEDINAN, release: '7' },
    });
  });

  it('shows the page of an item the author retired, and the notice an old link brings', async () => {
    mocks.open.mockResolvedValue({ kind: 'archived', type: 'entity', title: 'Old life' });
    expect(await render({ entities: MUHAMMAD })).toContain('Old life');
    expect(mocks.weave).not.toHaveBeenCalled();
    mocks.open.mockResolvedValue({
      kind: 'open',
      release: 5,
      ids: [],
      notice: { edition: true, moved: null },
    });
    expect(await render()).toContain('role="status"');
  });
});

describe('weave v2’s canvas state, for lives', () => {
  const entities = `${MUHAMMAD},${ABU_BAKR}`;

  it('draws the toolbar and the storyline of the weave, under one h1 and with the lives as chips', async () => {
    const root = await open({ entities });
    expect(mocks.weave).toHaveBeenCalledWith(5, {
      entities: [MUHAMMAD, ABU_BAKR],
      from: undefined,
      to: undefined,
      mode: 'lanes',
    });
    expect(root.querySelectorAll('h1')).toHaveLength(1);
    expect(root.querySelector('h1')?.textContent).toBe('2 lives');
    const chips = [...root.querySelectorAll('ul[aria-label="Lives in this view"] > li')];
    expect(chips.map((chip) => chip.textContent.slice(0, 9))).toEqual([
      'Muhammad×',
      'Abū Bakr×',
      '+ Add a l',
    ]);
    expect(chips[2]?.querySelector('button')?.textContent).toBe('+ Add a life');
    expect(root.querySelector('table')).toBeNull();
    const rows = [
      ...root.querySelectorAll('ol[aria-label="Events of this weave, in time order"] button'),
    ];
    // Badr has no part of these lives in the sample, so the Hijra and the Night Journey, shared by both, are the rows, with a knot each.
    expect(rows.map((row) => row.querySelector('span > span')?.textContent)).toEqual([
      'The Hijra',
      'The Night Journey',
    ]);
    expect(root.querySelectorAll('circle[data-mark="knot"]')).toHaveLength(2);
    // The landing is gone: its search box and its periods are not on the page (the add-a-life sheet has a search of its own).
    expect(root.querySelector('input[placeholder^="Search 3 lives"]')).toBeNull();
    expect(root.textContent).not.toContain('Suggested weaves');
  });

  it('puts Weave | List and Share in the toolbar, and says which view is on', async () => {
    const root = await open({ entities });
    const group = root.querySelector('[role="group"][aria-label="View"]');
    expect(group?.textContent).toBe('WeaveList');
    expect(group?.querySelector('[aria-current="page"]')?.textContent).toBe('Weave');
    expect(group?.querySelector('a')?.getAttribute('href')).toBe(
      `/weaves/v2?entities=${entities}&view=list`,
    );
    expect(
      [...root.querySelectorAll('button')].some((button) => button.textContent === 'Share'),
    ).toBe(true);
    const list = await open({ entities, view: 'list' });
    expect(list.querySelector('[aria-current="page"]')?.textContent).toBe('List');
    expect(
      [...list.querySelectorAll('a')]
        .find((link) => link.textContent === 'Weave')
        ?.getAttribute('href'),
    ).toBe(`/weaves/v2?entities=${entities}`);
  });

  it('has the way back to the current weave in the bar and in the View menu, to the same lives and event, in the release it read', async () => {
    const root = await open({ entities, open: HIJRA, as: MUHAMMAD, cursor: `event:${HIJRA}` });
    const back = [...root.querySelectorAll('a')].filter(
      (link) => link.textContent === 'Back to the current weave',
    );
    expect(back).toHaveLength(2);
    for (const link of back) {
      expect(link.getAttribute('href')).toBe(
        `/r/5/weave?entities=${entities}&mode=lanes&cursor=event:${HIJRA}&open=${HIJRA}&as=${MUHAMMAD}`,
      );
    }
    // A period with no lives opens the current weave with the period's busiest people.
    const period = await open({ period: MECCAN });
    expect(
      [...period.querySelectorAll('a')]
        .find((link) => link.textContent === 'Back to the current weave')
        ?.getAttribute('href'),
    ).toBe(`/r/5/weave?entities=${MUHAMMAD},${ABU_BAKR}&mode=lanes`);
  });

  it('holds Shared moments only, the two bands and Display settings in the View menu', async () => {
    const root = await open({ entities, shared: '1', bands: 'hadith' });
    const menu = root.querySelector('[aria-label="View options"]');
    const switches = [...(menu?.querySelectorAll('button[aria-pressed]') ?? [])].map((button) => [
      button.textContent,
      button.getAttribute('aria-pressed'),
    ]);
    expect(switches).toEqual([
      ['Shared moments only', 'true'],
      ['Revelation', 'false'],
      ['Hadith', 'true'],
    ]);
    expect(menu?.textContent).toContain('Display settings');
    // Weave | List is in the menu too, for a phone.
    expect(menu?.querySelector('[aria-label="View"]')).not.toBeNull();
  });

  it('removes a life with a link to the weave without it, and not the last life', async () => {
    const root = await open({ entities });
    expect(
      root.querySelector('a[aria-label="Remove Abū Bakr from this weave"]')?.getAttribute('href'),
    ).toBe(`/weaves/v2?entities=${MUHAMMAD}`);
    const alone = await open({ entities: MUHAMMAD });
    expect(alone.querySelector('a[aria-label^="Remove"]')).toBeNull();
    expect(alone.querySelector('h1')?.textContent).toBe('1 life');
  });

  it('keeps the filter, the view, the pinned release and the open event in the addresses it writes', async () => {
    const root = await open({
      entities,
      shared: '1',
      view: 'list',
      release: '5',
      cursor: `event:${HIJRA}`,
      zoom: '30',
    });
    expect(
      root.querySelector('a[aria-label="Remove Abū Bakr from this weave"]')?.getAttribute('href'),
    ).toBe(`/weaves/v2?entities=${MUHAMMAD}&cursor=event:${HIJRA}&view=list&shared=1&release=5`);
    // The filter is a switch in the View menu, on in the list as in the storyline; the list has no link of its own for it.
    expect(root.querySelector('table')).not.toBeNull();
    expect([...root.querySelectorAll('a')].map((link) => link.textContent)).not.toContain(
      'Shared moments only',
    );
    const toggle = [...root.querySelectorAll('button[aria-pressed]')].find(
      (button) => button.textContent === 'Shared moments only',
    );
    expect(toggle?.getAttribute('aria-pressed')).toBe('true');
  });

  it('opens a life that is not in the release as a 404', async () => {
    mocks.weave.mockRejectedValue(new AppError('not_found', 'The life is not in this release.'));
    await expect(render({ entities })).rejects.toThrow('NEXT_NOT_FOUND');
  });
});

describe('weave v2’s canvas state, for a period', () => {
  it('reads the period’s busiest people inside its extent when no life is given', async () => {
    const root = await open({ period: MECCAN });
    expect(mocks.weave).toHaveBeenCalledWith(5, {
      entities: [MUHAMMAD, ABU_BAKR],
      from: '100',
      to: '200',
      mode: 'lanes',
    });
    expect(root.querySelector('h1')?.textContent).toBe('2 lives');
    // The Hijra is woven; the Night Journey might fall in the period.
    expect([...root.querySelectorAll('ol[aria-label]')].map((list) => list.textContent)).toEqual([
      expect.stringContaining('The Hijra'),
      expect.stringContaining('The Night Journey'),
    ]);
    expect(root.textContent).toContain('Muhammad');
  });

  it('keeps the period in the addresses it writes, so adding or removing a life stays in the period', async () => {
    const root = await open({ period: MECCAN });
    expect(
      root.querySelector('a[aria-label="Remove Abū Bakr from this weave"]')?.getAttribute('href'),
    ).toBe(`/weaves/v2?entities=${MUHAMMAD}&period=${MECCAN}`);
  });

  it('uses the lives that are given, within the period’s extent', async () => {
    await render({ period: MECCAN, entities: UMAR });
    expect(mocks.weave).toHaveBeenCalledWith(5, {
      entities: [UMAR],
      from: '100',
      to: '200',
      mode: 'lanes',
    });
  });

  it('leaves a side of the window open when the period has no bound there', async () => {
    mocks.periods.mockResolvedValue({
      release: 5,
      periods: [
        {
          ...period(MEDINAN, 'Caliphate', 1, [{ id: UMAR, name: 'ʿUmar', events: 1 }]),
          extent: { lower: '300', lowerInclusive: true, upper: null, upperInclusive: false },
        },
      ],
    });
    await render({ period: MEDINAN });
    expect(mocks.weave).toHaveBeenCalledWith(5, {
      entities: [UMAR],
      from: '300',
      to: undefined,
      mode: 'lanes',
    });
  });

  it('says in the header how many events are woven and how many might fall in the period', async () => {
    const root = await open({ period: MECCAN });
    const head = found(root.querySelector('header'));
    expect(found(head.querySelector('h2')).textContent).toBe('Meccan period');
    // Of the weave's three events, one is dated inside the period and one overlaps it.
    expect(head.textContent).toContain('570–610 CE · 1 event · 1 might fall here');
    expect(found(root.querySelector('h3')).textContent).toBe('Might fall in this period (1)');
  });

  it('shows all of the same lives without the period, also when they are the busiest people', async () => {
    const busiest = await open({ period: MECCAN });
    expect(hrefOfLink(busiest, 'Show all')).toBe(`/weaves/v2?entities=${MUHAMMAD},${ABU_BAKR}`);
    const given = await open({ period: MECCAN, entities: UMAR, dates: 'ce', ages: 'solar' });
    expect(hrefOfLink(given, 'Show all')).toBe(`/weaves/v2?entities=${UMAR}&dates=ce&ages=solar`);
  });

  it('links to the periods either side in start order, and leaves out the one past an end', async () => {
    mocks.periods.mockResolvedValue({
      release: 5,
      periods: [
        ...periods.periods,
        period(CALIPHATE, 'Caliphate', 2, [{ id: UMAR, name: 'ʿUmar', events: 2 }]),
      ],
    });
    const middle = await open({ period: MEDINAN, entities: MUHAMMAD });
    expect(hrefOfLink(middle, '‹ Meccan period')).toBe(
      `/weaves/v2?entities=${MUHAMMAD}&period=${MECCAN}`,
    );
    expect(hrefOfLink(middle, 'Caliphate ›')).toBe(
      `/weaves/v2?entities=${MUHAMMAD}&period=${CALIPHATE}`,
    );
    // A period opened with its busiest people moves on without them.
    const busiest = await open({ period: MECCAN });
    expect(hrefOfLink(busiest, '‹ Meccan period')).toBeUndefined();
    expect(hrefOfLink(busiest, 'Medinan period ›')).toBe(`/weaves/v2?period=${MEDINAN}`);
    const last = await open({ period: CALIPHATE });
    expect(hrefOfLink(last, 'Caliphate ›')).toBeUndefined();
    expect(hrefOfLink(last, '‹ Medinan period')).toBe(`/weaves/v2?period=${MEDINAN}`);
  });

  it('reads the periods once for a period’s canvas', async () => {
    await render({ period: MECCAN });
    expect(mocks.periods).toHaveBeenCalledTimes(1);
  });

  it('opens the weave of the lives with a notice, not a 404, for an event that is not a period', async () => {
    const root = await open({ period: HIJRA, entities: `${MUHAMMAD},${ABU_BAKR}` });
    expect(mocks.weave).toHaveBeenCalledWith(5, {
      entities: [MUHAMMAD, ABU_BAKR],
      from: undefined,
      to: undefined,
      mode: 'lanes',
    });
    expect(found(root.querySelector('div[role="status"]')).textContent).toContain(
      'The period in this link is not in this edition, so it is left out.',
    );
    expect(root.querySelector('header')).toBeNull();
    expect(root.querySelector('nav')).toBeNull();
    // The addresses it writes leave the period out.
    expect(
      root.querySelector('a[aria-label="Remove Abū Bakr from this weave"]')?.getAttribute('href'),
    ).toBe(`/weaves/v2?entities=${MUHAMMAD}`);
  });

  it('opens the landing with a notice for a period that is not in the release, when no life is named', async () => {
    const root = await open({ period: HIJRA });
    expect(mocks.weave).not.toHaveBeenCalled();
    expect(root.querySelector('h1')?.textContent).toBe('Weave lives together');
    expect(root.textContent).toContain(
      'The period in this link is not in this edition, so it is left out.',
    );
  });

  it('keeps the notice an old link brought beside the one for a period that is left out', async () => {
    mocks.open.mockResolvedValue({
      kind: 'open',
      release: 5,
      ids: [HIJRA],
      notice: { edition: true, moved: null },
    });
    const root = await open({ period: HIJRA });
    expect(root.querySelectorAll('div[role="status"]')).toHaveLength(2);
  });

  it('shows no notice for a period the release has', async () => {
    expect((await open({ period: MECCAN })).querySelector('div[role="status"]')).toBeNull();
  });
});
