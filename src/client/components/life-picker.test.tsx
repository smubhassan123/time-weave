// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MAX_SELECTED_ENTITIES, hrefs, weavesQuerySchema } from '@/shared/model';

import { LifePicker, STARTER_LIVES, togglePick, weaveTogether } from './life-picker';
import type { LifePickerProps } from './life-picker';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Where the address bar is now (the picker only replaces it, so nothing is fetched). */
const address = () => `${window.location.pathname}${window.location.search}`;

const id = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
const life = (index: number, name: string, arabic?: string, aliases: string[] = []) => ({
  id: id(index),
  name,
  arabic,
  aliases,
  honorific: undefined,
  entityType: 'person' as const,
  honorificKey: null,
  avatarKey: null,
  events: 3,
  lifespan: null,
});

const ABU_BAKR = life(1, 'Abū Bakr al-Ṣiddīq', 'أبو بكر الصديق');
const ALI = life(2, 'ʿAlī ibn Abī Ṭālib', 'علي بن أبي طالب');
const UMAR = life(3, 'ʿUmar ibn al-Khaṭṭāb');
const others = Array.from({ length: 30 }, (_, index) =>
  life(index + 10, `Companion ${String(index)}`),
);
const lives = [ABU_BAKR, ALI, UMAR, ...others];

