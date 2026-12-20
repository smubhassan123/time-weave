// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MAX_SELECTED_ENTITIES } from '@/shared/model';

import type { PeriodOption } from './weaves-v2-period';
import { WeavesV2Picker } from './weaves-v2-picker';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const id = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
const life = (index: number, name: string, arabic?: string) => ({
  id: id(index),
  name,
  arabic,
  aliases: [],
  honorific: undefined,
  entityType: 'person' as const,
  honorificKey: null,
  avatarKey: null,
  events: 3,
  lifespan: null,
});

const MUHAMMAD = life(1, 'Muhammad');
const ABU_BAKR = life(2, 'Abū Bakr al-Ṣiddīq', 'أبو بكر الصديق');
const UMAR = life(3, 'ʿUmar ibn al-Khaṭṭāb');
const lives = [MUHAMMAD, ABU_BAKR, UMAR];

const MECCAN: PeriodOption = {
  id: id(20),
  name: 'Meccan period',
  years: { ce: '610–622 CE', ah: null },
  parent: null,
  events: 7,
};
const MEDINAN: PeriodOption = {
  id: id(21),
  name: 'Medinan period',
  years: { ce: '622–632 CE', ah: null },
  parent: null,
  events: 5,
};
const periods = [MECCAN, MEDINAN];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.history.replaceState(null, '', '/weaves/v2');
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

