// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import cardStyles from './life-card.module.css';
import { LifeList } from './life-list';
import type { LifeListTab } from './life-list';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const life = (index: number, name: string, arabic?: string, aliases: string[] = []) => ({
  id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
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

const people = Array.from({ length: 130 }, (_, index) =>
  life(index + 10, `Companion ${String(index)}`),
);
const tabs: LifeListTab[] = [
  {
    type: 'person',
    lives: [life(1, 'Abū Bakr al-Ṣiddīq', 'أبو بكر الصديق'), ...people],
  },
  { type: 'polity', lives: [life(2, 'The Umayyads', undefined, ['Banu Umayya'])] },
  { type: 'group', lives: [life(3, 'Quraysh')] },
];

let container: HTMLDivElement;
let root: Root;
const watchers: { callback: IntersectionObserverCallback; target: Element }[] = [];

beforeEach(() => {
  watchers.length = 0;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        watchers.push({ callback: this.callback, target });
      }
      disconnect() {
        // Nothing to release in the test.
      }
    },
  );
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.unstubAllGlobals();
});

const mount = () => {
  act(() => {
    root.render(<LifeList release={5} tabs={tabs} />);
  });
};
const panel = (index: number) =>
  container.querySelectorAll('[id$="-person"], [id$="-polity"], [id$="-group"]')[index];
const rows = (index: number) => panel(index)?.querySelectorAll('a').length ?? 0;
const type = (value: string) => {
  const input = container.querySelector('input[type="search"]');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const press = (label: string) => {
  const button = [...container.querySelectorAll('button')].find((b) => b.textContent === label);
  act(() => {
    button?.click();
  });
};

describe('the list of all lives', () => {
  it('has a labelled search box, and server HTML with the first 60 rows of a kind', () => {
    const html = renderToStaticMarkup(<LifeList release={5} tabs={tabs} />);
    expect(html).toContain('type="search"');
    expect(html).toContain('Filter the lives by name');
    expect(html.match(/href="\/r\/5\/lives\//g)).toHaveLength(60 + 1 + 1);
    expect(html).toContain('Show more');
  });

  it('links each row to the life, with no summary or Arabic line', () => {
    mount();
    const first = container.querySelector('a');
    expect(first?.getAttribute('href')).toBe('/r/5/lives/00000000-0000-4000-8000-000000000001');
    expect(container.querySelector(`.${cardStyles.summary ?? ''}`)).toBeNull();
    expect(container.querySelector(`.${cardStyles.arabic ?? ''}`)).toBeNull();
  });

  it('reveals 60 more rows with the Show more button, and stops when none are left', () => {
    mount();
    expect(rows(0)).toBe(60);
    press('Show more');
    expect(rows(0)).toBe(120);
    press('Show more');
    expect(rows(0)).toBe(131);
    expect(container.textContent).not.toContain('Show more');
  });

  it('reveals more as the button scrolls into view', () => {
    mount();
    const watcher = watchers.at(-1);
    act(() => {
      watcher?.callback(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });
    expect(rows(0)).toBe(120);
  });

  it('filters by transliteration without accents, and by Arabic script, showing every match', () => {
    mount();
    type('siddiq');
    expect(rows(0)).toBe(1);
    expect(container.textContent).toContain('1 life matches');
    type('الصديق');
    expect(rows(0)).toBe(1);
    type('companion');
    expect(rows(0)).toBe(130);
    expect(container.textContent).not.toContain('Show more');
  });

  it('combines the filter with the kind of life, and says when a kind has no match', () => {
    mount();
    type('umayya');
    expect(rows(0)).toBe(0);
    expect(panel(0)?.textContent).toContain('No people match “umayya”.');
    expect(rows(1)).toBe(1);
    expect(panel(1)?.textContent).toContain('1 life matches');
    expect(panel(2)?.textContent).toContain('No tribes match “umayya”.');
  });

  it('starts the reveal over when the filter changes', () => {
    mount();
    press('Show more');
    type('companion');
    type('');
    expect(rows(0)).toBe(60);
  });
});