const props: LifePickerProps = {
  release: 3,
  lives,
  initialPicked: [],
  addressOf: hrefs.weaves,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.history.replaceState(null, '', '/');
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

const mount = (extra: Partial<LifePickerProps> = {}) => {
  act(() => {
    root.render(<LifePicker {...props} {...extra} />);
  });
};
const type = (value: string) => {
  const input = container.querySelector('input[type="search"]');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const toggleOf = (name: string) =>
  container.querySelector<HTMLButtonElement>(`button[aria-label="Include ${name}"]`);
const click = (element: Element | null) => {
  act(() => {
    (element as HTMLElement | null)?.click();
  });
};
const names = () =>
  [...container.querySelectorAll('button[role="checkbox"]')].map((button) =>
    button.getAttribute('aria-label'),
  );
const goes = () => container.querySelector('a[href^="/r/3/weave"]')?.getAttribute('href');

describe('togglePick', () => {
  it('adds a life after the ones picked, and takes it off when it is picked again', () => {
    expect(togglePick(['a'], 'b')).toEqual(['a', 'b']);
    expect(togglePick(['a', 'b'], 'a')).toEqual(['b']);
  });
});

describe('weaveTogether', () => {
  it('keeps the lives in view first, and the cursor and zoom with them', () => {
    expect(weaveTogether(3, ['ali'], ['abu'], { eventId: 'badr', zoom: 40 })).toEqual({
      href: '/r/3/weave?entities=ali,abu&mode=lanes&zoom=40&cursor=event:badr',
      count: 2,
      full: false,
    });
  });

  it('opens the canvas with one life alone, and leaves out the cursor and zoom it was not given', () => {
    expect(weaveTogether(3, [], ['abu'], {})).toEqual({
      href: '/r/3/weave?entities=abu&mode=lanes',
      count: 1,
      full: false,
    });
  });

  it('says when a weave would hold more lives than it can', () => {
    const many = Array.from({ length: MAX_SELECTED_ENTITIES }, (_, n) => `p${String(n)}`);
    expect(weaveTogether(3, ['ali'], many, {}).full).toBe(true);
    expect(weaveTogether(3, ['ali'], many.slice(1), {}).full).toBe(false);
  });
});

describe('the picker of lives', () => {
  it('has a labelled search box, and starts with the first few lives, none of them picked', () => {
    const html = renderToStaticMarkup(<LifePicker {...props} />);
    expect(html).toContain('Search people, empires and tribes');
    expect(html).toContain('type="search"');
    expect(html.match(/role="checkbox" aria-checked="false"/g)).toHaveLength(STARTER_LIVES);
    expect(html).toContain('disabled');
    expect(html).toContain('Pick a life to weave');
  });

  it('finds a life by its name without accents, and by its Arabic name, with the same filter as All lives', () => {
    mount();
    type('siddiq');
    expect(names()).toEqual(['Include Abū Bakr al-Ṣiddīq']);
    expect(container.querySelector('[role="status"]')?.textContent).toBe('1 life matches');
    type('الصديق');
    expect(names()).toEqual(['Include Abū Bakr al-Ṣiddīq']);
    type('ali ibn');
    expect(names()).toEqual(['Include ʿAlī ibn Abī Ṭālib']);
    type('companion');
    expect(names()).toHaveLength(30);
    type('nobody');
    expect(names()).toEqual([]);
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      'No lives match “nobody”.',
    );
  });

  it('keeps the lives picked in the address as the reader picks, and opens the weave with them', () => {
    mount();
    type('abu');
    click(toggleOf('Abū Bakr al-Ṣiddīq'));
    expect(address()).toBe(`/weaves?entities=${ABU_BAKR.id}`);
    // A pick empties the box, so the next name is typed straight away.
    expect(container.querySelector<HTMLInputElement>('input[type="search"]')?.value).toBe('');
    // One life alone is enough: the canvas opens with it, and "+ Add a life" works from there.
    expect(goes()).toBe(`/r/3/weave?entities=${ABU_BAKR.id}&mode=lanes`);
    expect(toggleOf('Abū Bakr al-Ṣiddīq')?.getAttribute('aria-checked')).toBe('true');
    type('ali');
    click(toggleOf('ʿAlī ibn Abī Ṭālib'));
    expect(goes()).toBe(`/r/3/weave?entities=${ABU_BAKR.id},${ALI.id}&mode=lanes`);
    expect(container.textContent).toContain('Weave 2 lives together');
  });

  it('writes an address the page reads back to the same lives', () => {
    mount();
    type('abu');
    click(toggleOf('Abū Bakr al-Ṣiddīq'));
    type('umar');
    click(toggleOf('ʿUmar ibn al-Khaṭṭāb'));
    const query = Object.fromEntries(new URLSearchParams(window.location.search));
    const read = weavesQuerySchema.parse(query).entities ?? [];
    expect(read).toEqual([ABU_BAKR.id, UMAR.id]);
    act(() => {
      root.render(<LifePicker {...props} initialPicked={read} />);
    });
    expect(container.querySelectorAll('ul[aria-label="Lives in this weave"] li')).toHaveLength(2);
  });

  it('shows the lives picked as chips that take a life off again', () => {
    mount({ initialPicked: [ABU_BAKR.id, ALI.id] });
    const chips = container.querySelector('ul[aria-label="Lives in this weave"]');
    expect(chips?.textContent).toContain('Abū Bakr al-Ṣiddīq');
    click(container.querySelector('button[aria-label="Remove Abū Bakr al-Ṣiddīq"]'));
    expect(address()).toBe(`/weaves?entities=${ALI.id}`);
    click(container.querySelector('button[aria-label="Remove ʿAlī ibn Abī Ṭālib"]'));
    expect(address()).toBe('/weaves');
    expect(container.querySelector('ul[aria-label="Lives in this weave"]')).toBeNull();
  });

  it('puts the lives in view first, never offers them again, and keeps them when the weave opens', () => {
    mount({ inView: [UMAR.id], initialPicked: [ALI.id] });
    expect(container.textContent).toContain('Already in your view');
    expect(container.querySelector('button[aria-label="Remove ʿUmar ibn al-Khaṭṭāb"]')).toBeNull();
    type('umar');
    expect(names()).toEqual([]);
    expect(goes()).toBe(`/r/3/weave?entities=${UMAR.id},${ALI.id}&mode=lanes`);
  });

  it('shows the lists of the page while the box is empty, with a bar for the events shared', () => {
    const sections = [
      {
        id: 'shared',
        heading: 'Shared the most with ʿAlī',
        rows: [
          { ...ABU_BAKR, note: '3 shared events', bar: 1 },
          { ...UMAR, note: '1 shared event', bar: 0.4 },
        ],
        empty: 'Nobody',
        more: { href: '/r/3/events/e/people', label: 'All 8 others in Badr' },
      },
    ];
    mount({ sections });
    expect(container.textContent).toContain('Shared the most with ʿAlī');
    expect(names()).toEqual(['Include Abū Bakr al-Ṣiddīq', 'Include ʿUmar ibn al-Khaṭṭāb']);
    expect(container.textContent).toContain('3 shared events');
    expect(container.querySelector('a[href="/r/3/events/e/people"]')?.textContent).toContain(
      'All 8 others in Badr',
    );
    type('ali');
    expect(container.textContent).not.toContain('Shared the most');
  });

  it('says the weave is full past the most lives it holds, and does not open it', () => {
    mount({ initialPicked: others.slice(0, MAX_SELECTED_ENTITIES + 1).map((one) => one.id) });
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'A weave holds up to 20 lives.',
    );
    expect(goes()).toBeUndefined();
    expect(container.querySelector<HTMLButtonElement>('button.go, button:disabled')).not.toBeNull();
  });
});