const mount = (release: number | null = null, extra: { lives?: typeof lives } = {}) => {
  act(() => {
    root.render(
      <WeavesV2Picker release={release} lives={extra.lives ?? lives} periods={periods} />,
    );
  });
};
const type = (value: string) => {
  const input = container.querySelector('input[type="search"]');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const click = (element: Element | null) => {
  act(() => {
    (element as HTMLElement | null)?.click();
  });
};
const toggle = (name: string) =>
  container.querySelector<HTMLButtonElement>(`button[aria-label="Pick ${name}"]`);
const remove = (name: string) =>
  container.querySelector<HTMLButtonElement>(`button[aria-label="Remove ${name}"]`);
/** What is where in the address bar: the picker only replaces it, so nothing is fetched. */
const address = () => `${window.location.pathname}${window.location.search}`;
/** Show weave: the box's row has it, as a link once something is picked and a disabled button before. */
const show = () => container.querySelector('input[type="search"]')?.closest('label')?.parentElement;
const picked = () =>
  [
    ...(container.querySelector('#weaves-v2-picked')?.parentElement?.querySelectorAll('li') ?? []),
  ].map((row) => row.textContent.replace(/×$/, ''));

/** What a row of Abū Bakr says: his name, then the Arabic one. */
const ABU_BAKR_ROW = 'Abū Bakr al-Ṣiddīqأبو بكر الصديق';

describe('the heading of weave v2’s landing picker', () => {
  it('reads "Add people or a period"', () => {
    mount();
    expect(container.querySelector('#weaves-v2-people')?.textContent).toBe(
      'Add people or a period',
    );
  });
});

describe('the search box and Show weave of weave v2’s landing', () => {
  it('has them in one row, and Show weave waits until a life or a period is picked', () => {
    mount();
    const row = show();
    expect(row?.querySelector('input[type="search"]')).not.toBeNull();
    const button = row?.querySelector('button');
    expect(button?.textContent).toBe('Show weave');
    expect(button?.hasAttribute('disabled')).toBe(true);
    expect(row?.querySelector('a')).toBeNull();
    expect(container.querySelector('#weaves-v2-picked')).toBeNull();
  });

  it('marks the Show weave dock as picked only once a life or a period is, which is when a phone pins it', () => {
    mount();
    const dock = () => container.querySelector('[data-picked]');
    expect(dock()?.getAttribute('data-picked')).toBe('false');
    type('muhammad');
    click(toggle('Muhammad'));
    expect(dock()?.getAttribute('data-picked')).toBe('true');
    click(remove('Muhammad'));
    expect(dock()?.getAttribute('data-picked')).toBe('false');
    type('meccan');
    click(toggle('Meccan period'));
    expect(dock()?.getAttribute('data-picked')).toBe('true');
  });

  it('says how many lives it searches, and lists nothing until the reader types', () => {
    mount();
    expect(container.querySelector('input')?.getAttribute('placeholder')).toBe(
      'Search 3 lives or a period',
    );
    expect(container.querySelectorAll('button[role="checkbox"]')).toHaveLength(0);
  });

  it('finds lives as the M63 picker does, and periods by their names, periods first', () => {
    mount();
    type('siddiq');
    expect(container.querySelectorAll('button[role="checkbox"]')).toHaveLength(1);
    expect(toggle('Abū Bakr al-Ṣiddīq')).not.toBeNull();
    expect(container.querySelector('[role="status"]')?.textContent).toBe('1 match');
    type('الصديق');
    expect(toggle('Abū Bakr al-Ṣiddīq')).not.toBeNull();
    type('mec');
    expect(
      [...container.querySelectorAll('button[role="checkbox"]')].map((one) =>
        one.getAttribute('aria-label'),
      ),
    ).toEqual(['Pick Meccan period']);
    type('period');
    expect(
      [...container.querySelectorAll('button[role="checkbox"]')].map((one) =>
        one.getAttribute('aria-label'),
      ),
    ).toEqual(['Pick Meccan period', 'Pick Medinan period']);
    expect(container.textContent).toContain('610–622 CE · 7 events');
    type('zzz');
    expect(container.querySelector('[role="status"]')?.textContent).toBe('Nothing matches “zzz”.');
  });
});

describe('picking lives', () => {
  it('enables Show weave with the count and the address of the picks, and writes the address without fetching', () => {
    mount();
    type('muham');
    click(toggle('Muhammad'));
    expect(address()).toBe(`/weaves/v2?entities=${MUHAMMAD.id}`);
    const link = show()?.querySelector('a');
    expect(link?.getAttribute('href')).toBe(`/weaves/v2?entities=${MUHAMMAD.id}`);
    expect(link?.textContent).toBe('Show weave · 1');
    // A pick starts the next search afresh.
    expect(container.querySelector<HTMLInputElement>('input[type="search"]')?.value).toBe('');
    type('abu');
    click(toggle('Abū Bakr al-Ṣiddīq'));
    expect(address()).toBe(`/weaves/v2?entities=${MUHAMMAD.id},${ABU_BAKR.id}`);
    expect(show()?.querySelector('a')?.textContent).toBe('Show weave · 2');
    expect(show()?.querySelector('button')).toBeNull();
  });

  it('keeps the button on the row of the search box however many are picked', () => {
    mount();
    for (const [query, name] of [
      ['muham', 'Muhammad'],
      ['abu', 'Abū Bakr al-Ṣiddīq'],
      ['umar', 'ʿUmar ibn al-Khaṭṭāb'],
    ] as const) {
      type(query);
      click(toggle(name));
    }
    expect(show()?.querySelectorAll('a')).toHaveLength(1);
    expect(show()?.querySelector('a')?.textContent).toBe('Show weave · 3');
    expect(picked()).toHaveLength(3);
  });

  it('lists the picks, each with its name and a button to remove it, and removing one puts the address and the count back', () => {
    mount();
    type('muham');
    click(toggle('Muhammad'));
    type('abu');
    click(toggle('Abū Bakr al-Ṣiddīq'));
    expect(container.querySelector('#weaves-v2-picked')?.textContent).toBe('Picked for this weave');
    expect(picked()).toEqual(['Muhammad', ABU_BAKR_ROW]);
    click(remove('Muhammad'));
    expect(picked()).toEqual([ABU_BAKR_ROW]);
    expect(address()).toBe(`/weaves/v2?entities=${ABU_BAKR.id}`);
    expect(show()?.querySelector('a')?.textContent).toBe('Show weave · 1');
    click(remove('Abū Bakr al-Ṣiddīq'));
    expect(container.querySelector('#weaves-v2-picked')).toBeNull();
    expect(address()).toBe('/weaves/v2');
    expect(show()?.querySelector('button')?.hasAttribute('disabled')).toBe(true);
    expect(show()?.querySelector('a')).toBeNull();
  });

  it('takes a pick off when it is picked again from the results', () => {
    mount();
    type('muham');
    click(toggle('Muhammad'));
    type('muham');
    expect(toggle('Muhammad')?.getAttribute('aria-checked')).toBe('true');
    click(toggle('Muhammad'));
    expect(picked()).toEqual([]);
    expect(address()).toBe('/weaves/v2');
  });

  it('pins the release in the address and in Show weave only when the page was pinned', () => {
    mount(3);
    type('muham');
    click(toggle('Muhammad'));
    expect(address()).toBe(`/weaves/v2?entities=${MUHAMMAD.id}&release=3`);
    expect(show()?.querySelector('a')?.getAttribute('href')).toBe(
      `/weaves/v2?entities=${MUHAMMAD.id}&release=3`,
    );
  });

  it('shows the weave of exactly the most lives it holds, and offers no more picks', () => {
    const many = Array.from({ length: MAX_SELECTED_ENTITIES + 1 }, (_, n) =>
      life(100 + n, `Companion ${String(n)}`),
    );
    mount(null, { lives: many });
    type('companion');
    for (const one of many.slice(0, MAX_SELECTED_ENTITIES)) {
      // Each pick starts the next search afresh.
      type('companion');
      click(toggle(one.name));
    }
    type('companion');
    expect(picked()).toHaveLength(MAX_SELECTED_ENTITIES);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain('A weave holds up to 20 lives.');
    expect(toggle(`Companion ${String(MAX_SELECTED_ENTITIES)}`)?.disabled).toBe(true);
    // Exactly the most is a weave: Show weave is a link, never blocked.
    expect(show()?.querySelector('button')).toBeNull();
    expect(show()?.querySelector('a')?.textContent).toBe(
      `Show weave · ${String(MAX_SELECTED_ENTITIES)}`,
    );
    // A life picked can still be taken off, which frees the others.
    click(remove(many[0]?.name ?? ''));
    expect(toggle(`Companion ${String(MAX_SELECTED_ENTITIES)}`)?.disabled).toBe(false);
  });
});

describe('picking a period', () => {
  it('shows it as one row with its years, enables Show weave for it alone, and writes ?period=', () => {
    mount();
    type('meccan');
    click(toggle('Meccan period'));
    expect(address()).toBe(`/weaves/v2?period=${MECCAN.id}`);
    expect(picked()).toEqual(['Meccan period610–622 CE · 7 events']);
    expect(show()?.querySelector('a')?.textContent).toBe('Show weave · 1');
    expect(show()?.querySelector('a')?.getAttribute('href')).toBe(`/weaves/v2?period=${MECCAN.id}`);
  });

  it('is replaced by the next period picked, never two at once', () => {
    mount();
    type('meccan');
    click(toggle('Meccan period'));
    type('medinan');
    click(toggle('Medinan period'));
    expect(picked()).toEqual(['Medinan period622–632 CE · 5 events']);
    expect(address()).toBe(`/weaves/v2?period=${MEDINAN.id}`);
    expect(show()?.querySelector('a')?.textContent).toBe('Show weave · 1');
  });

  it('goes with lives: the lives, then the period, counted together', () => {
    mount();
    type('muham');
    click(toggle('Muhammad'));
    type('meccan');
    click(toggle('Meccan period'));
    expect(address()).toBe(`/weaves/v2?entities=${MUHAMMAD.id}&period=${MECCAN.id}`);
    expect(show()?.querySelector('a')?.textContent).toBe('Show weave · 2');
    expect(picked()).toEqual(['Muhammad', 'Meccan period610–622 CE · 7 events']);
    click(remove('Meccan period'));
    expect(address()).toBe(`/weaves/v2?entities=${MUHAMMAD.id}`);
    expect(picked()).toEqual(['Muhammad']);
  });
});
